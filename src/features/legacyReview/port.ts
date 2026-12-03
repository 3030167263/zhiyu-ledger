import { Capacitor, registerPlugin } from '@capacitor/core';

export type PaymentSource = 'wechat' | 'alipay';
export interface NativeCandidate {
  id: string;
  schemaVersion: 1;
  sourceApp: PaymentSource;
  sourcePackage: string;
  evidenceTypes: ('accessibility_text' | 'local_ocr')[];
  amountMinor: number | null;
  currency: 'CNY' | null;
  merchant: string | null;
  occurredAt: number;
  occurredAtSource: 'payment_text' | 'observed';
  observedAt: number;
  transactionKind: 'expense' | 'income' | 'refund' | 'transfer' | 'red_packet' | 'topup' | 'repayment';
  linkedAccountId: string | null;
  suggestedCategoryId: string | null;
  categoryCandidates: string[];
  riskFlags: string[];
  orderHash: string | null;
  eventHash: string;
  ruleVersion: number;
  status: 'pending_confirmation' | 'auto_pending_sync' | 'processing' | 'committed' | 'ignored';
  createdAt: number;
}
export interface LegacyPort {
 listCandidates(input:{limit:number;cursor?:string}):Promise<{items:NativeCandidate[];nextCursor:string|null}>;
 claimCandidate(input:{candidateId:string}):Promise<{leaseId:string}>;
 rejectCandidate(input:{candidateId:string}):Promise<void>;
 markCommitted(input:{candidateId:string;leaseId:string;ledgerTransactionId:string}):Promise<void>;
}
export const androidHistory=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
export const legacyPort=registerPlugin<LegacyPort>('ZhiyuLegacyReview');
