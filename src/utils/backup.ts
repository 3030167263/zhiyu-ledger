import type { Account, Budget, Category, Transaction } from '../types';

export interface LedgerBackupV1 {
  version: 1;
  exportedAt: string;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  preferences?: { manualDefaultAccountId?: string; entryMode?: 'manual' | 'text' };
}

export function buildLedgerBackup(data: {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  budgets: Budget[];
  preferences?: LedgerBackupV1['preferences'];
}): LedgerBackupV1 {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    transactions: data.transactions,
    categories: data.categories,
    accounts: data.accounts,
    budgets: data.budgets,
    ...(data.preferences ? {preferences:data.preferences} : {}),
  };
}

export function serializeLedgerBackup(data: LedgerBackupV1) {
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function parseLedgerBackup(raw: string) {
  const parsed = JSON.parse(raw) as Partial<LedgerBackupV1>;
  if (parsed?.version !== 1) {
    throw new Error('不支持的备份文件版本');
  }
  if (!Array.isArray(parsed.transactions) || !Array.isArray(parsed.categories) || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.budgets)) {
    throw new Error('备份文件格式不完整');
  }
  const check = (ok: boolean, message: string) => { if (!ok) throw new Error(message); };
  const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
  const cents = (value: unknown, positive = false) => Number.isSafeInteger(value) && (!positive || Number(value) > 0);
  const ids = (rows: {id:string}[], label:string) => {
    const result = new Set<string>();
    for (const row of rows) { check(!!row && text(row.id) && !result.has(row.id), `${label}含无效或重复ID`); result.add(row.id); }
    return result;
  };
  const categoryIds=ids(parsed.categories,'分类'), accountIds=ids(parsed.accounts,'账户');
  ids(parsed.transactions,'账单'); ids(parsed.budgets,'预算');
  for (const c of parsed.categories) {
    check(text(c.name) && text(c.icon) && ['expense','income'].includes(c.type) && Number.isFinite(c.sort) && typeof c.isDefault==='boolean', '分类字段不完整');
    check(c.recognitionKeywords===undefined || (Array.isArray(c.recognitionKeywords) && c.recognitionKeywords.every(word=>typeof word==='string')), '分类识别关键词格式不正确');
  }
  for (const a of parsed.accounts) check(text(a.name) && text(a.icon) && (a.archived===undefined || typeof a.archived==='boolean') && cents(a.balance) && Number.isFinite(a.sort), '账户字段或余额不正确');
  const categoryMap=new Map(parsed.categories.map(c=>[c.id,c]));
  for (const t of parsed.transactions) {
    check(['expense','income','transfer'].includes(t.type) && cents(t.amount,true) && isValidLedgerDate(t.date) && Number.isSafeInteger(t.createdAt) && t.createdAt>=0 && Number.isSafeInteger(t.updatedAt) && t.updatedAt>=0 && (t.note===undefined || typeof t.note==='string'), '账单日期、金额或字段不正确');
    check(accountIds.has(t.accountId), '账单引用了不存在的账户');
    if(t.type==='transfer') check(text(t.toAccountId) && accountIds.has(t.toAccountId) && t.toAccountId!==t.accountId && t.categoryId==='transfer', '转账账户或分类不正确');
    else check(categoryIds.has(t.categoryId) && categoryMap.get(t.categoryId)?.type===t.type && t.toAccountId===undefined, '账单分类或收支类型不正确');
  }
  for (const b of parsed.budgets) check(/^\d{4}-(0[1-9]|1[0-2])$/.test(b.month) && cents(b.amount,true) && (b.categoryId===null || categoryMap.get(b.categoryId)?.type==='expense'), '预算日期、金额或分类不正确');
  check(typeof parsed.exportedAt==='string' && Number.isFinite(Date.parse(parsed.exportedAt)), '备份导出时间不正确');
  if(parsed.preferences!==undefined) {
    const p=parsed.preferences;
    check(!!p && typeof p==='object' && !Array.isArray(p), '备份偏好格式不正确');
    check(p.manualDefaultAccountId===undefined || p.manualDefaultAccountId==='' || accountIds.has(p.manualDefaultAccountId), '默认支付账户不存在');
    check(p.entryMode===undefined || ['manual','text'].includes(p.entryMode), '记账方式不正确');
  }
  return parsed as LedgerBackupV1;
}

export function isValidLedgerDate(value: unknown): value is string {
  if(typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d]=value.split('-').map(Number);
  if(y<1 || m<1 || m>12 || d<1) return false;
  const leap=y%4===0&&(y%100!==0||y%400===0);
  return d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
}

type LedgerContents=Pick<LedgerBackupV1,'accounts'|'transactions'|'categories'|'budgets'>;
export function checkRestoreSource(current:LedgerContents, expected:LedgerContents) {
  for(const key of ['accounts','transactions','categories','budgets'] as const) {
    const prior=new Map(expected[key].map(row=>[row.id,JSON.stringify(row)]));
    if(prior.size!==current[key].length || current[key].some(row=>prior.get(row.id)!==JSON.stringify(row)))
      throw Error('保存恢复点期间账本有新变化，未覆盖账本。请核对最新记录后再恢复。');
  }
}
