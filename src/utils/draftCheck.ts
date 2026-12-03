import type { TransactionDraft } from '../types';
import {isValidLedgerDate} from './backup';
export function validateDraft(d:TransactionDraft) {
  if(!isValidLedgerDate(d.date)) throw Error('请选择有效的账单日期');
  if(!Number.isSafeInteger(d.amount)||d.amount<=0) throw Error('金额必须是大于零的整数分');
  if(!['expense','income','transfer'].includes(d.type) || (d.type==='transfer'?d.categoryId!=='transfer':d.toAccountId!==undefined))throw Error('账单类型与账户不一致');
  if(!d.accountId || !d.categoryId || (d.type==='transfer'&&(!d.toAccountId||d.accountId===d.toAccountId))) throw Error('请检查分类和收付账户');
}
export function submissionId(key?:string) {
  if(!key)return undefined;
  if(!/^(?:voice-[a-f0-9-]{36}|import-[a-f0-9]{64}-\d+)$/.test(key)) throw Error('提交标识无效');
  return 'tx-'+key;
}
