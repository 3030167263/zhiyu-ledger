import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useLocation} from 'react-router-dom';
import {Mic,Square,X} from 'lucide-react';
import {VoiceSession,errorMessage,type VoiceState} from './voiceSession';
import {speechPort} from './platform/speech';
import type {SpeechPort} from './platform/types';
import {useLedgerStore} from '../../stores/ledgerStore';
import {VoiceEntry} from '../../components/VoiceEntry';
import {keepVoiceButton,normalizeVoiceButton,placeVoiceButton,readVoicePosition,voicePositionKey,type VoiceBounds,type VoicePosition} from './floatingPosition';
import {freshDraft,forgetDraft,writeDraft,listDrafts,reconcileDrafts,resumeDraft,type PendingDraft} from './pendingDrafts';
import './floating-voice.css';

const idle:VoiceState={phase:'idle',text:'',message:'长按录音，拖动调整位置',rmsDb:null,sessionId:null};
interface Gesture {id:number; x:number;y:number;origin:VoicePosition;dragging:boolean;recording:boolean}
/** An in-app control, never a system overlay. All financial writes use VoiceEntry. */
export function FloatingVoiceEntry({port=speechPort}:{port?:SpeechPort}){
 const {pathname}=useLocation();
 const accounts=useLedgerStore(s=>s.accounts),categories=useLedgerStore(s=>s.categories),onSubmit=useLedgerStore(s=>s.addTransaction);
 const [supported,setSupported]=useState(false),[state,setState]=useState(idle),[position,setPosition]=useState({x:12,y:120}),[dragging,setDragging]=useState(false),[blocked,setBlocked]=useState(false),[smallViewport,setSmallViewport]=useState(false);
 const [result,setResult]=useState<PendingDraft|null>(null),[open,setOpen]=useState(false),[saving,setSaving]=useState(false),[discard,setDiscard]=useState(false),[notice,setNotice]=useState('');
 const [savedPosition]=useState(readVoicePosition);
 const [hintVisible,setHintVisible]=useState(false);
 const controller=useRef<VoiceSession|null>(null),gesture=useRef<Gesture|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),normalized=useRef(savedPosition),coordinates=useRef(position),bounds=useRef<VoiceBounds>({left:12,top:12,right:12,bottom:120}),mounted=useRef(false),generation=useRef(0);
 const [persisted,setPersisted]=useState(true);
 useEffect(()=>{
   try{reconcileDrafts(new Set(useLedgerStore.getState().transactions.map(t=>t.id)));}catch{setNotice('待处理内容未能更新，请检查本机空间');}
 },[]);
 useEffect(()=>{
   const resume=(e:Event)=>{if(open||gesture.current||['recognizing','requestingPermission','preparing','listening'].includes(controller.current?.getSnapshot().phase??''))return;
     const d=listDrafts().rows.find(row=>row.id===(e as CustomEvent<string>).detail);
     if(d){setResult(d);setDiscard(false);setOpen(true);}
   };
   window.addEventListener(resumeDraft,resume);return()=>window.removeEventListener(resumeDraft,resume);
 },[open]);
 const dialog=useRef<HTMLElement>(null),layer=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 function stopTimer(){if(timer.current!==null)clearTimeout(timer.current);timer.current=null;}
 function abort(message='已取消，本次不会记账'){stopTimer();gesture.current=null;generation.current++;setDragging(false);controller.current?.cancel(message);}
 useEffect(()=>{setHintVisible(true);if(['preparing','listening','recognizing','requestingPermission'].includes(state.phase))return;const hide=setTimeout(()=>setHintVisible(false),3200);return()=>clearTimeout(hide);},[notice,state.phase,state.message]);
 useEffect(()=>{
  mounted.current=true;let live=true;
  const session=new VoiceSession({port,onFinal:event=>{if(!live)return;gesture.current=null;if(!event.text?.trim())return;const d=freshDraft(event.sessionId,event.text);try{writeDraft(d);}catch{setPersisted(false);}setResult(d);setDiscard(false);setOpen(true);}});controller.current=session;
  const unsubscribe=session.subscribe(()=>{if(live)setState(session.getSnapshot());});
  void port.getCapabilities({mode:'localSmall'}).then(c=>{if(live)setSupported(c.supported&&!!c.localModelBundled);}).catch(()=>undefined);
  const leave=()=>{stopTimer();gesture.current=null;generation.current++;setDragging(false);session.background();};
  const visibility=()=>{if(document.hidden)leave();};document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',leave);
  return()=>{live=false;mounted.current=false;generation.current++;stopTimer();unsubscribe();session.dispose();if(controller.current===session)controller.current=null;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',leave);};
 },[port]);
 useEffect(()=>{if(gesture.current||['preparing','listening','recognizing','requestingPermission'].includes(controller.current?.getSnapshot().phase??''))abort('已切换页面，本次不会录音');},[pathname]);
 useEffect(()=>{
  function fit(){
   const v=window.visualViewport,w=v?.width??innerWidth,h=v?.height??innerHeight,l=v?.offsetLeft??0,t=v?.offsetTop??0;
   const style=getComputedStyle(document.documentElement),inset=(side:string)=>parseFloat(style.getPropertyValue('--app-native-safe-'+side))||0;
   const b={left:l+inset('left')+12,top:t+inset('top')+12,right:l+w-inset('right')-68,bottom:t+h-inset('bottom')-68};
   const nav=document.querySelector('.sidebar'),r=nav?.getBoundingClientRect();
   if(nav&&r&&getComputedStyle(nav).position==='fixed'){
    if(r.width>w*.6&&r.top>t)b.bottom=Math.min(b.bottom,r.top-68);
    else if(r.height>h*.6&&r.right<w*.5)b.left=Math.max(b.left,r.right+12);
   }
   b.right=Math.max(b.left,b.right);b.bottom=Math.max(b.top,b.bottom);bounds.current=b;setSmallViewport(h<112||w<100);
   const next=placeVoiceButton(normalized.current,b);coordinates.current=next;setPosition(next);
   if(gesture.current)abort('屏幕范围已变化，请重新按住录音');
   if(layer.current){layer.current.style.top=t+'px';layer.current.style.left=l+'px';layer.current.style.width=w+'px';layer.current.style.height=h+'px';}
  }
  fit();window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);window.visualViewport?.addEventListener('scroll',fit);
  return()=>{window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('scroll',fit);};
 },[]);
 useEffect(()=>{
  const scan=()=>setBlocked([...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')].some(e=>e.getClientRects().length>0));
  scan();const observer=new MutationObserver(scan);observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-modal','hidden','role']});return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!open)return;const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;
  const v=window.visualViewport;if(layer.current){layer.current.style.top=(v?.offsetTop??0)+'px';layer.current.style.left=(v?.offsetLeft??0)+'px';layer.current.style.width=(v?.width??innerWidth)+'px';layer.current.style.height=(v?.height??innerHeight)+'px';}
  const appRoot=document.getElementById('root'),wasInert=appRoot?.inert??false;if(appRoot)appRoot.inert=true;
  document.body.style.overflow='hidden';dialog.current?.focus({preventScroll:true});
  return()=>{if(appRoot)appRoot.inert=wasInert;document.body.style.overflow=overflow;previous?.focus({preventScroll:true});};
 },[open]);
 async function record(id:number){
  const current=gesture.current;if(!current||current.id!==id||current.dragging)return;
  if(!supported){gesture.current=null;setNotice('本机录音需在Android App中使用；可轻点按钮输入文字记账。');return;}
  current.recording=true;const token=++generation.current;setNotice('正在准备本机录音…');
  try{
   // Only this deliberate long press enables the already chosen local engine.
   const settings=await port.getSettings();if(!mounted.current||token!==generation.current||gesture.current!==current)return;
   if(!settings.localEnabled)await port.configure({enabled:settings.enabled,allowSystemRecognition:settings.allowSystemRecognition,localEnabled:true});
   if(!mounted.current||token!==generation.current||gesture.current!==current)return;
   setNotice('');void controller.current?.press(id,'localSmall');
  }catch(error){if(mounted.current&&token===generation.current){gesture.current=null;setNotice(errorMessage(error,'localSmall'));}}
 }
 function finish(id:number){
  const g=gesture.current;if(!g||g.id!==id)return;stopTimer();gesture.current=null;generation.current++;
  if(g.dragging){setDragging(false);normalized.current=normalizeVoiceButton(coordinates.current,bounds.current);try{localStorage.setItem(voicePositionKey,JSON.stringify(normalized.current));setNotice('位置已保存');}catch{setNotice('本次位置可用，但保存失败，下次可能恢复默认位置');}}
  else if(g.recording){setNotice('');controller.current?.release(id);}
  else{setNotice('长按圆形按钮录音；也可在这里输入文字。');setResult(freshDraft(crypto.randomUUID()));setDiscard(false);setOpen(true);}
 }
 const active=['preparing','listening','recognizing','requestingPermission'].includes(state.phase);
 const close=()=>{if(!saving&&persisted){setOpen(false);setResult(null);setDiscard(false);if(result&&listDrafts().rows.some(d=>d.id===result.id))setNotice('已存到首页「待处理」，可以继续录音');}};
 const remove=()=>{if(!result)return false;try{forgetDraft(result.id);return true;}catch{setNotice('待处理内容未能移除');return false;}};
 const showButton=!blocked&&!open&&!smallViewport;
 return createPortal(<>
  {showButton&&<div className="floating-voice-anchor" style={{left:position.x,top:position.y}} data-dragging={dragging||undefined}>
   <button ref={button} type="button" className="floating-voice-button voice-liquid" aria-label="长按录音，拖动调整位置" data-phase={state.phase} disabled={state.phase==='recognizing'||state.phase==='requestingPermission'}
    onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,origin:coordinates.current,dragging:false,recording:false};stopTimer();timer.current=setTimeout(()=>void record(e.pointerId),320);}}
    onPointerMove={e=>{const g=gesture.current;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(g.recording){if(dy<=-64)abort();return;}if(g.dragging||Math.hypot(dx,dy)>8){g.dragging=true;stopTimer();setDragging(true);const next=keepVoiceButton({x:g.origin.x+dx,y:g.origin.y+dy},bounds.current);coordinates.current=next;setPosition(next);}}}
    onPointerUp={e=>finish(e.pointerId)} onPointerCancel={()=>abort()} onLostPointerCapture={e=>{if(gesture.current?.id===e.pointerId)abort();}}
    onKeyDown={e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat){e.preventDefault();gesture.current={id:-1,x:0,y:0,origin:coordinates.current,dragging:false,recording:false};void record(-1);}if(e.key==='Escape')abort();const moves:Record<string,VoicePosition>={ArrowLeft:{x:-12,y:0},ArrowRight:{x:12,y:0},ArrowUp:{x:0,y:-12},ArrowDown:{x:0,y:12}};if(e.altKey&&moves[e.key]&&!active){e.preventDefault();const d=moves[e.key],next=keepVoiceButton({x:coordinates.current.x+d.x,y:coordinates.current.y+d.y},bounds.current);coordinates.current=next;setPosition(next);normalized.current=normalizeVoiceButton(next,bounds.current);try{localStorage.setItem(voicePositionKey,JSON.stringify(normalized.current));}catch{setNotice('位置未能保存');}}}}
    onKeyUp={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();finish(-1);}}} onBlur={()=>{if(gesture.current?.id===-1)abort();}}>
    <span className="voice-liquid-shine" aria-hidden="true"/>{state.phase==='listening'?<Square size={22} fill="currentColor"/>:<Mic size={25}/>}<span className="voice-orbit" aria-hidden="true"/>
   </button>
   {(active||hintVisible&&(notice||state.phase==='error'||state.phase==='cancelled'))&&<div className="floating-voice-hint" style={{left:Math.max(12-position.x,Math.min(0,(window.visualViewport?.width??innerWidth)-position.x-262)),...(position.y<150?{top:68,bottom:'auto'}:{})}} role="status">{notice||state.message}{state.phase==='listening'&&state.text&&<small>{state.text}</small>}</div>}
  </div>}
  {result&&<div ref={layer} hidden={!open} className="voice-result-layer" inert={!open}>
   <button type="button" className="voice-result-backdrop" aria-label="关闭并保留识别结果" disabled={saving||!persisted} onClick={close}/>
   <section ref={dialog} tabIndex={-1} role={open?'dialog':undefined} aria-modal={open?true:undefined} aria-label="语音识别结果" className="voice-result-sheet voice-liquid" onKeyDown={e=>{
    if(!dialog.current?.contains(e.target as Node))return;
    if(e.key==='Escape'&&!saving){e.preventDefault();close();}
    if(e.key==='Tab'){const nodes=[...dialog.current.querySelectorAll<HTMLElement>('button:not([disabled]),textarea:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter(n=>n.getClientRects().length);if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
   }}>
    <span className="voice-liquid-shine" aria-hidden="true"/>
    <header><div><span className="section-kicker">本机语音</span><h2>识别结果</h2></div><button className="icon-button" type="button" aria-label="关闭并保留结果" disabled={saving||!persisted} onClick={close}><X size={21}/></button></header>
    <div className="voice-result-content"><VoiceEntry key={result.id} accounts={accounts.filter(a=>!a.archived)} categories={categories} onSubmit={onSubmit} draft={result} onPersistChange={setPersisted} onBusyChange={setSaving} onComplete={()=>{remove();setOpen(false);setResult(null);setNotice('');}}/></div>
    <footer>{discard?<><span>放弃本次未入账内容？</span><div className="button-row"><button className="button secondary" disabled={saving} onClick={()=>setDiscard(false)}>继续核对</button><button className="button secondary" disabled={saving} onClick={()=>{if(!remove())return;setOpen(false);setResult(null);setNotice('已放弃本次识别，可重新长按录音');setDiscard(false);}}>确认放弃</button></div></>:<><button className="text-button" disabled={saving} onClick={()=>setDiscard(true)}>放弃本次结果</button><button className="button secondary" disabled={saving||!persisted} onClick={close}>收起，稍后处理</button></>}</footer>
   </section>
  </div>}
 </>,document.body);
}
