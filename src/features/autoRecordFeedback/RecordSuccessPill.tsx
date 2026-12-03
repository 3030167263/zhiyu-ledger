import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { RecordFeedbackQueue } from './feedbackQueue';
import './record-success-pill.css';

export function SuccessPillHost({ queue, onOpenRecord, reducedMotion = false, solidFallback = false }: {
  queue: RecordFeedbackQueue;
  onOpenRecord: (recordId: string) => Promise<void> | void;
  reducedMotion?: boolean;
  solidFallback?: boolean;
}) {
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot);
  const [blocked, setBlocked] = useState(false);
  const [openError, setOpenError] = useState('');
  const opening = useRef(false);
  useEffect(() => {
    queue.attach();
    function visibility() { queue.setForeground(document.visibilityState === 'visible'); }
    function dialogs() {
      const hasDialog = !!document.querySelector('[role="dialog"][aria-modal="true"]');
      setBlocked(hasDialog); queue.setPaused('modal', hasDialog);
    }
    visibility(); dialogs();
    const observer = new MutationObserver(dialogs);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['role', 'aria-modal'] });
    document.addEventListener('visibilitychange', visibility);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', visibility); queue.detach(); };
  }, [queue]);
  async function open() {
    if (opening.current) return;
    opening.current = true; queue.setPaused('opening', true);
    const item = queue.takeActive();
    try { if (item) await onOpenRecord(item.recordId); }
    catch { setOpenError('账单详情暂时无法打开，请在账单页查看。'); }
    finally {
      queue.setPaused('focus', false);
      queue.setPaused('modal', !!document.querySelector('[role="dialog"][aria-modal="true"]'));
      opening.current = false; queue.setPaused('opening', false);
    }
  }
  const item = snapshot.active;
  return createPortal(<div className="record-success-host" data-reduced-motion={reducedMotion || undefined} data-solid-glass={solidFallback || undefined}>
    {item && <button key={item.eventId} type="button" className={`record-success-pill is-${snapshot.phase}`} data-paused={snapshot.paused || undefined} data-blocked={blocked || undefined} tabIndex={blocked ? -1 : 0} aria-hidden={blocked || undefined}
      data-record-id={item.recordId} aria-label={item.count > 1 ? `已记录${item.count}笔，查看最新一笔账单` : '记录成功，查看这笔账单'}
      onClick={open} onFocus={() => queue.setPaused('focus', true)} onBlur={() => queue.setPaused('focus', false)}
      onKeyDown={event => { if (event.key === 'Escape') { queue.setPaused('focus', false); queue.dismiss(); } }}>
      <span className="record-success-liquid" aria-hidden="true" />
      <span className="record-success-circle" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path pathLength="1" d="M5 12.5 10 17.5 19.5 7" /></svg></span>
      <span className="record-success-copy">{item.count > 1 ? `已记录${item.count}笔` : '记录成功'}</span>
    </button>}
    <span className="record-success-sr" role="status" aria-live="polite" aria-atomic="true">{openError || (item && !blocked ? (item.count > 1 ? `已记录${item.count}笔，点击查看最新一笔` : '记录成功，点击查看账单') : '')}</span>
  </div>, document.body);
}
