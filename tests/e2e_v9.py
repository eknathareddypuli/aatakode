import os
from playwright.sync_api import sync_playwright
ok=bad=0
def chk(n,c):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print("FAIL",n)
UNLOCK="""(id)=>{const S=AK_CORE.state();const by={};AK_DATA.missions.forEach(m=>by[m.id]=m);const seen=new Set();(function up(i){(by[i].requires||[]).forEach(r=>{if(!seen.has(r)){seen.add(r);up(r);if(!S.solved[r])S.solved[r]={hints:0,stars:2,at:'2026-12-01'}}})})(id);AK_CORE.save()}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('AK_CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1100,'height':900});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html');pg.wait_for_timeout(1200)
    chk('picker on first run',pg.locator('.lpick').count()==7)
    chk('rust card is honest',"read and debug" in pg.inner_text('.lpick[data-lang=rust]').lower())
    chk('no github link',pg.locator('a[href*="github.com"]').count()==0)
    pg.click('.lpick[data-lang=rust]',force=True);pg.wait_for_selector('.vscene');pg.wait_for_timeout(900)
    chk('goal set to rust',pg.evaluate('AK.v5(AK_CORE.state()).goal')=='rust')
    chk('lang saved',pg.evaluate('AK.v9(AK_CORE.state()).lang')=='rust')
    chk('start card',pg.locator('.ctday:has-text("You picked Rust")').count()==1)
    pg.wait_for_timeout(2600);chk('parrot event layer',pg.locator('.ctev').count()==1)
    chk('share button',pg.locator('#shareB').count()==1)
    pg.evaluate("location.hash='#/home'");pg.wait_for_timeout(700)
    chk('change language on home',pg.locator('#langRow a[href="#/lang"]').count()==1)
    pg.evaluate("location.hash='#/lang'");pg.wait_for_timeout(500);chk('lang page',pg.locator('.lpick.on[data-lang=rust]').count()==1)
    pg.click('.lwish summary');pg.fill('#wishIn','Java');pg.click('#wishGo');chk('wish closest',"Go" in pg.inner_text('#wishOut'))
    # rust bug mission
    pg.evaluate(UNLOCK,'rs-04-mut');pg.evaluate("location.hash='#/mission/rs-04-mut'");pg.wait_for_selector('.hline')
    chk('rust bug no python pill',pg.locator('#pypill:visible').count()==0)
    pg.click('.hline[data-i="0"]');pg.click('.hline[data-i="1"]');pg.wait_for_timeout(500)
    chk('rust bug solved',pg.evaluate("!!AK_CORE.state().solved['rs-04-mut']"))
    # explain mission
    pg.evaluate(UNLOCK,'rr-06-explain');pg.evaluate("location.hash='#/mission/rr-06-explain'");pg.wait_for_selector('.predict')
    chk('explain legend',"line 3" in pg.inner_text('.predict legend'))
    pg.evaluate("document.querySelector('.predict .opt[data-i=\"0\"] input').click()");pg.click('[data-act=check]');pg.wait_for_timeout(1000)
    chk('explain solved',pg.evaluate("!!AK_CORE.state().solved['rr-06-explain']"));chk('line by line panel',pg.locator('#expLines .el').count()==6)
    # go read + sql + shell read
    for mid in ['gr-02-defer','sr-01-group','hr-03-math']:
        pg.evaluate(UNLOCK,mid);pg.evaluate("(m)=>location.hash='#/mission/'+m",mid);pg.wait_for_selector('.predict');
        pg.evaluate("(m)=>document.querySelector('.predict .opt[data-i=\"'+AK_DATA.missions.find(x=>x.id===m).answer+'\"] input').click()",mid);pg.click('[data-act=check]');pg.wait_for_timeout(400)
        chk('read solved '+mid,pg.evaluate("(m)=>!!AK_CORE.state().solved[m]",mid))
    pg.evaluate("location.hash='#/reading'");pg.wait_for_timeout(500);chk('reading hub',pg.locator('#view a[href^="#/mission/"]').count()>=50)
    pg.evaluate("location.hash='#/viz/go-loop'");pg.wait_for_selector('.watchbar');pg.click('[data-w=next]');chk('go visualiser live',pg.locator('.vbox').count()>=1)
    pg.evaluate("location.hash='#/viz/rust-borrow'");pg.wait_for_selector('.watchbar');pg.click('[data-w=next]');pg.click('[data-w=next]');chk('rust trace',"borrow" in pg.inner_text('.vboxes'))
    pg.evaluate("location.hash='#/parcel'");pg.wait_for_selector('.pcstop');
    pg.evaluate("document.querySelectorAll('.toast').forEach(e=>e.remove())")  # daily quests add toasts that can cover a stop
    for i in range(5): pg.click('.pcstop[data-k="%d"]'%i,force=True)
    pg.click('#pcSend');pg.wait_for_selector('#pcMsg b',timeout=15000);chk('parcel result',"⭐" in pg.inner_text('#pcMsg'))
    # share card
    pg.evaluate("location.hash='#/village'");pg.wait_for_selector('#shareB');pg.click('#shareB');pg.wait_for_selector('.ctmodal img',timeout=10000)
    pg.wait_for_function("document.querySelector('.ctmodal img').naturalWidth>0");chk('share png 1200 wide',pg.evaluate("document.querySelector('.ctmodal img').naturalWidth")==1200)
    pg.click('#scX')
    # lite mode
    pg.evaluate("location.hash='#/profile'");pg.wait_for_selector('#liteT');pg.check('#liteT');chk('lite class',pg.evaluate("document.body.classList.contains('lite')"))
    pg.evaluate("location.hash='#/village'");pg.wait_for_selector('.vscene');chk('lite no citizens',pg.locator('.ctcit').count()==0)
    pg.evaluate("location.hash='#/profile'");pg.wait_for_selector('#liteT');pg.uncheck('#liteT')
    chk('no js errors',not errs)
    if errs: print(errs[:4])
    b.close()
print(ok,'passed',bad,'failed')
