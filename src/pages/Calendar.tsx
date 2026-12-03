import { CalendarDays, ChevronLeft, ChevronRight, CircleDot } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { TransactionTable } from '../components/TransactionTable';
import { useLedgerStore } from '../stores/ledgerStore';
import { currentMonthString, getMonthRange, parseDate, shiftMonth, toDateString } from '../utils/date';
import { formatMoney } from '../utils/money';
import { summarize } from '../utils/stats';
import { CalendarAmount } from '../components/CalendarAmount';
import { HeroCard } from '../components/HeroCard';
export { formatCalendarAmount } from '../utils/calendarMoney';

export function CalendarPage() {
  const { transactions, categories, accounts, updateTransaction, deleteTransaction } = useLedgerStore();
  const [month, setMonth] = useState(currentMonthString());
  const [selectedDate, setSelectedDate] = useState(toDateString(new Date()));
  const range = getMonthRange(month);
  const first = parseDate(range.start);
  const firstWeekday = first.getDay() || 7;
  const daysInMonth = parseDate(range.end).getDate();
  const emptyCells: Array<string | null> = Array.from({ length: firstWeekday - 1 }, () => null);
  const dateCells: Array<string | null> = Array.from({ length: daysInMonth }, (_, index) => month + '-' + String(index + 1).padStart(2, '0'));
  const cells: Array<string | null> = [...emptyCells, ...dateCells];
  const monthTransactions = useMemo(() => transactions.filter((transaction) => transaction.date >= range.start && transaction.date <= range.end), [transactions, range.start, range.end]);
  const selectedTransactions = transactions.filter((transaction) => transaction.date === selectedDate);
  const monthSummary = summarize(monthTransactions);
  const activeDays = new Set(monthTransactions.map((transaction) => transaction.date)).size;

  const daySummaries = useMemo(() => {
    const dates = new Map<string, typeof monthSummary>();
    for (const transaction of monthTransactions) {
      const summary = dates.get(transaction.date) ?? { income: 0, expense: 0, balance: 0, count: 0 };
      summary.count++;
      if (transaction.type === 'income') summary.income += transaction.amount;
      if (transaction.type === 'expense') summary.expense += transaction.amount;
      summary.balance = summary.income - summary.expense;
      dates.set(transaction.date, summary);
    }
    return dates;
  }, [monthTransactions]);
  const selectedSummary = summarize(selectedTransactions);

  function changeMonth(direction: -1 | 1) {
    const nextMonth = shiftMonth(month, direction);
    setMonth(nextMonth);
    setSelectedDate(nextMonth + '-01');
  }

  return (
    <>
      <PageHeader
        title="收支日历"
        description="日期格显示每日净收支，点击查看当天完整收入、支出和结余。"
        actions={
          <div className="calendar-nav">
            <button className="icon-button" type="button" onClick={() => changeMonth(-1)} title="上月"><ChevronLeft size={18} /></button>
            <strong>{month}</strong>
            <button className="icon-button" type="button" onClick={() => changeMonth(1)} title="下月"><ChevronRight size={18} /></button>
          </div>
        }
      />
      <HeroCard illustration="calendar" className="glass-hero calendar-hero">
        <div className="calendar-overview-main">
          <span className="section-kicker"><CalendarDays size={14} /> 本月花费</span>
          <strong>{formatMoney(monthSummary.expense)}</strong>
          <p>收入 {formatMoney(monthSummary.income)} · 结余 {formatMoney(monthSummary.balance)}</p>
        </div>
        <div className="calendar-hero-bottom"><div><CircleDot size={20} /><span>有记录的日子</span><strong>{activeDays} 天</strong></div><div><span>全部流水</span><strong>{monthTransactions.length} 笔</strong></div></div>
      </HeroCard>
      <div className="calendar-grid-wrap">
        <section className="panel calendar-panel">
          <div className="calendar-panel-title"><div><span className="section-kicker">月份视图</span><h2><img className="section-art" src="./illustrations/pie-v15.png" alt="" aria-hidden="true"/>{Number(month.slice(5))} 月收支轨迹</h2></div><span>点击日期查看明细</span></div>
          <div className="calendar-weekdays">
            {['周一', '周二', '周三', '周四', '周五', '周六', '周日'].map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="calendar-grid">
            {cells.map((date, index) => {
              const summary = date ? daySummaries.get(date) : undefined;
              const net = summary?.balance ?? 0;
              const label = summary ? `${date}，净收支 ${formatMoney(net, { signed: true })}，点击查看明细` : date ?? undefined;
              return (
                <button
                  key={date || 'empty-' + index}
                  type="button"
                  className={'calendar-cell ' + (date === selectedDate ? 'selected ' : '') + (date === toDateString(new Date()) ? 'today' : '')}
                  aria-current={date === toDateString(new Date()) ? 'date' : undefined}
                  aria-pressed={date === selectedDate}
                  disabled={!date}
                  onClick={() => date && setSelectedDate(date)}
                  title={label}
                  aria-label={label}
                >
                  {date ? <span>{Number(date.slice(8))}</span> : null}
                  {summary ? <CalendarAmount cents={net} /> : null}
                </button>
              );
            })}
          </div>
        </section>
        <div className="calendar-details">
        <section className="panel day-summary" aria-label="当天收支汇总">
          <div><span>当天收入</span><strong className="income">{formatMoney(selectedSummary.income, { signed: true })}</strong></div>
          <div><span>当天支出</span><strong className="expense">{formatMoney(-selectedSummary.expense)}</strong></div>
          <div><span>净结余</span><strong className={selectedSummary.balance > 0 ? 'income' : selectedSummary.balance < 0 ? 'expense' : 'neutral'}>{formatMoney(selectedSummary.balance, { signed: true })}</strong></div>
        </section>
        <TransactionTable
          transactions={selectedTransactions}
          categories={categories}
          accounts={accounts}
          onUpdate={updateTransaction}
          onDelete={deleteTransaction}
          showFilters={false}
          title={selectedDate + ' 的明细'}
          description="编辑或删除后，日历会立即刷新。"
        />
        </div>
      </div>
    </>
  );
}
