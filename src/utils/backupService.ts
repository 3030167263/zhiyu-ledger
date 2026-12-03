import Dexie, {type Table} from 'dexie';
import {Capacitor} from '@capacitor/core';
import {Directory, Encoding, Filesystem} from '@capacitor/filesystem';
import {ledgerRepository} from '../repositories/ledgerRepositorySelector';
import {useEntryPreference} from '../stores/entryPreference';
import {buildLedgerBackup, parseLedgerBackup, serializeLedgerBackup, type LedgerBackupV1} from './backup';
import {runLedgerOperation} from './ledgerOperations';

export interface RecoveryPoint {id:string; createdAt:string; backup:LedgerBackupV1}
const recoveryDb = new Dexie('xiaozhangben-recovery-points');
recoveryDb.version(1).stores({points:'id,createdAt'});
const points=recoveryDb.table('points') as Table<RecoveryPoint,string>;
const path='recovery-points';
export const LAST_BACKUP_KEY='xiaozhangben.last-backup-at';
export const DISMISS_BACKUP_KEY='xiaozhangben.backup-reminder-dismissed-at';
const defaultKey='xiaozhangben.manual-default-account-id';

export function readBackupPreferences(): LedgerBackupV1['preferences'] {
  let accountId: string|null=null;
  try { accountId=localStorage.getItem(defaultKey); } catch { /* no write on read */ }
  return {...(accountId!==null ? {manualDefaultAccountId:accountId} : {}),entryMode:useEntryPreference.getState().mode};
}

export async function buildCurrentBackup() {
  const snapshot=await ledgerRepository.getSnapshot();
  const preferences=readBackupPreferences();
  if(preferences?.manualDefaultAccountId && !snapshot.accounts.some(a=>a.id===preferences.manualDefaultAccountId)) preferences.manualDefaultAccountId='';
  return buildLedgerBackup({...snapshot,preferences});
}

interface RecoveryIndex {valid:RecoveryPoint[]; invalid:string[]}
async function inspectRecoveryPoints(): Promise<RecoveryIndex> {
  const valid:RecoveryPoint[]=[], invalid:string[]=[];
  function inspect(id:string,read:()=>LedgerBackupV1) {
    try { const backup=read(); valid.push({id,createdAt:backup.exportedAt,backup}); }
    catch { invalid.push(id); }
  }
  if(!Capacitor.isNativePlatform()) {
    for(const row of await points.toArray()) inspect(row.id,()=>parseLedgerBackup(serializeLedgerBackup(row.backup)));
  } else {
    let files;
    try { files=await Filesystem.readdir({path,directory:Directory.Data}); }
    catch(cause) {
      const message=cause instanceof Error ? cause.message : String(cause);
      if(/not exist|not found|does not exist|ENOENT/i.test(message)) return {valid,invalid};
      throw cause;
    }
    for(const file of files.files.filter(f=>/^\d{13}-[a-f0-9-]+\.json$/.test(f.name))) {
      const id=file.name.slice(0,-5);
      let raw;
      try {raw=await Filesystem.readFile({path:path+'/'+file.name,directory:Directory.Data,encoding:Encoding.UTF8});}
      catch {invalid.push(id);continue;}
      inspect(id,()=>parseLedgerBackup(String(raw.data)));
    }
  }
  valid.sort((a,b)=>b.id.localeCompare(a.id)); invalid.sort().reverse();
  return {valid,invalid};
}
export async function listRecoveryPoints():Promise<RecoveryIndex> {
  const {valid,invalid}=await inspectRecoveryPoints();
  return {valid:valid.slice(0,5),invalid};
}
export async function saveRecoveryPoint(backup:LedgerBackupV1): Promise<RecoveryPoint> {
  // Validate before saving; every point is independent of the ledger database.
  const point={id:`${Date.now()}-${crypto.randomUUID()}`,createdAt:backup.exportedAt,backup:parseLedgerBackup(serializeLedgerBackup(backup))};
  if(!Capacitor.isNativePlatform()) {
    await recoveryDb.transaction('rw',points,async()=>{
      await points.add(point);
      const {valid}=await inspectRecoveryPoints();
      await points.bulkDelete(valid.filter(p=>p.id!==point.id).slice(4).map(p=>p.id));
    });
    if(!(await points.get(point.id))) throw new Error('恢复点未保存，已阻止覆盖账本');
  } else {
    await Filesystem.writeFile({path:`${path}/${point.id}.json`,directory:Directory.Data,encoding:Encoding.UTF8,recursive:true,data:serializeLedgerBackup(point.backup)});
    const read=await Filesystem.readFile({path:`${path}/${point.id}.json`,directory:Directory.Data,encoding:Encoding.UTF8});
    if(serializeLedgerBackup(parseLedgerBackup(String(read.data)))!==serializeLedgerBackup(point.backup)) throw new Error('恢复点校验失败，已阻止覆盖账本');
    const {valid}=await inspectRecoveryPoints();
    for(const old of valid.filter(p=>p.id!==point.id).slice(4))
      await Filesystem.deleteFile({path:path+'/'+old.id+'.json',directory:Directory.Data});
  }
  return point;
}

export async function restoreBackupSafely(backup:LedgerBackupV1) {
  const validated=parseLedgerBackup(serializeLedgerBackup(backup));
  return runLedgerOperation(async()=>{
    const before=await buildCurrentBackup();
    await saveRecoveryPoint(before);
    await ledgerRepository.restoreBackup(validated,before);
    // A missing optional preference in an old backup preserves the current choice.
    let warning='';
    try {
      if(validated.preferences?.manualDefaultAccountId!==undefined) localStorage.setItem(defaultKey,validated.preferences.manualDefaultAccountId);
      if(validated.preferences?.entryMode) useEntryPreference.getState().setMode(validated.preferences.entryMode);
    } catch { warning='账本已恢复，但默认账户偏好未能保存。请在设置中重新选择，不要重复恢复。'; }
    return warning;
  });
}

export function readLastBackupAt() { try{return localStorage.getItem(LAST_BACKUP_KEY);}catch{return null;} }
export function backupReminderDue(hasRecords:boolean) {
  if(!hasRecords) return false;
  try {
    const last=localStorage.getItem(LAST_BACKUP_KEY),dismiss=localStorage.getItem(DISMISS_BACKUP_KEY);
    return (!last || Date.now()-Date.parse(last)>=7*86400000) && (!dismiss || Date.now()-Date.parse(dismiss)>=7*86400000);
  } catch {return false;}
}
