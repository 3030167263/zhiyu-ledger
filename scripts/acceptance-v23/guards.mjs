import {rolldown} from 'rolldown';import assert from 'node:assert/strict';
const b=await rolldown({input:['src/utils/voiceLedger.ts','src/db/defaults.ts']});const r=await b.generate({format:'esm'});const load=n=>import('data:text/javascript;base64,'+Buffer.from(r.output.find(o=>o.name===n).code).toString('base64'));const {parseVoiceLedger:f,fractionChoices}=await load('voiceLedger'),{allDefaultCategories:c,defaultAccounts:a}=await load('defaults');
let failed=0;
for(const [s,check] of [
 ['中午吃饭花了18微信支付',x=>x.length===1&&x[0].amount===1800&&x[0].categoryId==='expense-food'],
 ['中午吃饭花了，十八，微信支付',x=>x.length===1&&x[0].amount===1800&&x[0].categoryId==='expense-food'],
 ['中午吃饭。花了18。微信支付',x=>x.length===1&&x[0].amount===1800&&x[0].categoryId==='expense-food'],
 ['中午吃饭花了微信支付',x=>x.length===1&&!x[0].amount],
 ['中午吃饭花了，十八，微信支付。后来打台球三十，忘了用哪个账户付的',x=>x.length===2&&x[0].amount===1800&&x[1].amount===3000&&!x[1].accountId&&x[1].categoryId==='expense-entertainment'],
 ['打完台球吃面十八元微信付',x=>x.length===1&&x[0].categoryId==='expense-food'],
 ['打完台球，吃面十八元，微信付',x=>x.length===1&&x[0].categoryId==='expense-food'],
 ['打车20元，买药15元，一共35元',x=>x.length===2&&x.reduce((a,b)=>a+b.amount,0)===3500],
 ['喝了两杯奶茶，单价九块',x=>x.length===1&&x[0].amount===0],
 ['午饭微信十八打车二十',x=>x.length===2&&!x.find(d=>d.amount===2000)?.accountId],
 ['买了三件衣服，花了五十元两脚',x=>x.length===1&&x[0].warnings.some(w=>w.includes('小数'))],
 ['昨天午餐十八元微信，今天公交三元现金',x=>x.length===2&&x[0].date!==x[1].date],
 ['午饭十八元，晚饭十二元，忘了用哪个账户付的',x=>x.length===2&&x.every(d=>!d.accountId)],
 ['微信转账五十元到银行卡',x=>x.every(d=>d.warnings.some(w=>w.includes('转账')))],
 ['中午十二点，吃了两份饭，微信付的',x=>x.filter(d=>d.amount>0).length===0],
 ['刚才微信付了十八',x=>x.length===1&&x[0].amount===1800&&!x[0].categoryId],
 ['午饭十八元，不对，十九块五',x=>x.length===1&&x[0].amount===1950],
 ['午饭微信十八元。晚饭支付宝十二元。打车现金七元',x=>x.length===3&&x.map(d=>d.accountId).join('/')==='account-wechat/account-alipay/account-cash']
]){const v=f(s,c,a),x=[...v.items,...v.pending];try{assert.ok(check(x));}catch{console.log('FAIL',s,JSON.stringify(x));failed++}}
const ambiguous=f('打台球花了18元微信',[...c,{id:'sport',type:'expense',name:'运动健身',icon:'sport',sort:150,isDefault:false}],a);assert.ok(!ambiguous.items.length&&ambiguous.pending.some(d=>!d.categoryId));
const food2={id:'food2',type:'expense',name:'日常餐饮',icon:'food',sort:150,isDefault:false};
assert.ok(!f('吃饭花了18元微信',[...c,food2],a).items.length);
assert.equal(f('吃饭花了18元微信',[...c,{...food2,recognitionKeywords:['吃饭']}],a).items[0]?.categoryId,'food2');
// New wordings kept outside both acceptance banks.
for(const [phrase,expected] of [['影城里买了巧克力','expense-snacks'],['下课后叫出租车','expense-commute'],['补充手洗洗衣液','expense-daily'],['医院门口买饼干','expense-snacks'],['体检套餐','expense-medical']]){
 const r=f(phrase+'花了二十元现金',c,a);assert.equal([...r.items,...r.pending][0]?.categoryId,expected,phrase);
}
const heard='午饭花三十五元两脚微信支付',amb=f(heard,c,a);
assert.equal(amb.items.length,0);assert.equal(amb.pending[0].amount,0);assert.equal(amb.pending[0].sourceText,heard);assert.deepEqual(fractionChoices(heard),[3520,3500]);
assert.deepEqual(fractionChoices('踢了两脚足球花了三十五元'),[]);assert.deepEqual(fractionChoices('35元两脚踢球'),[]);assert.deepEqual(fractionChoices('13.35元两脚微信'),[]);
await b.close();if(failed)process.exit(1);console.log('PASS 18 semantic guards + category ambiguity + 5 paid-object contrasts')
