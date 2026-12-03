import { PencilLine, ReceiptText } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { EntryComposer } from '../components/EntryComposer';
import { HeroCard } from '../components/HeroCard';
import { TransactionTable } from '../components/TransactionTable';
import { useLedgerStore } from '../stores/ledgerStore';
import { currentMonthString, getMonthRange } from '../utils/date';
import { formatMoney } from '../utils/money';
import { periodTransactions, summarize } from '../utils/stats';

export function Bills() {
  const { transactions, categories, accounts, addTransaction, updateTransaction, deleteTransaction } = useLedgerStore();
  const month = currentMonthString();
  const range = getMonthRange(month);
  const monthTransactions = periodTransactions(transactions, range.start, range.end);
  const summary = summarize(monthTransactions);

  return (
    <>
      <PageHeader title="流水账单" description="每一笔收支，都是生活的记录。" />
      <HeroCard className="bills-hero">
        <div className="ledger-overview-title">
          <span className="section-kicker"><ReceiptText size={14} /> {Number(month.slice(5))} 月概览</span>
          <strong>{monthTransactions.length} 笔记录</strong>
        </div>
        <div className="hero-summary-row"><div className="ledger-overview-item expense"><span>支出</span><strong>{formatMoney(summary.expense)}</strong></div>
        <div className="ledger-overview-item income"><span>收入</span><strong>{formatMoney(summary.income)}</strong></div>
        <div className="ledger-overview-item"><span>净结余</span><strong>{formatMoney(summary.balance)}</strong></div></div>
      </HeroCard>
      <div className="bills-grid">
        <section className="panel new-transaction-panel">
          <div className="new-transaction-heading">
            <span className="new-transaction-icon"><PencilLine size={18} /></span>
            <div><h2>新增一笔</h2><p>随手记一笔，养成良好记账习惯</p></div>
          </div>
          <EntryComposer accounts={accounts} categories={categories} onSubmit={addTransaction} />
        </section>
        <TransactionTable
          transactions={transactions}
          categories={categories}
          accounts={accounts}
          onUpdate={updateTransaction}
          onDelete={deleteTransaction}
          title="全部流水"
          description="按备注、分类、账户或时间定位一笔记录。"
        />
      </div>
    </>
  );
}
