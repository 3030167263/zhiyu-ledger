import type { PeriodSummary } from '../utils/stats';
import { formatMoney } from '../utils/money';
import { ArrowDownRight, ArrowUpRight, ReceiptText, WalletCards, ChartPie } from 'lucide-react';

export function SummaryCards({ summary, titlePrefix = '本期' }: { summary: PeriodSummary; titlePrefix?: string }) {
  return (
    <div className="metric-grid">
      <div className="metric-tile expense-card">
        <span className="metric-icon"><WalletCards size={23}/></span>
        <div className="metric-label">
          <span>{titlePrefix}支出</span>
          <ArrowUpRight size={17} />
        </div>
        <strong key={summary.expense} className="metric-value-changed danger">{formatMoney(summary.expense)}</strong>
      </div>
      <div className="metric-tile income-card">
        <span className="metric-icon"><ArrowDownRight size={23}/></span>
        <div className="metric-label">
          <span>{titlePrefix}收入</span>
          <ArrowDownRight size={17} />
        </div>
        <strong key={summary.income} className="metric-value-changed success">{formatMoney(summary.income)}</strong>
      </div>
      <div className="metric-tile balance-card">
        <span className="metric-icon"><ChartPie size={23}/></span>
        <div className="metric-label">
          <span>{titlePrefix}结余</span>
          <WalletCards size={17} />
        </div>
        <strong key={summary.balance} className={`metric-value-changed ${summary.balance >= 0 ? 'success' : 'danger'}`}>{formatMoney(summary.balance, { signed: true })}</strong>
      </div>
      <div className="metric-tile count-card">
        <span className="metric-icon"><ReceiptText size={23}/></span>
        <div className="metric-label">
          <span>记账笔数</span>
          <ReceiptText size={17} />
        </div>
        <strong key={summary.count} className="metric-value-changed">{summary.count}</strong>
      </div>
    </div>
  );
}
