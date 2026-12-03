import {rolldown} from 'rolldown';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join,resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';
const [bank,round]=process.argv.slice(2);if(!['A','B'].includes(bank)||!round||!/^[-a-zA-Z0-9_]{1,80}$/.test(round))throw Error('bank and round required');
const data=readFileSync(new URL(bank+'.json',import.meta.url)),f=JSON.parse(data);const hash=createHash('sha256').update(data).digest('hex');
const dir=mkdtempSync(join(tmpdir(),'zy-eval-')),build=await rolldown({input:['src/utils/voiceLedger.ts','src/db/defaults.ts']});await build.write({dir,format:'esm',entryFileNames:'[name].mjs',chunkFileNames:'chunks/[name].mjs'});await build.close();
const {parseVoiceLedger:parse}=await import(pathToFileURL(join(dir,'voiceLedger.mjs'))),{allDefaultCategories:cats,defaultAccounts:accounts}=await import(pathToFileURL(join(dir,'defaults.mjs')));
const names={food:'日常餐饮',entertainment:'休闲娱乐',medical:'看病就医',commute:'出行交通',study:'进修学习',daily:'生活用品',clothes:'穿衣搭配'};
const prefs={entertainment:['球房开支','台球'],food:['工作餐','食堂'],study:['考试准备','备考'],commute:['差旅交通','出差'],work:['物料制作','印刷']};
const result={bank,round,hash,classification:[],segmentation:[]};for(const test of f.classification){
 const {category,profile}=test,base='expense-'+category;let list=cats,expected=base;
 if(profile==='rename'||profile==='custom'){expected=profile==='rename'?base:'user-'+category;list=cats.map(c=>c.id===base?{...c,id:expected,isDefault:profile==='rename',name:names[category]}:c)}
 if(profile==='pref'){expected='user-pref-'+category;const [name,keyword]=prefs[category];list=[...cats,{...cats.find(c=>c.id===base),name,id:expected,isDefault:false,recognitionKeywords:[keyword]}]}
 const r=parse(test.input,list,accounts),rows=[...r.items,...r.pending];const actual=rows.map(x=>x.categoryId);result.classification.push({...test,expected,actual,ok:actual.length===1&&actual[0]===expected})}
for(const test of f.segmentation){const r=parse(test.input,cats,accounts),rows=[...r.items,...r.pending];const actual=rows.map(x=>({text:x.sourceText,cents:x.amount,account:accounts.find(a=>a.id===x.accountId)?.name||'',type:x.type,warnings:x.warnings}));
 const left=[...actual];const ok=actual.length===test.expected.length&&test.expected.every(e=>{const i=left.findIndex(x=>x.text.includes(e.item)&&x.cents===e.cents&&x.type===e.type&&x.account===e.account&&(!e.issue||({missing:x.cents===0,account:!x.account,conflict:x.warnings.some(w=>/不一致|冲突/.test(w)),uncertain:x.warnings.some(w=>/不确定/.test(w))})[e.issue])&&(e.issue==='conflict'||!x.warnings.some(w=>/总额不一致/.test(w))));if(i<0)return false;left.splice(i,1);return true});result.segmentation.push({...test,actual,ok})}
for(const key of ['classification','segmentation']){if(result[key].length!==100||new Set(result[key].map(x=>x.input)).size!==100)throw Error(key);console.log(key,result[key].filter(x=>x.ok).length+'/100')}
const out=resolve('test-results');mkdirSync(out,{recursive:true});writeFileSync(join(out,round+'-'+bank+'-'+Date.now()+'.json'),JSON.stringify(result,null,1));
if(['classification','segmentation'].some(k=>result[k].length!==100||result[k].filter(x=>x.ok).length<95))process.exitCode=1;rmSync(dir,{recursive:true,force:true});
