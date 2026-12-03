import {useCallback,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Link} from 'react-router-dom';
import {ArrowLeft,X} from 'lucide-react';
import {androidHistory,legacyPort,type NativeCandidate} from './port';
import {submitReviewed} from './manualCommit';
import {candidateDraft} from './manualCommit';
import {useLedgerStore} from '../../stores/ledgerStore';
import {AdaptiveSelect} from '../../components/AdaptiveSelect';
import {AmountKeypad} from '../../components/AmountKeypad';
import {formatMoney,formatInputMoney} from '../../utils/money';
import type {TransactionDraft} from '../../types';
import './review.css';

const riskText:Record<string,string>={ambiguous_amount:'存在多个金额',missing_amount:'金额未确定',invalid_amount:'金额格式不可靠',actual_payment_unclear:'优惠和实付尚未区分',missing_account:'支付账户未确定',missing_category:'分类未确定',category_conflict:'分类关键词有冲突',missing_order:'缺少可信订单标识',possible_duplicate:'可能与另一笔重复',unverified_source:'来源版本尚未验证',manual_only_kind:'交易类型需要人工处理',manual_ocr_review:'本机截图识别，全部字段需核对',historical_import:'历史账单导入，可能已经记过',unknown_currency:'未识别出人民币标记',missing_source_time:'缺少付款日期',invalid_source_time:'付款日期未确认',ambiguous_source_time:'存在多个交易日期',page_kind_mismatch:'识别标题与所选页面类型不同',ocr_order_needs_review:'订单标识来自OCR，可能存在误识别'};
function useVisibleDialog(layer:React.RefObject<HTMLDivElement|null>,dialog:React.RefObject<HTMLElement|null>) {
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';const viewport=window.visualViewport;
    const fit=()=>{if(layer.current&&viewport){layer.current.style.top=viewport.offsetTop+'px';layer.current.style.bottom='auto';layer.current.style.height=viewport.height+'px';}};
    fit();dialog.current?.focus({preventScroll:true});viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);
    return()=>{document.body.style.overflow=overflow;viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);previous?.focus({preventScroll:true});};
  },[layer,dialog]);
}
export function CandidateReview({candidate,onClose,onSaved}:{candidate:NativeCandidate;onClose:()=>void;onSaved:(message:string)=>void}) {
  riskText.currency_defaulted='使用默认币种：人民币，并非OCR识别结果';
  const {accounts:allAccounts,categories,transactions}=useLedgerStore(),accounts=allAccounts.filter(a=>!a.archived),initial=candidateDraft(candidate);
  const [draft,setDraft]=useState<TransactionDraft>({...initial,accountId:accounts.some(a=>a.id===initial.accountId)?initial.accountId:'',categoryId:categories.some(c=>c.id===initial.categoryId&&c.type===initial.type)?initial.categoryId:''});
  const [keypad,setKeypad]=useState(false),[checked,setChecked]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const ocr=candidate.evidenceTypes?.includes('local_ocr');
  const [currencyConfirmed,setCurrencyConfirmed]=useState(candidate.currency==='CNY'),[duplicateReviewed,setDuplicateReviewed]=useState(false);
  const similar=ocr&&transactions.some(t=>t.date===draft.date&&t.amount===draft.amount&&t.type===draft.type);
  const lock=useRef(false),layer=useRef<HTMLDivElement>(null),dialog=useRef<HTMLElement>(null);useVisibleDialog(layer,dialog);
  function revise(patch:Partial<TransactionDraft>){setDraft(previous=>({...previous,...patch}));setChecked(false);if(ocr)setDuplicateReviewed(false);}
  async function save(){if(lock.current||!checked)return;lock.current=true;setSaving(true);setError('');
    try{const result=await submitReviewed(candidate,draft,{currencyConfirmed,duplicateReviewed});onSaved(result.acknowledgementPending?'已记入账本，队列确认待重试。不要重复录入。':result.refreshFailed?'已记入账本，页面刷新待重试。不要重复录入。':result.newlyCreated?'已记入账本。':'这笔已经处理，没有重复入账。');onClose();}
    catch(cause){setError(cause instanceof Error?cause.message:'保存失败，未保存输入已保留；处理中请等待60秒后刷新。');}
    finally{lock.current=false;setSaving(false);}}
  return createPortal(<div className="modal-backdrop smart-dialog-layer" ref={layer}><section className="modal smart-review" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="核对识别账单"
    onKeyDown={event=>{if(event.defaultPrevented||document.querySelectorAll('[role="dialog"][aria-modal="true"]').length>1)return;if(event.key==='Escape'&&!saving)onClose();if(event.key==='Tab'){const controls=[...dialog.current!.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea')];const index=controls.indexOf(document.activeElement as HTMLElement);if(index<0||(!event.shiftKey&&index===controls.length-1)||(event.shiftKey&&index===0)){event.preventDefault();controls[event.shiftKey?controls.length-1:0]?.focus();}}}}>
    <div className="panel-title"><h2>核对识别账单</h2><button className="icon-button" disabled={saving} onClick={onClose} aria-label="取消核对"><X size={20}/></button></div>
    <div className="smart-review-content">
    <p className="hint-text">{candidate.sourceApp==='wechat'?'微信':'支付宝'} · {candidate.merchant || '商户未提供'} · 尚未入账</p>
    <button className="smart-review-amount" type="button" disabled={saving} onClick={()=>setKeypad(true)} aria-label="修改识别金额">{draft.amount>0?(currencyConfirmed?formatMoney(draft.amount):formatInputMoney(draft.amount)+'（币种待确认）'):'点击补全金额'}</button>
    <p className="hint-text">{candidate.occurredAtSource==='observed'?'付款页面未提供日期，下面为观察日期，请核对。':'日期来自付款页面，请核对。'}</p>
    {candidate.riskFlags.length>0&&<p className="smart-risk">{candidate.riskFlags.map(r=>riskText[r] ?? '识别信息需要核对').join('；')}</p>}
    {candidate.currency!=='CNY'&&<label className="smart-check"><input type="checkbox" checked={currencyConfirmed} disabled={saving} onChange={event=>{setCurrencyConfirmed(event.target.checked);setChecked(false);}}/>我确认实际交易币种为人民币（OCR未确认）</label>}
    {ocr&&<><p className="smart-risk">{similar?'账本中存在同一天、同金额、同收支的记录，请先检查是否已记过。':'截图可能是历史账单；请先查看账本，避免重复导入。'}</p><label className="smart-check"><input type="checkbox" checked={duplicateReviewed} disabled={saving} onChange={event=>{setDuplicateReviewed(event.target.checked);setChecked(false);}}/>我已检查账本，确认本次不是重复记账</label></>}
    <div className="smart-review-fields">
      <label>收支<AdaptiveSelect value={draft.type} onChange={value=>revise({type:value as 'expense'|'income',categoryId:''})} options={[{value:'expense',label:'支出'},{value:'income',label:'收入'}]} ariaLabel="识别账单收支类型"/></label>
      <label>分类<AdaptiveSelect value={draft.categoryId} onChange={categoryId=>revise({categoryId})} options={categories.filter(c=>c.type===draft.type).map(c=>({value:c.id,label:c.name}))} ariaLabel="识别账单分类" placeholder="请选择分类"/></label>
      <label>支付账户<AdaptiveSelect value={draft.accountId} onChange={accountId=>revise({accountId})} options={accounts.map(a=>({value:a.id,label:a.name}))} ariaLabel="识别账单支付账户" placeholder="请选择实际付款账户"/></label>
      <label>日期<input type="date" value={draft.date} onChange={event=>revise({date:event.target.value})}/></label>
      <label className="smart-full-row">备注<input maxLength={50} value={draft.note ?? ''} onChange={event=>revise({note:event.target.value})}/></label>
    </div>
    <label className="smart-check"><input type="checkbox" checked={checked} disabled={saving} onChange={event=>setChecked(event.target.checked)}/>我已核对金额、收支、日期、分类和实际付款账户</label>
    {error&&<p className="smart-risk" role="alert">{error} 失败时保留输入；若正在处理，请60秒后刷新重试。</p>}
    </div>
    <div className="button-row"><button className="button secondary" disabled={saving} onClick={onClose}>取消</button><button className="button primary" disabled={saving||!checked||!currencyConfirmed||ocr&&!duplicateReviewed||!draft.accountId||!draft.categoryId||draft.amount<=0} onClick={()=>void save()}>{saving?'正在保存…':'确认入账'}</button></div>
    {keypad&&<AmountKeypad initialValue={draft.amount>0?formatInputMoney(draft.amount):''} onCancel={()=>setKeypad(false)} onConfirm={amount=>{revise({amount});setKeypad(false);}}/>}
  </section></div>,document.body);
}


export function LegacyReviewLink(){
  const [show,setShow]=useState(false);
  useEffect(()=>{let alive=true;if(androidHistory)void legacyPort.listCandidates({limit:1}).then(p=>{if(alive)setShow(p.items.length>0);}).catch(()=>{if(alive)setShow(true);});return()=>{alive=false;};},[]);
  return show?<Link to="/settings/legacy-review" className="data-management-link"><span><strong>旧版待核对记录</strong><small>仅处理已有记录，不会新增或自动入账</small></span></Link>:null;
}
export function LegacyReview(){
  const [items,setItems]=useState<NativeCandidate[]>([]),[cursor,setCursor]=useState<string|undefined>(),[back,setBack]=useState<(string|undefined)[]>([]),[next,setNext]=useState<string|null>(null);
  const [review,setReview]=useState<NativeCandidate|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
  const version=useRef(0);
  const reload=useCallback(async()=>{
    const id=++version.current;
    try{const p=androidHistory?await legacyPort.listCandidates({limit:20,cursor}):{items:[],nextCursor:null};if(id!==version.current)return;setItems(p.items);setNext(p.nextCursor);setLoaded(true);}
    catch{if(id===version.current){setLoaded(false);setMessage('历史记录暂时无法读取，请刷新重试。');}}
  },[cursor]);
  useEffect(()=>{void reload();return()=>{version.current++;};},[reload]);
  async function ignore(c:NativeCandidate){if(busy||!window.confirm('忽略这条历史记录？不会修改账本。'))return;setBusy(true);try{await legacyPort.rejectCandidate({candidateId:c.id});setMessage('已忽略，没有入账。');await reload();}catch{setMessage('未能忽略，请刷新重试。');}finally{setBusy(false);}}
  return <div className="smart-bookkeeping"><Link to="/settings" className="text-button"><ArrowLeft size={18}/>返回设置</Link><section className="panel">
    <div className="panel-title"><h1>旧版待核对记录</h1><button className="text-button" onClick={()=>void reload()}>刷新</button></div>
    <p>只保留旧版留下的记录。只有你核对并点「确认入账」才会写入账本。</p>
    {message&&<p role="status">{message}</p>}{loaded&&!items.length&&<p>没有待核对记录。</p>}
    <div className="smart-candidates">{items.map(c=><article key={c.id}><strong>{c.merchant||'对方未提供'}</strong><span>{c.amountMinor===null?'金额待核对':c.currency==='CNY'?formatMoney(c.amountMinor):formatInputMoney(c.amountMinor)+'（币种待确认）'}</span>
      <small>{c.sourceApp==='wechat'?'微信':'支付宝'} · {candidateDraft(c).date} · {c.status==='processing'?'上次操作尚未完成，请稍后刷新':'待核对'}</small>
      <div className="button-row"><button className="button secondary" disabled={busy||c.status==='processing'} onClick={()=>void ignore(c)}>忽略</button>
      {['income','expense'].includes(c.transactionKind)?<button className="button primary" disabled={busy||c.status==='processing'} onClick={()=>setReview(c)}>核对入账</button>:<Link to="/bills" className="button secondary">去普通记账</Link>}</div></article>)}</div>
    {(back.length>0||next)&&<div className="pagination"><button disabled={!back.length} onClick={()=>{setCursor(back[back.length-1]);setBack(back.slice(0,-1));}}>上一页</button><button disabled={!next} onClick={()=>{if(next){setBack([...back,cursor]);setCursor(next);}}}>下一页</button></div>}
    {review&&<CandidateReview candidate={review} onClose={()=>{setReview(null);void reload();}} onSaved={setMessage}/>}
  </section></div>;
}
