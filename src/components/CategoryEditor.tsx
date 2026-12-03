import { Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Category } from '../types';
import { getRecognitionKeywords, normalizeRecognitionKeywords } from '../utils/categoryRecognition';
import { CategoryIconPicker } from './CategoryIcon';

const splitWords = (text: string) => normalizeRecognitionKeywords(text.split(/[，,、;；\n]+/));

export function CategoryEditor({ category, categories, onSave, onCancel }: {
  category: Category;
  categories: Category[];
  onSave: (category: Category) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [icon, setIcon] = useState(category.icon);
  const [keywords, setKeywords] = useState(() => getRecognitionKeywords(category));
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const sheet = useRef<HTMLElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const allKeywords = normalizeRecognitionKeywords([...keywords, ...splitWords(input)]);
  const conflicts = categories.filter(other => other.id !== category.id && other.type === category.type
    && getRecognitionKeywords(other).some(word => allKeywords.includes(word)));

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    previousFocus?.blur();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    sheet.current?.focus({ preventScroll: true });
    const viewport = window.visualViewport;
    function fitViewport() {
      if (!layer.current || !viewport) return;
      layer.current.style.top = `${viewport.offsetTop}px`;
      layer.current.style.height = `${viewport.height}px`;
    }
    fitViewport();
    viewport?.addEventListener('resize', fitViewport);
    viewport?.addEventListener('scroll', fitViewport);
    return () => {
      document.body.style.overflow = previousOverflow;
      viewport?.removeEventListener('resize', fitViewport);
      viewport?.removeEventListener('scroll', fitViewport);
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);

  function addWords() {
    setKeywords(allKeywords);
    setInput('');
    setError('');
  }

  async function save() {
    if (saving) return;
    if (!name.trim()) { setError('请填写分类名称'); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({ ...category, name: name.trim(), icon, recognitionKeywords: allKeywords });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试');
      setSaving(false);
    }
  }

  return createPortal(
    <div ref={layer} className="category-editor-layer">
      <button className="category-editor-backdrop" type="button" aria-label="取消分类编辑" disabled={saving} onClick={onCancel} />
      <section ref={sheet} className="category-editor" tabIndex={-1} role="dialog" aria-modal="true" aria-label="编辑分类"
        onKeyDown={event => {
          if (event.key === 'Escape' && !saving) { event.preventDefault(); onCancel(); }
          if (event.key === 'Tab') {
            const controls = [...sheet.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)')];
            if (!controls.length) { event.preventDefault(); return; }
            const index = controls.indexOf(document.activeElement as HTMLElement);
            if (index === -1 || (!event.shiftKey && index === controls.length - 1) || (event.shiftKey && index === 0)) {
              event.preventDefault();
              controls[event.shiftKey ? controls.length - 1 : 0].focus();
            }
          }
        }}>
        <div className="category-editor-heading">
          <div><span className="section-kicker">{category.type === 'expense' ? '支出分类' : '收入分类'}</span><h2>编辑分类</h2></div>
          <button className="icon-button" type="button" aria-label="取消分类编辑" disabled={saving} onClick={onCancel}><X size={20} /></button>
        </div>
        <div className="category-editor-content">
          <label className="category-editor-field"><span>分类名称</span><input aria-label="编辑分类名称" value={name} disabled={saving} onChange={event => setName(event.target.value)} /></label>
          <fieldset disabled={saving} className="category-editor-icons"><legend>分类图标</legend><CategoryIconPicker value={icon} onChange={setIcon} name={name} categories={categories} category={category} /></fieldset>
          <div className="category-keyword-heading"><strong>识别关键词</strong><button type="button" disabled={saving} onClick={() => { setKeywords([]); setInput(''); }}>清空关键词</button></div>
          <p className="category-editor-help">说到这些词时，会优先关联到这个分类。可用逗号一次添加多个词；清空并保存后关闭默认建议，原有内置同义词不变。</p>
          <div className="category-keyword-tags" aria-label="已配置识别关键词">
            {keywords.length ? keywords.map(word => <span key={word}>{word}<button type="button" aria-label={`删除关键词 ${word}`} disabled={saving} onClick={() => setKeywords(current => current.filter(item => item !== word))}><X size={14} /></button></span>) : <p>暂无关键词，可添加自己的常用说法。</p>}
          </div>
          <div className="category-keyword-input"><input value={input} disabled={saving} aria-label="添加识别关键词" placeholder="例如：香烟、啤酒" onChange={event => setInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addWords(); } }} /><button type="button" className="button" disabled={saving || !input.trim()} onClick={addWords}><Plus size={16} /><span>添加</span></button></div>
          {conflicts.length ? <p className="category-keyword-conflict" role="status">关键词也用于{conflicts.map(other => `“${other.name}”`).join('、')}。同时命中时将进入待确认，不会自动选错分类。</p> : null}
          {error ? <p className="category-editor-error" role="alert">{error}</p> : null}
        </div>
        <div className="category-editor-actions"><button type="button" className="button" disabled={saving} onClick={onCancel}>取消</button><button type="button" className="button primary" disabled={saving} onClick={() => void save()}>{saving ? '保存中…' : '保存分类'}</button></div>
      </section>
    </div>, document.body,
  );
}
