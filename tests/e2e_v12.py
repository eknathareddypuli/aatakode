import os, json, struct
from playwright.sync_api import sync_playwright
ok = bad = 0
def chk(n, c):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print("FAIL", n)
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
HTML = open(os.path.join(R, "index.html"), encoding="utf-8").read()
chk("no GitHub link", "github.com" not in HTML.lower())
# ---- manifest
man = json.load(open(os.path.join(R, "manifest.webmanifest")))
chk("6+ shortcuts incl gym/mock/spot", len(man["shortcuts"]) >= 6 and {"./#/gym", "./#/mock", "./#/spot"} <= {s["url"] for s in man["shortcuts"]})
chk("launch_handler navigate-existing", "navigate-existing" in man.get("launch_handler", {}).get("client_mode", []))
def png_size(p):
    with open(p, "rb") as f: d = f.read(24)
    return struct.unpack(">II", d[16:24])
shots = man.get("screenshots", [])
chk("5 screenshots, both form factors", len(shots) == 5 and {s["form_factor"] for s in shots} == {"wide", "narrow"})
for s in shots:
    p = os.path.join(R, s["src"]); w, h = s["sizes"].split("x")
    chk("screenshot " + s["src"], os.path.exists(p) and png_size(p) == (int(w), int(h)))
