import {useEffect,useState} from 'react';
import {draftChange,listDrafts,resumeDraft} from './pendingDrafts';

export function PendingEntries(){
  const [data,setData]=useState(listDrafts);
  useEffect(()=>{const refresh=()=>setData(listDrafts());refresh();window.addEventListener(draftChange,refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener(draftChange,refresh);window.removeEventListener('storage',refresh);};},[]);
  if(!data.rows.length&&!data.unreadable)return null;
  const texts=data.rows.filter(d=>!d.items.length).length,bills=data.rows.reduce((n,d)=>n+d.items.length,0);
  return <details className="pending-entries"><summary>待处理：{[texts&&texts+' 段文字',bills&&bills+' 笔账单'].filter(Boolean).join(' · ')||'请检查本机存储'}</summary>
    {data.unreadable&&<p role="alert">部分待处理内容暂时无法读取。原数据未修改。</p>}
    {data.rows.map(d=><button type="button" key={d.id} onClick={()=>window.dispatchEvent(new CustomEvent(resumeDraft,{detail:d.id}))}>
      <span>{d.transcript}</span><small>{d.items.length?d.items.length+' 笔待核对':'待生成'} · 继续处理 ›</small></button>)}
  </details>;
}
