import { CalendarRange, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '../components/PageHeader';
import { StatsCharts } from '../components/StatsCharts';
import { SummaryCards } from '../components/SummaryCards';
import { HeroCard } from '../components/HeroCard';
import { useLedgerStore } from '../stores/ledgerStore';
import type { StatsMode } from '../types';
import {
  currentMonthString,
  currentYearString,
  getMonthRange,
  getWeekRange,
  getYearRange,
  parseDate,
  shiftDate,
  shiftMonth,
  shiftWeek,
  shiftYear,
  todayString,
} from '../utils/date';
import { periodTransactions, summarize } from '../utils/stats';

const titleMap: Record<StatsMode, string> = { day: '日', week: '周', month: '月', year: '年' };

export function Stats() {
  const { transactions, categories } = useLedgerStore();
  const [mode, setMode] = useState<StatsMode>('week');
  const [dayAnchor, setDayAnchor] = useState(todayString());
  const [weekAnchor, setWeekAnchor] = useState(getWeekRange().start);
  const [month, setMonth] = useState(currentMonthString());
  const [year, setYear] = useState(currentYearString());

  const range = useMemo(() => {
    if (mode === 'day') return { start: dayAnchor, end: dayAnchor };
    if (mode === 'week') return getWeekRange(parseDate(weekAnchor));
    if (mode === 'month') return getMonthRange(month);
    return getYearRange(year);
  }, [mode, dayAnchor, weekAnchor, month, year]);

  const period = useMemo(()=>periodTransactions(transactions, range.start, range.end),[transactions,range.start,range.end]);
  const summary = useMemo(()=>summarize(period),[period]);

  function movePeriod(direction: -1 | 1) {
    if (mode === 'day') setDayAnchor(shiftDate(dayAnchor, direction));
    if (mode === 'week') setWeekAnchor(shiftWeek(weekAnchor, direction));
    if (mode === 'month') setMonth(shiftMonth(month, direction));
    if (mode === 'year') setYear(shiftYear(year, direction));
  }

  return (
    <>
      <PageHeader title="消费洞察" description="用一个清晰的时间切片，回看消费习惯与支出结构。" />
      <HeroCard illustration="calendar" className="glass-hero stats-range-card">
        <div className="period-console-copy">
          <span className="section-kicker"><CalendarRange size={14} /> 统计范围</span>
          <strong>{range.start} 至 {range.end}</strong>
          <p>本期已经记录 {period.length} 笔流水</p>
        </div>
        <div className="period-console-actions">
          <div className="period-switch" aria-label="统计周期">
            {(Object.keys(titleMap) as StatsMode[]).map((item) => (
              <button key={item} className={mode === item ? 'selected' : ''} onClick={() => setMode(item)} type="button">
                {titleMap[item]}
              </button>
            ))}
          </div>
          <div className="period-nav">
            <button className="icon-button" type="button" onClick={() => movePeriod(-1)} title="上一期"><ChevronLeft size={18} /></button>
            <button className="icon-button" type="button" onClick={() => movePeriod(1)} title="下一期"><ChevronRight size={18} /></button>
          </div>
        </div>
      </HeroCard>
      <SummaryCards summary={summary} titlePrefix="本期" />
      <StatsCharts transactions={transactions} categories={categories} start={range.start} end={range.end} mode={mode} month={month} year={year} />
    </>
  );
}
