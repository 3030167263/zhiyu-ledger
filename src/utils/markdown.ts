import {balanceText} from './accountEdit';
import type { Account, Category, ExportGranularity, ParsedImportTransaction, Transaction } from '../types';
import {isValidLedgerDate} from './backup';
import { summarize } from './stats';
import { accountDisplayText } from './accountBrand';


function escapeCell(value: string) {
  return value.replace(/\\/g,'\\\\').replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
}

function formatCategory(category?: Category | null) {
  return category?.name || '其他';
}

function formatAccount(account?: Account | null) {
  if (!account) return '未分类账户';
  return accountDisplayText(account);
}

function moneyYuan(value: number) {
  return `¥${balanceText(value)}`;
}

// Group only days with records. A wide date range must not allocate every empty day.
function groupTransactions(transactions:Transaction[],granularity:ExportGranularity,rangeStart:string,rangeEnd:string) {
  const groups=new Map<string,{label:string;items:Transaction[]}>();
  const anchor=Date.parse(rangeStart+'T00:00:00Z'),end=Date.parse(rangeEnd+'T00:00:00Z'),day=86400000;
  for(const t of transactions){
    let key=t.date,label=key;
    if(granularity==='month'){key=t.date.slice(0,7);label=key;}
    if(granularity==='year'){key=t.date.slice(0,4);label=key+' 年';}
    if(granularity==='week'){
      const date=Date.parse(t.date+'T00:00:00Z'),start=anchor+Math.floor((date-anchor)/(7*day))*7*day;
      key=new Date(start).toISOString().slice(0,10);
      label=key+' 至 '+new Date(Math.min(end,start+6*day)).toISOString().slice(0,10);
    }
    const group=groups.get(key);if(group)group.items.push(t);else groups.set(key,{label,items:[t]});
  }
  return Array.from(groups.keys()).sort().map(key=>groups.get(key)!);
}

export function exportTransactionsMarkdown({
  transactions,
  categories,
  accounts,
  granularity,
  rangeStart,
  rangeEnd,
}: {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  granularity: ExportGranularity;
  rangeStart: string;
  rangeEnd: string;
}) {
  const categoryMap = new Map(categories.map((category) => [category.id, category]));
  const accountMap = new Map(accounts.map((account) => [account.id, account]));
  const filtered = transactions.filter((transaction) => transaction.date >= rangeStart && transaction.date <= rangeEnd);
  if(!isValidLedgerDate(rangeStart)||!isValidLedgerDate(rangeEnd)||rangeStart>rangeEnd)throw Error('请选择有效的开始和结束日期');
  if(filtered.some(t=>!isValidLedgerDate(t.date)))throw Error('所选范围内有日期无效的记录，请先在数据工作台修复');
  const groups = groupTransactions(filtered,granularity,rangeStart,rangeEnd);
  const summary = summarize(filtered);
  const titleMap: Record<ExportGranularity, string> = {
    day: '按日',
    week: '按周',
    month: '按月',
    year: '按年',
  };

  const lines: string[] = [];
  lines.push(`# 账单记录 · ${titleMap[granularity]}导出`, '<!-- zhiyu:markdown-v2 -->');
  lines.push('');
  lines.push(`> 导出时间: ${new Date().toLocaleString('zh-CN')} · 范围: ${rangeStart} 至 ${rangeEnd} · 共 ${filtered.length} 笔 · 支出 ${moneyYuan(summary.expense)} · 收入 ${moneyYuan(summary.income)}`);
  lines.push('');

  for (const group of groups) {
    lines.push(`## ${group.label}`);
    lines.push('');
    const groupSummary = summarize(group.items);
    lines.push(`- 小计: 支出 ${moneyYuan(groupSummary.expense)} · 收入 ${moneyYuan(groupSummary.income)} · 结余 ${moneyYuan(groupSummary.balance)}`);
    lines.push('');
    const byDay=new Map<string,Transaction[]>();
    for(const item of group.items){const bucket=byDay.get(item.date);if(bucket)bucket.push(item);else byDay.set(item.date,[item]);}
    const days=Array.from(byDay.keys()).sort();
    for (const date of days) {
      lines.push(`### ${date}`);
      lines.push('');
      const dayItems=byDay.get(date)!;
      const daySummary = summarize(dayItems);
      lines.push('| 类型 | 分类 | 金额 | 账户 | 转入账户 | 备注 |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      for (const item of dayItems) {
        const category = categoryMap.get(item.categoryId);
        const account = accountMap.get(item.accountId);
        const toAccount = item.toAccountId ? accountMap.get(item.toAccountId) : null;
        lines.push(
          `| ${item.type === 'transfer' ? '转账' : item.type === 'income' ? '收入' : '支出'} | ${escapeCell(formatCategory(category))} | ${moneyYuan(item.amount)} | ${escapeCell(formatAccount(account))} | ${escapeCell(item.type === 'transfer' ? formatAccount(toAccount) : '-')} | ${escapeCell(item.note ?? '')} |`,
        );
      }
      lines.push('');
      lines.push(`**当日小计: 支出 ${moneyYuan(daySummary.expense)} · 收入 ${moneyYuan(daySummary.income)} · 结余 ${moneyYuan(daySummary.balance)}**`);
      lines.push('');
    }
  }

  const topCategories = categories
    .map((category) => ({
      category,
      value: filtered
        .filter((transaction) => transaction.type === 'expense' && transaction.categoryId === category.id)
        .reduce((sum, transaction) => sum + transaction.amount, 0),
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);

  lines.push('## 总览');
  lines.push('');
  lines.push(`- 总支出: ${moneyYuan(summary.expense)}`);
  lines.push(`- 总收入: ${moneyYuan(summary.income)}`);
  lines.push(`- 结余: ${moneyYuan(summary.balance)}`);
  if (topCategories.length > 0) {
    lines.push(`- Top 分类: ${topCategories.map((item) => `${item.category.name}(${moneyYuan(item.value)})`).join('、')}`);
  }

  return `${lines.join('\n').trim()}\n`;
}

function parseAmount(value: string) {
  const text=value.trim().replace(/^[¥￥]\s*/, '');
  if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text))return 0;
  const cleaned=text.replace(/,/g,'');
  const [whole,frac='']=cleaned.split('.');
  const cents=Number(whole+frac.padEnd(2,'0'));
  return Number.isSafeInteger(cents)?cents:0;
}

