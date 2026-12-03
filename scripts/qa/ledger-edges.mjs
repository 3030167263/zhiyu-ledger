import assert from 'node:assert/strict';
import {rolldown} from 'rolldown';
// Bundle one entry per module to exercise production TypeScript without a server.
async function load(mod) {
  const b=await rolldown({input:'src/utils/'+mod+'.ts'});
  try {const {output}=await b.generate({format:'esm'});
    return await import('data:text/javascript;base64,'+Buffer.from(output[0].code).toString('base64'));
  } finally {await b.close();}
}
const {exportTransactionsMarkdown:write,parseMarkdownImport:parse,buildImportPreview:preview}=await load('markdown');
const {prepareImport}=await load('importPlan'),{isValidLedgerDate}=await load('backup');
const {getMonthRange,eachDay,shiftDate}=await load('date'),{budgetUsage,summarize}=await load('stats');
const {formatCalendarAmount}=await load('calendarMoney');
const account={id:'a',name:'💳 钱包|一\\',icon:'card',balance:0},category={id:'c',name:'🍜 饭|钱',type:'expense',icon:'food'};
const t={id:'t',type:'expense',amount:1801,date:'2026-11-01',categoryId:'c',accountId:'a',note:'午饭\\|半份'};
const db={accounts:[account],categories:[category],transactions:[t]},opts={...db,granularity:'week',rangeStart:'0001-01-01',rangeEnd:'9999-12-31'};
const md=write(opts),[row]=parse(md);
assert.equal(row.categoryName,category.name);assert.equal(row.accountName,account.name);assert.equal(row.note,t.note);assert.equal(row.amount,1801);
assert.ok(preview([row],db.transactions,db.categories,db.accounts)[0].duplicate);
const lines=parse(md.replace('| 支出 |','| 未知 |')+'\n'+md);
assert.ok(lines[0].parseError);assert.equal(preview(lines,[],db.categories,db.accounts)[1].duplicate,false);
for(const bad of ['1,8','1 8','1.234','1¥8','9,99,888']){
  assert.equal(parse(md.replace(' | ¥18.01 |',' | '+bad+' |'))[0].amount,0);
}
assert.equal(parse(md.replace(' | ¥18.01 |',' | ￥ 12,345.67 |'))[0].amount,1234567);
assert.throws(()=>write({...opts,rangeStart:''}),/开始和结束日期/);
assert.throws(()=>write({...opts,transactions:[{...t,date:'2026-02-31'}]}),/日期无效/);
const ac2={...account,id:'b'}, transfer={...row,type:'transfer',toAccountName:account.name};
const [unselected]=preview([transfer],[],[],[account,ac2]);assert.ok(unselected.reason);
const ids={accountId:'a',toAccountId:'b'};
const [selected]=preview([transfer],[],[],[account,ac2],{[row.sourceLine]:ids});assert.equal(selected.reason,'');
const key='import-'+'a'.repeat(64)+'-1',item={record:transfer,ids,submissionKey:key,allowDuplicate:false};
const staged=prepareImport([item,item],{transactions:[],accounts:[account,ac2],categories:[]});assert.equal(staged.transactions.length,1);
assert.throws(()=>prepareImport([item,{...item,submissionKey:key+'2',record:{...transfer,amount:0}}],{transactions:[],accounts:[account,ac2],categories:[]}));
assert.equal(shiftDate('0099-12-31',1),'0100-01-01');assert.deepEqual(getMonthRange('0004-02'),{start:'0004-02-01',end:'0004-02-29'});
assert.equal(isValidLedgerDate('0100-02-29'),false);assert.equal(isValidLedgerDate('2000-02-29'),true);
const tz=process.env.TZ;try {process.env.TZ='America/New_York';assert.deepEqual(eachDay('2026-10-31','2026-11-03'),['2026-10-31','2026-11-01','2026-11-02','2026-11-03']);}
finally{if(tz===undefined)delete process.env.TZ;else process.env.TZ=tz;}
const tx=[t,{...t,type:'income',amount:1801},{...t,type:'transfer',amount:99999}];
assert.deepEqual(summarize(tx),{expense:1801,income:1801,balance:0,count:3});
assert.deepEqual(budgetUsage({amount:2000,month:'2026-11',categoryId:'c'},tx),{used:1801,remaining:199,percent:90});
assert.equal(formatCalendarAmount(0),'¥0');assert.equal(formatCalendarAmount(-99900),'-¥999');
console.log('PASS Markdown round-trip, ambiguous and invalid rows, cents, transfer identity, retries, date/DST, net and budgets');

const {createReminderController}=await load('dailyReminder');
let saved={enabled:false,time:'20:00'},alarm=null,allowed=false;
const reminder=createReminderController({read:()=>saved,write:p=>saved=p,permission:async()=>allowed,
 schedule:async t=>{alarm=t;if(t==='19:00')throw Error('schedule failed');},cancel:async()=>{alarm=null;}});
await assert.rejects(reminder.save({enabled:true,time:'18:00'}),/知余/);assert.equal(alarm,null);
allowed=true;await reminder.save({enabled:true,time:'18:00'});
await assert.rejects(reminder.save({enabled:true,time:'19:00'}));assert.equal(alarm,'18:00');assert.equal(saved.time,'18:00');
await reminder.save({enabled:false,time:'18:00'});assert.equal(alarm,null);
console.log('PASS reminder permission, rollback and cancellation');
