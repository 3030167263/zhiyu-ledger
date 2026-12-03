import {AccountConflict} from '../utils/accountEdit';
import type {AccountEdit} from '../utils/accountEdit';
import {EditConflict} from '../utils/editConflict';
import { create } from 'zustand';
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
import { ledgerRepository } from '../repositories/ledgerRepositorySelector';
import {runLedgerOperation} from '../utils/ledgerOperations';

export interface LedgerFeedback {
  id: string;
  title: string;
  detail: string;
}

interface LedgerState {
  undoTickets: {id: string; transaction: Transaction; expiresAt: number}[];
  undoDelete: (ticketId: string) => Promise<boolean>;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  loading: boolean;
  error?: string;
  feedback?: LedgerFeedback;
  loadAll: () => Promise<void>;
  addTransaction: (draft: TransactionDraft) => Promise<boolean>;
  updateTransaction: (id: string, draft: TransactionDraft, expected: number) => Promise<boolean>;
  deleteTransaction: (id: string) => Promise<void>;
  addCategory: (draft: CategoryDraft) => Promise<boolean>;
  updateCategory: (category: Category,before:Category) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;
  addAccount: (draft: AccountDraft) => Promise<boolean>;
  updateAccount: (edit: AccountEdit) => Promise<boolean>;
  setArchived: (id:string, archived:boolean) => Promise<boolean>;
  deleteAccount: (id: string) => Promise<boolean>;
  upsertBudget: (draft: BudgetDraft) => Promise<boolean>;
  deleteBudget: (id: string) => Promise<boolean>;
  clearError: () => void;
  clearFeedback: () => void;
}

async function readSnapshot() {
  return ledgerRepository.getSnapshot();
}

function readableError(error: unknown, fallback = '操作失败') {
  const message = error instanceof Error ? error.message : fallback;
  if (/UnknownError|Internal error/i.test(message)) {
    return '本地账本暂时被另一个已打开的小账本占用。请关闭其他版本后重新打开；已有数据不会被删除。';
  }
  return message;
}

async function withRefresh(
  set: (partial: Partial<LedgerState>) => void,
  action: () => Promise<void>,
  feedback?: Pick<LedgerFeedback, 'title' | 'detail'>,
) {
  return runLedgerOperation(async()=>{
  const started=typeof performance!=='undefined'?performance.now():0;
  try {
    await action();
  } catch (error) {
    if(error instanceof EditConflict || error instanceof AccountConflict) throw error;
    set({ error: readableError(error) });
    return false;
  }
  // The commit is already durable. A refresh failure must never invite duplicate entry.
  try {
    set({...(await readSnapshot()),error:undefined,feedback:feedback ? {id:crypto.randomUUID(),...feedback} : undefined});
  } catch (error) {
    set({error:`已经保存，页面刷新失败，请重新读取账本，不要重复提交：${readableError(error)}`,feedback:feedback ? {id:crypto.randomUUID(),...feedback} : undefined});
  }
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{try{performance.measure('ledger-operation-painted',{start:started,end:performance.now()});}catch{/* optional diagnostics never affect durable writes */}});
  return true;
  });
}

const undoLocks = new Set<string>();
export const useLedgerStore = create<LedgerState>((set, get) => ({
  undoTickets: [],
  async undoDelete(ticketId) {
    const ticket = get().undoTickets.find(t=>t.id===ticketId);
    if (!ticket || ticket.expiresAt <= Date.now() || undoLocks.has(ticketId)) return false;
    undoLocks.add(ticketId);
    try {
      const result = await withRefresh(set,()=>ledgerRepository.restoreTransaction(ticket.transaction),{title:'已撤销删除',detail:'原账单与账户余额已恢复。'});
      if(result) set({undoTickets:get().undoTickets.filter(t=>t.id!==ticketId)});
      return result;
    } finally { undoLocks.delete(ticketId); }
  },
  transactions: [],
  categories: [],
  accounts: [],
  budgets: [],
  loading: true,
  error: undefined,
  feedback: undefined,

  async loadAll() {
    // Only the first load uses a full-page skeleton. Refreshing must not unmount
    // an import preview or discard unsaved inputs and operation feedback.
    set({ error: undefined });
    try {
      const initializeStarted=typeof performance!=='undefined'?performance.now():0;
      await ledgerRepository.initialize();
      try{performance.measure('ledger-initialize',{start:initializeStarted,end:performance.now()});}catch{/* diagnostics */}
      const snapshotStarted=typeof performance!=='undefined'?performance.now():0;
      set({ ...(await readSnapshot()), loading: false, error: undefined });
      try{performance.measure('ledger-snapshot',{start:snapshotStarted,end:performance.now()});}catch{/* diagnostics */}
    } catch (error) {
      try {
        await ledgerRepository.initialize();
        set({ ...(await readSnapshot()), loading: false, error: undefined });
        return;
      } catch (retryError) {
        set({ loading: false, error: readableError(retryError, readableError(error, '读取本地数据失败')) });
      }
    }
  },

  addTransaction: (draft) => withRefresh(set, () => ledgerRepository.createTransaction(draft), { title: '已记入账本', detail: '账户余额和本期汇总已更新。' }),
  updateTransaction: (id, draft, expected) => withRefresh(set, () => ledgerRepository.updateTransaction(id, draft, expected), { title: '账单已更新', detail: '对应账户余额已重新计算。' }),
  deleteTransaction: async (id) => {
    await withRefresh(set,async()=>{
      const original = await ledgerRepository.deleteTransaction(id);
      if (!original) return;
      const ticket={id:crypto.randomUUID(),transaction:original,expiresAt:Date.now()+10000};
      set({undoTickets:[...get().undoTickets.filter(t=>t.expiresAt>Date.now()),ticket]});
      window.setTimeout(()=>set({undoTickets:get().undoTickets.filter(t=>t.id!==ticket.id)}),10000);
    },{title:'账单已删除',detail:'十秒内可撤销，余额已同步调整。'});
  },
  addCategory: (draft) => withRefresh(set, () => ledgerRepository.createCategory(draft), { title: '分类已添加', detail: '现在可以在记账时使用它。' }),
  updateCategory: (category,before) => withRefresh(set, () => ledgerRepository.updateCategory(category,before), { title: '分类已更新', detail: '名称、图标和识别关键词已生效。' }),
  deleteCategory: (id) => withRefresh(set, () => ledgerRepository.deleteCategory(id), { title: '分类已删除', detail: '未影响已有账单。' }),
  addAccount: (draft) => withRefresh(set, () => ledgerRepository.createAccount(draft), { title: '账户已添加', detail: '可以开始用它记账。' }),
  updateAccount: (edit) => withRefresh(set, () => ledgerRepository.updateAccount(edit), { title: '账户已更新', detail: '已保存本次修改。' }),
  setArchived: (id,archived) => withRefresh(set,()=>ledgerRepository.setArchived(id,archived),{title:archived?"账户已停用":"账户已启用",detail:"余额和历史账单不变。"}),
  deleteAccount: (id) => withRefresh(set, () => ledgerRepository.deleteAccount(id), { title: '账户已删除', detail: '未影响已有账单。' }),
  upsertBudget: (draft) => withRefresh(set, () => ledgerRepository.upsertBudget(draft), { title: '预算已保存', detail: '本月进度会立即更新。' }),
  deleteBudget: (id) => withRefresh(set, () => ledgerRepository.deleteBudget(id), { title: '预算已删除', detail: '可以随时重新设置。' }),
  clearError: () => set({ error: undefined }),
  clearFeedback: () => set({ feedback: undefined }),
}));
