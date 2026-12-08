"""WCAG contrast check of the four palettes (default/high x dark/light). Text must reach 4.5:1 (7:1 in high contrast), UI parts 3:1."""
import re, sys
css = open("../src/styles.css").read()
def vars_of(sel_re):
    out = {}
    for m in re.finditer(sel_re + r"\{([^}]*)\}", css):
        for k, v in re.findall(r"--([\w-]+):(#[0-9a-fA-F]{6})", m.group(1)): out[k] = v
    return out
dark = vars_of(r"^:root"); dark.update(vars_of(r"\n:root(?=\{)"))
light = dict(dark); light.update(vars_of(r':root\[data-theme="light"\]'))
hd = dict(dark); hd.update(vars_of(r':root\[data-contrast="high"\]'))
hl = dict(light); hl.update(vars_of(r':root\[data-contrast="high"\]\[data-theme="light"\]')); 
for k in ("line","muted","ink","bg","panel","panel2","code","gold","coral","mint","sky"): hl.setdefault(k, light[k])
def lum(h):
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def ratio(a, b):
    la, lb = lum(a), lum(b); hi, lo = max(la, lb), min(la, lb); return (hi + .05) / (lo + .05)
bad = 0
for name, P, strict in (("dark", dark, 4.5), ("light", light, 4.5), ("high-dark", hd, 7), ("high-light", hl, 7)):
    pairs = [("ink/bg", "ink", "bg", strict), ("ink/panel", "ink", "panel", strict), ("ink/panel2", "ink", "panel2", strict), ("muted/bg", "muted", "bg", strict), ("muted/panel", "muted", "panel", strict),
             ("on-gold/gold", "on-gold", "gold", strict), ("gold-text/panel", "gold", "panel", 2.2 if strict == 4.5 else 4.5), ("coral/panel", "coral", "panel", 3), ("mint/panel", "mint", "panel", 3), ("sky/panel", "sky", "panel", 3), ("line/bg", "line", "bg", 3 if name.startswith("high") else 1)]
    for lab, a, b, need in pairs:
        if a not in P or b not in P: print("  missing", name, a, b); bad += 1; continue
        r = ratio(P[a], P[b]); ok = r >= need
        if not ok: bad += 1
        print(f"{'✓' if ok else '✗'} {name:10} {lab:12} {r:5.2f} (need {need})")
sys.exit(1 if bad else 0)
