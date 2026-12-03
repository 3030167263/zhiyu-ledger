import time
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--no-proxy-server','--disable-gpu']);ctx=b.new_context()
 ctx.add_init_script("localStorage.setItem('xiaozhangben.onboarding-v17','complete')")
 a,o=ctx.new_page(),ctx.new_page()
 init="""async()=>{window.r=(await import('/src/repositories/ledgerRepositorySelector.ts')).ledgerRepository;window.svc=await import('/src/utils/backupService.ts');window.mark=(await import('/src/utils/markdown.ts')).exportTransactionsMarkdown;}"""
 for p in(a,o):
  p.goto('http://127.0.0.1:5198/#/settings');p.get_by_text('账本配置',exact=True).first.wait_for();p.evaluate(init)
 # A single-user round-trip with two same-name accounts, using actual export and import.
 md=a.evaluate("""async()=>{for(let i=0;i<2;i++)await r.createAccount({name:'同名钱包',balance:10000,icon:'wallet'});let s=await r.getSnapshot();let a=s.accounts.find(a=>a.name==='同名钱包');await r.createTransaction({type:'expense',amount:1800,date:'2026-12-03',accountId:a.id,categoryId:s.categories.find(c=>c.type==='expense').id,note:'重复核查'});s=await r.getSnapshot();return mark({...s,granularity:'day',rangeStart:'2026-12-03',rangeEnd:'2026-12-03'})}""")
 a.reload();a.evaluate("location.hash='/io'");a.locator('textarea.io-textarea').fill(md);a.get_by_text('将导入 0 条').wait_for()
 picker=a.locator('.preview-row select');assert picker.count()==1
 opts=picker.locator('option').evaluate_all("opts=>opts.map(x=>x.value)")
 assert opts[0]=='' and len(opts)==3 and a.get_by_role('button',name='确认导入').is_disabled()
 picker.select_option(opts[1]);a.get_by_text('重复 1 条').wait_for();assert a.get_by_role('button',name='确认导入').is_disabled()
 assert o.evaluate("async()=>{const s=await r.getSnapshot();return s.transactions.length===1 && s.accounts.find(a=>a.name==='同名钱包').balance===8200}")
 picker.select_option(opts[2]);a.get_by_text('将导入 1 条').wait_for();a.get_by_role('button',name='确认导入').click();a.get_by_text('导入完成，共写入 1 条记录，跳过 0 条重复记录。').wait_for()
 assert o.evaluate("async()=>{const s=await r.getSnapshot();return s.transactions.length===2 && s.accounts.filter(a=>a.name==='同名钱包').every(x=>x.balance===8200)}")
 print('PASS ambiguous import blocked; selecting original detected duplicate, explicit second account alone debited',flush=True)
 # Category removal while same unused category remains open in another renderer.
 o.evaluate("r.createCategory({name:'审查临时类目',type:'expense',icon:'food'})");a.evaluate("location.hash='/settings'");a.reload()
 a.locator('.manage-row').filter(has_text='审查临时类目').locator('button').first.click();a.get_by_label('编辑分类名称').fill('旧表单再现')
 o.evaluate("async()=>{let c=(await r.getCategories()).find(c=>c.name==='审查临时类目');await r.deleteCategory(c.id);if((await r.getCategories()).some(x=>x.id===c.id))throw Error('delete failed')}")
 a.get_by_role('button',name='保存分类').click();a.get_by_role('dialog').get_by_text('该分类已删除，不能保存。').wait_for()
 assert o.evaluate("async()=>!(await r.getCategories()).some(c=>c.name==='旧表单再现')")
 a.get_by_role('dialog').get_by_role('button',name='取消',exact=True).click()
 print('PASS stale category editor did not resurrect deleted category',flush=True)
 # Gate the actual replacement without changing the operation or its results.
 a.evaluate(init);a.evaluate("""async()=>{window.back=await svc.buildCurrentBackup();window.orig=r.restoreBackup.bind(r);r.restoreBackup=async(...args)=>{await new Promise(resolve=>window.resumeRestore=resolve);return orig(...args)};window.done=svc.restoreBackupSafely(back).then(()=>'ok',e=>e.message)}""");a.wait_for_function('!!window.resumeRestore')
 o.evaluate("""async()=>{window.st=(await import('/src/stores/ledgerStore.ts')).useLedgerStore;const s=await r.getSnapshot();window.draft={type:'expense',amount:700,date:'2026-12-03',accountId:s.accounts[0].id,categoryId:s.categories.find(c=>c.type==='expense').id,note:'恢复期间成功提交'};window.w=st.getState().addTransaction(draft)}""")
 deadline=time.monotonic()+8
 while not o.evaluate("async()=> (await navigator.locks.query()).pending.some(l=>l.name==='zhiyu-ledger-write')"):
  if time.monotonic()>deadline:raise AssertionError('cross-window write never reached shared lock')
  time.sleep(.04)
 assert a.evaluate("async()=>{resumeRestore();return await done}")=='ok' and o.evaluate('w')
 assert o.evaluate("async()=>(await r.getTransactions()).filter(t=>t.note==='恢复期间成功提交').length===1")
 print('PASS cross-window write waits, then commits to restored ledger',flush=True)
 # Older writers do not participate in Web Locks: CAS inside IndexedDB must refuse the overwrite.
 a.evaluate("async()=>{window.resumeRestore=null;window.done=svc.restoreBackupSafely(back).then(()=>'ok',e=>e.message)}");a.wait_for_function('!!window.resumeRestore')
 o.evaluate("r.createTransaction({...draft,amount:800,note:'旧窗口写入'})")
 assert '未覆盖' in a.evaluate("async()=>{resumeRestore();return await done}")
 assert o.evaluate("async()=>(await r.getTransactions()).some(t=>t.note==='旧窗口写入')")
 print('PASS older unlocked writer retained; restore aborted before replacement',flush=True)
 b.close()
