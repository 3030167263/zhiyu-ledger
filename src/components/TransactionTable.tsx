import {useLocation} from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Pencil, Search, Trash2, X } from 'lucide-react';
import type { Account, Category, Transaction, TransactionDraft } from '../types';
import { formatMoney } from '../utils/money';
import { accountDisplayText } from '../utils/accountBrand';
import { AccountBadge } from './AccountBadge';
import { AdaptiveSelect } from './AdaptiveSelect';
import { CategoryIcon } from './CategoryIcon';
import { TransactionForm } from './TransactionForm';

const typeText = {
  expense: '支出',
  income: '收入',
  transfer: '转账',
};

function signedAmount(transaction: Transaction) {
  if (transaction.type === 'expense') return `-${formatMoney(transaction.amount)}`;
  if (transaction.type === 'income') return `+${formatMoney(transaction.amount)}`;
  return `↔${formatMoney(transaction.amount)}`;
}

export function TransactionTable({
  transactions,
  categories,
  accounts,
  onUpdate,
  onDelete,
  showFilters = true,
  limit,
  title,
  description,
}: {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  onUpdate: (id: string, draft: TransactionDraft, expected: number) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
  showFilters?: boolean;
  limit?: number;
  title?: string;
  description?: string;
}) {
  const [editing, setEditing] = useState<Transaction | null>(null);
  const {search}=useLocation();
  const handled=useRef('');
  useEffect(()=>{
    const id=new URLSearchParams(search).get('edit');
    if(!limit && id && handled.current!==id){const row=transactions.find(t=>t.id===id);if(row){setEditing(row);handled.current=id;}}
    if(!id)handled.current='';
  },[search,transactions,limit]);
  const editDialogRef = useRef<HTMLElement>(null);
  const editLayerRef=useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const queryStarted=useRef<number|null>(null);
  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState('');
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  const deleteLock = useRef(false);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const accountMap = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);

  const matches = useMemo(() => transactions
    .filter((transaction) => {
      const category = categoryMap.get(transaction.categoryId);
      const account = accountMap.get(transaction.accountId);
      const text = `${transaction.note ?? ''} ${category?.name ?? ''} ${account?.name ?? ''}`.toLowerCase();
      return (
        (!query || text.includes(query.toLowerCase())) &&
        (!typeFilter || transaction.type === typeFilter) &&
        (!categoryFilter || transaction.categoryId === categoryFilter) &&
        (!accountFilter || transaction.accountId === accountFilter || transaction.toAccountId === accountFilter) &&
        (!startDate || transaction.date >= startDate) &&
        (!endDate || transaction.date <= endDate)
      );
    }).sort((a,b)=>b.date.localeCompare(a.date) || b.createdAt-a.createdAt),[transactions,query,typeFilter,categoryFilter,accountFilter,startDate,endDate,categoryMap,accountMap]);
  const pages = Math.max(1,Math.ceil(matches.length/20));
  const dayNets = useMemo(()=> {
    const result=new Map<string,number>();
    for(const record of matches)result.set(record.date,(result.get(record.date)??0)+(record.type==='income'?record.amount:record.type==='expense'?-record.amount:0));
    return result;
  },[matches]);
  const currentPage = Math.min(page,pages);
  const filtered = limit ? matches.slice(0,limit) : matches.slice((currentPage-1)*20,currentPage*20);
  const groups = new Map<string,Transaction[]>();
  for(const record of filtered) {const group = groups.get(record.date) ?? [];group.push(record);groups.set(record.date,group);}
  useEffect(()=>setPage(1),[query,typeFilter,categoryFilter,accountFilter,startDate,endDate]);
  useEffect(()=>{if(queryStarted.current===null)return;const start=queryStarted.current;const frame=requestAnimationFrame(()=>{try{performance.measure('ledger-filter-painted',{start,end:performance.now()});}catch{/* optional local timing */}queryStarted.current=null;});return()=>cancelAnimationFrame(frame);},[query,matches]);

  async function handleDelete(transaction: Transaction) {
    setDeleting(transaction);
  }

  useEffect(() => {
    if (!editing) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEditing(null);
    };
    document.body.style.overflow = 'hidden';
    const viewport=window.visualViewport;
    const fit=()=>{if(editLayerRef.current&&viewport){editLayerRef.current.style.top=`${viewport.offsetTop}px`;editLayerRef.current.style.bottom='auto';editLayerRef.current.style.height=`${viewport.height}px`;}};
    fit();viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);
    window.addEventListener('keydown', closeOnEscape);
    const frame = window.requestAnimationFrame(() => editDialogRef.current?.focus({ preventScroll: true }));
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', closeOnEscape);
      viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);
      window.cancelAnimationFrame(frame);
    };
  }, [editing]);

  return (
    <section className="panel transaction-table-panel">
      {title ? (
        <div className="table-heading">
          <div>
            <span className="section-kicker">账目明细</span>
            <h2>{title}</h2>
            {description ? <p>{description}</p> : null}
          </div>
          <span className="record-count">{matches.length} 条记录</span>
        </div>
      ) : null}
      {showFilters ? (
        <div className="filter-bar">
          <label className="search-box">
            <Search size={16} />
            <input value={query} onChange={(event) => {queryStarted.current=performance.now();setQuery(event.target.value);}} placeholder="搜索备注、分类、账户" />
          </label>
          <AdaptiveSelect
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[{ value: '', label: '全部分类' }, ...categories.map((category) => ({ value: category.id, label: category.name }))]}
            ariaLabel="筛选分类"
          />
          <AdaptiveSelect
            value={typeFilter}
            onChange={setTypeFilter}
            options={[{value:'',label:'全部类型'},{value:'expense',label:'支出'},{value:'income',label:'收入'},{value:'transfer',label:'转账'}]}
            ariaLabel="筛选类型"
          />
          <AdaptiveSelect
            value={accountFilter}
            onChange={setAccountFilter}
            options={[{ value: '', label: '全部账户' }, ...accounts.map((account) => ({ value: account.id, label: accountDisplayText(account) }))]}
            ariaLabel="筛选账户"
          />
          <details className="advanced-record-filters"><summary>日期范围与重置{startDate||endDate?' · 已启用':''}</summary><div><input type="date" aria-label="开始日期" value={startDate} onChange={(event) => setStartDate(event.target.value)} /><input type="date" aria-label="结束日期" value={endDate} onChange={(event) => setEndDate(event.target.value)} /><button className="icon-button" type="button" onClick={() => { setQuery(''); setTypeFilter(''); setCategoryFilter(''); setAccountFilter(''); setStartDate(''); setEndDate(''); }} title="清除筛选"><X size={16} /></button></div></details>
        </div>
      ) : null}

      <div className="mobile-records">
        {Array.from(groups,([date,records])=><div className="record-day" key={date}>
          {!limit && <div className="record-day-heading"><span>{date}</span><span>净收支 {formatMoney(dayNets.get(date)??0,{signed:true})}</span></div>}
          {records.map(record=><article className="record-card" key={record.id}>
            <time dateTime={record.date}>{record.date.slice(5)}<small>{new Date(record.date+'T12:00:00').toLocaleDateString('zh-CN',{weekday:'short'})}</small></time>
            <div className="record-category">{record.type==='transfer'?<ArrowLeftRight size={20}/>:categoryMap.get(record.categoryId)?<CategoryIcon category={categoryMap.get(record.categoryId)!}/>:null}<strong>{record.type==='transfer'?'转账':categoryMap.get(record.categoryId)?.name ?? '未知分类'}</strong></div>
            <strong className={`record-amount money ${record.type}`}>{signedAmount(record)}</strong>
            <span className="record-account">{accountMap.get(record.accountId)?.name ?? '未知账户'}{record.toAccountId ? ' → '+(accountMap.get(record.toAccountId)?.name ?? '未知') : ''}</span>
            <p className="record-note">{record.note || '无备注'}</p>
            <div className="record-actions"><button className="icon-button" aria-label={`编辑 ${record.date} ${formatMoney(record.amount)}`} onClick={()=>setEditing(record)}><Pencil size={15}/></button><button className="icon-button danger" aria-label={`删除 ${record.date} ${formatMoney(record.amount)}`} onClick={()=>void handleDelete(record)}><Trash2 size={15}/></button></div>
          </article>)}
        </div>)}
        {!filtered.length && <div className="ledger-empty"><img src="./illustrations/empty-v15.png" alt=""/><p>暂无账单记录。<small>快去记一笔吧～</small></p></div>}
      </div>
      <div className="table-wrap desktop-records">
        <table>
          <thead>
            <tr>
              <th>日期</th>
              <th>分类</th>
              <th>金额</th>
              <th>账户</th>
              <th>备注</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((transaction) => {
              const category = categoryMap.get(transaction.categoryId);
              const account = accountMap.get(transaction.accountId);
              const toAccount = transaction.toAccountId ? accountMap.get(transaction.toAccountId) : undefined;
              return (
                <tr key={transaction.id}>
                  <td>{transaction.date}</td>
                  <td>
                    {transaction.type === 'transfer' ? (
                      <span className="category-cell"><span className="transfer-mark">→</span><span>转账</span></span>
                    ) : category ? (
                      <span className="category-cell"><CategoryIcon category={category} /><span>{category.name}</span></span>
                    ) : '未知分类'}
                  </td>
                  <td className={`money ${transaction.type}`} title={typeText[transaction.type]}>
                    {signedAmount(transaction)}
                  </td>
                  <td>
                    {transaction.type === 'transfer' ? (
                      <span className="account-cell">
                        {account ? <AccountBadge account={account} /> : null}
                        <span>{account?.name ?? '未知'}</span>
                        <span>→</span>
                        {toAccount ? <AccountBadge account={toAccount} /> : null}
                        <span>{toAccount?.name ?? '未知'}</span>
                      </span>
                    ) : (
                      <span className="account-cell">
                        {account ? <AccountBadge account={account} /> : null}
                        <span>{account?.name ?? '未知账户'}</span>
                      </span>
                    )}
                  </td>
                  <td className="note-cell">{transaction.note ?? '-'}</td>
                  <td>
                    <div className="row-actions">
                      <button className="icon-button" type="button" onClick={() => setEditing(transaction)} title="编辑">
                        <Pencil size={15} />
                      </button>
                      <button className="icon-button danger" type="button" onClick={() => handleDelete(transaction)} title="删除">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 ? <p className="empty-text">暂无账单记录。</p> : null}
      </div>

      {!limit && matches.length>20 && <div className="pagination"><button className="text-button" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={16}/>上一页</button><span>{currentPage} / {pages} · 每页20笔</span><button className="text-button" disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>下一页<ChevronRight size={16}/></button></div>}
      {deleting && createPortal(<div className="modal-backdrop"><section className="modal delete-confirm" role="dialog" aria-modal="true" aria-label="确认删除账单"><h2>删除这笔账单？</h2><p>{deleting.date} · {typeText[deleting.type]} {formatMoney(deleting.amount)}</p><p>余额会同步调整，删除后十秒内可撤销。</p><div className="button-row"><button className="button secondary" onClick={()=>setDeleting(null)}>取消</button><button className="button primary" onClick={async()=>{if(deleteLock.current)return;deleteLock.current=true;try{await onDelete(deleting.id);setDeleting(null);}finally{deleteLock.current=false;}}}>确认删除</button></div></section></div>,document.body)}

      {editing ? createPortal(
        <div className="modal-backdrop" ref={editLayerRef} role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}>
          <section className="modal" ref={editDialogRef} role="dialog" aria-modal="true" aria-labelledby="edit-transaction-title" tabIndex={-1} onKeyDown={event=>{if(event.key==='Tab'){const controls=[...editDialogRef.current!.querySelectorAll<HTMLElement>('button:not([disabled]),input,select,textarea')];const index=controls.indexOf(document.activeElement as HTMLElement);if(index<0||(!event.shiftKey&&index===controls.length-1)||(event.shiftKey&&index===0)){event.preventDefault();controls[event.shiftKey?controls.length-1:0]?.focus();}}}}>
            <div className="panel-title">
              <h2 id="edit-transaction-title">编辑账单</h2>
              <button className="icon-button" type="button" onClick={() => setEditing(null)} title="关闭">
                <X size={16} />
              </button>
            </div>
            <TransactionForm
              accounts={accounts}
              categories={categories}
              initial={editing}
              onCancel={() => setEditing(null)}
              onSubmit={async (draft,expected) => {
                const saved = await onUpdate(editing.id, draft, expected!);
                if (saved) setEditing(null);
                return saved;
              }}
            />
          </section>
        </div>,
        document.body,
      ) : null}
    </section>
  );
}
