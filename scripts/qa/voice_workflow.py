from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json
out=Path('test-results');out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome",ignore_default_args=["--headless=old"],args=["--headless=new","--no-proxy-server","--disable-gpu"])
 p=b.new_page(viewport={"width":360,"height":800})
 p.set_default_timeout(18000);p.add_init_script("localStorage.setItem('xiaozhangben.onboarding-v17','complete')")
 p.goto('http://127.0.0.1:5198/demo-floating-voice.html',wait_until='domcontentloaded')
 def state(expr):return p.evaluate("async()=>{const s=window.__testLedger.getState();return "+expr+"}")
 def ui(text):return p.get_by_role("button",name=text,exact=True)
 def font(scale,selector):
  p.evaluate("""([scale,selector])=>{const nodes=[...document.querySelectorAll(selector+' *')].filter(e=>e instanceof HTMLElement); const vals=nodes.map(e=>Number(e.dataset.qaFont||parseFloat(getComputedStyle(e).fontSize))); nodes.forEach((e,i)=>{e.dataset.qaFont=vals[i];e.style.fontSize=vals[i]*scale+'px'})}""",[scale,selector])
 def rows():return state("s.transactions.map(t=>[t.type,t.amount,t.accountId,t.toAccountId])")
 def bal(id):return state("s.accounts.find(a=>a.id==='account-"+id+"').balance")
 def confirm_count(n):p.wait_for_function("n=>window.__testLedger.getState().transactions.length===n",arg=n)
 form=p.locator('.transaction-form');form.get_by_label('金额',exact=True).fill('18');form.locator('input[type=date]').fill('');form.locator('button[type=submit]').click()
 expect(form).to_contain_text('请选择有效日期');assert not rows()
 print('PASS: empty date cannot write')
 ui('长按录音，拖动调整位置').click();p.get_by_label('记账文本').fill('微信午饭十八元，晚饭十二元，忘了怎么付');ui('生成账单').click()
 ui('确认入账 1 笔').click();confirm_count(1);ui('修改剩余这笔原文').click();p.get_by_label('剩余这笔的原文').fill('晚饭十三元现金');ui('重新识别这笔').click();ui('确认入账 1 笔').click();confirm_count(2)
 print("partial-save actual:",rows(),bal("wechat"),bal("cash"),flush=True)
 assert sorted(t[1] for t in rows())==[1300,1800] and bal('wechat')==-1800 and bal('cash')==-1300
 print('PASS: receipts, edit remaining, no double count, no inherited account')
 assert p.evaluate("""async()=>{const s=window.__testLedger.getState();const d={submissionKey:'voice-'+crypto.randomUUID(),type:'expense',categoryId:'expense-food',accountId:'account-wechat',date:'2024-02-29',amount:500};return [await s.addTransaction(d),await s.addTransaction(d),await s.addTransaction({...d,submissionKey:'voice-'+crypto.randomUUID()}),await s.addTransaction({...d,date:'2025-02-29'})]}""")==[True,True,True,False]
 assert bal('wechat')==-2800 and len(rows())==4
 state('s.clearError()')
 p.evaluate("location.hash='/io'")
 def paste(row):p.locator('.io-textarea').fill('### 2026-12-01\n|类型|分类|金额|账户|转入账户|备注|\n|---|---|---|---|---|---|\n'+row)
 paste('|支出|餐饮|-18|微信|-|记负数|')
 expect(ui('确认导入')).to_be_disabled();ui('按支出 ¥18.00 处理').click();ui('确认导入').click();confirm_count(5)
 assert bal('wechat')==-4600
 paste('|支出|餐饮|1.999|微信|-|精度|');expect(ui('确认导入')).to_be_disabled()
 paste('|转账|其他|20|微信|现金|取现|');ui('确认导入').click();confirm_count(6)
 expect(ui('确认导入')).to_be_disabled();assert bal('wechat')==-6600 and bal('cash')==700
 paste('|转账|其他|20|现金|微信|反向|');ui('确认导入').click();confirm_count(7)
 assert bal('wechat')==-4600 and bal('cash')==-1300
 print('PASS: explicit sign confirmation, precision rejected, repeated transfer blocked, reverse allowed')
 for w in [320,360,390]:
  for scale in [1,2]:
   p.set_viewport_size({'width':w,'height':800})
   font(scale,".io-panel")
   area=p.locator('.preview-list');area.scroll_into_view_if_needed()
   rect=area.locator('strong').bounding_box();assert rect['x']>=0 and rect['x']+rect['width']<=w+1
   assert area.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
   p.screenshot(path=out/f'import-{w}-{scale}x.png')
 assert p.evaluate("""async()=>{const st=window.__testLedger;const s=st.getState();await s.addCategory({name:'测试球类',type:'expense',icon:'food'});const id=st.getState().categories.find(c=>c.name==='测试球类').id;await s.upsertBudget({month:'2026-12',categoryId:id,amount:50000});return [await s.deleteCategory(id),!!st.getState().categories.find(c=>c.id===id),st.getState().budgets.find(b=>b.categoryId===id).amount]}""")==[False,True,50000]
 state('s.clearError()')
 result=p.evaluate("""async()=>{const m=await import('/src/utils/backupService.ts'),b=await m.buildCurrentBackup();await m.restoreBackupSafely(b);const n=await m.buildCurrentBackup();return ['accounts','categories','transactions','budgets'].every(k=>JSON.stringify(b[k])===JSON.stringify(n[k]))}""")
 assert result
 print('PASS: budget reference protected, backup restored, balances unchanged')
 # Simulate an old malformed fixture directly in the disposable database.
 p.evaluate("""async()=>{const {db}=await import('/src/db/database.ts');const tx=await db.transactions.toCollection().first();await db.transactions.update(tx.id,{date:''});await window.__testLedger.getState().loadAll()}""")
 expect(p.get_by_text('账本需要修正')).to_be_visible()
 p.get_by_role('link',name='去修正').first.click()
 edit=p.locator('.modal .transaction-form');edit.locator('input[type=date]').fill('2024-02-29');edit.locator('button[type=submit]').click()
 expect(edit).to_have_count(0)
 assert state("s.transactions.every(t=>t.date)") and len(rows())==7
 print('PASS: legacy invalid-date record located and explicitly repaired without changing balance')
 p.evaluate("location.hash='/'");ui('长按录音，拖动调整位置').click();p.get_by_label('记账文本').fill('中午吃饭花了，十八，微信支付。后来打台球三十，忘了怎么付');ui('生成账单').click()
 expect(p.locator('.voice-draft')).to_have_count(2)
 p.wait_for_timeout(250)
 assert p.locator('.draft-amount-button').first.evaluate("e=>{const r=e.getBoundingClientRect(),v=e.closest('.voice-result-content').getBoundingClientRect();return r.top>=v.top-2&&r.bottom<=v.bottom+2}")
 for w in [320,360,390]:
  for scale in [1,2]:
   p.set_viewport_size({'width':w,'height':800});font(scale,".voice-result-sheet")
   amount=p.locator('.draft-amount-button').first;amount.scroll_into_view_if_needed()
   assert p.locator('.voice-result-sheet').bounding_box()['height']<=400
   assert p.locator('.voice-result-content').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
   p.screenshot(path=out/f'voice-{w}-{scale}x.png')
 # Assert a failed second write can be retried independently of the committed first.
 ui('放弃本次结果').click();ui('确认放弃').click()
 p.evaluate("""async()=>{const m=window.__testLedger;const save=m.getState().addTransaction;let writes=0;m.setState({addTransaction:async d=>++writes===2?false:save(d)})}""")
 orig=len(rows());ui('长按录音，拖动调整位置').click()
 p.get_by_label('记账文本').fill('午饭十八元微信；午饭十八元微信');ui('生成账单').click();ui('确认入账 2 笔').click()
 expect(p.get_by_text('部分账单未写入',exact=False)).to_be_visible()
 ui('确认入账 1 笔').click();confirm_count(orig+2)
 print('PASS: partial failure, retry and two genuinely identical expenses')
 print('PASS: half-screen and import geometry, 320/360/390 at two text scales')
 b.close()
