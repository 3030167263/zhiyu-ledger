import type { Account, Category } from '../types';

export const defaultExpenseCategories: Category[] = [
  { id: 'expense-rent', name: '房租', icon: 'home', type: 'expense', sort: 10, isDefault: true },
  { id: 'expense-utilities', name: '水电燃气', icon: 'utilities', type: 'expense', sort: 20, isDefault: true },
  { id: 'expense-food', name: '餐饮', icon: 'food', type: 'expense', sort: 30, isDefault: true },
  { id: 'expense-commute', name: '通勤交通', icon: 'commute', type: 'expense', sort: 40, isDefault: true },
  { id: 'expense-daily', name: '日用百货', icon: 'shopping', type: 'expense', sort: 50, isDefault: true },
  { id: 'expense-clothes', name: '服饰', icon: 'clothes', type: 'expense', sort: 60, isDefault: true },
  { id: 'expense-snacks', name: '零食饮料', icon: 'coffee', type: 'expense', sort: 70, isDefault: true },
  { id: 'expense-entertainment', name: '娱乐', icon: 'entertainment', type: 'expense', sort: 80, isDefault: true },
  { id: 'expense-medical', name: '医疗', icon: 'medical', type: 'expense', sort: 90, isDefault: true },
  { id: 'expense-study', name: '学习', icon: 'study', type: 'expense', sort: 100, isDefault: true },
  { id: 'expense-work', name: '工作支出', icon: 'work', type: 'expense', sort: 110, isDefault: true },
  { id: 'expense-gift', name: '礼物', icon: 'gift', type: 'expense', sort: 120, isDefault: true },
  { id: 'expense-other', name: '其他', icon: 'other', type: 'expense', sort: 130, isDefault: true },
];

export const defaultIncomeCategories: Category[] = [
  { id: 'income-salary', name: '实习工资', icon: 'income', type: 'income', sort: 10, isDefault: true },
  { id: 'income-redpacket', name: '红包', icon: 'gift', type: 'income', sort: 20, isDefault: true },
  { id: 'income-reimburse', name: '报销', icon: 'reimburse', type: 'income', sort: 30, isDefault: true },
  { id: 'income-other', name: '其他收入', icon: 'income', type: 'income', sort: 40, isDefault: true },
];

export const defaultAccounts: Account[] = [
  { id: 'account-cash', name: '现金', icon: 'banknote', balance: 0, sort: 10 },
  { id: 'account-bank', name: '银行卡', icon: 'card', balance: 0, sort: 20 },
  { id: 'account-alipay', name: '支付宝', icon: 'alipay', balance: 0, sort: 30 },
  { id: 'account-wechat', name: '微信', icon: 'wechat', balance: 0, sort: 40 },
];

export const allDefaultCategories = [...defaultExpenseCategories, ...defaultIncomeCategories];
