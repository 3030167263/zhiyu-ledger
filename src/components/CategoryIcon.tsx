import type { LucideIcon } from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {groups,rankScenes,sceneByKey,scenes} from './categoryScenes';
import './category-icons.css';
import { BookOpen, Briefcase, Bus, Coffee, Coins, Ellipsis, Film, Gift, HeartPulse, Home, ReceiptText, Shirt, ShoppingBag, Utensils, WalletCards, Zap } from 'lucide-react';
import type { Category } from '../types';

export const categoryIconDefinitions = {
  home: { label: '居住', Icon: Home },
  utilities: { label: '水电', Icon: Zap },
  food: { label: '餐饮', Icon: Utensils },
  commute: { label: '交通', Icon: Bus },
  shopping: { label: '购物', Icon: ShoppingBag },
  clothes: { label: '服饰', Icon: Shirt },
  coffee: { label: '饮食', Icon: Coffee },
  entertainment: { label: '娱乐', Icon: Film },
  medical: { label: '医疗', Icon: HeartPulse },
  study: { label: '学习', Icon: BookOpen },
  work: { label: '工作', Icon: Briefcase },
  gift: { label: '礼物', Icon: Gift },
  income: { label: '收入', Icon: Coins },
  reimburse: { label: '报销', Icon: ReceiptText },
  other: { label: '其他', Icon: Ellipsis },
} satisfies Record<string, { label: string; Icon: LucideIcon }>;

type LegacyKey = keyof typeof categoryIconDefinitions;

const defaultIconById: Record<string, LegacyKey> = {
  'expense-rent': 'home', 'expense-utilities': 'utilities', 'expense-food': 'food',
  'expense-commute': 'commute', 'expense-daily': 'shopping', 'expense-clothes': 'clothes',
  'expense-snacks': 'coffee', 'expense-entertainment': 'entertainment', 'expense-medical': 'medical',
  'expense-study': 'study', 'expense-work': 'work', 'expense-gift': 'gift', 'expense-other': 'other',
  'income-salary': 'income', 'income-redpacket': 'gift', 'income-reimburse': 'reimburse', 'income-other': 'income',
};

const legacyIconMap: Record<string, LegacyKey> = {
  '🏠': 'home', '💧': 'utilities', '🍜': 'food', '🚇': 'commute', '🛒': 'shopping',
  '👕': 'clothes', '☕': 'coffee', '🎬': 'entertainment', '💊': 'medical', '📚': 'study',
  '💼': 'work', '🎁': 'gift', '💸': 'other', '💰': 'income', '🔁': 'reimburse', '📌': 'other',
};

export function getCategoryIconKey(category: Pick<Category, 'id' | 'icon' | 'type'>): string {
  const storedKey = category.icon as LegacyKey;
  if(sceneByKey.has(baseIcon(storedKey)) || baseIcon(storedKey).startsWith("char:"))return storedKey;
  if (Object.hasOwnProperty.call(categoryIconDefinitions,storedKey)) return storedKey;
  const defaultKey = defaultIconById[category.id];
  if (defaultKey) return defaultKey;
  return (Object.hasOwnProperty.call(legacyIconMap,category.icon)?legacyIconMap[category.icon]:null) || (category.type === 'income' ? 'income' : 'other');
}

const baseIcon=(raw:string)=>raw.replace(/~[2-9]\d*$|~1\d+$/,'');
const baseScene=(key:string)=>sceneByKey.get(key)??scenes.find(s=>s.Icon===categoryIconDefinitions[key as LegacyKey]?.Icon);
function glyph(t:string){
  const value=t.trim();const Seg=(Intl as unknown as {Segmenter?:new()=>{segment:(s:string)=>Iterable<{segment:string}>}}).Segmenter;
  return (Seg?[...new Seg().segment(value)][0]?.segment:Array.from(value)[0])||'记';
}
function iconText(raw:string){const key=baseIcon(raw);
  return sceneByKey.get(key)?.label??(key.startsWith('char:')?key.slice(5):categoryIconDefinitions[key as LegacyKey]?.label)??'其他';}
export function recommendIcon(name:string,categories:Category[]):string{
  if(!name.trim())return 'other';
  const occupied=new Set(categories.map(c=>{const k=getCategoryIconKey(c);return baseScene(k)?.key??k;}));
  const ranked=rankScenes(name),best=ranked.filter(x=>x.score===ranked[0]?.score&&x.score>=40);
  const seed=best.find(x=>!occupied.has(x.s.key))?.s.key??best[0]?.s.key??('char:'+glyph(name));
  if(!occupied.has(seed))return seed;
  let n=2;while(occupied.has(seed+'~'+n))n++;return seed+'~'+n;
}

