from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--no-proxy-server','--disable-gpu'])
 ctx=b.new_context(viewport={'width':390,'height':844});ctx.add_init_script("localStorage.setItem('xiaozhangben.onboarding-v17','complete')")
 a,c=ctx.new_page(),ctx.new_page()
 for p in (a,c):
  p.goto('http://127.0.0.1:5198/#/settings'); p.get_by_text('账本配置',exact=True).first.wait_for()
  p.evaluate("""async()=>{window.repo=(await import('/src/repositories/dexieLedgerRepository.ts')).dexieLedgerRepository}""")
 for typ in ('expense','income','transfer','delete'):
  info=a.evaluate("""async type=>{if(type==='delete')type='expense';const {accounts,categories}=await repo.getSnapshot();const [a,b]=accounts;
  await repo.createTransaction({type,date:'2026-12-03',amount:1000,categoryId:type==='transfer'?'transfer':categories.find(c=>c.type===type).id,accountId:a.id,toAccountId:type==='transfer'?b.id:undefined,note:'QA'+type});
  const t=(await repo.getTransactions()).filter(t=>t.note==='QA'+type).sort((a,b)=>b.createdAt-a.createdAt)[0];return {id:t.id,start:[a.balance,b.balance],ids:[a.id,b.id]}}""",typ)
  def balances():
   return a.evaluate("async ids=>{let {accounts}=await repo.getSnapshot();return ids.map(id=>accounts.find(a=>a.id===id).balance)}",info['ids'])
  def expect(n):assert balances()==[info['start'][0]+(n if typ=='income' else -n),info['start'][1]+(n if typ=='transfer' else 0)],(typ,balances())
  for p,n in ((a,'20'),(c,'30')):
   p.evaluate("id=>location.hash='/bills/'+id",info['id']);p.get_by_role('dialog').get_by_label('金额',exact=True).fill(n)
  if typ=='delete':
   a.evaluate("id=>repo.deleteTransaction(id)",info['id']);c.get_by_role('button',name='更新',exact=True).click();c.get_by_text('这笔账单已删除，不能保存。').wait_for();expect(0);assert not a.evaluate("async id=>(await repo.getTransactions()).some(t=>t.id===id)",info['id'])
  else:
   a.get_by_role('button',name='更新',exact=True).click();a.get_by_role('dialog').wait_for(state='detached');expect(2000)
   c.get_by_role('button',name='更新',exact=True).click();c.get_by_text('这笔账单已在其他窗口修改。').wait_for();expect(2000)
   assert c.get_by_role('dialog').get_by_label('金额',exact=True).input_value()=='30'
   c.get_by_role('button',name='保存我的修改').click();c.get_by_role('dialog').wait_for(state='detached');expect(3000)
  print('PASS independent tabs',typ,flush=True)
 b.close()
