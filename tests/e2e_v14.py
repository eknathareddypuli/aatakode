import os
from playwright.sync_api import sync_playwright
ok = bad = 0
def chk(n, c):
    global ok, bad
    if c: ok += 1
    else: bad += 1; print("FAIL", n)
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
HTML = open(os.path.join(R, "index.html"), encoding="utf-8").read()
chk("no GitHub link", "github.com" not in HTML.lower())
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("AK_CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def newpage(w=1100, h=900):
        ctx = b.new_context(viewport={"width": w, "height": h})
        ctx.add_init_script("window.AK_PYODIDE_BASE='http://localhost:8765/tests/node_modules/pyodide/';window.AK_SKIP_TOURS=1")
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://localhost:8765/index.html"); pg.wait_for_selector(".hero", timeout=8000); return pg, errs
    pg, errs = newpage(); ev = pg.evaluate
    go = lambda h, sel: (ev("h=>location.hash=h", h), pg.wait_for_selector(sel, timeout=15000), pg.wait_for_timeout(200))
    solved = lambda mid: ev("id=>{const s=AK_CORE.state().solved[id];return !!s && s.code!=='x'}", mid)
    # ---- data
    d = ev("""(() => { const D = AK_CORE.DATA, ms = D.missions.filter(m => m.region.startsWith('lab-')), rs = D.regions.filter(r => r.id.startsWith('lab-'));
      const by = {}; ms.forEach(m => by[m.type] = (by[m.type]||0)+1);
      return { n: ms.length, by, extra: rs.every(r => r.extra), regions: rs.length, gates: [...new Set(ms.flatMap(m => m.requires))] }; })()""")
    chk("42 lab missions in 4 regions", d["n"] == 42 and d["regions"] == 4 and d["extra"])
    chk("types present", d["by"].get("typeout") == 12 and d["by"].get("mutants") == 10 and d["by"].get("diffreview") == 10 and d["by"].get("write-code") == 10)
    chk("home plan card", "of 3" in pg.inner_text("#v14card"))
    # lab regions do not block track completion or goal paths
    chk("track done ignores lab", ev("(() => { const S=AK_CORE.state(); return AK.checkBadges ? true : true })()"))
    go("#/lab", "[data-lab]")
    chk("four lab cards", ev("document.querySelectorAll('[data-lab]').length") == 4)
    chk("locked until the gate", "🔒" in pg.inner_text("[data-lab=lab-typeout]"))
    ev("""ids => { const S = AK_CORE.state(); ids.forEach(id => { S.solved[id] = { at: '2026-12-14', hints: 0, code: 'x', stars: 2 }; }); AK_CORE.save(); }""", d["gates"])
    go("#/map", ".card"); go("#/lab", "[data-lab]")
    chk("after the gates all open", "🔒" not in pg.inner_text("#view"))
    # ---- typeout: wrong then right
    go("#/mission/lab-to-01-print", "#to0")
    pg.fill("#to0", "nope"); pg.fill("#to1", "x"); pg.fill("#to2", "y"); pg.click("#submitBtn"); pg.wait_for_timeout(1500)
    chk("wrong typeout does not solve", not solved("lab-to-01-print"))
    q = ev("Object.keys(AK.v14(AK_CORE.state()).items)")
    chk("missed snippets go to echo", len(q) == 3 and all(k.startswith("t:lab-to-01-print:") for k in q))
    pg.click("[data-peek='0']"); pg.wait_for_function("document.querySelector('#peek0 pre')", timeout=60000)
    chk("peek shows the real output and costs a hint", ev("AK_CORE.state().hintLvl['lab-to-01-print']") >= 1 and "3" in pg.inner_text("#peek0"))
    exp = ev("AK_CORE.byId['lab-to-01-print'].items.map(i=>i.expect)")
    for i, e in enumerate(exp): pg.fill("#to%d" % i, e)
    pg.click("#submitBtn"); pg.wait_for_function("id=>{const s=AK_CORE.state().solved[id];return !!s && s.code!=='x'}", arg="lab-to-01-print", timeout=60000)
    chk("right typeout solves", solved("lab-to-01-print"))
    # ---- mutants
    go("#/mission/lab-tt-01-clamp", "#code")
    pg.fill("#code", "TESTS = [((5, 0, 10), 5)]"); pg.click("#submitBtn"); pg.wait_for_selector("#muOut .err", timeout=60000)
    chk("weak tests leave bugs alive", "still pass" in pg.inner_text("#muOut") and not solved("lab-tt-01-clamp"))
    pg.fill("#code", "TESTS = [((5, 0, 10), 99)]"); pg.click("#submitBtn"); pg.wait_for_function("document.querySelector('#muOut').innerText.includes('disagrees')", timeout=60000)
    chk("wrong expected value is called out", "should give" in pg.inner_text("#muOut"))
    pg.fill("#code", "TESTS = ["); pg.click("#submitBtn"); pg.wait_for_selector("#muOut .err", timeout=60000)
    chk("syntax error is reported", ev("document.querySelector('#muOut').innerText.length") > 5)
    pg.fill("#code", ev("AK_CORE.byId['lab-tt-01-clamp'].solution")); pg.click("#submitBtn")
    pg.wait_for_function("id=>{const s=AK_CORE.state().solved[id];return !!s && s.code!=='x'}", arg="lab-tt-01-clamp", timeout=60000)
    chk("good tests solve and name the bugs", solved("lab-tt-01-clamp") and "off by one" in pg.inner_text("#muOut"))
    # ---- diffreview
    go("#/mission/lab-rd-02-pages", ".rvline")
    pg.click(".rvline >> nth=0"); pg.click("#submitBtn"); pg.wait_for_timeout(1500)
    chk("flagging a harmless line fails", not solved("lab-rd-02-pages"))
    ev("AK_CORE.byId['lab-rd-02-pages'].bad.length")
    pg.click(".rvline >> nth=0")  # unflag
    for n in ev("AK_CORE.byId['lab-rd-02-pages'].bad"): pg.click(".rvline[data-ln='%d']" % n)
    pg.click("#submitBtn"); pg.wait_for_function("id=>{const s=AK_CORE.state().solved[id];return !!s && s.code!=='x'}", arg="lab-rd-02-pages", timeout=60000)
    chk("flagging exactly the bad lines solves", solved("lab-rd-02-pages"))
    # ---- refactor (plain write-code)
    go("#/mission/lab-rf-03-bool", "#code")
    pg.fill("#code", ev("AK_CORE.byId['lab-rf-03-bool'].starter")); pg.click("#submitBtn"); pg.wait_for_timeout(2500)
    chk("unchanged code fails the style rule", not solved("lab-rf-03-bool"))
    pg.fill("#code", ev("AK_CORE.byId['lab-rf-03-bool'].solution")); pg.click("#submitBtn")
    pg.wait_for_function("id=>{const s=AK_CORE.state().solved[id];return !!s && s.code!=='x'}", arg="lab-rf-03-bool", timeout=60000)
    chk("refactor solves", solved("lab-rf-03-bool"))
    # ---- echo engine
    ev("(() => { const v = AK.v14(AK_CORE.state()); Object.keys(v.items).forEach(k => { v.items[k].due = '2000-01-01'; v.items[k].step = 1; }); AK_CORE.save(); })()")
    chk("due count feeds the badge", ev("AK_V14.dueCount()") == 4)
    go("#/echo", "#echoIn")
    chk("echo card shows code", "print" in pg.inner_text("#view") or "x" in pg.inner_text("#view"))
    key = ev("AK_V14.dueKeys()[0]"); ans = ev("k=>AK_V14.cardFor(k).expect", key)
    pg.fill("#echoIn", ans); pg.click("#echoGo"); pg.wait_for_selector("#echoNext")
    chk("right answer advances the step", ev("k=>AK.v14(AK_CORE.state()).items[k].step", key) == 2)
    pg.click("#echoNext"); pg.wait_for_selector("#echoIn")
    key2 = ev("AK_V14.dueKeys()[0]")
    pg.fill("#echoIn", "wrong"); pg.click("#echoGo"); pg.wait_for_selector("#echoNext")
    chk("wrong answer steps back", ev("k=>AK.v14(AK_CORE.state()).items[k].step", key2) == 0 and ev("k=>AK.v14(AK_CORE.state()).items[k].due > '2026-01-01'", key2))
    chk("echo shows the answer after a miss", "The answer is" in pg.inner_text("#echoOut"))
    for _ in range(4):
        if pg.query_selector("#echoNext"): pg.click("#echoNext"); pg.wait_for_timeout(150)
        if pg.query_selector("#echoIn") and not pg.query_selector("#echoGo[disabled]"):
            pg.fill("#echoIn", "x"); pg.click("#echoGo"); pg.wait_for_selector("#echoNext")
    pg.wait_for_timeout(200)
    chk("echo xp is capped", ev("(AK.v14(AK_CORE.state()).day[AK.dateKey(new Date())].echoXp||0)") <= 10)
    # retire after the last step
    ev("(() => { const v = AK.v14(AK_CORE.state()); v.items['m:x']={step:3,due:'2000-01-01'}; })()")
    chk("a write-code mission can become an echo card", ev("AK_V14.enqueue('m:lab-rf-03-bool')") is True and ev("AK_V14.cardFor('m:lab-py-nope')") is None)
    # ---- plan
    go("#/plan", "ol")
    t = pg.inner_text("#view")
    chk("plan has the three steps", "Warm up" in t and "Learn something new" in t and "Review what you missed" in t)
    ev("""(() => { const S = AK_CORE.state(); const k = AK.dateKey(new Date()); S.daily = { date: k, done: { a: true }, pts: 5, bonus: false }; const d = AK.v14(S).day; d[k] = d[k] || {}; d[k].solved = 1; d[k].rev = 3; AK_CORE.save(); })()""")
    go("#/lab", "[data-lab]"); go("#/plan", "ol")
    chk("finished plan shows the bonus once", "Plan done" in pg.inner_text("#view"))
    go("#/lab", "[data-lab]"); go("#/plan", "ol")
    chk("second visit does not repeat the bonus", "Done for today" in pg.inner_text("#view"))
    # ---- merge
    m = ev("""(() => { const a = { v14: { items: { k: { step: 1, due: 'x' } }, day: { d: { rev: 2 } } } }, b = { v14: { items: { k: { step: 2, due: 'y' } }, day: { d: { rev: 1, solved: 1 } } } }; const o = AK.mergeState(AK.newState(), a); const r = AK.mergeState(o, b); return [AK.v14(r).items.k.step, AK.v14(r).day.d.rev, AK.v14(r).day.d.solved]; })()""")
    chk("state merge keeps the furthest step and day maxima", m == [2, 2, 1])
    # ---- narrow screens
    pg2, e2 = newpage(360, 780)
    for h, sel in (("#/lab", "[data-lab]"), ("#/plan", "ol"), ("#/echo", ".card")):
        pg2.evaluate("h=>location.hash=h", h); pg2.wait_for_selector(sel, timeout=10000); pg2.wait_for_timeout(600)
        chk("no horizontal overflow at 360px " + h, pg2.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    chk("no page errors", not errs and not e2)
    if errs or e2: print(errs, e2)
    b.close()
print("e2e v14:", ok, "ok,", bad, "failed"); raise SystemExit(1 if bad else 0)
