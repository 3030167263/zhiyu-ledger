import type {NativeCandidate} from './port';
import {legacyPort} from './port';
import {ledgerRepository} from '../../repositories/ledgerRepositorySelector';
import {runLedgerOperation} from '../../utils/ledgerOperations';
import {useLedgerStore} from '../../stores/ledgerStore';
import type {TransactionDraft} from '../../types';
import {toDateString} from '../../utils/date';
export function candidateDraft(candidate: NativeCandidate): TransactionDraft {
  return {type:candidate.transactionKind === 'income' ? 'income' : 'expense',amount:candidate.amountMinor ?? 0,
    categoryId:candidate.suggestedCategoryId ?? '',accountId:candidate.linkedAccountId ?? '',
    date:Number.isFinite(candidate.occurredAt) ? toDateString(new Date(candidate.occurredAt)) : '',
    note:[...(candidate.merchant ?? '')].slice(0,50).join('')};
}
export function submitReviewed(candidate:NativeCandidate,draft:TransactionDraft,confirmation:{currencyConfirmed:boolean;duplicateReviewed:boolean}){
 return runLedgerOperation(async()=>{
      if(!ledgerRepository.commitDetectedTransaction)throw Error('本平台不支持处理旧版草稿');
      if(candidate.currency!=='CNY'&&candidate.currency!==null)throw new Error('当前只支持人民币交易，不能把其他币种直接入账');
      if(candidate.currency!=='CNY'&&!confirmation?.currencyConfirmed)throw new Error('OCR未确认币种，请先核对实际交易为人民币');
      if(candidate.evidenceTypes?.includes('local_ocr')&&!confirmation?.duplicateReviewed)throw new Error('请先核对这笔交易尚未记入账本，历史账单可能重复');
      if(!['expense','income'].includes(candidate.transactionKind))throw new Error('退款、转账、红包、充值或还款请在普通记账中人工处理');
      if(!['pending_confirmation','auto_pending_sync'].includes(candidate.status))throw new Error('这笔记录正在处理，请稍后刷新；不要重复录入');
      const {leaseId}=await legacyPort.claimCandidate({candidateId:candidate.id});
      const receipt=await ledgerRepository.commitDetectedTransaction({candidateId:candidate.id,orderHash:candidate.orderHash,source:candidate.sourceApp,draft});
      let acknowledgementPending=false,refreshFailed=false;
      try{await legacyPort.markCommitted({candidateId:candidate.id,leaseId,ledgerTransactionId:receipt.recordId});}catch{acknowledgementPending=true;}
      try{await useLedgerStore.getState().loadAll();refreshFailed=!!useLedgerStore.getState().error;}catch{refreshFailed=true;}
      return {...receipt,acknowledgementPending,refreshFailed};
 });
}
