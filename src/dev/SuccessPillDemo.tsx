// Dev-only entry: not referenced by main.tsx, index.html or Android's build inputs.
// In-memory demonstration only. NO ledger repository / store / native bridge imports.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { HashRouter, useNavigate, useParams, Routes, Route } from 'react-router-dom';
import { RecordFeedbackQueue } from '../features/autoRecordFeedback/feedbackQueue';
import { createCommitFeedback } from '../features/autoRecordFeedback/commitFeedback';
import { SuccessPillHost } from '../features/autoRecordFeedback/RecordSuccessPill';
import { AmountKeypad } from '../components/AmountKeypad';
import type { Transaction } from '../types';
import '../styles.css';
import '../immersion-v16.css';
import './success-pill-demo.css';

const records = new Map<string, Transaction>();
const money = (cents: number) => '¥' + (cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Dialog({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; ref.current?.focus();
    return () => { document.body.style.overflow = overflow; if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true }); };
  }, []);
  return createPortal(<div className="pill-demo-dialog-layer"><button className="pill-demo-backdrop" aria-label="关闭弹窗" onClick={onClose} />
    <section className="pill-demo-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}
      onKeyDown={event => {
        if (event.key === 'Escape') onClose();
        if (event.key === 'Tab') {
          const controls = [...ref.current!.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input')];
          const index = controls.indexOf(document.activeElement as HTMLElement);
          event.preventDefault(); controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
        }
      }}>
      <header><h2>{title}</h2><button onClick={onClose} aria-label="关闭详情">×</button></header>{children}
    </section></div>, document.body);
}
function RecordDetail() {
  const { recordId } = useParams(); const navigate = useNavigate();
  const [record, setRecord] = useState<Transaction | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => { setEditing(false); setRecord(recordId ? records.get(recordId) ?? null : null); }, [recordId]);
  const close = () => navigate('/');
  return <><Dialog title="演示账单详情" onClose={close}>
    {!record || record.id !== recordId ? <p className="pill-demo-empty">这笔演示账单已删除或不存在。不会显示上一笔账单。</p> : <>
      <p className="pill-demo-detail-amount">{record.type === 'income' ? '+' : '-'}{money(record.amount)}</p>
      <dl className="pill-demo-details"><dt>日期</dt><dd>{record.date}</dd><dt>分类</dt><dd>餐饮</dd><dt>金额</dt><dd>{money(record.amount)}</dd><dt>账户</dt><dd>演示支付账户</dd><dt>备注</dt><dd>{record.note}</dd><dt>记录 ID</dt><dd data-testid="detail-record-id">{record.id}</dd></dl>
      <div className="pill-demo-actions"><button onClick={() => setEditing(true)}>编辑演示金额</button><button onClick={() => { records.delete(record.id); setRecord(null); }}>删除演示记录</button></div>
    </>}
    <p className="pill-demo-disclaimer">仅内存演示，不读取或写入真实账本。</p>
  </Dialog>
  {editing && record && <AmountKeypad initialValue={(record.amount / 100).toFixed(2)} onCancel={() => setEditing(false)} onConfirm={amount => { const next = { ...record, amount, updatedAt: Date.now() }; records.set(record.id, next); setRecord(next); setEditing(false); }} />}</>;
}
function Demo() {
  const navigate = useNavigate();
  const queue = useMemo(() => new RecordFeedbackQueue(), []);
  const [reduced, setReduced] = useState(false), [solid, setSolid] = useState(false), [foreground, setForeground] = useState(true);
  const foregroundRef = useRef(true);
  const [log, setLog] = useState('准备就绪 · 组件尚未接入正式入账链路');
  const [dialog, setDialog] = useState(false), [mounted, setMounted] = useState(true);
  const [version, setVersion] = useState(0);
  const counter = useRef(0);
  const feedback = useMemo(() => createCommitFeedback({ queue, resolvePersistedRecord: async id => records.get(id) ?? null, isForeground: () => foregroundRef.current }), [queue]);
  async function commit(count: number, repeat = false) {
    const first = ++counter.current;
    for (let i = 0; i < count; i++) {
      const id = `demo-record-${first}-${repeat ? 0 : i}`;
      const now = Date.now();
      if (!records.has(id)) records.set(id, { id, type: 'expense', amount: 2650 + i * 100, categoryId: 'demo-food', accountId: 'demo-pay', date: new Date().toLocaleDateString('sv-SE'), note: `演示消费 ${first}-${i}`, createdAt: now, updatedAt: now });
      const result = await feedback({ status: 'committed', origin: 'auto-recognition', newlyCreated: !repeat || i === 0, eventId: `demo-event-${first}-${repeat ? 0 : i}`, recordId: id, committedAt: now });
      setLog(`内存模拟成功回执 ${id} · ${result}`);
    }
    setVersion(value => value + 1);
  }
  async function notCommitted(status: 'candidate' | 'failed' | 'existing', origin: 'auto-recognition' | 'import' = 'auto-recognition') {
    const result = await feedback({ status, origin, newlyCreated: status !== 'existing', eventId: 'ignored-event', recordId: 'not-a-ledger-record', committedAt: Date.now() });
    setLog(`模拟${status === 'candidate' ? '候选' : status === 'failed' ? '写入失败' : '重复回执'} · ${result}（不显示成功）`);
  }
  const list = [...records.values()].reverse();
  return <main className="pill-demo" data-version={version}>
    <header className="pill-demo-heading"><img src="./branding/app-icon.png" width="52" height="52" alt="知余" /><div><h1>轻盈回弹 · 记录成功</h1><p>独立组件预览</p></div></header>
    <div className="pill-demo-notice"><strong>尚未接线 · 仅演示</strong><p>所有事件和账单均为内存模拟，不接触真实账本。只有主线完成可靠的正式入账事务后，才能接入真实成功回执。</p></div>
    <section className="pill-demo-card"><h2>体验动效与连续队列</h2><p>50% 半透明玻璃，流动折光与真实背景模糊。点击胶囊查看对应演示账单；约 3.1 秒后自动退出。</p>
      <div className="pill-demo-actions"><button className="pill-demo-primary" onClick={() => commit(1)}>模拟一笔成功</button><button onClick={() => commit(3)}>连续三笔成功</button><button onClick={() => commit(10)}>连续十笔成功</button><button onClick={() => commit(10, true)}>同一事件重复十次</button></div>
      <output className="pill-demo-log" aria-live="polite">{log}</output>
    </section>
    <section className="pill-demo-card"><h2>成功门槛与适配</h2><div className="pill-demo-actions"><button onClick={() => notCommitted('candidate')}>仅识别到候选</button><button onClick={() => notCommitted('failed')}>模拟写入失败</button><button onClick={() => notCommitted('existing')}>已存在的记录</button><button onClick={() => notCommitted('candidate', 'import')}>模拟批量导入</button><button onClick={() => setDialog(true)}>打开核对弹窗</button><button onClick={() => setMounted(value => !value)}>{mounted ? '卸载展示组件' : '重新挂载展示组件'}</button></div>
      <div className="pill-demo-options"><label><input type="checkbox" checked={reduced} onChange={event => setReduced(event.target.checked)} />减少动效</label><label><input type="checkbox" checked={solid} onChange={event => setSolid(event.target.checked)} />无模糊回退</label><label><input type="checkbox" checked={!foreground} onChange={event => { const active = !event.target.checked; foregroundRef.current = active; setForeground(active); queue.setForeground(active); }} />模拟后台（不显示胶囊）</label></div>
    </section>
    <section className="pill-demo-card"><h2>演示记录 <small>{list.length} 笔</small></h2>{list.length ? <ul className="pill-demo-records">{list.slice(0, 20).map(record => <li key={record.id}><button onClick={() => navigate('/records/' + encodeURIComponent(record.id))}><span>{record.note}<small>{record.id}</small></span><strong>-{money(record.amount)}</strong></button></li>)}</ul> : <p>点击上方“模拟一笔成功”开始预览。</p>}</section>
    {mounted && <SuccessPillHost queue={queue} reducedMotion={reduced} solidFallback={solid} onOpenRecord={id => { navigate('/records/' + encodeURIComponent(id)); }} />}
    <Routes><Route path="/records/:recordId" element={<RecordDetail />} /><Route path="*" element={null} /></Routes>
    {dialog && <Dialog title="演示核对弹窗" onClose={() => setDialog(false)}><p>此弹窗显示时，成功胶囊暂停并隐藏；关闭后继续。不会遮挡确认操作。</p><button className="pill-demo-primary" onClick={() => commit(1)}>弹窗内模拟一笔成功</button><button onClick={() => setDialog(false)}>完成核对</button></Dialog>}
  </main>;
}
const demoRoot = createRoot(document.getElementById('root')!);
demoRoot.render(<HashRouter><Demo /></HashRouter>);
// Dispose the preview root and its presentation queue before Vite replaces this entry.
if (import.meta.hot) import.meta.hot.dispose(() => demoRoot.unmount());
