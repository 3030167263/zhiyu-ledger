import {updatedCategory,validateBudget} from '../utils/categoryEdit';
import {prepareImport} from '../utils/importPlan';
import {checkRestoreSource} from '../utils/backup';
import {checkedAccountChanges} from '../utils/accountEdit';
import {checkEdit} from '../utils/editConflict';
import {validateDraft,submissionId} from '../utils/draftCheck';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import { defaultAccounts, allDefaultCategories } from '../db/defaults';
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

const databaseName = 'xiaozhangben';
const sqlite = new SQLiteConnection(CapacitorSQLite);

interface LedgerSnapshot {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
}

let connection: SQLiteDBConnection | undefined;
let initialization: Promise<void> | undefined;
let writeQueue: Promise<void> = Promise.resolve();
let cachedSnapshot: LedgerSnapshot | undefined;
function copySnapshot(snapshot:LedgerSnapshot):LedgerSnapshot {
  return {transactions:snapshot.transactions.map(t=>({...t})),categories:snapshot.categories.map(c=>({...c,...(c.recognitionKeywords===undefined?{}:{recognitionKeywords:[...c.recognitionKeywords]})})),accounts:snapshot.accounts.map(a=>({...a})),budgets:snapshot.budgets.map(b=>({...b}))};
}

function createId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function defaultSnapshot(): LedgerSnapshot {
  return {
    transactions: [],
    categories: allDefaultCategories.map((category) => ({ ...category })),
    accounts: defaultAccounts.map((account) => ({ ...account })),
    budgets: [],
  };
}

function parseSnapshot(payload: string): LedgerSnapshot {
  const parsed = JSON.parse(payload) as Partial<LedgerSnapshot>;
  if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.categories) || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.budgets)) {
    throw new Error('本地账本数据格式异常，请通过备份恢复。');
  }
  return parsed as LedgerSnapshot;
}

async function getConnection() {
  if (connection) return connection;
  await sqlite.checkConnectionsConsistency();
  const existing = await sqlite.isConnection(databaseName, false);
  connection = existing.result
    ? await sqlite.retrieveConnection(databaseName, false)
    : await sqlite.createConnection(databaseName, false, 'no-encryption', 1, false);
  // A newly created connection has not been opened; inspect only reused ones.
  if(!existing.result)await connection.open();
  else{const opened=await connection.isDBOpen();if(!opened.result)await connection.open();}
  return connection;
}

async function initializeInternal() {
  const db = await getConnection();
  let result;
  try{result=await db.query('SELECT payload FROM ledger_state WHERE id = 1');}
  catch(cause){
    const message=cause instanceof Error?cause.message:typeof cause==='object'&&cause!==null&&'message' in cause?String(cause.message):String(cause);
    if(!/no such table:\s*ledger_state\b/i.test(message))throw cause;
    // Only a genuinely absent table needs initial creation. Never reset bad data.
    await db.execute(`CREATE TABLE IF NOT EXISTS ledger_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL
    );`);
    result={values:[]};
  }
  if (!result.values?.length) {
    const snapshot=defaultSnapshot();
    await db.run('INSERT INTO ledger_state (id, payload) VALUES (?, ?)', [1, JSON.stringify(snapshot)]);
    cachedSnapshot=snapshot;
  }else{
    const payload=result.values[0].payload;
    if(typeof payload!=='string')throw new Error('本地账本数据不可读取。');
    cachedSnapshot=parseSnapshot(payload);
  }
}

async function ensureInitialized() {
  if (!initialization) {
    initialization = initializeInternal().catch((error) => {
      initialization = undefined;
      throw error;
    });
  }
  await initialization;
}

async function readSnapshot() {
  await ensureInitialized();
  if(cachedSnapshot)return copySnapshot(cachedSnapshot);
  const db = await getConnection();
  const result = await db.query('SELECT payload FROM ledger_state WHERE id = 1');
  const payload = result.values?.[0]?.payload;
  if (typeof payload !== 'string') throw new Error('本地账本数据不可读取。');
  cachedSnapshot=parseSnapshot(payload);
  return copySnapshot(cachedSnapshot);
}

async function writeSnapshot(snapshot: LedgerSnapshot) {
  const db = await getConnection();
  await db.run('UPDATE ledger_state SET payload = ? WHERE id = 1', [JSON.stringify(snapshot)]);
  // Promote only a durably committed snapshot. Failed writes never alter this cache.
  cachedSnapshot=copySnapshot(snapshot);
}

function mutate<T>(action: (snapshot: LedgerSnapshot) => T | Promise<T>) {
  return serializeWrite(async () => {
    const snapshot = await readSnapshot();
    const result = await action(snapshot);
    await writeSnapshot(snapshot);
    return result;
  });
}

