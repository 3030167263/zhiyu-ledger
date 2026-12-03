import type { Budget, Category, Transaction } from '../types';
import { budgetUsage } from '../utils/stats';
import { formatMoney } from '../utils/money';
import { ChevronRight, SlidersHorizontal } from 'lucide-react';
import { CategoryIcon } from './CategoryIcon';

function toneClass(percent: number) {
  if (percent >= 100) return 'over';
  if (percent >= 80) return 'warn';
  return 'ok';
}

export function BudgetPanel({
  budgets,
  categories,
  transactions,
  month,
  onOpenSettings,
}: {
  budgets: Budget[];
  categories: Category[];
  transactions: Transaction[];
  month: string;
  onOpenSettings: () => void;
}) {
  const monthBudgets = budgets.filter((budget) => budget.month === month);
  const namedCategories = new Map(categories.map((category) => [category.id, category]));

  if (monthBudgets.length === 0) {
    return (
      <section className="panel">
        <div className="panel-title">
          <h2>预算进度</h2>
          <button className="budget-manage-link" type="button" onClick={onOpenSettings}>
            <SlidersHorizontal size={14} /> 设置预算 <ChevronRight size={14} />
          </button>
        </div>
        <p className="empty-text">还没有设置本月预算，可在设置页添加总预算或分类预算。</p>
        <button className="budget-empty-action" type="button" onClick={onOpenSettings}>去设置本月预算 <ChevronRight size={16} /></button>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="panel-title">
        <h2>预算进度</h2>
        <button className="budget-manage-link" type="button" onClick={onOpenSettings}>
          <SlidersHorizontal size={14} /> 调整预算 <ChevronRight size={14} />
        </button>
      </div>
      <div className="budget-list">
        {monthBudgets.map((budget) => {
          const usage = budgetUsage(budget, transactions);
          const category = budget.categoryId ? namedCategories.get(budget.categoryId) : undefined;
          return (
            <button className="budget-row budget-row-action" key={budget.id} type="button" onClick={onOpenSettings} aria-label={`管理${category?.name ?? '月度总'}预算`}>
              <span className="budget-row-head">
                <span className="budget-category">{category ? <><CategoryIcon category={category} /><span>{category.name}</span></> : '月度总预算'}</span>
                <strong>{usage.percent}%</strong>
              </span>
              <span className="progress">
                <span className={`progress-fill ${toneClass(usage.percent)}`} style={{ width: `${Math.min(usage.percent, 100)}%` }} />
              </span>
              <span className="budget-meta">
                <span>已用 {formatMoney(usage.used)}</span>
                <span>剩余 {formatMoney(usage.remaining)}</span>
                <span>预算 {formatMoney(budget.amount)}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
