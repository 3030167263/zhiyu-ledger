from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--no-proxy-server','--disable-gpu']);c=b.new_context()
 c.add_init_script("localStorage.setItem('xiaozhangben.onboarding-v17','complete')");a,o=c.new_page(),c.new_page()
 for p in [a,o]:
  p.goto('http://127.0.0.1:5198/#/settings');p.get_by_text('账本配置',exact=True).first.wait_for()
  p.evaluate("async()=>{window.r=(await import('/src/repositories/dexieLedgerRepository.ts')).dexieLedgerRepository}")
 a.evaluate("async()=>r.createAccount({name:'改名测试',icon:'wallet',balance:10000})")
 a.reload();a.locator('.manage-row').filter(has_text='改名测试').locator('button').first.click();a.get_by_label('编辑账户名称').fill('改完名字')
 def state():return o.evaluate("async()=>{const s=await r.getSnapshot();let a=s.accounts.find(x=>['改完名字','改名测试'].includes(x.name));return [a.balance,s.transactions.filter(t=>t.accountId===a.id).map(t=>t.amount)]}")
 o.evaluate("async()=>{let s=await r.getSnapshot();await r.createTransaction({date:'2026-12-03',type:'expense',amount:1800,categoryId:s.categories.find(c=>c.type==='expense').id,accountId:s.accounts.find(a=>a.name==='改名测试').id})}")
 assert state()==[8200,[1800]]
 a.get_by_role('button',name='保存账户').click();a.get_by_role('dialog').wait_for(state='detached')
 assert state()==[8200,[1800]],state()
 print('PASS rename preserved 82 yuan, one 18 yuan bill',flush=True)
 def editbalance(n):
  a.locator('.manage-row').filter(has_text='改完名字').locator('button').first.click()
  a.get_by_label('编辑账户余额').fill(n)
 def pay():
  o.evaluate("""async()=>{const s=await r.getSnapshot();await r.createTransaction({date:'2026-12-03',type:'expense',amount:100,categoryId:s.categories.find(c=>c.type==='expense').id,accountId:s.accounts.find(a=>a.name==='改完名字').id})}""")
 editbalance('60');pay();a.get_by_role('button',name='保存账户').click();a.get_by_text('最新余额：81.00 元。请核对上方输入。').wait_for()
 assert state()[0]==8100
 pay();a.get_by_role('button',name='确认保存修改').click();a.get_by_text('最新余额：80.00 元。请核对上方输入。').wait_for()
 assert state()[0]==8000
 a.get_by_role('button',name='采用最新余额').click();a.get_by_role('button',name='确认保存修改').click();a.get_by_role('dialog').wait_for(state='detached');assert state()[0]==8000
 editbalance('50');pay();a.get_by_role('button',name='保存账户').click();a.get_by_text('最新余额：79.00 元。请核对上方输入。').wait_for()
 a.get_by_role('button',name='确认保存修改').click();a.get_by_role('dialog').wait_for(state='detached');assert state()[0]==5000 and sorted(state()[1])==[100,100,100,1800],state()
 print('PASS repeated conflict, use latest, explicit override, preserved transaction history',flush=True)
 editbalance('48');a.get_by_label('编辑账户名称').fill('取消不应改名');pay();a.get_by_role('button',name='保存账户').click();a.get_by_text('最新余额：49.00 元。请核对上方输入。').wait_for();a.get_by_role('button',name='取消',exact=True).click()
 assert state()[0]==4900
 print('PASS cancel rejected entire conflicting edit, including name',flush=True)
 b.close()
