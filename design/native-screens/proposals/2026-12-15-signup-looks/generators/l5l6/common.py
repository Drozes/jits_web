"""Shared helpers for the L5 / L6 signup look boards."""
import math

OUT = "/Users/msponagle/code/EloRated/jits_web/design/native-screens/proposals/2026-12-15-signup-looks/project"
RED = "#E63946"
BANNED = (chr(0x2014), chr(0x2013), chr(0x2015))

APPLE_PATH = ("M16.37 1.43c0 1.14-.49 2.27-1.18 3.08-.74.9-1.99 1.57-2.99 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 "
              "0-1.15.57-2.27 1.21-2.98.8-.94 2.14-1.64 3.25-1.68.03.13.05.28.05.43zm4.56 15.71c-.03.07-.46 1.58-1.52 3.12-.94 "
              "1.34-1.94 2.71-3.43 2.71-1.52 0-1.9-.88-3.63-.88-1.7 0-2.3.91-3.67.91-1.38 0-2.33-1.26-3.43-2.8C3.45 16.46 2.42 "
              "13.65 2.42 11c0-4.28 2.8-6.55 5.55-6.55 1.45 0 2.68.95 3.6.95.87 0 2.22-1.01 3.9-1.01.61 0 2.89.06 4.37 2.19-.13.09"
              "-2.38 1.37-2.38 4.19 0 3.26 2.85 4.42 2.96 4.45z")


def apple_svg(size, color):
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 24 24" fill="{color}">'
            f'<path d="{APPLE_PATH}"/></svg>')


def google_svg(size):
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 48 48">'
            '<path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>'
            '<path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>'
            '<path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>'
            '<path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/>'
            '</svg>')


def icon(name, size=20, color="currentColor", sw=2):
    paths = {
        "back": '<path d="M15 5l-7 7 7 7"/>',
        "check": '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        "pin": '<path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
        "bell": '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
        "search": '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
        "plus": '<path d="M12 5v14M5 12h14"/>',
        "cal": '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
        "clock": '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
        "mail": '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
        "camera": '<path d="M4 8.5h3.2L9 6h6l1.8 2.5H20v10H4z"/><circle cx="12" cy="13" r="3.2"/>',
        "chev": '<path d="M9 5l7 7-7 7"/>',
        "user": '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/>',
        "shield": '<path d="M12 3.5l7 2.8v5.2c0 4.4-3 7.8-7 9-4-1.2-7-4.6-7-9V6.3z"/>',
        "edit": '<path d="M5 19h3.5L18.5 9 15 5.5 5 15.5z"/>',
    }
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" '
            f'stroke="{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{paths[name]}</svg>')


def statusbar(ink):
    return (f'<div style="position:absolute;left:0;top:0;width:390px;height:47px;display:flex;align-items:center;'
            f'justify-content:space-between;padding:0 26px 0 36px;box-sizing:border-box;color:{ink};'
            f'font-family:-apple-system,system-ui,sans-serif;font-size:16px;font-weight:600;">'
            f'<span>9:41</span>'
            f'<svg aria-hidden="true" width="68" height="13" viewBox="0 0 68 13" fill="currentColor">'
            f'<rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="6" rx="1"/>'
            f'<rect x="10" y="3.5" width="3" height="8.5" rx="1"/><rect x="15" y="1" width="3" height="11" rx="1"/>'
            f'<path d="M31 11.6l2.2-2.6a3.4 3.4 0 0 0-4.4 0z M26.3 6.5l1.5 1.7a5 5 0 0 1 6.4 0l1.5-1.7a7.3 7.3 0 0 0-9.4 0z '
            f'M23.6 3.6l1.5 1.7a9 9 0 0 1 11.8 0l1.5-1.7a11.4 11.4 0 0 0-14.8 0z"/>'
            f'<rect x="42.5" y="1.5" width="22" height="10" rx="3" fill="none" stroke="currentColor" stroke-opacity=".45"/>'
            f'<rect x="44.5" y="3.5" width="18" height="6" rx="1.5"/><path d="M66 5v3a1.6 1.6 0 0 0 0-3z" fill-opacity=".45"/>'
            f'</svg></div>')


def home_indicator(ink):
    return (f'<div aria-hidden="true" style="position:absolute;left:128px;bottom:8px;width:134px;height:5px;'
            f'border-radius:3px;background:{ink};"></div>')


def numpad(bg, key, ink, top=594):
    """iOS-style dark number pad, pinned to the bottom of the frame."""
    rows = [[("1", ""), ("2", "ABC"), ("3", "DEF")], [("4", "GHI"), ("5", "JKL"), ("6", "MNO")],
            [("7", "PQRS"), ("8", "TUV"), ("9", "WXYZ")], [None, ("0", ""), "del"]]
    out = [f'<div aria-hidden="true" style="position:absolute;left:0;top:{top}px;width:390px;height:{844 - top}px;'
           f'background:{bg};box-sizing:border-box;padding:6px 6px 0;display:grid;'
           f'grid-template-columns:repeat(3, minmax(0, 1fr));grid-auto-rows:46px;gap:6px;'
           f'font-family:-apple-system,system-ui,sans-serif;color:{ink};">']
    for r in rows:
        for k in r:
            if k is None:
                out.append('<div></div>')
            elif k == "del":
                out.append('<div style="display:flex;align-items:center;justify-content:center;">'
                           f'<svg width="26" height="20" viewBox="0 0 26 20" fill="none" stroke="{ink}" stroke-width="1.8" '
                           'stroke-linejoin="round" stroke-linecap="round"><path d="M8 2h15a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 23 18H8l-6.5-8z"/>'
                           '<path d="M12 6.5l7 7M19 6.5l-7 7"/></svg></div>')
            else:
                n, l = k
                sub = (f'<span style="font-size:10px;font-weight:600;letter-spacing:2px;line-height:1;">{l}</span>' if l else '')
                out.append(f'<div style="background:{key};border-radius:6px;display:flex;flex-direction:column;'
                           f'align-items:center;justify-content:center;gap:1px;"><span style="font-size:25px;line-height:1;">{n}</span>{sub}</div>')
    out.append('</div>')
    return "".join(out)


def doc(title, fonts, css, w, h, body):
    fonts = fonts.replace("&", "&amp;")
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
<link rel="stylesheet" href="{fonts}">
<style>
body{{margin:0}}
{css}
</style>
</helmet>
{body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''


def write(name, html):
    for bad in BANNED:
        assert bad not in html, (name, "dash")
    with open(f"{OUT}/{name}.dc.html", "w") as f:
        f.write(html)
    return len(html)


def arc(cx, cy, r, a0, a1):
    p0 = (cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0)))
    p1 = (cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1)))
    large = 1 if (a1 - a0) > 180 else 0
    return f"M{p0[0]:.2f} {p0[1]:.2f}A{r} {r} 0 {large} 1 {p1[0]:.2f} {p1[1]:.2f}"
