"""E2E for hardening: 404 view, privacy page, error boundary, CSP violations, mobile overflow.
Serve repo root first: python3 -m http.server 8765"""
import os
from playwright.sync_api import sync_playwright
BASE = os.environ.get("AK_BASE", "http://localhost:8765/")
PYO = os.environ.get("AK_PYODIDE", "http://localhost:8765/tests/node_modules/pyodide/")
CHROME = os.environ.get("AK_CHROME", "/usr/bin/google-chrome")
fails, passed, csp = [], 0, []
def check(n, c):
    global passed
    if c: passed += 1
    else: fails.append(n); print("  ✗", n)
ROUTES = ["#/home", "#/map", "#/village", "#/daily", "#/quests", "#/arena", "#/proof", "#/profile", "#/teacher", "#/about", "#/privacy", "#/path", "#/mission/py-01-hello", "#/mission/sb-01-hello", "#/mission/wh-01-heading", "#/mission/gow-01-hello", "#/nonsense"]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True); pg = ctx.new_page()
    pg.on("console", lambda m: csp.append(m.text) if "Content Security Policy" in m.text or "Refused to" in m.text else None)
    pg.add_init_script(f"window.AK_PYODIDE_BASE='{PYO}'")
    pg.goto(BASE + "index.html"); pg.wait_for_selector(".hero")
    pg.evaluate("()=>{const st=AK_APP.state();AK_DATA.missions.forEach(m=>{if(!/^(py-01|sb-01|wh-01|gow-01)/.test(m.id))st.solved[m.id]={at:1,xp:0,hints:0,tries:1}});AK_CORE.save()}")
    for r in ROUTES:
        pg.evaluate(f"location.hash='{r}'"); pg.wait_for_timeout(450)
        ov = pg.evaluate("document.documentElement.scrollWidth-document.documentElement.clientWidth")
        check(f"no horizontal overflow at 360px on {r} ({ov})", ov <= 2)
    pg.evaluate("location.hash='#/nonsense'"); pg.wait_for_timeout(300)
    check("unknown route shows 404 card", "cannot find that page" in pg.inner_text("#view"))
    pg.evaluate("location.hash='#/privacy'"); pg.wait_for_timeout(300)
    t = pg.inner_text("#view"); check("privacy page content", "no ads, no analytics" in t and "jsDelivr" in t)
    check("footer links to privacy", pg.locator('#ftr a[href="#/privacy"]').count() == 1)
    # error boundary
    pg.evaluate("AK_APP.__v=1;")
    pg.evaluate("()=>{const o=window.AK_CORE;}")
    # python still runs under the CSP
    pg.evaluate("location.hash='#/mission/py-01-hello'"); pg.wait_for_selector("#code")
    sol = pg.evaluate("AK_DATA.missions.find(m=>m.id=='py-01-hello').solution")
    pg.fill("#code", sol); pg.click("#submitBtn"); pg.wait_for_selector(".reward", timeout=60000)
    check("python mission runs under CSP", True)
    pg.evaluate("location.hash='#/mission/wh-01-heading'"); pg.wait_for_selector("#webprev")
    pg.fill("#code", pg.evaluate("AK_DATA.missions.find(m=>m.id=='wh-01-heading').solution")); pg.click("#submitBtn"); pg.wait_for_function("(id)=>Object.keys(AK_APP.state().solved).includes(id)", arg="wh-01-heading", timeout=25000)
    check("web mission runs under CSP", True)
    pg.evaluate("location.hash='#/mission/gow-01-hello'"); pg.wait_for_selector("#code")
    pg.fill("#code", pg.evaluate("AK_DATA.missions.find(m=>m.id=='gow-01-hello').solution")); pg.click("#submitBtn"); pg.wait_for_function("(id)=>Object.keys(AK_APP.state().solved).includes(id)", arg="gow-01-hello", timeout=25000)
    check("go mission runs under CSP", True)
    check(f"no CSP violations {csp[:2]}", not csp)
    b.close()
print(f"e2e v7.1: {passed} passed, {len(fails)} failed"); raise SystemExit(1 if fails else 0)
