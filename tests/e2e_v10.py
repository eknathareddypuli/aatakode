import os, json
from playwright.sync_api import sync_playwright
ok=bad=0
def chk(n,c):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print("FAIL",n)
UNLOCK=open(os.path.join(os.path.dirname(__file__),'e2e_v9.py')).read().split('UNLOCK="""')[1].split('"""')[0]
def setcode(pg,code):
    pg.evaluate("(c)=>{const t=document.querySelector('#code');t.value=c;t.dispatchEvent(new Event('input',{bubbles:true}))}",code)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('AK_CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1100,'height':900});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html');pg.wait_for_timeout(1200)
    pg.click('.lpick[data-lang=rust]',force=True);pg.wait_for_selector('.vscene');pg.wait_for_timeout(500)
    # --- runnable rust
    pg.evaluate(UNLOCK,'rw-03-mut');pg.evaluate("location.hash='#/mission/rw-03-mut'");pg.wait_for_selector('#code')
    pg.click('#runBtn');pg.wait_for_timeout(300)
    chk('rust compile error shown',"E0384" in pg.inner_text('#errbox'))
    chk('rust why-did-it-fail coach',"Why did it fail" in pg.inner_text('#errbox'))
    pg.click('#submitBtn');pg.wait_for_timeout(500);chk('starter not solved',not pg.evaluate("!!AK_CORE.state().solved['rw-03-mut']"))
    sol=pg.evaluate("AK_DATA.missions.find(m=>m.id==='rw-03-mut').solution");setcode(pg,sol);pg.click('#runBtn');pg.wait_for_timeout(200)
    chk('rust output 15',pg.inner_text('#outbox').strip()=="15")
    pg.click('#submitBtn');pg.wait_for_timeout(900);chk('rust solved',pg.evaluate("!!AK_CORE.state().solved['rw-03-mut']"))
    chk('rewrite scheduled',pg.evaluate("!!AK.v10(AK_CORE.state()).rewrite['rw-03-mut']"))
    # every rust mission solution passes in the browser too
    allok=pg.evaluate("AK_DATA.missions.filter(m=>m.type==='rustcode').every(m=>AK.rustGrade(m.solution,m.tests).every(r=>r.ok))");chk('all rust solutions pass in browser',allok)
    # --- similar example and bridge on go mission
    pg.evaluate(UNLOCK,'gow-03-max' if pg.evaluate("!!AK_DATA.missions.find(m=>m.id==='gow-03-max')") else 'gow-02-add')
    gid='gow-03-max' if pg.evaluate("!!AK_DATA.missions.find(m=>m.id==='gow-03-max')") else 'gow-02-add'
    pg.evaluate("(g)=>location.hash='#/mission/'+g",gid);pg.wait_for_selector('#code');pg.wait_for_timeout(300)
    chk('similar example offered',pg.locator('#simBox').count()==1)
    pg.click('#submitBtn');pg.wait_for_timeout(500);pg.click('#submitBtn');pg.wait_for_timeout(700)
    chk('adaptive bridge after 2 fails',pg.locator('#v10help .bridge').count()==1)
    # --- go coach
    setcode(pg,'package main\nfunc main() {\n\tx := 5\n}\n');pg.click('#runBtn');pg.wait_for_timeout(500)
    chk('go coach text',"Why did it fail" in pg.inner_text('#errbox'))
    # --- error library
    pg.evaluate("location.hash='#/errors'");pg.wait_for_selector('#errList article');chk('error library entries',pg.locator('#errList article').count()>=20)
    pg.select_option('#errL','rust');chk('filter by language',pg.locator('#errList article').count()==6)
    pg.fill('#errQ','moved');chk('search',pg.locator('#errList article').count()==1)
    pg.evaluate("location.hash='#/errors/E0382'");pg.wait_for_selector('#err-E0382')
    # --- code review
    pg.evaluate(UNLOCK,'cr-01-injection');pg.evaluate("location.hash='#/mission/cr-01-injection'");pg.wait_for_selector('.rvline')
    pg.click('.rvline[data-ln="1"]');pg.evaluate("document.querySelector('input[name=rvc][value=\"1\"]').click()");pg.click('#rvSubmit');pg.wait_for_timeout(500)
    chk('review wrong not solved',not pg.evaluate("!!AK_CORE.state().solved['cr-01-injection']"))
    pg.click('.rvline[data-ln="1"]');pg.click('.rvline[data-ln="2"]');pg.evaluate("document.querySelector('input[name=rvc][value=\"0\"]').click()");pg.click('#rvSubmit');pg.wait_for_timeout(900)
    chk('review solved',pg.evaluate("!!AK_CORE.state().solved['cr-01-injection']"))
    # --- relight, rewrite, boosts
    pg.evaluate("""()=>{const S=AK_CORE.state();AK_DATA.missions.filter(m=>m.region==='rust-basics'||m.region==='rust-own').forEach(m=>{S.solved[m.id]={hints:0,stars:2,at:'2026-01-01'}});AK.v10(S).rewrite['rw-03-mut'].due='2026-01-02';AK_CORE.save()}""")
    pg.evaluate("location.hash='#/home'");pg.wait_for_selector('#v10boost');pg.wait_for_timeout(300)
    chk('boost: rewrite due',pg.locator('#v10boost a[href^="#/rewrite/"]').count()==1)
    chk('boost: relight',pg.locator('#v10boost a[href^="#/relight/"]').count()==1)
    pg.evaluate("location.hash='#/rewrite/rw-03-mut'");pg.wait_for_selector('#rwCode');pg.fill('#rwCode','fn main() {}');pg.click('#rwGo');pg.wait_for_timeout(300)
    chk('rewrite wrong',"Not quite" in pg.inner_text('#rwOut'))
    pg.fill('#rwCode',sol);pg.click('#rwGo');pg.wait_for_timeout(300);chk('rewrite right',"Remembered" in pg.inner_text('#rwOut'));chk('rewrite recorded',pg.evaluate("!!AK.v10(AK_CORE.state()).rewrite['rw-03-mut'].done"))
    pg.evaluate("location.hash='#/relight/rust-basics'");pg.wait_for_selector('#view h2');
    for i in range(6):
        if pg.locator('#rlOpts button').count():
            pg.evaluate("()=>{const b=[...document.querySelectorAll('#rlOpts button')];b[0].click()}");pg.wait_for_selector('#rlNext');pg.click('#rlNext')
        elif pg.locator('#rlShow').count():
            pg.click('#rlShow');pg.click('#rlYes')
        else: break
    pg.wait_for_timeout(300);chk('relight finished',pg.evaluate("!!AK.v10(AK_CORE.state()).relit['rust-basics']"))
    # --- city story and landmarks
    pg.evaluate(UNLOCK,'cf-01-jam');pg.evaluate("()=>{const m=AK_CORE.byId['cf-01-jam'];AK_CORE.state().solved[m.id]={hints:0,stars:3,at:'2026-12-08'};AK_UI.hooks.solved(m,{});}")
    chk('city log entry',pg.evaluate("AK.v10(AK_CORE.state()).cityLog.length")==1)
    pg.evaluate("""()=>{const S=AK_CORE.state();AK_DATA.missions.filter(m=>m.region==='cap-cli').forEach(m=>{S.solved[m.id]={hints:0,stars:3,at:'2026-12-08'}});AK_CORE.save()}""")
    pg.evaluate("location.hash='#/village'");pg.wait_for_selector('#v10city');pg.wait_for_timeout(1500)
    chk('story animation played',pg.locator('.v10story').count()>=1)
    chk('landmark shown',"Toolsmith Tower" in pg.inner_text('#v10city'));chk('city log shown',"Traffic is flowing" in pg.inner_text('#v10city'))
    # --- backup nudge
    pg.evaluate("""()=>{const S=AK_CORE.state();AK.v10(S).backup={last:'',solvesAt:0,snooze:''};AK_CORE.save()}""")
    pg.evaluate("location.hash='#/home'");pg.wait_for_selector('#bkNudge');chk('backup nudge',True)
    with pg.expect_download() as d: pg.click('#bkNow')
    chk('backup file',d.value.suggested_filename.startswith('aatakode-progress-'));chk('backup recorded',pg.evaluate("!!AK.v10(AK_CORE.state()).backup.last"))
    pg.evaluate("location.hash='#/errors'");pg.wait_for_timeout(300);pg.evaluate("location.hash='#/home'");pg.wait_for_timeout(500);chk('nudge gone after export',pg.locator('#bkNudge').count()==0)
    chk('no github link',pg.locator('a[href*="github.com"]').count()==0)
    chk('no page errors',not errs)
    if errs: print(errs[:5])
    b.close()
print("ok",ok,"bad",bad)
raise SystemExit(1 if bad else 0)
