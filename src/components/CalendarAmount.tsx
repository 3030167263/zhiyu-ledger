import { useLayoutEffect, useRef } from 'react';
import { formatCalendarAmount } from '../utils/calendarMoney';

/** Fit the complete compact label without ellipsis, including signs and units. */
export function CalendarAmount({ cents }: { cents: number }) {
  const element = useRef<HTMLElement>(null);
  const text = formatCalendarAmount(cents);
  useLayoutEffect(() => {
    const node = element.current!;
    function fit() {
      node.style.fontSize = '';
      const base = parseFloat(getComputedStyle(node).fontSize);
      const range = document.createRange();
      range.selectNodeContents(node);
      const width = range.getBoundingClientRect().width;
      if (width > node.clientWidth && width > 0) node.style.fontSize = (base * node.clientWidth / width * .98) + 'px';
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node.parentElement!);
    return () => observer.disconnect();
  }, [text]);
  return <strong ref={element} className={cents > 0 ? 'income' : cents < 0 ? 'expense' : 'neutral'}>{text}</strong>;
}
