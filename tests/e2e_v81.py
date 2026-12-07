import os
from playwright.sync_api import sync_playwright
ok=bad=0
def chk(n,c):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print("FAIL",n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('AK_CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1100,'height':900});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html');pg.wait_for_timeout(1200)
    pg.evaluate("(()=>{const S=AK_CORE.state();S.seeds={earned:200,spent:0};S.shop.podneon=1;S.shop.kukka=1;AK_DATA.missions.filter(m=>m.region==='sql-select').forEach(m=>{S.solved[m.id]={hints:0,stars:2,at:'2025-01-01'}});AK_CORE.save()})()")
    pg.evaluate("location.hash='#/village'");pg.wait_for_selector('.vscene');pg.wait_for_timeout(800)
    chk('today card',pg.locator('.ctday').count()==1)
    chk('desc',pg.locator('#ctDesc').count()==1)
    pg.click('.cttag[data-grp=mk]',force=True);chk('place panel',pg.locator('#placePanel pre').count()==1)
    pg.click('#zIn');chk('zoom',pg.get_attribute('.vscene','viewBox')!='0 0 960 560')
    pg.click('#hcB');chk('hc',pg.locator('.vscene.ct-hc').count()==1)
    pg.evaluate("AK_FX.cityPlay('solve','it')");pg.wait_for_timeout(300);chk('event layer',pg.locator('.ctev').count()==1)
    chk('skin card',pg.locator('[data-skin]').count()>=1)
    chk('no errors',not errs)
    b.close()
print(ok,'passed',bad,'failed')
