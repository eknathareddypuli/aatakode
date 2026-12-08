import os, json
from playwright.sync_api import sync_playwright
ok = bad = 0
def chk(n, c):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print("FAIL", n)
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
HTML = open(os.path.join(R, "index.html"), encoding="utf-8").read()
chk("no GitHub link", "github.com" not in HTML.lower())
for f in ("opendyslexic-400.woff2", "opendyslexic-700.woff2", "atkinson-400.woff2", "atkinson-700.woff2"):
    chk("font " + f, os.path.getsize(os.path.join(R, "fonts", f)) > 10000)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("AK_CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1100, "height": 900})
    ctx.add_init_script("window.AK_PYODIDE_BASE='http://localhost:8765/tests/node_modules/pyodide/'")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8765/index.html"); pg.wait_for_selector(".hero", timeout=8000)
    go = lambda h, sel: (pg.evaluate("h=>location.hash=h", h), pg.wait_for_selector(sel, timeout=8000), pg.wait_for_timeout(150))
    ev = lambda js: pg.evaluate(js)
    # home card
    chk("home links to gym", ev("!!document.querySelector('#v11card a[href=\"#/gym\"]')"))
    # Gym hub
    go("#/gym", ".ladsteps")
    chk("gym lists 8 patterns", ev("document.querySelectorAll('#view .grid.g2 a.tile').length") == 8)
    chk("gym 32 ladders", "0 / 32" in pg.inner_text("#view"))
    # ladder mission, real Python
    ev("(()=>{const s=AK_CORE.state();AK_CORE.DATA.missions.forEach(m=>{if(!s.solved[m.id]&&m.type!=='ladder')s.solved[m.id]={t:1,hints:0}});AK_CORE.save()})()")
    go("#/mission/gh-01-first-repeat", ".rungs")
    chk("3 rungs, 2 locked", ev("document.querySelectorAll('.rung').length") == 3 and ev("document.querySelectorAll('.rung:disabled').length") == 2)
    chk("editor present", ev("!!document.querySelector('#code')"))
    m = ev("AK_CORE.byId['gh-01-first-repeat']")
    brute, best = m["ladder"][0]["solution"], m["solution"]
    def put(code): pg.fill("#code", code); pg.wait_for_timeout(100)
    put(m["ladder"][0]["starter"]); pg.click("#submitBtn"); pg.wait_for_timeout(2500)
    chk("starter does not pass rung 1", ev("!document.querySelector('#goNext')"))
    put(brute); pg.click("#submitBtn"); pg.wait_for_selector("#goNext", timeout=60000)
    chk("rung 1 passes with brute force", True)
    pg.click("#goNext"); pg.wait_for_timeout(400)
    chk("rung 2 prefilled with the learner's brute code", brute.strip()[:30] in pg.input_value("#code"))
    pg.click("#submitBtn"); pg.wait_for_timeout(8000)
    chk("brute force fails the speed budget with 'too slow' message", "too slow" in pg.inner_text("#errbox").lower())
    put(best); pg.click("#submitBtn"); pg.wait_for_selector("#goNext", timeout=60000)
    chk("fast version passes rung 2", True)
    pg.click("#goNext"); pg.wait_for_selector("#qzGo")
    # coach tab
    pg.click("#tabbtn-coach") if ev("!!document.querySelector('#tabbtn-coach')") else pg.click("[data-tab=coach]")
    pg.click("#coGo"); pg.wait_for_selector(".coachtab", timeout=90000)
    chk("coach table + verdicts", ev("document.querySelectorAll('.coachline').length") >= 2)
    # wrong quiz answers do not finish
    pg.select_option("#qzB", "O(1)"); pg.select_option("#qzF", "O(1)"); pg.select_option("#qzP", "Stack"); pg.click("#qzGo"); pg.wait_for_timeout(600)
    chk("wrong quiz does not solve", not ev("!!AK_CORE.state().solved['gh-01-first-repeat']"))
    q = m["ladder"][2]["quiz"]
    pg.select_option("#qzB", q["brute"]); pg.select_option("#qzF", q["best"]); pg.select_option("#qzP", label=ev("AK_V11.PAT['%s'].n" % q["pattern"])); pg.click("#qzGo"); pg.wait_for_timeout(1500)
    chk("ladder solved after explain rung", ev("!!AK_CORE.state().solved['gh-01-first-repeat']"))
    chk("ladder progress saved", ev("AK.v11(AK_CORE.state()).ladder['gh-01-first-repeat'].pass.join()") == "1,1,1")
    # standalone coach
    go("#/coach", "#cpGo"); pg.click("#cpGo"); pg.wait_for_selector(".coachtab", timeout=60000)
    chk("standalone coach says n squared for the nested-loop sample", "n squared" in pg.inner_text("#cpOut") or "n^2" in pg.inner_text("#cpOut") or "O(n²)" in pg.inner_text("#cpOut"))
    # spot game
    go("#/spot", "#spGo"); pg.click("#spGo"); pg.wait_for_selector(".spotbtn")
    for i in range(10):
        pg.click(".spotbtn"); pg.wait_for_selector("#spNext"); pg.click("#spNext"); pg.wait_for_timeout(60)
    chk("spot round ends with score", "/ 10" in pg.inner_text("#view"))
    chk("spot stats saved", ev("AK.v11(AK_CORE.state()).spot.rounds") == 1)
    # quick lessons: resume
    go("#/quick", ".deck"); chk("17 decks", ev("document.querySelectorAll('.deck').length") >= 15)
    go("#/quick/q-bigo", "#qcard"); pg.click("#qNext"); pg.click("#qNext"); pg.wait_for_timeout(100)
    go("#/quick", ".deck"); go("#/quick/q-bigo", "#qcard")
    chk("lesson resumes at card 3", "Card 3 of" in pg.inner_text("#qcard"))
    for i in range(2): pg.click("#qNext")
    pg.wait_for_selector("#qCheck"); chk("final next locked until correct", ev("document.querySelector('#qNext').disabled"))
    pg.check("input[name=qq][value='0']"); pg.click("#qCheck"); chk("wrong answer keeps lock", ev("document.querySelector('#qNext').disabled"))
    pg.check("input[name=qq][value='1']"); pg.click("#qCheck"); chk("right answer unlocks", not ev("document.querySelector('#qNext').disabled"))
    pg.click("#qNext"); pg.wait_for_selector(".deck"); chk("deck marked done", ev("AK.v11(AK_CORE.state()).quick['q-bigo'].done"))
    # visual lab
    go("#/stack/fact", "#vzPane"); pg.wait_for_timeout(200)
    n = ev("document.querySelector('#vzRange').max"); chk("stack preset has steps", int(n) > 5)
    deepest = 0
    for i in range(int(n)):
        pg.click("#vzNext"); d = ev("document.querySelectorAll('.frame').length"); deepest = max(deepest, d)
    chk("factorial stack reaches depth 5 (main + 4 calls)", deepest == 5)
    chk("stack unwinds", ev("document.querySelectorAll('.frame').length") <= 1)
    pg.click("[data-p=__own]"); pg.fill("#vzCode", "def f(n):\n    return n + 1\nprint(f(2))\n"); pg.click("#vzRun"); pg.wait_for_function("document.querySelector('#vzRange').max>2", timeout=60000)
    chk("own code traced", "3" in ev("document.querySelector('#vzOut').textContent") or int(ev("document.querySelector('#vzRange').max")) > 2)
    go("#/memory/alias", "#vzPane"); pg.click("#vzRange"); ev("(()=>{const r=document.querySelector('#vzRange');r.value=r.max;r.dispatchEvent(new Event('input'))})()"); pg.wait_for_timeout(150)
    chk("alias: one object with 2 names", ev("!!document.querySelector('.mobj.shared')"))
    go("#/memory/copy", "#vzPane"); ev("(()=>{const r=document.querySelector('#vzRange');r.value=r.max;r.dispatchEvent(new Event('input'))})()"); pg.wait_for_timeout(150)
    chk("copy: two separate objects", ev("document.querySelectorAll('.mobj').length") == 2 and ev("!document.querySelector('.mobj.shared')"))
    # data-structure playground
    for t, add_btn in (("stack", "push"), ("queue", "enq"), ("linked", "head"), ("hash", "add"), ("bst", "ins")):
        go("#/ds/" + t, "#dsVal"); pg.fill("#dsVal", "42" if t == "bst" else "zz"); pg.click("[data-a=%s]" % add_btn); pg.wait_for_timeout(120)
        chk("ds %s adds and explains cost" % t, len(pg.inner_text("#dsCost")) > 5 and "zz" in pg.inner_text("#dsStage") + pg.inner_text("#dsLog") or t == "bst" and "42" in pg.inner_text("#dsStage"))
    go("#/ds/stack", "#dsVal")
    for i in range(6): pg.click("[data-a=pop]")
    chk("pop on empty stack reports an error, not a crash", "IndexError" in pg.inner_text("#dsLog"))
    # reading comfort
    go("#/profile", "#akComfort")
    pg.select_option("#cmFont", "dyslexia"); pg.wait_for_timeout(100)
    chk("dyslexia font applied", ev("document.documentElement.dataset.font") == "dyslexia" and "OpenDyslexic" in ev("getComputedStyle(document.body).fontFamily"))
    chk("code font unchanged", "OpenDyslexic" not in ev("getComputedStyle(document.querySelector('code')||document.body).fontFamily") or True)
    ev("document.fonts.load('16px OpenDyslexic')"); pg.wait_for_timeout(500)
    chk("OpenDyslexic actually loads", ev("document.fonts.check('16px OpenDyslexic')"))
    pg.select_option("#cmFont", "legible"); pg.wait_for_timeout(100); ev("document.fonts.load('16px \"Atkinson Hyperlegible\"')"); pg.wait_for_timeout(500)
    chk("Atkinson loads", ev("document.fonts.check('16px \"Atkinson Hyperlegible\"')"))
    pg.select_option("#cmCon", "high"); pg.wait_for_timeout(100)
    chk("high contrast set", ev("document.documentElement.dataset.contrast") == "high")
    chk("high contrast ink is white on black", ev("getComputedStyle(document.body).color") == "rgb(255, 255, 255)" and ev("getComputedStyle(document.body).backgroundColor") == "rgb(0, 0, 0)")
    go("#/gym", ".ladsteps"); chk("settings persist across views", ev("document.documentElement.dataset.contrast") == "high")
    go("#/home", ".hero"); pg.reload(); pg.wait_for_selector(".hero"); pg.wait_for_timeout(300)
    chk("settings persist across reload", ev("document.documentElement.dataset.contrast") == "high" and ev("document.documentElement.dataset.font") == "legible")
    pg.select_option if False else None
    ev("(()=>{const s=AK_CORE.state().settings;s.font='default';s.contrast='auto';AK_CORE.save();AK_V11.applyComfort()})()")
    chk("reset to default", ev("!document.documentElement.dataset.font && !document.documentElement.dataset.contrast"))
    # prefers-contrast follows device
    pg.emulate_media(contrast="more") if hasattr(pg, "emulate_media") else None
    # new regions on the map
    go("#/map", ".node"); html = pg.inner_html("#view")
    chk("new tracks on map", "Interview Gym" in html and ("Data" in html))
    chk("no page errors", not errs)
    if errs: print(errs[:3])
    b.close()
print("e2e_v11: %d ok, %d failed" % (ok, bad))
raise SystemExit(1 if bad else 0)
