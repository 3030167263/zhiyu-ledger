import type {Account,Category,ParsedImportTransaction as Row,Transaction,TransactionDraft} from '../types';
import {isValidLedgerDate} from './backup';
import {submissionId,validateDraft} from './draftCheck';

export type Field='accountId'|'toAccountId'|'categoryId';
type Choices=Partial<Record<Field,string>>;
export type ImportChoices=Record<number,Choices>;
type Snapshot={transactions:Transaction[];categories:Category[];accounts:Account[]};
export interface ImportLine {record:Row; ids:Choices; submissionKey:string; allowDuplicate:boolean}
const fields:Field[]=['accountId','toAccountId','categoryId'];
const labels={accountId:'账户',toAccountId:'转入账户',categoryId:'分类'};
function indexByName<T extends {id:string}>(rows:T[],key:(row:T)=>string) {
  const map=new Map<string,T[]>();for(const row of rows){const k=key(row);const list=map.get(k);if(list)list.push(row);else map.set(k,[row]);}return map;
}
const identity=(d:TransactionDraft)=>JSON.stringify([d.date,d.type,d.categoryId,d.accountId,d.toAccountId??null,d.amount,d.note?.trim()||'']);
function resolver(categories:Category[],accounts:Account[]) {
  const ac=indexByName(accounts,a=>a.name),ca=indexByName(categories,c=>c.type+':'+c.name);
  return (r:Row,choice:Choices={})=>{
    const matches:Record<Field,Array<Account|Category>>={accountId:ac.get(r.accountName)||[],toAccountId:r.type==='transfer'?ac.get(r.toAccountName||'')||[]:[],categoryId:r.type==='transfer'?[]:ca.get(r.type+':'+r.categoryName)||[]};
    const ids:Choices={};let reason='';
    for(const f of fields){
      const rows=matches[f],selected=choice[f]?rows.find(x=>x.id===choice[f]):rows.length===1?rows[0]:undefined;
      if(selected){ids[f]=selected.id;if('archived' in selected && selected.archived)reason=labels[f]+'已停用';}
      else if(choice[f]||rows.length>1)reason='请选择'+labels[f]+'（同名或已变化）';
    }
    return {ids,matches,reason};
  };
}
function asDraft(r:Row,ids:Choices):TransactionDraft {
  return {type:r.type,date:r.date,amount:r.amount,accountId:ids.accountId??'',categoryId:r.type==='transfer'?'transfer':ids.categoryId??'',
    ...(r.type==='transfer'?{toAccountId:ids.toAccountId}:{}),note:r.note?.trim()||undefined};
}
export function buildImportPreview(records:Row[],transactions:Transaction[],categories:Category[],accounts:Account[],choices:ImportChoices={}) {
  const resolve=resolver(categories,accounts),seen=new Set(transactions.map(identity));
  return records.map(record=>{
    const match=resolve(record,choices[record.sourceLine]);
    const draft=asDraft(record,match.ids);
    // New names have no database ID yet. Keep their preview identities separate.
    const key=identity({...draft,accountId:draft.accountId||'new:'+record.accountName,categoryId:draft.categoryId||'new:'+record.categoryName,
      toAccountId:draft.type==='transfer'?(draft.toAccountId||'new:'+record.toAccountName):undefined});
    const sameAccount=draft.accountId && draft.accountId===draft.toAccountId ||
      !draft.accountId && !draft.toAccountId && record.accountName===record.toAccountName;
    const reason=record.parseError || (!isValidLedgerDate(record.date)?'日期无效':
      !Number.isSafeInteger(record.amount)||record.amount===0?'金额必须大于零且最多两位小数':
      record.amount<0?'负数金额需确认':!record.accountName.trim()?'缺少账户':match.reason ||
      (record.type==='transfer'&&(!record.toAccountName?.trim()||sameAccount)?'请检查两个转账账户':''));
    const duplicate=!reason&&seen.has(key);
    if(!reason)seen.add(key);
    return {record,...match,reason,duplicate};
  });
}
export function prepareImport(lines:ImportLine[],snapshot:Snapshot) {
  const resolve=resolver(snapshot.categories,snapshot.accounts),existing=new Set(snapshot.transactions.map(identity)),keys=new Set(snapshot.transactions.map(t=>t.id));
  const accounts:Account[]=[],categories:Category[]=[],transactions:Transaction[]=[];
  const newAccounts=new Map<string,string>(),newCategories=new Map<string,string>();
  function account(name:string) {
    if(!name.trim())throw Error('导入行缺少账户');
    let id=newAccounts.get(name);if(!id){id='account-'+crypto.randomUUID();accounts.push({id,name,icon:'card',balance:0,sort:(snapshot.accounts.length+accounts.length)*10});newAccounts.set(name,id);}return id;
  }
  for(const {record:r,ids,submissionKey,allowDuplicate} of lines){
    if(r.parseError)throw Error(r.parseError);
    const id=submissionId(submissionKey);if(!id)throw Error('缺少导入标记');if(keys.has(id))continue;
    const match=resolve(r,ids);
    if(match.reason||fields.some(f=>ids[f]!==match.ids[f]))throw Error('账户或分类已变化，请刷新预览后重新核对。');
    let categoryId=ids.categoryId;
    if(r.type!=='transfer'&&!categoryId){const k=r.type+':'+r.categoryName;categoryId=newCategories.get(k);
      if(!categoryId){categoryId='cat-'+crypto.randomUUID();categories.push({id:categoryId,type:r.type,name:r.categoryName,icon:r.categoryIcon||'other',isDefault:false,sort:(snapshot.categories.length+categories.length)*10});newCategories.set(k,categoryId);}}
    const draft=asDraft(r,{categoryId,accountId:ids.accountId||account(r.accountName),toAccountId:r.type==='transfer'?ids.toAccountId||account(r.toAccountName||''):undefined});
    validateDraft(draft);const fingerprint=identity(draft);if(!allowDuplicate&&existing.has(fingerprint))continue;
    const now=Date.now();transactions.push({...draft,id,createdAt:now,updatedAt:now});existing.add(fingerprint);keys.add(id);
  }
  return {accounts,categories,transactions};
}
