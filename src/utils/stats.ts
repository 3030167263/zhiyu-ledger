import type { Budget, Category, Transaction } from '../types';
import { eachDay, getMonthRange, getYearRange } from './date';

export interface PeriodSummary {
  expense: number;
  income: number;
  balance: number;
  count: number;
}

export function inRange(transaction: Transaction, start: string, end: string) {
  return transaction.date >= start && transaction.date <= end;
}

export function summarize(transactions: Transaction[]): PeriodSummary {
  let expense = 0, income = 0;
  for (const transaction of transactions) {
    if(transaction.type === 'expense') expense += transaction.amount;
    if(transaction.type === 'income') income += transaction.amount;
  }
  return {
    expense,
    income,
    balance: income - expense,
    count: transactions.length,
  };
}

export function summarizeRange(transactions: Transaction[], start: string, end: string) {
  return summarize(transactions.filter((transaction) => inRange(transaction, start, end)));
}

export function categoryExpenseData(transactions: Transaction[], categories: Category[]) {
  const expenseCategories = categories.filter((category) => category.type === 'expense');
  const totals = new Map<string,number>();
  for(const t of transactions)if(t.type==='expense')totals.set(t.categoryId,(totals.get(t.categoryId)??0)+t.amount);
  return expenseCategories
    .map((category) => ({
      category,
      value: totals.get(category.id) ?? 0,
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);
}

export function dailyExpenseData(transactions: Transaction[], start: string, end: string) {
  const totals = new Map<string,number>();
  for(const t of transactions)if(t.type==='expense')totals.set(t.date,(totals.get(t.date)??0)+t.amount);
  return eachDay(start, end).map((date) => ({
    date,
    value: totals.get(date) ?? 0,
  }));
}

export function weeklyExpenseData(transactions: Transaction[], month: string) {
  const { start, end } = getMonthRange(month);
  const days = dailyExpenseData(transactions, start, end);
  const weeks = new Map<string, number>();
  days.forEach((day, index) => {
    const week = `第${Math.floor(index / 7) + 1}周`;
    weeks.set(week, (weeks.get(week) ?? 0) + day.value);
  });
  return Array.from(weeks, ([label, value]) => ({ label, value }));
}

export function yearlyExpenseData(transactions: Transaction[], year: string) {
  const { start, end } = getYearRange(year);
  const months = new Map<string, number>();
  const days = dailyExpenseData(transactions, start, end);
  days.forEach((day) => {
    const month = day.date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + day.value);
  });
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    return {
      label: `${index + 1}月`,
      value: months.get(month) ?? 0,
    };
  });
}

export function periodTransactions(transactions: Transaction[], start: string, end: string) {
  return transactions.filter((transaction) => inRange(transaction, start, end));
}

export function monthExpenseByCategory(transactions: Transaction[], month: string, categoryId: string | null) {
  const { start, end } = getMonthRange(month);
  return transactions
    .filter((transaction) => {
      const categoryMatch = categoryId === null || transaction.categoryId === categoryId;
      return transaction.type === 'expense' && categoryMatch && inRange(transaction, start, end);
    })
    .reduce((sum, transaction) => sum + transaction.amount, 0);
}

export function budgetUsage(budget: Budget, transactions: Transaction[]) {
  const used = monthExpenseByCategory(transactions, budget.month, budget.categoryId);
  return {
    used,
    remaining: budget.amount - used,
    percent: budget.amount > 0 ? Math.round((used / budget.amount) * 100) : 0,
  };
}
