#!/usr/bin/env python3
"""Regenerate PWA icons and iOS splash screens from icon.svg. Needs rsvg-convert. Usage: python3 tools/make_assets.py"""
import os, re, subprocess
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(R, "icon.svg")).read()
inner = re.search(r"<svg[^>]*>(.*)</svg>", src, re.S).group(1)
BG = "#15123a"
def rsvg(svg, out, w, h):
    p = os.path.join(R, out); open(p + ".svg", "w").write(svg)
    subprocess.run(["rsvg-convert", "-w", str(w), "-h", str(h), p + ".svg", "-o", p], check=True); os.remove(p + ".svg")
logo = lambda s: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="{s}" height="{s}">{inner}</svg>'
# any-purpose icons (logo already full-bleed with its own background)
for s in (192, 512): rsvg(logo(s), f"icons/icon-{s}.png", s, s)
rsvg(logo(180), "icons/apple-touch-icon.png", 180, 180)
rsvg(logo(32), "icons/favicon-32.png", 32, 32)
# maskable: keep the mark inside the 80% safe zone
mk = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="{BG}"/><g transform="translate(9.6 9.6) scale(.7)">{inner}</g></svg>'
open(os.path.join(R, "icons/icon-maskable.svg"), "w").write(mk)
rsvg(mk, "icons/icon-maskable-512.png", 512, 512)
# iOS splash screens (portrait): w, h, css width, css height, dpr
SPL = [(1290,2796,430,932,3),(1179,2556,393,852,3),(1284,2778,428,926,3),(1170,2532,390,844,3),(1125,2436,375,812,3),(828,1792,414,896,2),(750,1334,375,667,2),(1668,2388,834,1194,2),(2048,2732,1024,1366,2),(1640,2360,820,1180,2),(1536,2048,768,1024,2)]
links = []
for w, h, cw, ch, d in SPL:
    s = min(w, h) * 0.26
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><defs><radialGradient id="g" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#2a2569"/><stop offset="1" stop-color="{BG}"/></radialGradient></defs>'
           f'<rect width="{w}" height="{h}" fill="url(#g)"/><g transform="translate({(w-s)/2} {h*0.36-s/2}) scale({s/64})"><rect width="64" height="64" rx="14" fill="{BG}"/>{inner}</g>'
           f'<text x="{w/2}" y="{h*0.36+s/2+s*0.32}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="700" font-size="{s*0.22}" fill="#f3f0ff">AataKode</text>'
           f'<text x="{w/2}" y="{h*0.36+s/2+s*0.52}" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="{s*0.1}" fill="#b9b3e6">play your way to code</text></svg>')
    rsvg(svg, f"splash/splash-{w}x{h}.png", w, h)
    links.append(f'<link rel="apple-touch-startup-image" href="splash/splash-{w}x{h}.png" media="(device-width:{cw}px) and (device-height:{ch}px) and (-webkit-device-pixel-ratio:{d}) and (orientation:portrait)">')
open(os.path.join(R, "splash/links.html"), "w").write("\n".join(links) + "\n")
print("icons and", len(SPL), "splash screens written")
