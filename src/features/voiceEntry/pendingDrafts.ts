import type { VoiceLedgerDraft } from '../../utils/voiceLedger';
import { formatMoney } from '../../utils/money';

export interface EditableDraft extends VoiceLedgerDraft { id:string; pending:boolean; amountText:string }
export interface PendingDraft {
  id:string; transcript:string; parsedText:string; items:EditableDraft[]; receipts:string[];
  editId:string; editText:string; updated:number;
}
export const draftChange='zhiyu:pending-changed';
export const resumeDraft='zhiyu:resume-draft';
const prefix='zhiyu.pending.v1.';
export function freshDraft(id:string,transcript=''):PendingDraft {
  return {id,transcript,parsedText:'',items:[],receipts:[],editId:'',editText:'',updated:Date.now()};
}
function decode(id:string,raw:string):PendingDraft {
  const d=JSON.parse(raw);
  const strings=(v:unknown)=>Array.isArray(v)&&v.every(s=>typeof s==='string');
  if(!d || d.id!==id || !['transcript','parsedText','editText','editId'].every(k=>typeof d[k]==='string') ||
    !Number.isFinite(d.updated)||!strings(d.receipts)||!Array.isArray(d.items)||!d.items.every((i:EditableDraft)=>i&&
    ['id','sourceText','categoryId','accountId','date','amountText'].every(k=>typeof i[k as keyof EditableDraft]==='string') &&
    ['expense','income'].includes(i.type)&&typeof i.pending==='boolean'&&Number.isSafeInteger(i.amount)&&strings(i.warnings)))throw Error('草稿格式异常');
  return d;
}
export function listDrafts():{rows:PendingDraft[]; unreadable:boolean}{
  const rows:PendingDraft[]=[];let unreadable=false;
  try {for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;
    try{rows.push(decode(k.slice(prefix.length),localStorage.getItem(k)!));}catch{unreadable=true;}
  }}catch{unreadable=true;}
  return {rows:rows.sort((a,b)=>b.updated-a.updated),unreadable};
}
export function forgetDraft(id:string){
  if(localStorage.getItem(prefix+id)===null)return;
  localStorage.removeItem(prefix+id);window.dispatchEvent(new Event(draftChange));
}
export function writeDraft(d:PendingDraft){
  const raw=localStorage.getItem(prefix+d.id);
  if(raw!==null)decode(d.id,raw); // Never replace an unreadable entry.
  if(!d.items.length&&(!d.transcript.trim()||d.receipts.length)){forgetDraft(d.id);return;}
  if(raw!==null&&JSON.stringify({...d,updated:0})===JSON.stringify({...JSON.parse(raw),updated:0}))return;
  localStorage.setItem(prefix+d.id,JSON.stringify({...d,updated:Date.now()}));
  window.dispatchEvent(new Event(draftChange));
}
// A financial commit can survive a process exit before the editor records its receipt.
export function reconcileDrafts(booked:Set<string>){
  for(const d of listDrafts().rows){
    const done=d.items.filter(i=>booked.has('tx-voice-'+i.id));
    if(!done.length)continue;
    const items=d.items.filter(i=>!booked.has('tx-voice-'+i.id));
    if(!items.length)forgetDraft(d.id);
    else writeDraft({...d,items,receipts:[...d.receipts,...done.map(i=>i.sourceText+' · '+formatMoney(i.amount))],
      ...(done.some(i=>i.id===d.editId)?{editId:'',editText:''}:{})});
  }
}