function serializeWrite<T>(action: () => Promise<T>): Promise<T> {
  const task = writeQueue.then(action);
  writeQueue = task.then(() => undefined, () => undefined);
  return task;
}

function ensureSelectable(snapshot:LedgerSnapshot,draft:TransactionDraft,prior?:Transaction) {
  for(const key of ['accountId','toAccountId'] as const) {
    const id=draft[key]; if(id && id!==prior?.[key] && snapshot.accounts.find(a=>a.id===id)?.archived)
      throw Error('所选账户已停用，请重新选择账户');
  }
}

function validateDetectedDraft(snapshot: LedgerSnapshot, draft: TransactionDraft) {
  if (!['expense','income'].includes(draft.type) || !Number.isSafeInteger(draft.amount) || draft.amount <= 0 || draft.toAccountId) throw new Error('识别账单的类型或金额无效，请人工核对');
  const account = snapshot.accounts.find(a => a.id === draft.accountId);
  if (!account || account.archived || !snapshot.categories.some(c => c.id === draft.categoryId && c.type === draft.type)) throw new Error('账户或分类已变化，请重新核对');
  const balance = account.balance + (draft.type === 'expense' ? -draft.amount : draft.amount);
  if (!Number.isSafeInteger(account.balance) || !Number.isSafeInteger(balance)) throw new Error('金额超出有效范围');
  if (!/^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(draft.date)) throw new Error('账单日期无效');
  const date = new Date(draft.date + 'T12:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== draft.date || Number(draft.date.slice(0,4)) < 1900) throw new Error('账单日期无效');
  if (draft.note !== undefined && (typeof draft.note !== 'string' || draft.note.length > 50)) throw new Error('备注最多50字');
}

function signedAccountDelta(transaction: Transaction, reverse = false) {
  const sign = reverse ? -1 : 1;
  if (transaction.type === 'expense') return [{ accountId: transaction.accountId, amount: -transaction.amount * sign }];
  if (transaction.type === 'income') return [{ accountId: transaction.accountId, amount: transaction.amount * sign }];
  const deltas = [{ accountId: transaction.accountId, amount: -transaction.amount * sign }];
  if (transaction.toAccountId) deltas.push({ accountId: transaction.toAccountId, amount: transaction.amount * sign });
  return deltas;
}

function applyAccountDeltas(snapshot: LedgerSnapshot, transaction: Transaction, reverse = false) {
  for (const delta of signedAccountDelta(transaction, reverse)) {
    const account = snapshot.accounts.find((item) => item.id === delta.accountId);
    if(!account || !Number.isSafeInteger(account.balance+delta.amount))throw Error('账户不存在或余额超出范围');
    account.balance += delta.amount;
  }
}

export const sqliteLedgerRepository: LedgerRepository = {
  initialize: ensureInitialized,
  async getSnapshot() {
    const snapshot = await readSnapshot();
    snapshot.transactions.sort((a,b) => b.date.localeCompare(a.date));
    snapshot.categories.sort((a,b) => a.sort-b.sort);
    snapshot.accounts.sort((a,b) => a.sort-b.sort);
    snapshot.budgets.sort((a,b) => b.month.localeCompare(a.month));
    return snapshot;
  },
  async restoreTransaction(transaction) {
    await mutate(snapshot => {
      if (snapshot.transactions.some(t => t.id === transaction.id)) throw new Error('这笔账单已经存在，请勿重复撤销');
      if (!snapshot.accounts.some(a => a.id === transaction.accountId) || (transaction.type === 'transfer' && !snapshot.accounts.some(a => a.id === transaction.toAccountId))) throw new Error('原账户已删除，无法撤销');
      if (transaction.type !== 'transfer' && !snapshot.categories.some(c => c.id === transaction.categoryId)) throw new Error('原分类已删除，无法撤销');
      snapshot.transactions.push({...transaction});
      applyAccountDeltas(snapshot,transaction);
    });
  },

  async getTransactions() {
    return (await readSnapshot()).transactions.slice().sort((left, right) => right.date.localeCompare(left.date));
  },

  async getTransactionById(id) { return (await readSnapshot()).transactions.find(t => t.id === id); },

  async getDetectedCommit(candidateId, orderHash) {
    return serializeWrite(async () => {
      await ensureInitialized(); const db = await getConnection();
      const table = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='zhiyu_detected_commits'");
      if (!table.values?.length) return undefined;
      const rows = await db.query('SELECT record_id,committed_at FROM zhiyu_detected_commits WHERE candidate_id = ? OR order_hash = ?', [candidateId,orderHash]);
      if ((rows.values?.length ?? 0)>1) throw new Error('识别来源标识发生冲突');
      const row = rows.values?.[0];
      return row ? {recordId:String(row.record_id),newlyCreated:false,committedAt:Number(row.committed_at)} : undefined;
    });
  },

  async commitDetectedTransaction(input) {
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(input.candidateId) || !['wechat','alipay'].includes(input.source)
      || (input.orderHash !== null && !/^[a-f0-9]{64}$/i.test(input.orderHash))) throw new Error('识别来源标识无效');
    return serializeWrite(async () => {
      await ensureInitialized(); const db = await getConnection();
      // Only an explicit candidate confirmation/qualified automatic submission
      // creates the auxiliary table. Startup/upgrade never rewrites ledger_state.
      await db.beginTransaction();
      try {
        await db.execute(`CREATE TABLE IF NOT EXISTS zhiyu_detected_commits (
          candidate_id TEXT PRIMARY KEY, order_hash TEXT UNIQUE, source TEXT NOT NULL,
          record_id TEXT NOT NULL, committed_at INTEGER NOT NULL
        );`, false);
        const existing = await db.query('SELECT candidate_id,order_hash,source,record_id,committed_at FROM zhiyu_detected_commits WHERE candidate_id = ? OR order_hash = ?', [input.candidateId,input.orderHash]);
        if (existing.values?.length) {
          if (existing.values.length !== 1 || existing.values[0].source !== input.source) throw new Error('识别来源发生冲突，请核对');
          const row = existing.values[0];
          if (row.candidate_id === input.candidateId && row.order_hash !== input.orderHash) throw new Error('订单标识发生变化，请核对');
          await db.commitTransaction();
          // Tombstones survive deletion/backup restore: never resurrect an old bill.
          return {recordId:String(row.record_id),newlyCreated:false,committedAt:Number(row.committed_at)};
        }
        // Read inside the same transaction, not from an optimistic UI cache.
        const persisted = await db.query('SELECT payload FROM ledger_state WHERE id = 1');
        const snapshot = parseSnapshot(persisted.values![0].payload);
        validateDetectedDraft(snapshot,input.draft);
        const now = Date.now(), transaction: Transaction = {...input.draft,id:createId('tx'),note:input.draft.note?.trim() || undefined,createdAt:now,updatedAt:now};
        snapshot.transactions.push(transaction); applyAccountDeltas(snapshot,transaction);
        await db.run('UPDATE ledger_state SET payload = ? WHERE id = 1', [JSON.stringify(snapshot)], false);
        await db.run('INSERT INTO zhiyu_detected_commits (candidate_id,order_hash,source,record_id,committed_at) VALUES (?,?,?,?,?)', [input.candidateId,input.orderHash,input.source,transaction.id,now], false);
        await db.commitTransaction();
        cachedSnapshot = copySnapshot(snapshot);
        return {recordId:transaction.id,newlyCreated:true,committedAt:now};
      } catch (error) {
        try { await db.rollbackTransaction(); } catch { /* Preserve original failure. Next retry is still idempotent. */ }
        // A transport failure during commit may leave the result uncertain;
        // invalidate cache, retain candidate, and let the UNIQUE marker decide retry.
        cachedSnapshot = undefined;
        throw error;
      }
    });
  },

  async importLines(lines) {
    return mutate(snapshot=>{
      const added=prepareImport(lines,snapshot);
      for(const a of added.accounts)snapshot.accounts.push(a);
      for(const c of added.categories)snapshot.categories.push(c);
      for(const t of added.transactions){snapshot.transactions.push(t);applyAccountDeltas(snapshot,t);}
      return added.transactions.length;
    });
  },
  async createTransaction({submissionKey,...draft}) {
    validateDraft(draft);
    const key=submissionId(submissionKey);
    await mutate((snapshot) => {
      if(key && snapshot.transactions.some(t=>t.id===key))return;
      ensureSelectable(snapshot,draft);
      if(draft.type!=='transfer'&&!snapshot.categories.some(c=>c.id===draft.categoryId&&c.type===draft.type))throw Error('分类不存在或收支不匹配');
      const now = Date.now();
      const transaction: Transaction = {
        ...draft,
        id: key ?? createId('tx'),
        note: draft.note?.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      snapshot.transactions.push(transaction);
      applyAccountDeltas(snapshot, transaction);
    });
  },

  async updateTransaction(id, draft, expected) {
    validateDraft(draft);
    await mutate((snapshot) => {
      const index = snapshot.transactions.findIndex((transaction) => transaction.id === id);
      const current = snapshot.transactions[index];
      checkEdit(current,expected);
      ensureSelectable(snapshot,draft,current);
      if(draft.type!=='transfer'&&!snapshot.categories.some(c=>c.id===draft.categoryId&&c.type===draft.type))throw Error('分类不存在或收支不匹配');
      const updated: Transaction = { ...current, ...draft, note: draft.note?.trim() || undefined, updatedAt: Math.max(Date.now(),current.updatedAt+1) };
      applyAccountDeltas(snapshot, current, true);
      snapshot.transactions[index] = updated;
      applyAccountDeltas(snapshot, updated);
    });
  },

  async deleteTransaction(id) {
    return mutate((snapshot) => {
      const index = snapshot.transactions.findIndex((transaction) => transaction.id === id);
      if (index < 0) return;
      const [current] = snapshot.transactions.splice(index, 1);
      applyAccountDeltas(snapshot, current, true);
      return current;
    });
  },

  async getCategories() {
    return (await readSnapshot()).categories.slice().sort((left, right) => left.sort - right.sort);
  },

  async createCategory(draft) {
    await mutate((snapshot) => {
      const count = snapshot.categories.filter((category) => category.type === draft.type).length;
      snapshot.categories.push({ id: createId('cat'), ...draft, sort: count * 10 + 10, isDefault: false });
    });
  },

  async updateCategory(category,before) {
    await mutate((snapshot) => {
      const index = snapshot.categories.findIndex((item) => item.id === category.id);
      const patch=updatedCategory(snapshot.categories[index],category,before);
      Object.assign(snapshot.categories[index],patch);
    });
  },

  async deleteCategory(id) {
    await mutate((snapshot) => {
      const category = snapshot.categories.find((item) => item.id === id);
      if (!category || category.isDefault) return;
      if (snapshot.transactions.some((transaction) => transaction.categoryId === id)) throw new Error('已有账单使用该分类，不能删除');
      const used=snapshot.budgets.find(b=>b.categoryId===id); if(used)throw Error(used.month+" 的预算仍在使用此分类，请先调整预算");
      snapshot.categories = snapshot.categories.filter((item) => item.id !== id);
    });
  },

  async getAccounts() {
    return (await readSnapshot()).accounts.slice().sort((left, right) => left.sort - right.sort);
  },

  async createAccount(draft) {
    await mutate((snapshot) => {
      snapshot.accounts.push({ id: createId('account'), ...draft, sort: snapshot.accounts.length * 10 + 10 });
    });
  },

  async updateAccount(edit) {
    await mutate((snapshot) => {
      const current=snapshot.accounts.find(a=>a.id===edit.id);
      const changes=checkedAccountChanges(current,edit);
      Object.assign(current!,changes);
    });
  },

  async setArchived(id,archived) {
    await mutate(snapshot=>{
      const account=snapshot.accounts.find(a=>a.id===id);
      if(!account) throw Error('该账户已删除');
      account.archived=archived;
    });
  },
  async deleteAccount(id) {
    await mutate((snapshot) => {
      const account=snapshot.accounts.find(a=>a.id===id);
      if(!account) throw Error('该账户已删除');
      if(account.balance!==0) throw Error('余额不为零，不能永久删除');
      if (snapshot.transactions.some((transaction) => transaction.accountId === id || transaction.toAccountId === id)) {
        throw new Error('已有账单使用该账户，不能删除');
      }
      snapshot.accounts = snapshot.accounts.filter((account) => account.id !== id);
    });
  },

  async getBudgets() {
    return (await readSnapshot()).budgets.slice().sort((left, right) => right.month.localeCompare(left.month));
  },

  async upsertBudget(draft) {
    await mutate((snapshot) => {
      validateBudget(draft,snapshot.categories.find(c=>c.id===draft.categoryId));
      const id = `budget-${draft.month}-${draft.categoryId ?? 'total'}`;
      const index = snapshot.budgets.findIndex((budget) => budget.id === id);
      const next: Budget = { id, ...draft };
      if (index >= 0) snapshot.budgets[index] = next;
      else snapshot.budgets.push(next);
    });
  },

  async deleteBudget(id) {
    await mutate((snapshot) => {
      snapshot.budgets = snapshot.budgets.filter((budget) => budget.id !== id);
    });
  },

  async restoreBackup(backup: LedgerBackupV1, expected: LedgerBackupV1) {
    await mutate((snapshot) => {
      checkRestoreSource(snapshot,expected);
      snapshot.transactions = backup.transactions.map((transaction) => ({ ...transaction }));
      snapshot.categories = backup.categories.map((category) => ({ ...category }));
      snapshot.accounts = backup.accounts.map((account) => ({ ...account }));
      snapshot.budgets = backup.budgets.map((budget) => ({ ...budget }));
    });
  },
};
