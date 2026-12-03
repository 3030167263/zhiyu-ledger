import {fractionChoices,needsFractionChoice} from '../utils/voiceLedger';
import { Check, CircleAlert, Mic, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AdaptiveSelect } from './AdaptiveSelect';
import { AmountKeypad } from './AmountKeypad';
import type { Account, Category, TransactionDraft } from '../types';
import { formatInputMoney, formatMoney } from '../utils/money';
import { parseDate, toDateString } from '../utils/date';
import { parseVoiceLedger, type VoiceLedgerDraft } from '../utils/voiceLedger';
import {getRecognitionKeywords} from '../utils/categoryRecognition';
import {paidObject} from '../utils/expenseScenes';
import {CategoryEditor} from './CategoryEditor';
import {useLedgerStore} from '../stores/ledgerStore';

import { writeDraft, type EditableDraft, type PendingDraft } from '../features/voiceEntry/pendingDrafts';

export function VoiceEntry({ accounts, categories, onSubmit, draft, onPersistChange, onBusyChange,onComplete }: {
  accounts: Account[];
  categories: Category[];
  onSubmit: (draft: TransactionDraft) => Promise<boolean>;
  draft:PendingDraft;
  onPersistChange:(saved:boolean)=>void;
  onBusyChange?:(busy:boolean)=>void;
  onComplete?:()=>void;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const savingLock = useRef(false);
  const [transcript, setTranscript] = useState(draft.transcript);
  const [parsedText, setParsedText] = useState(draft.parsedText);
  const [items, setItems] = useState<EditableDraft[]>(draft.items);
  const [amountEdit, setAmountEdit] = useState<{ id: string; initial: string } | null>(null);
  const [message, setMessage] = useState('');
  const [showInput,setShowInput]=useState(!draft.items.length);
  const [receipts,setReceipts]=useState<string[]>(draft.receipts);
  const [editId,setEditId]=useState(draft.editId),[editText,setEditText]=useState(draft.editText);
  const review=useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [composing, setComposing] = useState(false);
  const [keywordCategory,setKeywordCategory]=useState<Category|null>(null);
  const [changedCategories,setChangedCategories]=useState<Set<string>>(new Set());
  const ready = items.filter(item => !item.pending);
  const pending = items.filter(item => item.pending);
  const stale = items.length > 0 && transcript !== parsedText;
  const [persisted,setPersisted]=useState(true);
  useLayoutEffect(()=>{
    try { writeDraft({...draft,transcript,parsedText,items,receipts,editId,editText});setPersisted(true);onPersistChange(true); }
    catch { setPersisted(false);onPersistChange(false); }
  },[draft,transcript,parsedText,items,receipts,editId,editText,onPersistChange]);
  useEffect(()=>{onBusyChange?.(saving);},[saving,onBusyChange]);
  useEffect(() => {
    const keepInputVisible = () => {
      if (document.activeElement === input.current) input.current?.scrollIntoView({ block: 'center' });
    };
    window.addEventListener('resize', keepInputVisible);
    window.visualViewport?.addEventListener('resize', keepInputVisible);
    return () => {
      window.removeEventListener('resize', keepInputVisible);
      window.visualViewport?.removeEventListener('resize', keepInputVisible);
    };
  }, []);

  function missing(item: EditableDraft) {
    const errors: string[] = [];
    if (item.warnings.some(needsFractionChoice)) errors.push('请先核对小数金额');
    if (!Number.isSafeInteger(item.amount) || item.amount <= 0) errors.push('请补全有效金额');
    if (!categories.some(category => category.id === item.categoryId && category.type === item.type)) errors.push('请选择分类');
    if (!accounts.some(account => account.id === item.accountId)) errors.push(item.type === 'income' ? '收入存入哪个账户？' : '用哪个账户付的？');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || toDateString(parseDate(item.date)) !== item.date) errors.push('请选择有效日期');
    return errors;
  }

  function updateItem(id: string, patch: Partial<EditableDraft>) {
    if(patch.categoryId)setChangedCategories(current=>new Set([...current,id]));
    setItems(current => current.map(item => item.id === id ? { ...item, ...patch } : item));
  }

  function confirmAmount(id:string,amount:number) {
    const item=items.find(i=>i.id===id);
    if(item)updateItem(id,{amount,amountText:formatInputMoney(amount),warnings:item.warnings.filter(w=>!needsFractionChoice(w))});
  }

  function generate() {
    if (composing || savingLock.current || receipts.length) return;
    input.current?.blur();
    const result = parseVoiceLedger(transcript, categories, accounts);
    const editable = (item: VoiceLedgerDraft, pending: boolean): EditableDraft => ({ ...item, id: crypto.randomUUID(), amountText: item.amount ? formatInputMoney(item.amount) : '', pending });
    setItems([...result.items.map(item => editable(item, false)), ...result.pending.map(item => editable(item, true))]);
    setShowInput(!(result.items.length||result.pending.length));
    setParsedText(transcript);
    requestAnimationFrame(()=>review.current?.querySelector(".draft-amount-button")?.scrollIntoView({block:"center"}));
    setAmountEdit(null);
    setMessage(result.items.length || result.pending.length ? '尚未入账。点金额、分类或账户可以修改。' : result.message ?? '请补充交易信息。');
  }

  async function saveItems(batch: EditableDraft[]) {
    if (!persisted || editId || savingLock.current || !batch.length || stale || batch.some(item => missing(item).length || item.warnings.some(w => w.includes('转账')))) return;
    savingLock.current = true;
    setSaving(true);
    let saved = 0;
    try {
      for (const item of batch) {
        const didSave = await onSubmit({ submissionKey:"voice-"+item.id, amount: item.amount, type: item.type, categoryId: item.categoryId, accountId: item.accountId, date: item.date, note: '原文：' + item.sourceText });
        if (!didSave) { setMessage('部分账单未写入；已成功的账单不会重复保存，请重试剩余账单。'); return; }
        saved++;
        setReceipts(old=>[...old,item.sourceText+" · "+formatMoney(item.amount)]);
        setItems(current => current.filter(candidate => candidate.id !== item.id));
      }
      if (items.length === batch.length) { setTranscript(''); setParsedText(''); }
      setMessage('已成功入账 ' + saved + ' 笔。' + (items.length > batch.length ? '其余账单尚未入账。' : ''));
      if(items.length === batch.length)onComplete?.();
    } catch {
      setMessage('写入未完成；保留未保存的账单，已保存的账单不会重复写入。');
    } finally {
      savingLock.current = false;
      setSaving(false);
    }
  }

  function renderDraft(item: EditableDraft, index: number) {
    const errors = missing(item);
    const transfer = item.warnings.some(warning => warning.includes('转账'));
    const category=categories.find(c=>c.id===item.categoryId);
    const hint=paidObject(item.sourceText).split(/[，,。；;\n]|(?:花了?|实付|支付|微信|现金|支付宝)|[\d零〇一二两三四五六七八九十]/)[0].replace(/^(?:今天|中午|晚上|刚才|买了|买|去|打了)+/,'').trim();
    const canRemember=category&&hint.length>=2&&hint.length<=10&&changedCategories.has(item.id)&&!getRecognitionKeywords(category).includes(hint);
    const kind = item.pending ? '待确认' : '待入账';
    return <article className={'voice-draft ' + (item.pending ? 'pending-draft' : '')} key={item.id}>
      <fieldset className="review-summary voice-draft-head" disabled={saving} aria-label="核对这笔账单">
        <AdaptiveSelect value={item.categoryId} onChange={value => updateItem(item.id, { categoryId: value })} options={[{ value: '', label: '请选择分类' }, ...categories.filter(category => category.type === item.type).map(category => ({ value: category.id, label: category.name }))]} ariaLabel={'第 ' + (index + 1) + ' 笔分类'} />
        <button className="draft-amount-button" type="button" onClick={() => setAmountEdit({ id: item.id, initial: item.amountText })} aria-label={'修改' + kind + ' ' + (index + 1) + ' 金额'}><small>{item.type === 'expense' ? '支出' : '收入'}</small><strong className={item.type}>{item.amount ? formatMoney(item.type === 'expense' ? -item.amount : item.amount, { signed: true }) : '设置金额'}</strong></button>
        <AdaptiveSelect value={item.accountId} onChange={value => updateItem(item.id, { accountId: value })} options={[{ value: '', label: item.type === 'income' ? '收入存入哪个账户？' : '用哪个账户付的？' }, ...accounts.map(account => ({ value: account.id, label: account.name }))]} ariaLabel={'第 ' + (index + 1) + ' 笔支付方式'} />
        <button className="icon-button danger" type="button" disabled={saving} onClick={() => setItems(current => current.filter(candidate => candidate.id !== item.id))} title="移除这笔" aria-label={'移除' + kind + ' ' + (index + 1)}><Trash2 size={14} /></button>
      </fieldset>
      {receipts.length>0 && <div>{editId===item.id ? <><textarea aria-label="剩余这笔的原文" value={editText} onChange={e=>setEditText(e.target.value)}/><button type="button" disabled={saving} onClick={()=>{const r=parseVoiceLedger(editText,categories,accounts);const rows=[...r.items,...r.pending];if(rows.length!==1){setMessage('请每次只修改一笔');return;}const d=rows[0];updateItem(item.id,{...d,amountText:formatInputMoney(d.amount),pending:!!d.warnings.length});setEditId('');}}>重新识别这笔</button><button onClick={()=>setEditId('')}>取消修改</button></> : <button className="text-button" disabled={saving} onClick={()=>{setEditText(item.sourceText);setEditId(item.id);}}>修改剩余这笔原文</button>}</div>}
      <p className="draft-source">原文：{item.sourceText}</p>
      {item.warnings.some(needsFractionChoice)&&<div role="group" aria-label="核对小数金额" className="button-row">
        {fractionChoices(item.sourceText).map(cents=><button key={cents} className="button secondary" type="button" disabled={saving} onClick={()=>confirmAmount(item.id,cents)}>是 {formatMoney(cents)}</button>)}
        <button className="text-button" type="button" disabled={saving} onClick={()=>setAmountEdit({id:item.id,initial:''})}>手动填写金额</button>
      </div>}
      <fieldset className="voice-draft-fields" disabled={saving}>
        <label>日期<input type="date" value={item.date} onChange={event => updateItem(item.id, { date: event.target.value })} /></label>
        <label>类型<AdaptiveSelect value={item.type} onChange={value => updateItem(item.id, { type: value as VoiceLedgerDraft['type'], categoryId: '' })} options={[{ value: 'expense', label: '支出' }, { value: 'income', label: '收入' }]} ariaLabel={'第 ' + (index + 1) + ' 笔类型'} /></label>
      </fieldset>
      {canRemember&&<button type="button" className="text-button" disabled={saving} onClick={async()=>{
        if(await useLedgerStore.getState().updateCategory({...category,recognitionKeywords:[...getRecognitionKeywords(category),hint]},category))setMessage('已记住：“'+hint+'”推荐为'+category.name);
      }}>以后“{hint}”记作{category.name}</button>}
      {changedCategories.has(item.id)&&categories.some(c=>c.id===item.categoryId)&&<button className="text-button" type="button" disabled={saving} onClick={()=>setKeywordCategory(categories.find(c=>c.id===item.categoryId)!)}>为这个分类设置识别词</button>}
      {item.pending ? <p className="voice-warning">{item.warnings.filter(w => !['请确认支付方式','请确认分类','请补全有效金额'].includes(w)).join('；')}{transfer ? ' 请使用手动转账。' : ''}</p> : null}
      {errors.length ? <p className="voice-warning">{errors.join('；')}</p> : null}
      {item.pending ? <button className="button secondary" type="button" disabled={!persisted || !!editId || saving || stale || errors.length > 0 || transfer} onClick={() => void saveItems([item])}><Check size={15} />核对无误，确认这笔入账</button> : null}
    </article>;
  }

  return <section className="voice-entry">
    {!persisted&&<p role="alert">未能保存待处理内容。请复制原文或腾出本机空间。当前内容尚未入账。</p>}
    {!showInput&&<button type="button" className="text-button" onClick={()=>setShowInput(true)}>{receipts.length?'查看原文':'查看或修改原文'}</button>}
    <div hidden={!showInput}><label className="voice-result-label"><Mic size={15}/>识别文字 · 可以修改</label>
    <textarea readOnly={receipts.length>0} ref={input} rows={3} value={transcript} disabled={saving} onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)} onChange={event => setTranscript(event.target.value)} placeholder="也可输入文字或使用输入法麦克风" aria-label="记账文本" />
    <p className="voice-privacy-note">本机识别，不上传录音。请核对金额、日期和账户；确认后才入账。</p>
    <div className="voice-entry-actions"><button className="button secondary" type="button" onClick={generate} disabled={saving || composing || !!receipts.length || !transcript.trim()}><Wand2 size={15} />生成账单</button></div></div>
    {receipts.length>0 && <p role="status">已入账 {receipts.length} 笔：{receipts.join("；")}。只需修改剩余项目。</p>}
    {stale ? <p className="voice-warning">文本已修改，请重新生成账单后再确认入账。</p> : null}
    {message ? <p className="voice-status" role="status"><CircleAlert size={14} />{message}</p> : null}
    {items.length ? <div ref={review} className="voice-review">
      <p className="voice-review-counts">共 {items.length+receipts.length} 笔 · 已入账 {receipts.length} · 可核对 {ready.length} · 待补充或确认 {pending.length}</p>
      {ready.length ? <><h4>待入账 · {ready.length} 笔</h4>{ready.map(renderDraft)}</> : null}
      {pending.length ? <><h4>待确认 · {pending.length} 项（不会自动入账）</h4>{pending.map(renderDraft)}</> : null}
      {ready.length ? <button className="button primary voice-save" type="button" onClick={() => void saveItems(ready)} disabled={!persisted || !!editId || saving || stale || ready.some(item => missing(item).length > 0)}><Check size={15} />{saving ? '入账中' : '确认入账 ' + ready.length + ' 笔'}</button> : null}
    </div> : null}
    {amountEdit ? <AmountKeypad key={amountEdit.id} initialValue={amountEdit.initial} onCancel={() => setAmountEdit(null)} onConfirm={amount => { confirmAmount(amountEdit.id,amount); setAmountEdit(null); }} /> : null}
    {keywordCategory&&<CategoryEditor key={keywordCategory.id} category={keywordCategory} categories={categories} onCancel={()=>setKeywordCategory(null)} onSave={async category=>{if(!(await useLedgerStore.getState().updateCategory(category,keywordCategory))){const message=useLedgerStore.getState().error;await useLedgerStore.getState().loadAll();throw Error(message||'保存失败');}setKeywordCategory(null);}}/>}
  </section>;
}
