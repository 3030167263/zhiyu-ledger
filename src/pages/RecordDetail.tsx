import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useNavigate,useParams} from 'react-router-dom';
import {X} from 'lucide-react';
import {TransactionForm} from '../components/TransactionForm';
import {useLedgerStore} from '../stores/ledgerStore';
import {ledgerRepository} from '../repositories/ledgerRepositorySelector';
import type {Transaction} from '../types';

export function RecordDetail() {
  const {recordId}=useParams(),navigate=useNavigate();
  const {accounts,categories,updateTransaction}=useLedgerStore();
  const [record,setRecord]=useState<Transaction|null>(null),[message,setMessage]=useState('正在读取这笔账单…');
  const layer=useRef<HTMLDivElement>(null),dialog=useRef<HTMLElement>(null);
  useEffect(()=>{
    let disposed=false;
    void (ledgerRepository.getTransactionById ? ledgerRepository.getTransactionById(recordId ?? '') : ledgerRepository.getTransactions().then(rows=>rows.find(r=>r.id===recordId)))
      .then(row=>{if(disposed)return;if(row){setRecord(row);setMessage('');}else setMessage('这笔账单已删除或不存在。');})
      .catch(()=>{if(!disposed)setMessage('账单读取失败，请返回账单页重新读取。');});
    return()=>{disposed=true;};
  },[recordId]);
  useEffect(()=>{
    const prior=document.body.style.overflow,previous=document.activeElement as HTMLElement|null;document.body.style.overflow='hidden';
    const viewport=window.visualViewport;
    const fit=()=>{if(layer.current&&viewport){layer.current.style.top=viewport.offsetTop+'px';layer.current.style.bottom='auto';layer.current.style.height=viewport.height+'px';}};
    fit();dialog.current?.focus({preventScroll:true});viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('.amount-keypad-layer,.adaptive-select-layer'))navigate('/bills',{replace:true});};
    window.addEventListener('keydown',escape);return()=>{document.body.style.overflow=prior;window.removeEventListener('keydown',escape);viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);previous?.focus({preventScroll:true});};
  },[navigate]);
  const close=()=>navigate('/bills',{replace:true});
  return createPortal(<div className="modal-backdrop payment-detail-layer" ref={layer}><section className="modal" ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="账单详情" data-record-id={recordId}
    onKeyDown={event=>{if(event.key!=='Tab'||event.defaultPrevented||document.querySelectorAll('[role="dialog"][aria-modal="true"]').length>1)return;const controls=[...dialog.current!.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),textarea:not([disabled])')];const index=controls.indexOf(document.activeElement as HTMLElement);if(index<0||(!event.shiftKey&&index===controls.length-1)||(event.shiftKey&&index===0)){event.preventDefault();controls[event.shiftKey?controls.length-1:0]?.focus();}}}>
    <div className="panel-title"><h2>账单详情</h2><button className="icon-button" onClick={close} aria-label="关闭账单详情"><X size={20}/></button></div>
    {message?<p role="status">{message}</p>:record&&<TransactionForm key={record.id} accounts={accounts} categories={categories} initial={record}
      onCancel={close} onSubmit={async (draft,expected)=>{const saved=await updateTransaction(record.id,draft,expected!);if(saved)close();return saved;}}/>}
  </section></div>,document.body);
}
