"""Shared helpers for the L1/L2 signup look boards (Claude Design .dc.html files)."""
import os

OUT = "/Users/msponagle/code/EloRated/jits_web/design/native-screens/proposals/2026-12-15-signup-looks/project"
RED = "#E63946"

ICONS = {
    "back": '<path d="m15 18-6-6 6-6"></path>',
    "check": '<path d="M20 6 9 17l-5-5"></path>',
    "nav": '<path d="M3 11 22 2l-9 19-2-8-8-2z"></path>',
    "plus": '<path d="M12 5v14M5 12h14"></path>',
    "bell": '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path>',
    "pin": '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle>',
    "mail": '<rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="m22 7-10 6L2 7"></path>',
    "delete": '<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"></path><path d="m12 9 6 6"></path><path d="m18 9-6 6"></path>',
    "cal": '<rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path>',
    "search": '<circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path>',
}

APPLE_PATH = "M788 340c-6 4-108 62-108 190 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-164-40c-77 0-104 41-167 41s-106-58-156-128C44 789 0 663 0 543c0-191 124-292 246-292 65 0 119 43 160 43 39 0 100-45 174-45 28 0 130 3 208 91zM555 162c31-36 52-87 52-138 0-7-1-14-2-20-50 2-109 33-145 75-28 32-55 84-55 135 0 8 1 15 2 18 3 1 8 1 13 1 45 0 101-30 135-71z"

BANNED = [chr(0x2014), chr(0x2013), chr(0x2015)]


def ic(name, size=20, color="#FFFFFF", sw=2):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex-shrink: 0">{ICONS[name]}</svg>')


def apple(color="#000000", h=18):
    w = round(h * 0.814)
    return f'<svg width="{w}" height="{h}" viewBox="0 0 814 1000" aria-hidden="true" style="display: block; flex-shrink: 0"><path fill="{color}" d="{APPLE_PATH}"></path></svg>'


def gmark(fg, bg, size=20, font="Arial, sans-serif"):
    """A neutral 'G' mark (monochrome, not the Google logo)."""
    return (f'<span aria-hidden="true" style="width: {size}px; height: {size}px; border-radius: 50%; background: {bg}; color: {fg}; display: flex; '
            f'align-items: center; justify-content: center; font-family: {font}; font-weight: 700; font-size: {round(size*0.62)}px; line-height: 1; flex-shrink: 0">G</span>')


def portrait(w, h, ground, head, shoulders, label="Profile photo"):
    """Neutral stand-in portrait drawn with shapes only (no image, no likeness)."""
    vh = round(96 * h / w)
    return (f'<svg width="{w}" height="{h}" viewBox="0 0 96 {vh}" role="img" aria-label="{label}" style="display: block; flex-shrink: 0">'
            f'<rect width="96" height="{vh}" fill="{ground}"></rect>'
            f'<circle cx="48" cy="{vh-55}" r="18" fill="{head}"></circle>'
            f'<path d="M10 {vh}c2-20 18-32 38-32s36 12 38 32z" fill="{shoulders}"></path></svg>')


def status(color, font="-apple-system, 'SF Pro Text', Inter, sans-serif"):
    svg = (f'<svg width="70" height="13" viewBox="0 0 70 13" aria-hidden="true" style="display: block">'
           f'<rect x="0" y="8" width="3" height="4" rx="1" fill="{color}"></rect><rect x="5" y="6" width="3" height="6" rx="1" fill="{color}"></rect>'
           f'<rect x="10" y="3.5" width="3" height="8.5" rx="1" fill="{color}"></rect><rect x="15" y="1" width="3" height="11" rx="1" fill="{color}"></rect>'
           f'<path d="M24 5.2a8.5 8.5 0 0 1 12 0M26.4 7.7a5 5 0 0 1 7.2 0M28.8 10.2a1.6 1.6 0 0 1 2.4 0" stroke="{color}" stroke-width="1.6" fill="none" stroke-linecap="round"></path>'
           f'<rect x="42.5" y="1" width="23" height="11" rx="3" stroke="{color}" stroke-opacity="0.5" fill="none"></rect>'
           f'<rect x="44.5" y="3" width="19" height="7" rx="1.5" fill="{color}"></rect><rect x="67" y="4.5" width="1.6" height="4" rx="0.8" fill="{color}" fill-opacity="0.5"></rect></svg>')
    return (f'<div style="height: 47px; flex-shrink: 0; box-sizing: border-box; padding: 14px 26px 0 34px; display: flex; justify-content: space-between; align-items: center">'
            f'<span style="font-family: {font}; font-weight: 600; font-size: 16px; line-height: 20px; color: {color}">9:41</span>{svg}</div>')


def home(color, bg="transparent"):
    return (f'<div aria-hidden="true" style="height: 34px; flex-shrink: 0; background: {bg}; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 8px; box-sizing: border-box">'
            f'<span style="width: 134px; height: 5px; border-radius: 3px; background: {color}"></span></div>')


def keypad(bg="#2A2B30", key="#56575D", font="-apple-system, Inter, sans-serif"):
    """iOS dark number pad (weight in whole lbs): keys plus the home area, 291 px."""
    def k(n, letters=""):
        lt = f'<span style="font-family: {font}; font-size: 10px; line-height: 11px; letter-spacing: 2px; color: #FFFFFF">{letters}</span>' if letters else ""
        return (f'<span style="flex: 1; height: 46px; border-radius: 5px; background: {key}; display: flex; flex-direction: column; align-items: center; justify-content: center">'
                f'<span style="font-family: {font}; font-size: 25px; line-height: 28px; color: #FFFFFF">{n}</span>{lt}</span>')
    rows = [[("1", ""), ("2", "ABC"), ("3", "DEF")], [("4", "GHI"), ("5", "JKL"), ("6", "MNO")], [("7", "PQRS"), ("8", "TUV"), ("9", "WXYZ")]]
    rr = "".join('<div style="display: flex; gap: 6px">' + "".join(k(n, l) for n, l in r) + '</div>' for r in rows)
    last = ('<div style="display: flex; gap: 6px"><span style="flex: 1"></span>' + k("0") +
            f'<span style="flex: 1; height: 46px; display: flex; align-items: center; justify-content: center">{ic("delete", 24, "#FFFFFF", 1.6)}</span></div>')
    return (f'<div aria-hidden="true" style="flex-shrink: 0; height: 291px; box-sizing: border-box; background: {bg}; display: flex; flex-direction: column">'
            f'<div style="padding: 6px 6px 0; display: flex; flex-direction: column; gap: 7px">{rr}{last}</div>'
            f'<div style="flex: 1; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 8px"><span style="width: 134px; height: 5px; border-radius: 3px; background: #FFFFFF"></span></div></div>')


def page(title, w, h, fonts, body, bg, base_css=""):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{fonts}&display=swap">
<style>
body{{margin:0}}
{base_css}
</style>
</helmet>
<div style="width: {w}px; height: {h}px; box-sizing: border-box; position: relative; overflow: hidden; background: {bg}; display: flex; flex-direction: column">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''


def write(name, html, sizes, w, h):
    for bad in BANNED:
        assert bad not in html, f"dash in {name}"
    with open(os.path.join(OUT, name + ".dc.html"), "w") as f:
        f.write(html)
    sizes[name + ".dc.html"] = {"w": w, "h": h}
    return len(html)
