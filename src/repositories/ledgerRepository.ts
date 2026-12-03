import type {ImportLine} from '../utils/importPlan';
import type {AccountEdit} from '../utils/accountEdit';
import type {
  Account,
  AccountDraft,
  Budget,
  BudgetDraft,
  Category,
  CategoryDraft,
  Transaction,
  TransactionDraft,
} from '../types';
import type { LedgerBackupV1 } from '../utils/backup';

export interface DetectedCommitInput {
  candidateId: string;
  orderHash: string | null;
  source: 'wechat' | 'alipay';
  draft: TransactionDraft;
}
export interface DetectedCommitResult { recordId: string; newlyCreated: boolean; committedAt: number }

export interface LedgerRepository {
  initialize(): Promise<void>;
  getSnapshot(): Promise<{transactions: Transaction[]; categories: Category[]; accounts: Account[]; budgets: Budget[]}>;
  restoreTransaction(transaction: Transaction): Promise<void>;
  getTransactions(): Promise<Transaction[]>;
  getTransactionById?(id: string): Promise<Transaction | undefined>;
  commitDetectedTransaction?(input: DetectedCommitInput): Promise<DetectedCommitResult>;
  getDetectedCommit?(candidateId: string, orderHash: string | null): Promise<DetectedCommitResult | undefined>;
  importLines(lines:ImportLine[]): Promise<number>;
  createTransaction(draft: TransactionDraft): Promise<void>;
  updateTransaction(id: string, draft: TransactionDraft, expected: number): Promise<void>;
  deleteTransaction(id: string): Promise<Transaction | undefined>;
  getCategories(): Promise<Category[]>;
  createCategory(draft: CategoryDraft): Promise<void>;
  updateCategory(category: Category,before:Category): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  getAccounts(): Promise<Account[]>;
  createAccount(draft: AccountDraft): Promise<void>;
  updateAccount(edit: AccountEdit): Promise<void>;
  setArchived(id:string, archived:boolean): Promise<void>;
  deleteAccount(id: string): Promise<void>;
  getBudgets(): Promise<Budget[]>;
  upsertBudget(draft: BudgetDraft): Promise<void>;
  deleteBudget(id: string): Promise<void>;
  restoreBackup(backup: LedgerBackupV1, expected: LedgerBackupV1): Promise<void>;
}
