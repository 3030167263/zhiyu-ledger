import { useMemo, useState } from 'react';
import { CalendarDays, ChevronRight, Clock3, Settings2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PendingEntries } from '../features/voiceEntry/PendingEntries';
import { AccountBadge } from '../components/AccountBadge';
import { PageHeader } from '../components/PageHeader';
import { SummaryCards } from '../components/SummaryCards';
import { TransactionTable } from '../components/TransactionTable';
import { EntryComposer } from '../components/EntryComposer';
import { HeroCard } from '../components/HeroCard';
import { useLedgerStore } from '../stores/ledgerStore';
import { currentMonthString, getMonthRange, todayString } from '../utils/date';
import { formatMoney } from '../utils/money';
import { budgetUsage, categoryExpenseData, periodTransactions, summarizeRange } from '../utils/stats';

export function Dashboard() {
  const navigate = useNavigate();
  const {transactions, categories, accounts, budgets, addTransaction, updateTransaction, deleteTransaction} = useLedgerStore();
  const month = currentMonthString();
  const range = getMonthRange(month);
  const summary = useMemo(() => summarizeRange(transactions, range.start, range.end), [transactions, range.start, range.end]);
  const monthBudgets = budgets.filter(b => b.month === month);
  const totalBudget = monthBudgets.find(b => b.categoryId === null);
  const usage = totalBudget ? budgetUsage(totalBudget, transactions) : undefined;
  const budgetRank=monthBudgets.filter(b=>b.categoryId).map(b=>({b,...budgetUsage(b,transactions)})).sort((a,b)=>b.percent-a.percent);
  const [budgetOpen, setBudgetOpen] = useState(false);
  const daysLeft = Number(range.end.slice(8)) - Number(todayString().slice(8)) + 1;
  const spending = useMemo(() => budgetOpen ? categoryExpenseData(periodTransactions(transactions, range.start, range.end), categories) : [], [budgetOpen, transactions, categories, range.start, range.end]);
  const adjustBudget = () => navigate('/settings#budget-settings');
  const hour = new Date().getHours();
  const greeting = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
  const weekday = new Date().toLocaleDateString('zh-CN', {weekday: 'long'});
  return <>
    <PageHeader title={`${greeting}！`} description="今天也要好好管理自己的小财务～"/>
    <HeroCard className="home-hero">
      <span className="hero-date"><CalendarDays size={16}/>{Number(month.slice(5))}月{Number(todayString().slice(8))}日 · {weekday}</span>
      <h2>本月已支出</h2><strong className="hero-money">{formatMoney(summary.expense)}</strong>
      <button className="hero-budget" onClick={() => monthBudgets.length ? setBudgetOpen(open => !open) : adjustBudget()} aria-expanded={monthBudgets.length ? budgetOpen : undefined}>
        {usage ? <><span>{usage.remaining < 0 ? '本月超出预算' : '本月还剩'} <b>{formatMoney(Math.abs(usage.remaining))}</b><ChevronRight size={15}/></span><span className="hero-budget-track"><i style={{width:`${Math.max(0,Math.min(100,usage.percent))}%`}}/></span><small>含今天还有 {daysLeft} 天{usage.remaining > 0 ? '，平均每天可花 ' + formatMoney(Math.floor(usage.remaining / daysLeft)) : '，预算已用完'}</small></>
          : monthBudgets.length ? <><span>{monthBudgets.length} 项分类预算<ChevronRight size={15}/></span><small>{budgetRank.slice(0,2).map(({b}) => `${categories.find(c=>c.id===b.categoryId)?.name ?? '分类'}剩余 ${formatMoney(budgetUsage(b,transactions).remaining)}`).join(' · ')}</small></>
          : <span>设置本月预算，轻松控制消费 <ChevronRight size={15}/></span>}
      </button>
    </HeroCard>
    {budgetOpen && monthBudgets.length > 0 && <section className="panel" aria-label="预算明细">
      {budgetRank.length>0&&<><h2>分类预算</h2><ul>{budgetRank.map(({b,remaining})=><li key={b.id}>{categories.find(c=>c.id===b.categoryId)?.name||"原分类已不存在"} · {remaining<0?"超出":"剩余"} {formatMoney(Math.abs(remaining))}</li>)}</ul></>}
      <h2>本月支出排行</h2>
      {spending.length ? <ol>{spending.map(({category,value}) => <li key={category.id}>{category.name} · {formatMoney(value)}</li>)}</ol> : <p>本月还没有支出。</p>}
      <button type="button" className="text-button" onClick={adjustBudget}>调整预算<ChevronRight size={15}/></button>
    </section>}
    <SummaryCards summary={summary} titlePrefix="本月"/>
    <div className="home-content">
      <section className="panel quick-entry-card">
        <div className="panel-title"><div className="section-heading"><img className="section-art" src="./illustrations/lightning-v15.png" alt="" aria-hidden="true"/><div><h2>快速记账 <button className="entry-settings" title="自定义记账" aria-label="自定义记账" onClick={()=>navigate('/settings')}><Settings2 size={13}/></button></h2><p>随手记一笔，养成良好记账习惯</p></div></div></div>
        <PendingEntries/>
        <EntryComposer accounts={accounts} categories={categories} onSubmit={addTransaction}/>
      </section>
      <div className="recent-section">
        <div className="recent-title"><h2><Clock3 size={19}/>最近记录</h2><button className="text-button" onClick={() => navigate('/bills')}>查看全部<ChevronRight size={15}/></button></div>
        <TransactionTable transactions={transactions} categories={categories} accounts={accounts} onUpdate={updateTransaction} onDelete={deleteTransaction} showFilters={false} limit={5}/>
      </div>
      <details className="panel account-overview"><summary>账户概览 <span>总余额 {formatMoney(accounts.reduce((s,a)=>s+a.balance,0))}</span></summary><div className="account-grid">{accounts.map(account=><div className="account-tile" key={account.id}><span><AccountBadge account={account}/> {account.name}</span><strong>{formatMoney(account.balance)}</strong></div>)}</div></details>
    </div>
  </>;
}
