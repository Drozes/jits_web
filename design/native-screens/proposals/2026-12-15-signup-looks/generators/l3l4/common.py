import os
OUT = "/Users/msponagle/code/EloRated/jits_web/design/native-screens/proposals/2026-12-15-signup-looks/project"

def doc(title, w, h, fonts, css, body):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{fonts}&amp;display=swap">
<style>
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
"""

def write(name, html):
    p = os.path.join(OUT, name)
    open(p, "w").write(html)
    return p

def status_bar(c):
    return (f'<div style="height:47px;display:flex;align-items:center;justify-content:space-between;padding:4px 26px 0 36px;box-sizing:border-box">'
            f'<span style="font:600 16px/1 Inter,sans-serif;color:{c};letter-spacing:-0.2px">9:41</span>'
            f'<svg aria-hidden="true" width="70" height="13" viewBox="0 0 70 13"><g fill="{c}"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="6" rx="1"/><rect x="10" y="3.5" width="3" height="8.5" rx="1"/><rect x="15" y="1" width="3" height="11" rx="1"/></g>'
            f'<path d="M24 5.2a10 10 0 0 1 14 0M27.2 8.3a5.6 5.6 0 0 1 7.6 0" fill="none" stroke="{c}" stroke-width="1.8" stroke-linecap="round"/><circle cx="31" cy="11" r="1.4" fill="{c}"/>'
            f'<rect x="44" y="1" width="22" height="11" rx="3" fill="none" stroke="{c}" stroke-opacity=".45"/><rect x="46" y="3" width="16" height="7" rx="1.5" fill="{c}"/><rect x="67" y="4.5" width="1.6" height="4" rx=".8" fill="{c}" fill-opacity=".45"/></svg></div>')

def home_ind(c):
    return f'<div aria-hidden="true" style="position:absolute;left:128px;bottom:8px;width:134px;height:5px;border-radius:3px;background:{c}"></div>'

APPLE = '<svg aria-hidden="true" width="17" height="20" viewBox="0 0 814 1000"><path fill="{c}" d="M788 341c-6 4-108 62-108 190 0 149 130 201 134 202-1 3-21 72-69 142-43 62-88 123-156 123s-85-39-164-39c-76 0-104 41-166 41s-106-57-156-127C47 791 0 663 0 542c0-195 126-298 251-298 66 0 121 44 163 44 39 0 101-46 176-46 29 0 131 3 198 99zM554 159c31-37 53-88 53-139 0-7-1-14-2-20-51 2-111 34-147 76-29 32-55 84-55 136 0 8 1 16 2 18 3 1 8 1 14 1 45 0 102-30 135-72z"/></svg>'
GOOGLE = ('<svg aria-hidden="true" width="19" height="19" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/>'
          '<path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 7.2-10.4 7.2-17.6z"/>'
          '<path fill="#FBBC05" d="M10.5 28.6c-.5-1.5-.8-3-.8-4.6s.3-3.1.8-4.6l-8-6.2C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.9-6.2z"/>'
          '<path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>')

def icon(d, c, size=22, sw=1.8, vb=24, fill="none"):
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 {vb} {vb}"><path d="{d}" fill="{fill}" stroke="{c}" '
            f'stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>')

I_BACK = "M15 4 7 12l8 8"
I_CHECK = "M5 12.5l4.5 4.5L19 7.5"
I_LOC = "M20.5 3.5 3.5 10.6l7.1 2.8 2.8 7.1z"
I_BELL = "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.8 1.8H4.2zM10 20.5a2.2 2.2 0 0 0 4 0"
I_PLUS = "M12 5v14M5 12h14"
I_CAL = "M4 6.5h16v13H4zM4 10.5h16M8.5 4v4M15.5 4v4"
I_SEARCH = "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20"
I_MAIL = "M3.5 6h17v12h-17zM3.5 6.5l8.5 6.5 8.5-6.5"
I_CAM = "M4 8h3.5l1.8-2.5h5.4L16.5 8H20v11H4zM12 10.5a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6z"

def portrait(size, bg="#D6C8B4", radius="0", shoulders="#55667A", neck="#A47C61", face="#B68A6C", hair="#3A2E27"):
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 120 120" style="display:block;border-radius:{radius}">'
            f'<rect width="120" height="120" fill="{bg}"/><path d="M12 120c4-25 23-37 48-37s44 12 48 37z" fill="{shoulders}"/>'
            f'<rect x="51" y="64" width="18" height="22" rx="8" fill="{neck}"/><ellipse cx="60" cy="51" rx="20" ry="23" fill="{face}"/>'
            f'<path d="M39 49c-2-18 9-28 21-28 13 0 24 9 22 27-4-8-11-12-22-12-10 0-17 5-21 13z" fill="{hair}"/></svg>')

def numpad(bg="#D1D4DA", key="#FFFFFF", ink="#000000", sub="#3C3C43", home="#0B0B0C"):
    rows = [("1",""),("2","ABC"),("3","DEF"),("4","GHI"),("5","JKL"),("6","MNO"),("7","PQRS"),("8","TUV"),("9","WXYZ"),None,("0",""),"del"]
    ks = []
    for k in rows:
        if k is None:
            ks.append('<div></div>')
        elif k == "del":
            ks.append(f'<div style="display:flex;align-items:center;justify-content:center"><svg width="26" height="20" viewBox="0 0 26 20"><path d="M8 2h15a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 23 18H8L1.5 10z" fill="none" stroke="{ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.5l7 7M19 6.5l-7 7" stroke="{ink}" stroke-width="1.6" stroke-linecap="round"/></svg></div>')
        else:
            n, l = k
            ks.append(f'<div style="background:{key};border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1">'
                      f'<span style="font:400 25px/1 Inter,sans-serif;color:{ink}">{n}</span>'
                      + (f'<span style="font:600 10px/1 Inter,sans-serif;letter-spacing:2px;color:{sub};margin-top:2px">{l}</span>' if l else '') + '</div>')
    return (f'<div aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;height:291px;background:{bg};padding:6px 6px 0;box-sizing:border-box">'
            f'<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));grid-auto-rows:47px;gap:7px 6px">{"".join(ks)}</div>'
            f'{home_ind(home)}</div>')
