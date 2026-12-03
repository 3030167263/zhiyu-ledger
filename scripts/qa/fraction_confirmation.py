from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',args=['--no-proxy-server','--disable-gpu'])
 for amount in ('35.20','35.00'):
  c=b.new_context(viewport={'width':360,'height':800});p=c.new_page()
  p.add_init_script("localStorage.setItem('xiaozhangben.onboarding-v17','complete')")
  p.goto('http://127.0.0.1:5198/demo-floating-voice.html')
  btn=lambda label:p.get_by_role('button',name=label,exact=True)
  btn('长按录音，拖动调整位置').click()
  heard='今天午饭花了三十五元两脚微信支付';p.get_by_label('记账文本').fill(heard);btn('生成账单').click()
  save=btn('核对无误，确认这笔入账');expect(save).to_be_disabled()
  assert p.locator('.draft-source').inner_text().endswith(heard)
  btn('是 ¥'+amount).click();expect(save).to_be_enabled()
  tx=lambda:p.evaluate('window.__testLedger.getState().transactions.map(t=>[t.amount,t.note])')
  assert not tx();save.click()
  p.wait_for_function('window.__testLedger.getState().transactions.length===1')
  assert tx()==[[int(amount.replace('.','')),'原文：'+heard]]
  c.close()
 b.close()
 print('PASS no default for ambiguous spoken cents; both explicit choices saved exactly once with unchanged original')