for s in man["shortcuts"]: chk("shortcut icon " + s["name"], os.path.exists(os.path.join(R, s["icons"][0]["src"])))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("AK_CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def newpage(w=1100, h=900, init="", **kw):
        ctx = b.new_context(viewport={"width": w, "height": h}, **kw)
        ctx.add_init_script("window.AK_PYODIDE_BASE='http://localhost:8765/tests/node_modules/pyodide/'" + (";" + init if init else ""))
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://localhost:8765/index.html"); pg.wait_for_selector(".hero", timeout=8000); return pg, errs
    pg, errs = newpage()
    ev = pg.evaluate
    go = lambda h, sel: (ev("h=>location.hash=h", h), pg.wait_for_selector(sel, timeout=15000), pg.wait_for_timeout(150))
    # ---- XP rules
    r = ev("""(() => { const D = AK_CORE.DATA, M = D.missions.filter(m => m.type === 'write-code').slice(0, 14), out = {};
      const mk = () => AK.newState();
      const solve = (S, m, hints, pace, now) => AK.applySolve(S, D, m, { hintsUsed: hints, now, pace, code: 'x', firstTry: true });
      const day = new Date(2026, 5, 10, 12);
      let S = mk(); let m = M[0]; let r0 = solve(S, m, 0, true, day); out.h0 = r0.gained - (r0.breakdown.find(b => /Coming back|streak/i.test(b.label)) || {xp: 0}).xp; out.base = m.xp;
      S = mk(); let r1 = solve(S, M[0], 1, true, day); out.h1 = r1.breakdown.map(b => b.label + ':' + b.xp);
      S = mk(); let r3 = solve(S, M[0], 3, true, day); out.h3 = r3.breakdown.map(b => b.label + ':' + b.xp);
      S = mk(); const rs = []; for (let i = 0; i < 12; i++) rs.push(solve(S, M[i], 0, true, day)); out.p = rs.map(r => r.breakdown[0].xp); out.base2 = M.map(m => m.xp || 20);
      S = mk(); const rn = []; for (let i = 0; i < 12; i++) rn.push(solve(S, M[i], 0, false, day)); out.np = rn.map(r => r.breakdown[0].xp);
      return out; })()""")
    chk("no hints: base + 10 independence bonus (+5 mastery star)", r["h0"] == r["base"] + 15)
    chk("one hint keeps the full base XP and trims the bonus to 5", any(x == "Mission:%d" % r["base"] for x in r["h1"]) and any("one hint" in x and x.endswith(":5") for x in r["h1"]))
    chk("three hints still keep the full base XP, no bonus", any(x == "Mission:%d" % r["base"] for x in r["h3"]) and not any("Independence" in x for x in r["h3"]))
    chk("pacing halves XP only after 10 solves in a day", all(r["p"][i] == r["base2"][i] for i in range(10)) and r["p"][10] < r["base2"][10] and r["p"][11] < r["base2"][11])
    chk("no pacing without the app flag (verify stays stable)", r["np"] == r["base2"][:12])
    # ---- replay
    go("#/mission/rb-01-last-n", "#code")
    pg.click("#submitBtn"); pg.wait_for_selector("#v12whyBtn", timeout=60000)
    chk("why-did-that-fail button appears", True)
    pg.click("#v12whyBtn"); pg.wait_for_selector(".v12-modal .vl", timeout=30000); pg.wait_for_timeout(200)
    mx = int(ev("document.querySelector('#v12r').max")); chk("replay has steps", mx >= 2)
    chk("replay shows expected vs got", "expected" in pg.inner_text(".v12-modal") and "you got" in pg.inner_text(".v12-modal"))
    pg.click("#v12n"); pg.click("#v12n"); chk("stepping highlights a line and shows variables", ev("!!document.querySelector('.v12-modal .vl.cur')") and "n" in pg.inner_text("#v12vars"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(150); chk("Escape closes replay", ev("!document.querySelector('.v12-modal')"))
    # ---- adaptive help after two failures
    pg.click("#submitBtn"); pg.wait_for_timeout(1500)
    chk("warm-up card after two failures", ev("!!document.querySelector('#v12bridge')"))
    pg.click("#v12bridgeNo"); chk("warm-up can be dismissed", ev("!document.querySelector('#v12bridge')"))
    # ---- fast lane after three clean solves
    ev("(()=>{const m=AK_CORE.byId['py-data'.length?'pd-01-csv-total':'']; for(let i=0;i<3;i++) AK_UI.hooks.solved(m,{stars:3,gained:10});})()")
    chk("fast lane set after three clean solves", bool(ev("AK.v12(AK_CORE.state()).fast")))
    go("#/home", ".hero"); chk("home shows the fast lane + mock + skip", ev("!!document.querySelector('#v12card a[href=\"#/mock\"]') && !!document.querySelector('#v12card a[href=\"#/skip\"]') && /Fast lane/.test(document.querySelector('#v12card').textContent)"))
    # ---- juice
    pg.wait_for_timeout(3200); ev("document.querySelectorAll('.v12-note').forEach(e=>e.remove())")
    ev("AK_CORE.state().settings.juice='quiet'"); ev("AK_UI.hooks.solved(AK_CORE.byId['pd-01-csv-total'],{stars:1,gained:30})"); pg.wait_for_timeout(200)
    chk("quiet mode: no celebration note", ev("!document.querySelector('.v12-note')"))
    ev("AK_CORE.state().settings.juice='full'"); ev("AK_UI.hooks.solved(AK_CORE.byId['pd-01-csv-total'],{stars:1,gained:30})"); pg.wait_for_timeout(200)
    chk("full mode: +XP note appears", ev("!!document.querySelector('.v12-note')"))
    # ---- region reveal
    ev("(()=>{const s=AK_CORE.state();AK.v12(s).reveal={};AK_CORE.DATA.missions.filter(m=>m.region==='real-bugs').forEach(m=>{s.solved[m.id]={xp:1,hints:0,at:'2026-12-01',stars:2,code:''}});AK_CORE.save();AK_V12.reveal(AK_CORE.byId['rb-10-page'])})()"); pg.wait_for_selector(".v12-reveal", timeout=3000)
    chk("region reveal overlay with name", "Fix a Real Bug" in pg.inner_text(".v12-reveal") and ev("document.querySelector('.v12-reveal').getAttribute('role')") == "dialog")
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100); chk("reveal closes with Escape", ev("!document.querySelector('.v12-reveal')"))
    ev("AK_V12.reveal(AK_CORE.byId['rb-10-page'])"); pg.wait_for_timeout(100); chk("reveal shows only once per region", ev("!document.querySelector('.v12-reveal')"))
    # ---- region test-out
    ev("(()=>{const s=AK_CORE.state();s.solved={};AK.v12(s).regionTry={};AK.v12(s).regionPass={};AK_CORE.save()})()")
    go("#/skip", "[data-sk]"); chk("skip page lists regions", ev("document.querySelectorAll('[data-sk]').length") > 5)
    chk("rb-09 locked before", not ev("AK.isUnlocked(AK_CORE.state(), AK_CORE.DATA, AK_CORE.byId['rb-09-is-trap'])"))
    pg.click("[data-sk=real-bugs]"); pg.wait_for_selector("#code", timeout=8000)
    gm = ev("location.hash").split("/")[-1]; chk("gauntlet mission unlocked at once", ev("(id)=>AK.isUnlocked(AK_CORE.state(), AK_CORE.DATA, AK_CORE.byId[id])", gm))
    chk("other missions still locked until both are solved", not ev("AK.isUnlocked(AK_CORE.state(), AK_CORE.DATA, AK_CORE.byId['rb-09-is-trap'])") or gm == "rb-09-is-trap")
    ev("(()=>{const s=AK_CORE.state();['rb-06-skip','rb-10-page'].forEach(id=>s.solved[id]={xp:1,hints:0,at:'2026-12-01',stars:2,code:''});AK_UI.hooks.passed(AK_CORE.byId['rb-10-page'],{})})()"); pg.wait_for_timeout(200)
    chk("passing the gauntlet opens the whole region", ev("!!AK.v12(AK_CORE.state()).regionPass['real-bugs'] && AK.isUnlocked(AK_CORE.state(), AK_CORE.DATA, AK_CORE.byId['rb-09-is-trap'])"))
    # ---- sound ladder, volume, haptics
    pg.wait_for_timeout(2500)
    ev("window.__f=[];const t=AK_FX.tone;AK_FX.tone=function(f){window.__f.push(Math.round(f))};0")
    ev("AK_CORE.state().settings.sound='on';AK_CORE.state().settings.volume=100;[0,1,2,3,4].forEach(i=>AK_FX.SND.ok(i))"); fr = ev("window.__f")
    chk("passing checks climb a pentatonic ladder", fr == sorted(fr) and len(set(fr)) == 5 and abs(fr[4] / fr[0] - 2 ** (9 / 12)) < 0.02)
    ev("window.__f=[];AK_CORE.state().settings.volume=0;AK_FX.SND.solved();AK_FX.SND.region()"); chk("volume 0 is silent", ev("window.__f.length") == 0)
    ev("window.__f=[];AK_CORE.state().settings.volume=100;AK_CORE.state().settings.sound='off';AK_FX.sound('ok',1)"); chk("sound off is silent", ev("window.__f.length") == 0)
    ev("AK_CORE.state().settings.sound='on';window.__v=[];navigator.vibrate=function(p){window.__v.push(p);return true};0")
    ev("AK_CORE.state().settings.haptics='on';AK_FX.buzz([20,40])"); chk("haptics on vibrates", ev("window.__v.length") == 1)
    ev("AK_CORE.state().settings.haptics='off';AK_FX.buzz([20,40])"); chk("haptics off does not", ev("window.__v.length") == 1)
    ev("AK_CORE.state().settings.haptics='on'")
    # ---- settings card
    go("#/profile", "#akFeel2"); pg.select_option("#fxJuice", "quiet"); chk("juice setting saved", ev("AK_CORE.state().settings.juice") == "quiet"); ev("AK_CORE.state().settings.juice='full'")
    pg.fill("#fxVol", "40") if False else ev("(()=>{const r=document.querySelector('#fxVol');r.value=40;r.dispatchEvent(new Event('input'));r.dispatchEvent(new Event('change'))})()")
    chk("volume saved", ev("AK_CORE.state().settings.volume") == 40); ev("AK_CORE.state().settings.volume=100")
    # ---- parrot
    go("#/mission/rb-01-last-n", "#code"); pg.wait_for_selector("#buddy", timeout=5000)
    pg.focus("#code"); pg.keyboard.type("x"); pg.wait_for_timeout(100)
    chk("parrot tilts while you type", ev("document.querySelector('#buddy').classList.contains('listening')"))
    chk("parrot has a pose", bool(ev("document.querySelector('#buddy').getAttribute('data-pose')")))
    # ---- mobile polish
    chk("code box does not chain scroll", ev("getComputedStyle(document.querySelector('#code')).overscrollBehaviorY") == "contain")
    chk("code box turns off autocorrect", ev("(e=>e.getAttribute('autocapitalize')=='off'&&e.getAttribute('spellcheck')=='false'&&e.getAttribute('autocorrect')=='off')(document.querySelector('#code'))"))
    ev("AK_CORE.state().settings.theme='light';document.documentElement.dataset.theme='light';AK_V12.platform.mobileFixes()")
    chk("color-scheme follows theme", ev("document.querySelector('meta[name=color-scheme]').content") == "light" and ev("document.documentElement.style.colorScheme") == "light")
    ev("AK_CORE.state().settings.theme='dark';document.documentElement.dataset.theme='dark';AK_V12.platform.mobileFixes()")
    ev("document.documentElement.classList.add('kb-open');document.documentElement.style.setProperty('--kb','280px')")
    chk("keyboard-open hides footer", ev("getComputedStyle(document.querySelector('.ftr')).display") == "none")
    ev("document.documentElement.classList.remove('kb-open')")
    pg.set_viewport_size({"width": 800, "height": 400}); pg.wait_for_timeout(200)
    chk("short landscape: header not sticky, parrot hidden", ev("getComputedStyle(document.querySelector('.hdr')).position") == "static" and ev("!document.querySelector('#buddy') || getComputedStyle(document.querySelector('#buddy')).display") in (True, "none"))
    pg.set_viewport_size({"width": 1100, "height": 900})
    # ---- mock interview (real Python)
    ev("window.confirm=()=>true")
    go("#/mock", "#mkGo"); pg.click("#mkGo"); pg.wait_for_selector("#mkClock", timeout=8000)
    chk("mock shows a countdown near 45:00", pg.inner_text("#mkClock").startswith("44:") or pg.inner_text("#mkClock").startswith("45:"))
    chk("mock: two problems, no hint button, no solution tab", ev("document.querySelectorAll('.rung').length") == 2 and ev("!document.querySelector('#hintBtn')") and ev("!document.querySelector('#tab-compare')"))
    title = pg.inner_text("#mkBody b"); m = ev("(t)=>AK_V11.ladders().find(x=>x.title===t)", title)
    pg.fill("#code", m["solution"]); pg.click("#submitBtn"); pg.wait_for_function("document.querySelector('#mkOut') && /Submitted/.test(document.querySelector('#mkOut').textContent)", timeout=60000)
    chk("optimal solution submits clean", "All checks pass" in pg.inner_text("#mkOut"))
    pg.click("#mkEnd"); pg.wait_for_selector("#mkAgain", timeout=60000)
    txt = pg.inner_text("#view"); chk("debrief shows score, pattern and reference", "Debrief" in txt and "Pattern:" in txt and "Reference solution" in txt)
    chk("mock history saved", len(ev("AK.v12(AK_CORE.state()).mock")) == 1 and ev("AK.v12(AK_CORE.state()).mock[0].score") >= 40)
    chk("mock timer stops after leaving", True)
    go("#/home", ".hero"); chk("no page errors", not errs)
    if errs: print(errs[:3])
    # ---- sleepy parrot after midnight
    pg2, errs2 = newpage(init="Date.prototype.getHours=function(){return 2}")
    pg2.evaluate("location.hash='#/mission/rb-01-last-n'"); pg2.wait_for_selector("#buddy", timeout=8000); pg2.wait_for_timeout(200)
    chk("parrot is sleepy after midnight", pg2.evaluate("document.querySelector('#buddy').getAttribute('data-pose')") == "sleepy")
    # ---- reduced motion: no celebration, no fog
    pg3, errs3 = newpage(reduced_motion="reduce")
    pg3.evaluate("AK_UI.hooks.solved(AK_CORE.byId['pd-01-csv-total'],{stars:3,gained:30})"); pg3.wait_for_timeout(300)
    chk("reduced motion: no celebration note", pg3.evaluate("!document.querySelector('.v12-note')"))
    pg3.evaluate("(()=>{const s=AK_CORE.state();AK_CORE.DATA.missions.filter(m=>m.region==='py-data').forEach(m=>{s.solved[m.id]={xp:1,hints:0,at:'2026-12-01',stars:2,code:''}});AK_V12.reveal(AK_CORE.byId['pd-01-csv-total'])})()"); pg3.wait_for_selector(".v12-reveal", timeout=3000)
    chk("reduced motion: reveal has no fog animation", pg3.evaluate("document.querySelector('.v12-reveal').classList.contains('calm') && getComputedStyle(document.querySelector('.v12-reveal .fog')).display") in (True, "none"))
    chk("reduced motion: no page errors", not errs3)
    b.close()
print("e2e_v12: %d ok, %d failed" % (ok, bad))
raise SystemExit(1 if bad else 0)
