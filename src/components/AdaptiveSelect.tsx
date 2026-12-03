import { Check, ChevronDown, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';

export interface AdaptiveSelectOption {
  value: string;
  label: string;
}

interface AdaptiveSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: AdaptiveSelectOption[];
  ariaLabel: string;
  placeholder?: string;
  className?: string;
}

function useMobileViewport() {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 720px)').matches);

  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)');
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return isMobile;
}

export function AdaptiveSelect({ value, onChange, options, ariaLabel, placeholder = '请选择', className }: AdaptiveSelectProps) {
  const isMobile = useMobileViewport();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const layer=useRef<HTMLDivElement>(null),sheet=useRef<HTMLElement>(null);
  const selected = options.find((option) => option.value === value);
  const searchable = options.length > 8;
  const visibleOptions = useMemo(
    () => options.filter((option) => option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),
    [options, query],
  );

  useEffect(() => {
    if (!isMobile) setOpen(false);
  }, [isMobile]);
  useEffect(()=>{
    if(!open||!isMobile)return;
    const focus=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
    focus?.blur();document.body.style.overflow='hidden';sheet.current?.focus({preventScroll:true});
    const viewport=window.visualViewport;
    const fit=()=>{if(layer.current&&viewport){layer.current.style.top=`${viewport.offsetTop}px`;layer.current.style.height=`${viewport.height}px`;}};
    fit();viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);
    return()=>{document.body.style.overflow=overflow;viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);focus?.focus({preventScroll:true});};
  },[open,isMobile]);

  if (!isMobile) {
    return (
      <select className={className} value={value} onChange={(event) => onChange(event.target.value)} aria-label={ariaLabel}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <>
      <button
        type="button"
        className={`mobile-select-trigger ${className ?? ''}`}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setQuery('');
          setOpen(true);
        }}
      >
        <span>{selected?.label ?? placeholder}</span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      {open
        ? createPortal(
            <div className="mobile-select-layer" role="presentation" ref={layer}>
              <button className="mobile-select-backdrop" type="button" aria-label="关闭选择器" onClick={() => setOpen(false)} />
              <section className="mobile-select-sheet" role="dialog" aria-modal="true" aria-label={ariaLabel} ref={sheet} tabIndex={-1} onKeyDown={event=>{
                if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setOpen(false);}
                if(event.key==='Tab'){const controls=[...sheet.current!.querySelectorAll<HTMLElement>('button,input')];const index=controls.indexOf(document.activeElement as HTMLElement);if(index<0||(!event.shiftKey&&index===controls.length-1)||(event.shiftKey&&index===0)){event.preventDefault();controls[event.shiftKey?controls.length-1:0]?.focus();}}
              }}>
                <div className="mobile-select-handle" />
                <div className="mobile-select-heading">
                  <div>
                    <span>选择</span>
                    <strong>{ariaLabel}</strong>
                  </div>
                  <button className="mobile-select-close" type="button" aria-label="关闭" onClick={() => setOpen(false)}>
                    <X size={18} />
                  </button>
                </div>
                {searchable ? (
                  <label className="mobile-select-search">
                    <span className="sr-only">搜索{ariaLabel}</span>
                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`搜索${ariaLabel}`} />
                  </label>
                ) : null}
                <div className="mobile-select-options" role="listbox" aria-label={ariaLabel}>
                  {visibleOptions.length > 0 ? (
                    visibleOptions.map((option) => {
                      const isSelected = option.value === value;
                      return (
                        <button
                          key={option.value}
                          className={isSelected ? 'selected' : ''}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onChange(option.value);
                            setOpen(false);
                          }}
                        >
                          <span>{option.label}</span>
                          {isSelected ? <Check size={19} aria-hidden="true" /> : null}
                        </button>
                      );
                    })
                  ) : (
                    <p className="mobile-select-empty">没有匹配的选项</p>
                  )}
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
