export type TransactionType = 'expense' | 'income' | 'transfer';
export type CategoryType = 'expense' | 'income';
export type StatsMode = 'day' | 'week' | 'month' | 'year';

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  date: string;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  type: CategoryType;
  sort: number;
  isDefault: boolean;
  recognitionKeywords?: string[];
}

export interface Account {
  archived?: boolean;
  id: string;
  name: string;
  icon: string;
  balance: number;
  sort: number;
}

export interface Budget {
  id: string;
  month: string;
  categoryId: string | null;
  amount: number;
}

export interface TransactionDraft {
  submissionKey?: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  toAccountId?: string;
  date: string;
  note?: string;
}

export interface CategoryDraft {
  name: string;
  icon: string;
  type: CategoryType;
  recognitionKeywords?: string[];
}

export interface AccountDraft {
  name: string;
  icon: string;
  balance: number;
}

export interface BudgetDraft {
  month: string;
  categoryId: string | null;
  amount: number;
}

export type ExportGranularity = 'day' | 'week' | 'month' | 'year';

export interface ParsedImportTransaction {
  parseError?:string;
  type: TransactionType;
  amount: number;
  categoryName: string;
  categoryIcon: string;
  accountName: string;
  toAccountName?: string;
  date: string;
  note?: string;
  sourceLine: number;
}

export interface ImportPreviewItem {
  record: ParsedImportTransaction;
  duplicate: boolean;
  reason?: string;
}
