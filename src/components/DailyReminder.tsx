import { Bell, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { readDailyReminder, reminderPermissionGranted, saveDailyReminder, supportsReminder } from '../services/dailyReminder';
import { defaultReminder, type DailyReminder } from '../utils/dailyReminder';

export function DailyReminderSetting() {
  const [value, setValue] = useState(defaultReminder), [open, setOpen] = useState(false), [error, setError] = useState(''), [blocked, setBlocked] = useState(false), [feedback, setFeedback] = useState('');
  const native = supportsReminder();
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const preference = readDailyReminder();
        const denied = native && preference.enabled && !await reminderPermissionGranted();
        if (active) { setValue(preference); setBlocked(denied); setError(''); }
      } catch { if (active) setError('提醒配置读取失败，请重试；原配置未被重置。'); }
    };
    void refresh();
    const visible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => { active = false; document.removeEventListener('visibilitychange', visible); };
  }, [native, open]);
  return <>
    <button type="button" className="data-management-link reminder-entry" onClick={() => setOpen(true)} aria-label="设置每日记账提醒">
      <span><Bell size={20}/><strong>记账提醒</strong><small>{value.enabled ? `每天 ${value.time}${blocked ? ' · 请允许通知' : ''}` : '未开启'}</small></span><ChevronRight size={20}/>
    </button>
    {(error || feedback) && <p className="hint-text" role={error ? 'alert' : 'status'}>{error || feedback}</p>}
    {open && <ReminderEditor initial={value} native={native} onCancel={() => setOpen(false)} onSave={async next => {
      const saved = await saveDailyReminder(next); setValue(saved); setBlocked(false); setFeedback(saved.enabled ? `已设置每天 ${saved.time} 提醒` : '记账提醒已关闭'); setOpen(false);
    }}/>}
  </>;
}

function ReminderEditor({ initial, native, onSave, onCancel }: { initial: DailyReminder; native: boolean; onSave: (value: DailyReminder) => Promise<void>; onCancel: () => void }) {
  const [value, setValue] = useState(initial), [saving, setSaving] = useState(false), [error, setError] = useState('');
  const layer = useRef<HTMLDivElement>(null), sheet = useRef<HTMLElement>(null), lock = useRef(false);
  useEffect(() => {
    const focus = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    focus?.blur(); document.body.style.overflow = 'hidden'; sheet.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    const fit = () => { if (layer.current && viewport) { layer.current.style.top = `${viewport.offsetTop}px`; layer.current.style.height = `${viewport.height}px`; } };
    fit(); viewport?.addEventListener('resize', fit); viewport?.addEventListener('scroll', fit);
    return () => { document.body.style.overflow = overflow; viewport?.removeEventListener('resize', fit); viewport?.removeEventListener('scroll', fit); focus?.focus({ preventScroll: true }); };
  }, []);
  async function save() {
    if (lock.current || !native) return;
    lock.current = true; setSaving(true); setError('');
    try { await onSave(value); } catch (cause) { setError(cause instanceof Error ? cause.message : '提醒保存失败，输入已保留'); }
    finally { lock.current = false; setSaving(false); }
  }
  return createPortal(<div className="category-editor-layer" ref={layer}>
    <button type="button" className="category-editor-backdrop" aria-label="取消提醒设置" disabled={saving} onClick={onCancel}/>
    <section className="category-editor reminder-editor" ref={sheet} tabIndex={-1} role="dialog" aria-modal="true" aria-label="每日记账提醒" onKeyDown={event => {
      if (event.key === 'Escape' && !saving) { event.preventDefault(); onCancel(); }
      if (event.key === 'Tab') {
        const controls = [...sheet.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)')], index = controls.indexOf(document.activeElement as HTMLElement);
        if (index < 0 || (!event.shiftKey && index === controls.length - 1) || (event.shiftKey && index === 0)) { event.preventDefault(); controls[event.shiftKey ? controls.length - 1 : 0]?.focus(); }
      }
    }}>
      <div className="category-editor-heading"><div><span className="section-kicker">每天留一分钟</span><h2>记账提醒</h2></div><button type="button" className="icon-button" aria-label="取消提醒设置" disabled={saving} onClick={onCancel}><X size={20}/></button></div>
      <div className="category-editor-content">
        <label className="reminder-switch"><span><strong>每天提醒我记账</strong><small>默认关闭，可随时停用</small></span><input type="checkbox" role="switch" aria-label="每天提醒我记账" checked={value.enabled} disabled={saving || !native} onChange={event => setValue({ ...value, enabled: event.target.checked })}/></label>
        <label className="category-editor-field"><span>每日提醒时间</span><input type="time" aria-label="每日提醒时间" value={value.time} disabled={saving || !native} onChange={event => setValue({ ...value, time: event.target.value })}/></label>
        <p className="category-editor-help">开启后在手机通知栏提醒，点击通知进入账单页。首次开启需要允许通知权限。</p>
        <p className="category-editor-help">使用手机本地时间，无需服务器。省电限制、强制停止或关闭系统通知可能延迟或阻止提醒，不保证准点送达。</p>
        {!native && <p className="category-editor-help" role="status">当前电脑预览不发送通知，请在安卓安装版中设置。</p>}
        {error && <p className="category-editor-error" role="alert">{error}</p>}
      </div>
      <div className="category-editor-actions"><button type="button" className="button" disabled={saving} onClick={onCancel}>取消</button><button type="button" className="button primary" disabled={saving || !native} onClick={() => void save()}>{saving ? '保存中…' : '保存提醒'}</button></div>
    </section>
  </div>, document.body);
}