function parseCategory(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return { icon: 'other', name: '其他' };
  const pieces = trimmed.split(/\s+/);
  if (pieces.length > 1 && /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u.test(pieces[0])) {
    return { icon: pieces[0], name: pieces.slice(1).join(' ') };
  }
  return { icon: 'other', name: trimmed };
}

function parseAccount(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed === '-') return { icon: '', name: '' };
  const pieces = trimmed.split(/\s+/);
  if (pieces.length > 1 && /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u.test(pieces[0])) {
    return { icon: pieces[0], name: pieces.slice(1).join(' ') };
  }
  return { icon: '', name: trimmed };
}

function normalizeHeader(cell: string) {
  return cell.replace(/\s+/g, '').trim();
}

function parseTableRow(line:string,v2:boolean) {
  const body=line.trim().replace(/^\|/,'').replace(/\|$/,'');
  const cells:string[]=[];let cell='';
  for(let i=0;i<body.length;i++){const ch=body[i];
    if(ch==='\\' && (body[i+1]==='|' || (v2 && body[i+1]==='\\'))){cell+=body[++i];continue;}
    if(ch==='|'){cells.push(cell.trim());cell='';}else cell+=ch;
  }
  cells.push(cell.trim());return cells;
}

export function parseMarkdownImport(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const records: ParsedImportTransaction[] = [];
  const v2=lines.some(line=>line.trim()==='<!-- zhiyu:markdown-v2 -->');
  let currentDate = '';
  let currentType: 'expense' | 'income' | 'transfer' = 'expense';
  let header: string[] = [];
  let inTable = false;

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    const dateHeading = line.match(/^#{2,3}\s*(\d{4}-\d{2}-\d{2})(?:\s+周[一二三四五六日天])?$/);
    if (dateHeading) {
      currentDate = dateHeading[1];
      currentType = 'expense';
      header = [];
      inTable = false;
      continue;
    }
    const sectionHeading = line.match(/^#{2,3}\s*(支出|收入|转账)$/);
    if (sectionHeading) {
      currentType = sectionHeading[1] === '收入' ? 'income' : sectionHeading[1] === '转账' ? 'transfer' : 'expense';
      header = [];
      inTable = false;
      continue;
    }
    if (line.startsWith('|')) {
      const cells = parseTableRow(line,v2);
      const normalized = cells.map(normalizeHeader);
      if (!inTable) {
        header = normalized;
        inTable = true;
        continue;
      }
      if (normalized.every((cell) => cell === '---' || cell === '')) {
        continue;
      }
      const headerMap = new Map(header.map((cell, cellIndex) => [cell, cells[cellIndex] ?? '']));
      const typeText = headerMap.get('类型') ?? '';
      const categoryText = headerMap.get('分类') ?? '';
      const amountText = headerMap.get('金额') ?? '';
      const accountText = headerMap.get('账户') ?? '';
      const toAccountText = headerMap.get('转入账户') ?? '';
      const noteText = headerMap.get('备注') ?? '';
      const dateText = headerMap.get('日期') ?? currentDate;
      const type = typeText === '收入' ? 'income' : typeText === '转账' ? 'transfer' : typeText === '支出' ? 'expense' : currentType;
      const amount = parseAmount(amountText);
      const category = v2?{name:categoryText||'其他',icon:'other'}:parseCategory(categoryText);
      const account = v2?{name:accountText}:parseAccount(accountText);
      const toAccount = v2?{name:toAccountText}:parseAccount(toAccountText);
      if (!amountText && !dateText && !account.name) {
        continue;
      }
      records.push({
        type,
        amount,
        categoryName: category.name,
        categoryIcon: category.icon,
        accountName: account.name,
        toAccountName: type === 'transfer' ? toAccount.name : undefined,
        date: dateText,
        note: noteText ? noteText : undefined,
        sourceLine: index + 1,
        ...(typeText && !['收入','支出','转账'].includes(typeText)?{parseError:'无法识别收支类型'}:{}),
      });
    } else {
      inTable = false;
    }
  }

  return records;
}

export {buildImportPreview} from './importPlan';
