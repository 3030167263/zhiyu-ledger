from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--no-proxy-server','--disable-gpu']);p=b.new_page()
 p.add_init_script("localStorage.setItem('xiaozhangben.onboarding-v17','complete')");p.goto('http://127.0.0.1:5198/#/settings');p.get_by_text('账本配置',exact=True).first.wait_for()
 p.evaluate("""async()=>{window.repo=(await import('/src/repositories/dexieLedgerRepository.ts')).dexieLedgerRepository;window.svc=await import('/src/utils/backupService.ts');
 let snap=await svc.buildCurrentBackup();snap.accounts[0].balance=7654;await svc.saveRecoveryPoint(snap);
 const proto=IDBObjectStore.prototype, orig=proto.getAll, put=proto.put;
 proto.getAll=function(...args){if(window.failScan && this.transaction.db.name==='xiaozhangben-recovery-points')throw Error('QA directory access denied');return orig.apply(this,args)};
 proto.put=function(...args){if(window.arm && this.transaction.db.name==='ShenzhenInternLedger')window.failScan=true;return put.apply(this,args)};window.failScan=true;
 }""")
 p.evaluate("location.hash='/io'");p.locator('.recovery-list summary').click();p.get_by_text('无法读取恢复点，请重试。',exact=False).first.wait_for();assert '0 份可用' not in p.locator('.recovery-list summary').inner_text()
 p.evaluate("window.failScan=false");p.get_by_role('button',name='重试',exact=True).click();p.locator('.recovery-point').click();p.get_by_role('button',name='已核对，继续').click();p.evaluate("window.arm=true");p.get_by_role('button',name='确认恢复').click();p.get_by_text('备份已恢复，覆盖前的账本已存为独立恢复点。').wait_for();p.get_by_role('button',name='重试',exact=True).wait_for();assert p.evaluate("async()=>(await repo.getAccounts())[0].balance===7654")
 print('PASS unreadable recovery list, retry, restore committed despite later scan error, preserved 76.54 balance',flush=True)
 p.evaluate("""async()=>{window.arm=false;window.failScan=false;for(const a of await repo.getAccounts()){await repo.updateAccount({id:a.id,before:a,changes:{balance:0}});await repo.deleteAccount(a.id)}}""")
 p.evaluate("location.hash='/settings'");p.reload();p.get_by_text('账本配置',exact=True).first.wait_for();assert p.evaluate("async()=>(await (await import('/src/repositories/dexieLedgerRepository.ts')).dexieLedgerRepository.getAccounts()).length===0")
 print('PASS last zero-balance account stays deleted on reopen',flush=True)
 b.close()
