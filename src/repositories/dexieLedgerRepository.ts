import {updatedCategory,validateBudget} from '../utils/categoryEdit';
import {prepareImport} from '../utils/importPlan';
import {checkRestoreSource} from '../utils/backup';
import {checkedAccountChanges} from '../utils/accountEdit';
import {checkEdit} from '../utils/editConflict';
import {validateDraft,submissionId} from '../utils/draftCheck';
import { db, initializeDatabase } from '../db/database';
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
import type { LedgerRepository } from './ledgerRepository';

function createId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function signedAccountDelta(transaction: Transaction, reverse = false) {
  const sign = reverse ? -1 : 1;
  if (transaction.type === 'expense') {
    return [{ accountId: transaction.accountId, amount: -transaction.amount * sign }];
  }
  if (transaction.type === 'income') {
    return [{ accountId: transaction.accountId, amount: transaction.amount * sign }];
  }
  const deltas = [{ accountId: transaction.accountId, amount: -transaction.amount * sign }];
  if (transaction.toAccountId) {
    deltas.push({ accountId: transaction.toAccountId, amount: transaction.amount * sign });
  }
  return deltas;
}

async function applyAccountDeltas(transaction: Transaction, reverse = false) {
  const deltas = signedAccountDelta(transaction, reverse);
  for (const delta of deltas) {
    const account = await db.accounts.get(delta.accountId);
    if (!account || !Number.isSafeInteger(account.balance+delta.amount))throw Error('账户不存在或余额超出范围');
    {
      await db.accounts.update(account.id, { balance: account.balance + delta.amount });
    }
  }
}

async function ensureSelectable(draft: TransactionDraft, prior?:Transaction) {
  for(const key of ['accountId','toAccountId'] as const) {
    const id=draft[key]; if(id && id!==prior?.[key] && (await db.accounts.get(id))?.archived)
      throw Error('所选账户已停用，请重新选择账户');
  }
}

