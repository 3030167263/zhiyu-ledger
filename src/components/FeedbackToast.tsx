import { Check, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LedgerFeedback } from '../stores/ledgerStore';

export function FeedbackToast({ feedback, onDismiss }: { feedback?: LedgerFeedback; onDismiss: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!feedback) return;
    setLeaving(false);
    const leaveTimer = window.setTimeout(() => setLeaving(true), 3200);
    const dismissTimer = window.setTimeout(onDismiss, 3500);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(dismissTimer);
    };
  }, [feedback?.id, onDismiss]);

  if (!feedback) return null;
  return (
    <div className={'success-toast ' + (leaving ? 'leaving' : '')} role="status" aria-live="polite">
      <span className="success-toast-check"><Check size={18} strokeWidth={3} /></span>
      <div><strong>{feedback.title}</strong><span>{feedback.detail}</span></div>
      <button type="button" onClick={onDismiss} title="关闭提示"><X size={16} /></button>
      <i key={feedback.id} className="success-toast-progress" aria-hidden="true" />
    </div>
  );
}
