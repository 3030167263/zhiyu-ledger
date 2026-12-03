from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--no-proxy-server','--disable-gpu']);p=b.new_page(viewport={'width':990,'height':850})
 p.add_init_script("localStorage.setItem('xiaozhangben.onboarding-v17','complete')");p.goto('http://127.0.0.1:5198/#/settings');p.get_by_text('账本配置',exact=True).first.wait_for()
 p.evaluate("""async()=>{window.r=(await import('/src/repositories/dexieLedgerRepository.ts')).dexieLedgerRepository;window.st=(await import('/src/stores/ledgerStore.ts')).useLedgerStore;
 for(const [name,balance] of [['测试零钱',125000],['测试空钱包',0],['测试欠款',-10],['历史钱包',1000]])await r.createAccount({name,balance,icon:'wallet'});
 await st.getState().loadAll();let s=await r.getSnapshot();window.id=s.accounts.find(a=>a.name==='测试零钱').id;window.hist=s.accounts.find(a=>a.name==='历史钱包').id;
 window.d={date:'2026-12-03',amount:1000,type:'expense',categoryId:s.categories.find(c=>c.type==='expense').id,accountId:hist};await st.getState().addTransaction(d)}""")
 total=lambda: p.evaluate("async()=>(await r.getAccounts()).reduce((n,a)=>n+a.balance,0)")
 start=total()
 aid=p.evaluate('id');p.reload();p.get_by_text('账本配置',exact=True).first.wait_for()
 p.evaluate("async()=>{window.r=(await import('/src/repositories/dexieLedgerRepository.ts')).dexieLedgerRepository;window.hist=(await r.getAccounts()).find(a=>a.name==='历史钱包').id;window.d={...(await r.getTransactions())[0]}}")
 print('seeded',aid,p.get_by_label('默认支付账户',exact=True).inner_text(),flush=True)
 p.get_by_label('默认支付账户',exact=True).select_option(aid)
 p.get_by_role('button',name='停用测试零钱',exact=True).click();p.get_by_role('button',name='启用测试零钱',exact=True).wait_for()
 assert total()==start and p.get_by_label('默认支付账户',exact=True).input_value()==''
 p.evaluate("location.hash='/bills'");selector=p.get_by_label('支付账户',exact=True);selector.wait_for();assert selector.input_value()=='' and '测试零钱' not in selector.inner_text()
 p.evaluate("location.hash='/settings'");p.get_by_role('button',name='启用测试零钱',exact=True).click();p.get_by_role('button',name='停用测试零钱',exact=True).wait_for();assert total()==start
 for name in ['测试零钱','测试欠款','历史钱包']:
  row=p.locator('.manage-row').filter(has_text=name);row.locator('button').first.click();dlg=p.get_by_role('dialog');dlg.get_by_text('更多操作').click();assert '不能永久删除' in dlg.inner_text() and not dlg.get_by_role('button',name='永久删除账户').count();dlg.get_by_role('button',name='取消',exact=True).click()
  assert p.evaluate("async name=>{try{await r.deleteAccount((await r.getAccounts()).find(a=>a.name===name).id);return false}catch{return true}}",name)
 row=p.locator('.manage-row').filter(has_text='测试空钱包');row.locator('button').first.click();dlg=p.get_by_role('dialog');dlg.get_by_text('更多操作').click();dlg.get_by_role('button',name='永久删除账户').click();dlg.get_by_role('button',name='取消删除').click();assert row.count()==1
 dlg.get_by_role('button',name='永久删除账户').click();dlg.get_by_role('button',name='确认永久删除').click();row.wait_for(state='detached')
 p.get_by_role('button',name='停用历史钱包',exact=True).click();p.get_by_role('button',name='启用历史钱包',exact=True).wait_for();assert total()==start
 assert p.evaluate("""async()=>{const tx=(await r.getTransactions())[0];try{await r.createTransaction(d);return false}catch{};await r.updateTransaction(tx.id,{...d,note:'历史保留'},tx.updatedAt);return (await r.getTransactions()).length===1}""")
 print('PASS: active selectors, no hidden default fallback, total, positive/negative balances, archived history, stale new entry guard, delete confirmation/cancel, enable',flush=True)
 b.close()
