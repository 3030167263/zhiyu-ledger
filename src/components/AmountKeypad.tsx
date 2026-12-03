import { Delete, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { editAmount, validateAmount } from '../utils/amountEditor';

export function AmountKeypad({ initialValue, onConfirm, onCancel }: {
  initialValue: string;
  onConfirm: (cents: number) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState('');
  const sheet = useRef<HTMLElement>(null);
  const holdTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  function stopHold() {
    if (holdTimer.current) clearInterval(holdTimer.current);
    holdTimer.current = null;
  }
  function press(key: string) {
    setValue(current => editAmount(current, key));
    setError('');
  }
  function confirm() {
    const result = validateAmount(value);
    if (result.cents !== undefined) onConfirm(result.cents);
    else setError(result.error!);
  }
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    previousFocus?.blur();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.current?.focus();
    return () => {
      stopHold();
      document.body.style.overflow = overflow;
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div className="amount-keypad-layer">
      <button className="amount-keypad-backdrop" aria-label="取消金额修改" type="button" onClick={onCancel} />
      <section ref={sheet} tabIndex={-1} className="amount-keypad" role="dialog" aria-modal="true" aria-label="修改草稿金额"
        onKeyDown={event => {
          if (/^\d$/.test(event.key) || event.key === '.') { event.preventDefault(); press(event.key); }
          else if (event.key === 'Backspace') { event.preventDefault(); press('backspace'); }
          else if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
          else if (event.key === 'Enter') { event.preventDefault(); confirm(); }
          else if (event.key === 'Tab') {
            const buttons = [...sheet.current!.querySelectorAll<HTMLButtonElement>('button')];
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            event.preventDefault();
            buttons[(index + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
          }
        }}>
        <div className="amount-keypad-heading"><strong>修改金额</strong><button className="icon-button" type="button" aria-label="取消修改" onClick={onCancel}><X size={20} /></button></div>
        <output className="amount-keypad-value" aria-live="polite">¥{value || '0'}<span className="amount-caret" /></output>
        <p className="amount-keypad-help">{error || '可连续退格；确认后才更新金额。'}</p>
        <div className="amount-keypad-keys">
          {['1','2','3','4','5','6','7','8','9','.','0'].map(key => <button type="button" key={key} onClick={() => press(key)}>{key}</button>)}
          <button type="button" aria-label="退格" onClick={() => press('backspace')}
            onPointerDown={() => { stopHold(); holdTimer.current = setInterval(() => press('backspace'), 180); }}
            onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold}><Delete size={24} /></button>
        </div>
        <div className="amount-keypad-actions"><button className="button secondary" type="button" onClick={() => press('clear')}>清空</button><button className="button secondary" type="button" onClick={onCancel}>取消</button><button className="button primary" type="button" onClick={confirm}>确认金额</button></div>
      </section>
    </div>, document.body,
  );
}