export const dexieLedgerRepository: LedgerRepository = {
  async getSnapshot() {
    return db.transaction('r', db.transactions, db.categories, db.accounts, db.budgets, async () => {
      const [transactions,categories,accounts,budgets] = await Promise.all([
        db.transactions.orderBy('date').reverse().toArray(),db.categories.orderBy('sort').toArray(),db.accounts.orderBy('sort').toArray(),db.budgets.orderBy('month').reverse().toArray(),
      ]);
      return {transactions,categories,accounts,budgets};
    });
  },
  async restoreTransaction(transaction) {
    await db.transaction('rw', db.transactions,db.accounts,db.categories, async () => {
      if (await db.transactions.get(transaction.id)) throw new Error('这笔账单已经存在，请勿重复撤销');
      if (!await db.accounts.get(transaction.accountId) || (transaction.type === 'transfer' && !await db.accounts.get(transaction.toAccountId!))) throw new Error('原账户已删除，无法撤销');
      if (transaction.type !== 'transfer' && !await db.categories.get(transaction.categoryId)) throw new Error('原分类已删除，无法撤销');
      await db.transactions.add({...transaction});
      await applyAccountDeltas(transaction);
    });
  },
  async initialize() {
    await initializeDatabase();
  },

  async getTransactions() {
    return db.transactions.orderBy('date').reverse().toArray();
  },

  async importLines(lines) {
    return db.transaction('rw',db.accounts,db.categories,db.transactions,async()=>{
      const [accounts,categories,transactions]=await Promise.all([db.accounts.toArray(),db.categories.toArray(),db.transactions.toArray()]);
      const added=prepareImport(lines,{accounts,categories,transactions});
      await db.accounts.bulkAdd(added.accounts);await db.categories.bulkAdd(added.categories);
      for(const t of added.transactions){await db.transactions.add(t);await applyAccountDeltas(t);}
      return added.transactions.length;
    });
  },
  async createTransaction({submissionKey,...draft}) {
    validateDraft(draft);
    const key=submissionId(submissionKey);
    const now = Date.now();
    const transaction: Transaction = {
      ...draft,
      id: key ?? createId('tx'),
      note: draft.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
    };
    await db.transaction('rw', db.transactions, db.accounts,db.categories, async () => {
      if(key && await db.transactions.get(key))return;
      if(draft.type!=='transfer'&&(await db.categories.get(draft.categoryId))?.type!==draft.type)throw Error('分类不存在或收支不匹配');
      await ensureSelectable(draft);
      await db.transactions.add(transaction);
      await applyAccountDeltas(transaction);
    });
  },

  async updateTransaction(id, draft, expected) {
    validateDraft(draft);
    await db.transaction('rw', db.transactions, db.accounts,db.categories, async () => {
      const current = await db.transactions.get(id);
      checkEdit(current,expected);
      const updated:Transaction = {...current,...draft,note:draft.note?.trim() || undefined,
        updatedAt:Math.max(Date.now(),current.updatedAt+1)};
      if(draft.type!=='transfer'&&(await db.categories.get(draft.categoryId))?.type!==draft.type)throw Error('分类不存在或收支不匹配');
      await ensureSelectable(draft,current);
      await applyAccountDeltas(current, true);
      await db.transactions.put(updated);
      await applyAccountDeltas(updated);
    });
  },

  async deleteTransaction(id) {
    return db.transaction('rw', db.transactions, db.accounts, async () => {
      const current = await db.transactions.get(id);
      if (!current) return;
      await applyAccountDeltas(current, true);
      await db.transactions.delete(id);
      return current;
    });
  },

  async getCategories() {
    return db.categories.orderBy('sort').toArray();
  },

  async createCategory(draft) {
    const sameType = await db.categories.where('type').equals(draft.type).toArray();
    await db.categories.add({
      id: createId('cat'),
      ...draft,
      sort: sameType.length * 10 + 10,
      isDefault: false,
    });
  },

  async updateCategory(category,before) {
    await db.transaction('rw',db.categories,async()=>{
      const patch=updatedCategory(await db.categories.get(category.id),category,before);
      if(Object.keys(patch).length)await db.categories.update(category.id,patch);
    });
  },

  async deleteCategory(id) {
    await db.transaction('rw',db.categories,db.transactions,db.budgets,async()=>{
    const category = await db.categories.get(id);
    if (!category || category.isDefault) return;
    const references = await db.transactions.where('categoryId').equals(id).count();
    if (references > 0) {
      throw new Error('已有账单使用该分类，不能删除');
    }
    const used=await db.budgets.where("categoryId").equals(id).first(); if(used)throw Error(used.month+" 的预算仍在使用此分类，请先调整预算");
    await db.categories.delete(id);
    });
  },

  async getAccounts() {
    return db.accounts.orderBy('sort').toArray();
  },

  async createAccount(draft) {
    const accounts = await db.accounts.toArray();
    await db.accounts.add({
      id: createId('account'),
      ...draft,
      sort: accounts.length * 10 + 10,
    });
  },

  async updateAccount(edit) {
    await db.transaction('rw',db.accounts,async()=>{
      const current=await db.accounts.get(edit.id);
      const changes=checkedAccountChanges(current,edit);
      if(Object.keys(changes).length) await db.accounts.update(edit.id,changes);
    });
  },

  async setArchived(id,archived) {
    if(!await db.accounts.update(id,{archived})) throw Error('该账户已删除');
  },
  async deleteAccount(id) {
    await db.transaction('rw',db.accounts,db.transactions,async()=>{
    const account=await db.accounts.get(id);
    if(!account) throw Error('该账户已删除');
    if(account.balance!==0) throw Error('余额不为零，不能永久删除');
    const references = await db.transactions
      .where('accountId')
      .equals(id)
      .or('toAccountId')
      .equals(id)
      .count();
    if (references > 0) {
      throw new Error('已有账单使用该账户，不能删除');
    }
    await db.accounts.delete(id);
    });
  },

  async getBudgets() {
    return db.budgets.orderBy('month').reverse().toArray();
  },

  async upsertBudget(draft) {
    const id = `budget-${draft.month}-${draft.categoryId ?? 'total'}`;
    await db.transaction('rw',db.budgets,db.categories,async()=>{
      validateBudget(draft,draft.categoryId?await db.categories.get(draft.categoryId):undefined);
      await db.budgets.put({id,...draft});
    });
  },

  async deleteBudget(id) {
    await db.budgets.delete(id);
  },

  async restoreBackup(backup: LedgerBackupV1, expected: LedgerBackupV1) {
    await db.transaction('rw', db.transactions, db.categories, db.accounts, db.budgets, async () => {
      checkRestoreSource(await dexieLedgerRepository.getSnapshot(),expected);
      await db.transactions.clear();
      await db.categories.clear();
      await db.accounts.clear();
      await db.budgets.clear();
      await db.transactions.bulkPut(backup.transactions);
      await db.categories.bulkPut(backup.categories);
      await db.accounts.bulkPut(backup.accounts);
      await db.budgets.bulkPut(backup.budgets);
    });
  },
};
