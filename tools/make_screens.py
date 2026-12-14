"""Rebuild the manifest screenshots. Needs: python3 -m http.server 8765 (from the repo root) and Playwright + Chrome (AK_CHROME)."""
import os
from playwright.sync_api import sync_playwright
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SHOTS = [("wide-home", 1280, 720, "#/home", ".hero"), ("wide-gym", 1280, 720, "#/gym", ".ladsteps"), ("narrow-home", 720, 1280, "#/home", ".hero"), ("narrow-ladder", 720, 1280, "#/mission/gh-01-first-repeat", ".rungs"), ("narrow-gym", 720, 1280, "#/gym", ".ladsteps")]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("AK_CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    for name, w, h, hash_, sel in SHOTS:
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, is_mobile=w < h, has_touch=w < h)
        pg = ctx.new_page(); pg.goto("http://localhost:8765/index.html"); pg.wait_for_selector(".hero", timeout=8000)
        pg.evaluate("h=>location.hash=h", hash_); pg.wait_for_selector(sel, timeout=8000); pg.wait_for_timeout(900)
        pg.evaluate("document.querySelectorAll('.tour, .ak-tour, #tour').forEach(e=>e.remove())")
        pg.screenshot(path=os.path.join(R, "screenshots", name + ".png")); ctx.close()
    b.close()
print("screenshots written")
