import {AccountConflict,balanceText,makeAccountEdit} from '../utils/accountEdit';
import type {AccountEdit} from '../utils/accountEdit';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import type {Account} from '../types';
import {AdaptiveSelect} from './AdaptiveSelect';
import {accountIconOptions} from './AccountBadge';

export function parseBalance(text:string) {
  if(!/^-?\d+(?:\.\d{1,2})?$/.test(text.trim())) throw new Error('余额需为数字，最多两位小数，可为负数');
  const [whole,fraction='']=text.trim().split('.');
  const value=Number(whole+fraction.padEnd(2,'0'));
  if(!Number.isSafeInteger(value)) throw new Error('余额超出可保存范围');
  return value;
}

export function AccountEditor({account,onSave,onCancel,onRemove,deleteReason}:{account:Account;deleteReason:string;onRemove:()=>Promise<boolean>;onSave:(edit:AccountEdit)=>Promise<boolean>;onCancel:()=>void}) {
  const [name,setName]=useState(account.name),[icon,setIcon]=useState(account.icon),[balance,setBalance]=useState(balanceText(account.balance)),[error,setError]=useState(''),[saving,setSaving]=useState(false);
  const [base,setBase]=useState(account),[conflict,setConflict]=useState<AccountConflict|null>(null);
  const [confirmDelete,setConfirmDelete]=useState(false);
  const layer=useRef<HTMLDivElement>(null),sheet=useRef<HTMLElement>(null),lock=useRef(false);
  useEffect(()=>{
    const focus=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
    focus?.blur();document.body.style.overflow='hidden';sheet.current?.focus({preventScroll:true});
    const viewport=window.visualViewport;
    const fit=()=>{if(layer.current && viewport){layer.current.style.top=`${viewport.offsetTop}px`;layer.current.style.height=`${viewport.height}px`;}};
    fit();viewport?.addEventListener('resize',fit);viewport?.addEventListener('scroll',fit);
    return()=>{document.body.style.overflow=overflow;viewport?.removeEventListener('resize',fit);viewport?.removeEventListener('scroll',fit);focus?.focus({preventScroll:true});};
  },[]);
  async function save(){
    if(lock.current)return;
    try{
      if(!name.trim())throw new Error('请填写账户名称');
      const amount=parseBalance(balance);lock.current=true;setSaving(true);setError('');
      if(await onSave(makeAccountEdit(base,{name:name.trim(),icon,balance:amount})))onCancel();
      else setError('保存失败，未保存的输入已保留，请查看页面错误提示');
    }catch(cause){
      if(cause instanceof AccountConflict){
        const latest=cause.current;
        // Retain the user's changes. Refresh fields they never touched.
        if(name.trim()===base.name)setName(latest.name);
        if(icon===base.icon)setIcon(latest.icon);
        if(parseBalance(balance)===base.balance)setBalance(balanceText(latest.balance));
        setBase(latest);setConflict(cause);
      } else setError(cause instanceof Error?cause.message:'保存失败');
    }
    finally{lock.current=false;setSaving(false);}
  }
  return createPortal(<div className="category-editor-layer" ref={layer}><button className="category-editor-backdrop" aria-label="取消账户编辑" disabled={saving} onClick={onCancel}/><section className="category-editor" ref={sheet} tabIndex={-1} role="dialog" aria-modal="true" aria-label="编辑账户" onKeyDown={event=>{
    if(event.key==='Escape'&&!saving)onCancel();
    if(event.key==='Tab'){const controls=[...sheet.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)')];const index=controls.indexOf(document.activeElement as HTMLElement);if(index<0||(!event.shiftKey&&index===controls.length-1)||(event.shiftKey&&index===0)){event.preventDefault();controls[event.shiftKey?controls.length-1:0]?.focus();}}
  }}><div className="category-editor-heading"><h2>编辑账户</h2><button className="icon-button" aria-label="取消账户编辑" disabled={saving} onClick={onCancel}><X size={20}/></button></div><div className="category-editor-content account-editor-fields"><label>账户名称<input aria-label="编辑账户名称" value={name} disabled={saving} onChange={e=>setName(e.target.value)}/></label><label>图标<AdaptiveSelect value={icon} onChange={setIcon} options={accountIconOptions.map(o=>({value:o.value,label:o.label}))} ariaLabel="编辑账户图标"/></label><label>当前余额（元）<input aria-label="编辑账户余额" value={balance} inputMode="decimal" disabled={saving} onChange={e=>setBalance(e.target.value)}/></label><p className="hint-text">只改名称或图标不会动余额。主动调整余额不会改写历史账单。</p><details><summary>更多操作</summary>
    {deleteReason?<p>{deleteReason}可在账户列表停用。</p>:confirmDelete?<div role="alert"><p>永久删除「{account.name}」？余额为 0 元，且没有历史账单。删除后不能撤销。</p>
      <button type="button" className="button secondary" onClick={()=>setConfirmDelete(false)}>取消删除</button>
      <button type="button" className="button danger" disabled={saving} onClick={async()=>{if(lock.current)return;lock.current=true;setSaving(true);try{if(!await onRemove())setError('未删除，请检查余额和历史账单。');}finally{lock.current=false;setSaving(false);}}}>确认永久删除</button></div>:
      <button type="button" className="button danger" onClick={()=>setConfirmDelete(true)}>永久删除账户</button>}
    </details>{conflict&&<div role="alert"><strong>账户资料已变化，本次没有保存。</strong>
    {conflict.fields.includes('name')&&<p>最新名称：{base.name}</p>}
    {conflict.fields.includes('icon')&&<p>最新图标：{accountIconOptions.find(o=>o.value===base.icon)?.label ?? base.icon}</p>}
    {conflict.fields.includes('balance')&&<><p>最新余额：{balanceText(base.balance)} 元。请核对上方输入。</p>
    <button className="button secondary" type="button" disabled={saving} onClick={()=>setBalance(balanceText(base.balance))}>采用最新余额</button></>}
    <p>确认后只保存你修改的字段；取消不会写入。</p></div>}{error&&<p role="alert">{error}</p>}</div><div className="category-editor-actions"><button className="button" disabled={saving} onClick={onCancel}>取消</button><button className="button primary" disabled={saving} onClick={()=>void save()}>{saving?'保存中…':conflict?'确认保存修改':'保存账户'}</button></div></section></div>,document.body);
}
