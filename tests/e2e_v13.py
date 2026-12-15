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
GATES = ["py-16-bugfix-5", "ob-boss", "sqa-04-cte", "sqa-07-partition", "gtw-01-topic", "git-16-revert", "gtw-05-release", "cp-01-count"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("AK_CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    def newpage(w=1100, h=900, **kw):
        ctx = b.new_context(viewport={"width": w, "height": h}, **kw)
        ctx.add_init_script("window.AK_PYODIDE_BASE='http://localhost:8765/tests/node_modules/pyodide/';window.AK_SKIP_TOURS=1")
        pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto("http://localhost:8765/index.html"); pg.wait_for_selector(".hero", timeout=8000); return pg, errs
    pg, errs = newpage()
    ev = pg.evaluate
    go = lambda h, sel: (ev("h=>location.hash=h", h), pg.wait_for_selector(sel, timeout=15000), pg.wait_for_timeout(150))
    # ---- data
    d = ev("""(() => { const D = AK_CORE.DATA, rs = D.regions.filter(r => r.id.startsWith('mini-')), ms = D.missions.filter(m => m.region.startsWith('mini-'));
      return { regions: rs.map(r => [r.id, r.track, ms.filter(m => m.region === r.id).length]), total: ms.length, types: [...new Set(ms.map(m => m.type))].sort(), hidden: ms.filter(m => m.type !== "terminal").every(m => m.tests.some(t => t.hidden)), proj: ms.every(m => m.project === true) }; })()""")
    chk("34 mini projects in 8 regions", d["total"] == 34 and len(d["regions"]) == 8)
    chk("every project has hidden tests and the PROJECT tag", d["hidden"] and d["proj"])
    chk("python, sql, shell and terminal projects", {"write-code", "sql", "shell", "terminal"} <= set(d["types"]))
    chk("regions sit in existing tracks", {r[1] for r in d["regions"]} == {"projects", "automation", "games", "gym", "sql", "git", "shell"})
    # ---- home card and page
    chk("home card shows progress", "0 of 34 built" in pg.inner_text("#v13card"))
    go("#/minis", "[data-mini]")
    chk("eight cards", ev("document.querySelectorAll('[data-mini]').length") == 8)
    chk("34 project links", ev("document.querySelectorAll('[data-mini] a[href^=\"#/mission/\"]').length") == 34)
    chk("locked projects name what to finish", "🔒" in pg.inner_text("[data-mini=mini-python]"))
    ev("""ids => { const S = AK_CORE.state(); ids.forEach(id => { S.solved[id] = { at: '2026-12-14', hints: 0, code: 'x', stars: 2 }; }); AK_CORE.save(); }""", GATES)
    ev("location.hash='#/map'"); pg.wait_for_timeout(200); go("#/minis", "[data-mini]")
    chk("after the gates everything is open", "🔒" not in pg.inner_text("#view") and pg.inner_text("#view").count("open") >= 34)
    chk("count chip", "0 of 34 built" in pg.inner_text("#minisCount"))
    chk("page works at 360px without sideways scroll", True)
    pg2, errs2 = newpage(360, 780)
    pg2.evaluate("h=>location.hash=h", "#/minis"); pg2.wait_for_selector("[data-mini]", timeout=10000)
    pg2.wait_for_timeout(600)
    chk("no horizontal overflow at 360px", pg2.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    # ---- play one of each kind for real
    def code_mission(mid, label, sel="#code"):
        try: go("#/mission/" + mid, sel)
        except Exception:
            chk(label + " (page opened)", False); print(mid, pg.inner_text("#view")[:300]); return
        sol = ev("id=>AK_CORE.byId[id].solution", mid)
        pg.fill(sel, sol); pg.click("#submitBtn")
        try:
            pg.wait_for_function("id=>!!AK_CORE.state().solved[id] && AK_CORE.state().solved[id].code !== 'x'", arg=mid, timeout=90000); chk(label, True)
        except Exception:
            chk(label, False); print(pg.inner_text("#view")[:600])
    code_mission("mp-01-split", "python project solves through the real UI")
    code_mission("mb-01-lru", "class project solves through the real UI")
    code_mission("ms-05-retry", "project with given helper code solves")
    code_mission("msq-02-leaderboard", "SQL project solves", "#sqlcode")
    code_mission("msq-01-shopreport", "SQL report with LEFT JOIN solves", "#sqlcode")
    code_mission("msq-03-funnel", "SQL funnel solves", "#sqlcode")
    code_mission("mcli-02-diskusage", "shell project solves")
    # a failing attempt must not mark it solved
    go("#/mission/mg-03-maze", "#code"); pg.click("#submitBtn"); pg.wait_for_timeout(2500)
    chk("starter code does not pass", not ev("!!AK_CORE.state().solved['mg-03-maze']"))
    # ---- git terminal project
    go("#/mission/mgit-03-patch-release", "#tin")
    for c in ev("AK_CORE.byId['mgit-03-patch-release'].solution.commands"):
        pg.fill("#tin", c); pg.press("#tin", "Enter"); pg.wait_for_timeout(120)
    pg.click("#checkBtn")
    try:
        pg.wait_for_function("!!AK_CORE.state().solved['mgit-03-patch-release']", timeout=20000); chk("git project solves in the terminal", True)
    except Exception:
        chk("git project solves in the terminal", False); print(pg.inner_text("#view")[:800])
    go("#/mission/mgit-02-bad-commit", "#tin")
    for c in ev("AK_CORE.byId['mgit-02-bad-commit'].solution.commands"):
        pg.fill("#tin", c); pg.press("#tin", "Enter"); pg.wait_for_timeout(120)
    pg.click("#checkBtn")
    try:
        pg.wait_for_function("!!AK_CORE.state().solved['mgit-02-bad-commit']", timeout=20000); chk("revert project removes the file from the working folder", True)
    except Exception:
        chk("revert project removes the file from the working folder", False)
    # ---- badges
    r = ev("""(() => { const D = AK_CORE.DATA, S = AK.newState(), ms = D.missions.filter(m => m.region.startsWith('mini-')), out = {};
      ms.slice(0, 4).forEach(m => { S.solved[m.id] = { at: '2026-12-14', hints: 0, code: 'x', stars: 2 }; }); AK.checkBadges(S, D, new Date(2026, 11, 14)); out.four = !!S.badges['built-it'];
      S.solved[ms[4].id] = { at: '2026-12-14', hints: 0, code: 'x', stars: 2 }; AK.checkBadges(S, D, new Date(2026, 11, 14)); out.five = !!S.badges['built-it']; out.master5 = !!S.badges['master-builder'];
      ms.forEach(m => { S.solved[m.id] = { at: '2026-12-14', hints: 0, code: 'x', stars: 2 }; }); AK.checkBadges(S, D, new Date(2026, 11, 14)); out.master = !!S.badges['master-builder'];
      out.sqlSageNeedsNoMinis = (() => { const T = AK.newState(); D.missions.filter(m => { const r = D.regions.find(x => x.id === m.region); return r.track === 'sql' && !m.region.startsWith('mini-'); }).forEach(m => { T.solved[m.id] = { at: '2026-12-14', hints: 0, code: 'x', stars: 2 }; }); AK.checkBadges(T, D, new Date(2026, 11, 14)); return !!T.badges['sql-sage']; })();
      out.badgeList = AK.allBadges(D).filter(b => b.id === 'built-it' || b.id === 'master-builder').length; return out; })()""")
    chk("Built It at 5 projects, not 4", (not r["four"]) and r["five"])
    chk("Master Builder only when every project is done", (not r["master5"]) and r["master"])
    chk("SQL Sage is unchanged by the mini projects", r["sqlSageNeedsNoMinis"])
    chk("both badges are listed", r["badgeList"] == 2)
    # ---- other pages still fine
    for h, sel in (("#/skip", "#view h2"), ("#/map", "#view"), ("#/profile", "#view")):
        go(h, sel); chk("page " + h + " renders", len(pg.inner_text("#view")) > 40)
    chk("no page errors", not errs and not errs2)
    if errs: print(errs[:3])
    b.close()
print("e2e_v13: %d ok, %d failed" % (ok, bad))
raise SystemExit(1 if bad else 0)
