import os, json, time
from playwright.sync_api import sync_playwright
ok=bad=0
def chk(n,c):
    global ok,bad
    if c: ok+=1
    else: bad+=1; print("FAIL",n)
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')
# static artefacts
man=json.load(open(os.path.join(R,'manifest.webmanifest')))
chk('manifest has id/shortcuts>=3',man.get('id') and len(man.get('shortcuts',[]))>=3)
purposes=[i['purpose'] for i in man['icons']]
chk('maskable + any png icons','maskable' in purposes and any(i['sizes']=='512x512' and i['purpose']=='any' for i in man['icons']))
for i in man['icons']+[s['icons'][0] for s in man['shortcuts']]:
    chk('icon file '+i['src'],os.path.exists(os.path.join(R,i['src'])))
chk('splash links present',open(os.path.join(R,'index.html'),encoding='utf-8').read().count('apple-touch-startup-image')>=8)
chk('viewport-fit cover','viewport-fit=cover' in open(os.path.join(R,'index.html'),encoding='utf-8').read())
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('AK_CHROME','/usr/bin/google-chrome'),args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':800},has_touch=True,is_mobile=True)
    pg=ctx.new_page();errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    t0=time.time();pg.goto('http://localhost:8765/index.html');pg.wait_for_selector('.hero',timeout=8000);dt=time.time()-t0
    print('first render %.2fs'%dt);chk('first render under 2s (local)',dt<2.0)
    pg.wait_for_timeout(800)
    chk('boot skeleton gone',pg.evaluate("!document.querySelector('.bootsk')"))
    chk('theme-color synced',pg.evaluate("document.querySelector('#metaTheme').content")=='#15123a')
    pg.evaluate("AK_CORE.state().settings.theme='light';AK_CORE.save();document.documentElement.dataset.theme='light'");pg.wait_for_timeout(200)
    chk('theme-color follows light',pg.evaluate("document.querySelector('#metaTheme').content")=='#fbf6e9')
    pg.evaluate("document.documentElement.dataset.theme='dark'")
    # offline chip
    pg.wait_for_timeout(500);chk('offline chip present',pg.evaluate("!!document.querySelector('#akChip')"))
    chk('sw registered',pg.evaluate("navigator.serviceWorker.ready.then(()=>true)"))
    # profile app card
    pg.evaluate("location.hash='#/profile'");pg.wait_for_selector('#akApp');pg.wait_for_timeout(200)
    chk('app card has pack + text size + reminder',pg.evaluate("!!(document.querySelector('#akPack')&&document.querySelector('#akSzP')&&document.querySelector('#rmOn'))"))
    pg.click('#akSzP');pg.click('#akSzP');pg.wait_for_timeout(100)
    chk('text scale 120%',pg.evaluate("document.documentElement.style.fontSize")=='120%')
    pg.click('#akSz0');chk('text scale reset',pg.evaluate("document.documentElement.style.fontSize")=='')
    chk('ios/browser install help text',len(pg.inner_text('#akApp'))>80)
    chk('tap targets >=44px',pg.evaluate("[...document.querySelectorAll('#akApp .btn')].every(b=>b.getBoundingClientRect().height>=43)"))
    # reminder toggle stores settings (permission is auto-denied headless, so just check UI is safe)
    chk('reminder UI no error',len(errs)==0)
    # install sheet after first solve
    pg.evaluate("AK_CORE.state().settings.installSnooze='';AK_V101.offerInstall()");pg.wait_for_timeout(300)
    chk('install sheet shows',pg.evaluate("!!document.querySelector('#akInstall .ak-sheet-in')"))
    pg.click('#akInstall [data-never]');chk('never snoozes',pg.evaluate("AK_CORE.state().settings.installSnooze")=='never' and pg.evaluate("!document.querySelector('#akInstall')"))
    pg.evaluate("AK_CORE.state().settings.installSnooze='';AK_CORE.save()")
    # transitions: forward then back sets directional class
    pg.evaluate("location.hash='#/home'");pg.wait_for_timeout(200);pg.evaluate("location.hash='#/map'");pg.wait_for_timeout(100)
    chk('forward transition class',pg.evaluate("document.querySelector('#view').classList.contains('pg-fwd')"))
    pg.evaluate("history.back()");pg.wait_for_timeout(150)
    chk('back transition class',pg.evaluate("document.querySelector('#view').classList.contains('pg-back')"))
    # reduced motion disables transitions
    pg.evaluate("AK_CORE.state().settings.motion='reduce'");pg.evaluate("location.hash='#/profile'");pg.wait_for_timeout(100);pg.evaluate("location.hash='#/map'");pg.wait_for_timeout(100)
    chk('no transition when reduced',pg.evaluate("!document.querySelector('#view').classList.contains('pg-fwd')"))
    pg.evaluate("AK_CORE.state().settings.motion='auto'")
    # privacy plain card
    pg.evaluate("location.hash='#/privacy'");pg.wait_for_selector('.ak-priv');chk('privacy plain card',"stays on your device" in pg.inner_text('.ak-priv').lower())
    # no github link anywhere
    chk('no github link',pg.evaluate("![...document.querySelectorAll('a')].some(a=>/github\\.com/.test(a.href))"))
    # badge API tolerant
    chk('badge no throw',pg.evaluate("(()=>{try{AK_V101.badge();return true}catch(e){return false}})()"))
    # SW has notification + periodic sync handlers
    sw=open(os.path.join(R,'sw.js')).read();chk('sw handlers','periodicsync' in sw and 'notificationclick' in sw)
    # offline reload works
    pg.evaluate("location.hash='#/home'");ctx.set_offline(True);pg.reload();pg.wait_for_selector('.hero',timeout=8000);chk('offline reload renders',True);pg.wait_for_timeout(300);chk('offline chip says offline','Offline' in pg.inner_text('#akChip'))
    ctx.set_offline(False)
    chk('no page errors',len(errs)==0)
    if errs:print(errs[:3])
    b.close()
print('v10.1 e2e: %d passed, %d failed'%(ok,bad))
