import type {Account} from '../types';

type Fields = Pick<Account,'name'|'icon'|'balance'>;
export interface AccountEdit { id:string; before:Fields; changes:Partial<Fields> }
export class AccountConflict extends Error {
  constructor(public current:Account, public fields:(keyof Fields)[]) {super('账户资料已变化，本次没有保存。');}
}
export function makeAccountEdit(before:Account, next:Fields):AccountEdit {
  const changes:Partial<Fields>={};
  if(before.name!==next.name) changes.name=next.name;
  if(before.icon!==next.icon) changes.icon=next.icon;
  if(before.balance!==next.balance) changes.balance=next.balance;
  return {id:before.id,before:{name:before.name,icon:before.icon,balance:before.balance},changes};
}
// Called against the current record inside the repository write operation.
export function checkedAccountChanges(current:Account|undefined,edit:AccountEdit) {
  if(!current) throw Error('该账户已删除，不能保存。');
  const {before,changes}=edit;
  if(changes.balance!==undefined && !Number.isSafeInteger(changes.balance)) throw Error('余额超出有效范围');
  const fields=(['name','icon','balance'] as const).filter(k=>changes[k]!==undefined && current[k]!==before[k] && current[k]!==changes[k]);
  if(fields.length) throw new AccountConflict({...current},fields);
  return changes;
}
export function balanceText(cents:number) {
  const digits=String(Math.abs(cents)).padStart(3,'0');
  return (cents<0?'-':'')+digits.slice(0,-2)+'.'+digits.slice(-2);
}