export function CategoryIcon({category,size=16}:{category:Pick<Category,'id'|'icon'|'type'>;size?:number}){
  const raw=getCategoryIconKey(category),key=baseIcon(raw);
  const Icon=sceneByKey.get(key)?.Icon??(Object.hasOwnProperty.call(categoryIconDefinitions,key)?categoryIconDefinitions[key as LegacyKey].Icon:undefined);
  const serial=raw.slice(key.length+1);
  return <span className={'category-icon '+category.type+' category-icon-'+(Icon?key:'letter')} aria-label={iconText(raw)+(serial?' '+serial:'')}>
    {Icon?<Icon size={size} strokeWidth={2} aria-hidden="true"/>:<b style={{fontSize:size}}>{key.slice(5)}</b>}
    {serial&&<sup>{serial}</sup>}
  </span>;
}

const recentsKey='zhiyu.category.recent.v1';
function recent():string[]{try{const keys=JSON.parse(localStorage.getItem(recentsKey)||'[]');return Array.isArray(keys)?keys.filter(k=>sceneByKey.has(k)).slice(0,8):[];}catch{return [];}}
export function CategoryIconPicker({value,onChange,name,categories,category}:{value:string;onChange:(k:string)=>void;name:string;categories:Category[];category?:Category}){
  const dialog=useRef<HTMLDialogElement>(null),search=useRef<HTMLInputElement>(null);
  const [open,setOpen]=useState(false),[q,setQ]=useState(''),[group,setGroup]=useState(-1),[letter,setLetter]=useState(''),[recentKeys,setRecent]=useState(recent);
  useEffect(()=>{if(open){dialog.current?.showModal();}else dialog.current?.close();},[open]);
  const preview={id:category?.id??'',type:category?.type??'expense' as const,icon:value};
  const used=new Set(categories.filter(c=>c.id!==category?.id).map(c=>{const k=getCategoryIconKey(c);return baseScene(k)?.key??k;}));
  function choose(k:string){onChange(k);setOpen(false);
    if(sceneByKey.has(k)){const next=[k,...recentKeys.filter(x=>x!==k)].slice(0,8);setRecent(next);try{localStorage.setItem(recentsKey,JSON.stringify(next));}catch{/* optional convenience */}}
  }
  const results=q.trim()?rankScenes(q).map(x=>x.s):scenes.filter(s=>group===-1||group===s.group);
  const tile=(k:string)=>{const s=sceneByKey.get(k)!;return <button type="button" key={k} className="scene-tile" aria-label={s.label+(used.has(k)?'，已使用':'')} aria-pressed={value===k} onClick={()=>choose(k)}><s.Icon size={22} aria-hidden="true"/><span>{s.label}</span>{used.has(k)&&<small>已用</small>}</button>;};
  return <div className="scene-picker">
    <button type="button" className="scene-trigger" aria-label="更多分类图标" aria-haspopup="dialog" onClick={()=>{setQ('');setGroup(-1);setLetter('');setOpen(true);}}><CategoryIcon category={preview}/><span>{iconText(getCategoryIconKey(preview))} · 选图标</span></button>
    {open&&<dialog ref={dialog} className="scene-dialog" aria-label="选择分类图标" onCancel={e=>{e.preventDefault();setOpen(false);}} onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===dialog.current){const r=dialog.current!.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)setOpen(false);}}}>
      <header><div><strong>选择分类图标</strong><small>100 个场景 · 无需联网</small></div><button type="button" autoFocus onClick={()=>setOpen(false)}>关闭</button></header>
      <input ref={search} type="search" aria-label="搜索图标" placeholder="搜索场景，如：加油站" value={q} onChange={e=>setQ(e.target.value)}/>
      <div className="scene-scroll">
        {!q&&<><nav aria-label="图标分组">{['全部',...groups].map((g,i)=><button type="button" key={g} aria-pressed={group===i-1} onClick={()=>setGroup(i-1)}>{g}</button>)}</nav>
        {group===-1&&rankScenes(name).length>0&&<><h4>名称推荐</h4><div className="scene-grid">{rankScenes(name).slice(0,4).map(x=>tile(x.s.key))}</div></>}
        {group===-1&&recentKeys.length>0&&<><h4>最近使用</h4><div className="scene-grid">{recentKeys.map(tile)}</div></>}</>}
        <h4>{q?'搜索结果':groups[group]||'全部场景'} · {results.length}</h4>
        {results.length?<div className="scene-grid">{results.map(s=>tile(s.key))}</div>:<p>没有找到这个场景。可以用一个字或表情。</p>}
      </div>
      <footer><input aria-label="自定义文字图标" placeholder="一个字或表情" value={letter} onChange={e=>setLetter(e.target.value)}/><button type="button" disabled={!letter.trim()} onClick={()=>choose('char:'+glyph(letter))}>使用{letter.trim()?'「'+glyph(letter)+'」':'文字图标'}</button></footer>
    </dialog>}
  </div>;
}
