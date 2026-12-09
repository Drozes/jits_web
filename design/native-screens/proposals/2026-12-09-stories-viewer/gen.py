#!/usr/bin/env python3
"""Generates the "Proposed (Dec 9 Stories viewer)" boards (P-SV-*), NOT YET PUBLISHED.

Static markup only: this script writes .dc.html files; nothing in the boards is script-built.
Usage:
  python3 gen.py                 # first pass, every board at 4000 px
  ./measure.sh                   # headless Chrome writes heights.json
  python3 gen.py heights.json    # final pass with the measured heights
Writes project/P-SV-*.dc.html and boards.json next to this file. build_canvas.py merges the page into a
fresh copy of the canvas index.

Decision (owner, 2026-12-09): replace the vertical Reels-style pager with "Option B: Flat Stories".
Prototype: https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz (Option B column).

Sources of truth for the unchanged chrome (drawn literally):
  Code:   apps/mobile/components/highlight-viewer/ (viewer-header.tsx, viewer-actions.tsx,
          reel-rail-button.tsx, reel-mute-button.tsx, reel-scrims.tsx, viewer-report.tsx,
          viewer-subject-line.tsx, viewer-frame.tsx, viewer-states.tsx, viewer-copy.ts) and
          apps/mobile/components/reels/ (reel-tile-frame.tsx, reel-tile-ready.tsx).
  Canvas: snapshots in src/ of the live "Current app" boards Main (Home), 34-Highlight-Viewer and
          34b-Highlight-Viewer-Public at canvas version 1796856766-7d51. The Home frames are rebuilt
          from src/Main.dc.html (header, Recent Activity and tab bar kept byte for byte; only the
          Highlights row is redrawn), so unchanged Home chrome stays identical to "Current app".
  Tokens: apps/mobile/lib/tokens.ts (dark) and ON_MEDIA. NativeWind rem = 14 px.
No em dashes anywhere (the generator asserts it).
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "project")
SRC = os.path.join(HERE, "src")
os.makedirs(OUT, exist_ok=True)
HEIGHTS = json.load(open(sys.argv[1])) if len(sys.argv) > 1 and os.path.exists(sys.argv[1]) else {}
CANVAS_VERSION = "1796856766-7d51"  # fresh read 2026-12-09
BAD_DASHES = (chr(0x2014), chr(0x2013), chr(0x2015))

# ---- tokens (dark), apps/mobile/lib/tokens.ts ----
VOID, PANEL, PLATE, BRIGHT = "#0D0F14", "#13151B", "#1E222B", "#262A34"
INK, INK2, INK3 = "#E8EDF2", "#9CA3AF", "#8D929D"
RED = "#E63946"
HL, HLF, HLS = "rgba(107,114,128,0.45)", "rgba(107,114,128,0.20)", "rgba(107,114,128,0.62)"
OM_TEXT, OM_TEXT2, OM_SCRIM, OM_BADGE = "#E8EDF2", "rgba(232,237,242,0.72)", "rgba(0,0,0,0.55)", "rgba(0,0,0,0.88)"
PH = "rgba(232,237,242,0.35)"
MONO, DM, INTER = "'JetBrains Mono', monospace", "'DM Sans', sans-serif", "'Inter', sans-serif"
# Annotation marks (proposal only, never app UI): ink plate with void numerals, dashed ink zones.
ANN, ANN_INK = INK, VOID

FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;700&family=Inter:wght@400;500&family=JetBrains+Mono:wght@400;500;700&display=swap">'

# ---- lucide icons (24 grid, stroke 2), as on boards 34 / 34b / Main ----
I = {
    "x": '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>',
    "volume2": '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"></path><path d="M16 9a5 5 0 0 1 0 6"></path><path d="M19.364 18.364a9 9 0 0 0 0-12.728"></path>',
    "send": '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"></path><path d="m21.854 2.147-10.94 10.939"></path>',
    "download": '<path d="M12 15V3"></path><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="m7 10 5 5 5-5"></path>',
    "sliders": '<path d="M10 5H3"></path><path d="M12 19H3"></path><path d="M14 3v4"></path><path d="M16 17v4"></path><path d="M21 12h-9"></path><path d="M21 19h-5"></path><path d="M21 5h-7"></path><path d="M8 10v4"></path><path d="M8 12H3"></path>',
    "flag": '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"></path>',
    "clapper": '<path d="m12.296 3.464 3.02 3.956"></path><path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3z"></path><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path><path d="m6.18 5.276 3.1 3.899"></path>',
    "chev_r": '<path d="m9 18 6-6-6-6"></path>',
}


def ic(name, size=20, color="currentColor", style=""):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="2" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex-shrink: 0{"; " + style if style else ""}">{I[name]}</svg>')


def q(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace("'", "&#39;")


# ---- sample data: the Home Highlights row (8 reels on page 1, BUILD-SPEC sample data) ----
# Order follows lib/highlight/reel-lane.ts homeFeedOrder: own unseen, friend / timed newest first,
# then everyone else and own seen reels newest first. Reels 1 to 4 match the Current app Home board.
REELS = [
    dict(n=1, own=True, cap="vs Dana Okafor", chip="YOU", dur=28, date="SEP 29", handle="@marcusreyes", who="Your highlight vs Dana Okafor"),
    dict(n=2, cap="Sam Whitfield", chip="YOU TIMED", dur=31, date="SEP 29", handle="@samwhitfield", who="Sam Whitfield's highlight, from a match you timed", tag_a11y="from a match you timed"),
    dict(n=3, cap="Leo Tanaka", chip="FRIEND", dur=24, date="SEP 24", handle="@leotanaka", who="Leo Tanaka's highlight, from a friend", tag_a11y="from a friend"),
    dict(n=4, cap="Priya Shah", chip=None, dur=35, date="SEP 23", handle="@priyashah", who="Priya Shah's highlight"),
    dict(n=5, cap="Jordan Cruz", chip=None, dur=26, date="SEP 21", handle="@jordancruz", who="Jordan Cruz's highlight"),
    dict(n=6, cap="Dana Okafor", chip=None, dur=29, date="SEP 18", handle="@danaokafor", who="Dana Okafor's highlight"),
    dict(n=7, own=True, cap="vs Leo Tanaka", chip="YOU", dur=33, date="SEP 12", handle="@marcusreyes", who="Your highlight vs Leo Tanaka"),
    dict(n=8, cap="Sam Whitfield", chip=None, dur=27, date="SEP 10", handle="@samwhitfield", who="Sam Whitfield's highlight"),
]
R = {r["n"]: r for r in REELS}


def name_of(r):
    return r["cap"][3:] if r.get("own") else r["cap"]


# ---- text atoms (proposal sheet style of the Oct 6 Matches tab page) ----
def mono(t, size=10, color=INK3, w=500, ls=1.68, caps=True, extra=""):
    tt = "text-transform: uppercase; " if caps else ""
    return (f'<span style="font-family: {MONO}; font-weight: {w}; font-size: {size}px; line-height: {round(size * 1.3)}px; '
            f'letter-spacing: {ls}px; font-variant-numeric: tabular-nums; {tt}color: {color}; white-space: nowrap{"; " + extra if extra else ""}">{q(t)}</span>')


def body(t, size=13, color=INK2, w=400, extra=""):
    return (f'<span style="font-family: {INTER}; font-weight: {w}; font-size: {size}px; line-height: {round(size * 1.4)}px; '
            f'color: {color}{"; " + extra if extra else ""}">{q(t)}</span>')


def heading(t, size=16, color=INK, tag="span", extra=""):
    return (f'<{tag} style="margin: 0; font-family: {DM}; font-weight: 700; font-size: {size}px; line-height: {round(size * 1.25)}px; '
            f'color: {color}{"; " + extra if extra else ""}">{q(t)}</{tag}>')


def caption(t):
    return (f'<div style="display: flex; flex-direction: row; align-items: center; gap: 8px; padding: 0 16px">'
            f'{mono(t, 10, INK3, 700, 2.52, True, "white-space: normal; max-width: 300px")}<div style="flex: 1; min-width: 24px; height: 1px; background: {HLF}"></div></div>')


def sheet_title(t, sub):
    return (f'<div style="display: flex; flex-direction: column; gap: 6px; padding: 0 16px">'
            f'{heading(t, 18, INK, "h1", "text-wrap: balance")}<p style="margin: 0; text-wrap: pretty">{body(sub, 12, INK2)}</p></div>')


def sheet(inner):
    return f'<div style="padding: 47px 0 40px 0; display: flex; flex-direction: column; gap: 14px; flex-shrink: 0">{inner}</div>'


def mark(n, x, y):
    """A numbered annotation mark on a frame (proposal only)."""
    return (f'<span aria-hidden="true" style="position: absolute; left: {x:.0f}px; top: {y:.0f}px; z-index: 20; width: 20px; height: 20px; box-sizing: border-box; '
            f'border-radius: 2px; background: {ANN}; border: 1px solid {VOID}; display: flex; align-items: center; justify-content: center; '
            f'font-family: {MONO}; font-weight: 700; font-size: 11px; line-height: 14px; color: {ANN_INK}">{n}</span>')


def legend(items):
    """Spec callouts under a frame, keyed to the marks."""
    rows = "".join(
        f'<div style="display: flex; flex-direction: row; align-items: flex-start; gap: 10px">'
        f'<span style="flex-shrink: 0; width: 20px; height: 20px; box-sizing: border-box; border-radius: 2px; background: {ANN}; display: flex; align-items: center; justify-content: center; '
        f'font-family: {MONO}; font-weight: 700; font-size: 11px; line-height: 14px; color: {ANN_INK}">{n}</span>'
        f'<p style="margin: 0; flex: 1; min-width: 0">{body(t, 12, INK2)}</p></div>'
        for n, t in items)
    return f'<div style="display: flex; flex-direction: column; gap: 10px; padding: 0 16px">{rows}</div>'


def bullets(items, size=12, color=INK2):
    return "".join(
        f'<div style="display: flex; flex-direction: row; align-items: flex-start; gap: 10px">'
        f'<span style="width: 4px; height: 4px; margin-top: {round(size * 0.6)}px; background: {INK3}; flex-shrink: 0"></span>'
        f'<p style="margin: 0; flex: 1; min-width: 0">{body(t, size, color)}</p></div>' for t in items)


def notes_block(title, items):
    return (f'<div style="display: flex; flex-direction: column; gap: 8px; padding: 0 16px">{mono(title, 10, INK3, 700, 2.52)}'
            f'<div style="display: flex; flex-direction: column; gap: 6px">{bullets(items)}</div></div>')


# ---- viewer chrome (literal from code / boards 34 and 34b, plus the proposed bars) ----
SAFE_TOP, SAFE_BOTTOM = 47, 34
BARS_TOP = SAFE_TOP + 8          # spec 8.2: 8 pt below the top inset
HEADER_TOP = BARS_TOP + 2 + 8    # top row below the bars (gap not specified; 8 pt drawn)


def video(r, state="PLAYING", bg=PLATE):
    return (f'<div role="img" aria-label="{q(r["who"])}, {r["dur"]} seconds" style="position: absolute; inset: 0; background: {bg}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px">'
            f'<span style="font-family: {MONO}; font-weight: 500; font-size: 10px; line-height: 16px; letter-spacing: 2px; color: {PH}">REEL {r["n"]} · {q(name_of(r).upper())}</span>'
            f'<span style="font-family: {MONO}; font-weight: 500; font-size: 10px; line-height: 16px; letter-spacing: 2px; color: {PH}">HIGHLIGHT REEL 9:16 ({state})</span></div>')


def scrims(rail):
    s = (f'<div aria-hidden="true" style="position: absolute; top: 0; left: 0; right: 0; height: 120px; background: linear-gradient(to bottom, rgba(13,15,20,0.5), rgba(13,15,20,0)); pointer-events: none"></div>'
         f'<div aria-hidden="true" style="position: absolute; bottom: 0; left: 0; right: 0; height: 400px; background: linear-gradient(to bottom, rgba(13,15,20,0), rgba(13,15,20,0.7)); pointer-events: none"></div>')
    if rail:
        s += '<div aria-hidden="true" style="position: absolute; top: 0; bottom: 0; right: 0; width: 96px; background: linear-gradient(to right, rgba(13,15,20,0), rgba(13,15,20,0.45)); pointer-events: none"></div>'
    return s


def bars(fills):
    """Segmented progress, spec 8.2: 8 pt side margins, 2 pt tall, 2 pt gaps, square ends; track ON_MEDIA ink
    at 35%, fill ON_MEDIA ink. fills: 0..1 per drawn segment, left to right."""
    cells = "".join(
        f'<div style="flex: 1 1 0; min-width: 0; height: 2px; overflow: hidden; position: relative">'
        f'<div style="position: absolute; inset: 0; background: {OM_TEXT}; opacity: 0.35"></div>'
        f'<div style="position: relative; height: 2px; width: {round(fill * 100)}%; background: {OM_TEXT}"></div></div>'
        for fill in fills)
    return f'<div aria-hidden="true" style="position: absolute; z-index: 5; top: {BARS_TOP}px; left: 8px; right: 8px; height: 2px; display: flex; flex-direction: row; gap: 2px">{cells}</div>'


def seg_window(loaded, current, progress, window=10, lead=4):
    """Spec 8.2 / S9: at most 10 segments; window start = clamp(active - 4, 0, loaded - 10) (0-based), so the
    current segment sits fifth from the left until the end of the loaded list. current is 1-based."""
    a = current - 1
    start = 0 if loaded <= window else max(0, min(a - lead, loaded - window))
    end = min(loaded, start + window)
    return [1 if i < a else (progress if i == a else 0) for i in range(start, end)]


def header():
    # Spec 8.2 / PM16 / S10: top row below the bars; on the right the mute toggle, then Close (top-right).
    # The left side is left empty: the spec's "top line" (today's reel-top-line) held only C-V1 and C-V2, both removed.
    return (f'<div style="position: absolute; z-index: 5; top: 0; left: 0; right: 0; box-sizing: border-box; padding: {HEADER_TOP}px 14px 0 14px; min-height: 44px; display: flex; flex-direction: row; align-items: center; justify-content: flex-end; gap: 8px">'
            f'<button type="button" aria-label="Mute" style="width: 44px; height: 44px; box-sizing: border-box; border: 0; padding: 0; border-radius: 4px; background: {OM_SCRIM}; display: flex; align-items: center; justify-content: center; color: {OM_TEXT}; cursor: pointer">{ic("volume2", 20)}</button>'
            f'<a href="P-SV-09-Home-After-Close.dc.html" aria-label="Close" style="width: 44px; height: 44px; box-sizing: border-box; border-radius: 4px; background: {OM_SCRIM}; display: flex; align-items: center; justify-content: center; color: {OM_TEXT}">{ic("x", 22)}</a></div>')


def rail_item(label, aria, icon, primary=False, href=None):
    bg = RED if primary else OM_SCRIM
    color = VOID if primary else OM_TEXT
    inner = ic(icon, 20)
    if href:
        plate = f'<a href="{href}" aria-label="{q(aria)}" style="width: 44px; height: 44px; box-sizing: border-box; border-radius: 3px; background: {bg}; display: flex; align-items: center; justify-content: center; color: {color}">{inner}</a>'
    else:
        plate = f'<button type="button" aria-label="{q(aria)}" style="width: 44px; height: 44px; box-sizing: border-box; border: 0; padding: 0; border-radius: 3px; background: {bg}; display: flex; align-items: center; justify-content: center; color: {color}; cursor: pointer">{inner}</button>'
    return (f'<div style="width: 64px; display: flex; flex-direction: column; align-items: center; gap: 3.5px">{plate}'
            f'<span aria-hidden="true" style="font-family: {DM}; font-weight: 700; font-size: 11px; line-height: 14px; text-align: center; color: {OM_TEXT}; white-space: nowrap">{label}</span></div>')


def rail(r):
    if r.get("own"):
        items = (rail_item("Share", "Share to Instagram", "send", True, "35-Highlight-Share.dc.html")
                 + rail_item("Save", "Save to Photos", "download")
                 + rail_item("Improve", "Improve this reel", "sliders"))
    else:
        items = rail_item("Report", "Report reel", "flag")
    return f'<div style="display: flex; flex-direction: column; align-items: center; gap: 17.5px">{items}</div>'


def meta(r):
    parts = ""
    if not r.get("own"):
        tag = ""
        if r.get("chip"):
            tag = (f'<span style="height: 18px; box-sizing: border-box; padding: 0 5.25px; border-radius: 2px; background: {OM_BADGE}; display: flex; align-items: center; '
                   f'font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 1.12px; font-variant-numeric: tabular-nums; color: rgba(255,255,255,0.85); white-space: nowrap">{q(r["chip"])}</span>')
        a11y = f'{name_of(r)}, {r["tag_a11y"]}' if r.get("tag_a11y") else name_of(r)
        parts += (f'<div role="group" aria-label="{q(a11y)}" style="display: flex; flex-direction: row; align-items: center; gap: 7px">'
                  f'<span style="flex-shrink: 1; min-width: 0; font-family: {DM}; font-weight: 700; font-size: 14px; line-height: 18px; color: {OM_TEXT}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{q(name_of(r))}</span>{tag}</div>')
    parts += (f'<div style="font-family: {MONO}; font-weight: 400; font-size: 12px; line-height: 16px; text-transform: uppercase; font-variant-numeric: tabular-nums; color: {OM_TEXT2}">{r["date"]} · 0:{r["dur"]:02d}</div>'
              f'<a href="https://www.instagram.com/{r["handle"][1:]}/" aria-label="Instagram, {r["handle"]}" title="Opens Instagram" style="align-self: flex-start; padding: 3.5px 0; font-family: {INTER}; font-weight: 400; font-size: 12px; line-height: 16px; color: {OM_TEXT}">{r["handle"]}</a>')
    return f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3.5px">{parts}</div>'


def overlay(r, top_line=""):
    # ReelOverlay without the bottom 2 pt bar (progress moved to the segmented bars at the top).
    return (f'<div style="position: absolute; z-index: 5; left: 0; right: 0; bottom: 0; padding-bottom: {SAFE_BOTTOM}px; display: flex; flex-direction: column">{top_line}'
            f'<div style="display: flex; flex-direction: row; align-items: flex-end; gap: 10.5px; padding: 0 12px 10.5px 16px">{meta(r)}{rail(r)}</div></div>')


def viewer_face(r, segs, state="PLAYING", top_line="", bg=PLATE):
    return video(r, state, bg) + scrims(bool(r.get("own"))) + bars(segs) + overlay(r, top_line) + header()


def phone(inner, h=844, label=None, bg="#000"):
    aria = f' role="group" aria-label="{q(label)}"' if label else ""
    return f'<div{aria} style="width: 390px; height: {h}px; position: relative; overflow: hidden; background: {bg}; flex-shrink: 0">{inner}</div>'


# ---- Home (rebuilt from the Main snapshot; only the Highlights row is redrawn) ----
MAIN = open(os.path.join(SRC, "Main.dc.html")).read()
_root_open = re.search(r'<div style="width: 390px; height: 866px;[^"]*">', MAIN)
assert _root_open, "Main snapshot: root not found"
_inner = MAIN[_root_open.end():MAIN.rindex("</div>\n</x-dc>")]
_inner = re.sub(r"<!--.*?-->", "", _inner, flags=re.S)
_LIST_RE = re.compile(r'<div role="list" aria-label="Highlights".*?</section>', re.S)
assert len(_LIST_RE.findall(_inner)) == 1, "Main snapshot: Highlights list not found exactly once"
HOME_H = 866
# Row geometry (reel-tile-frame.tsx): 104 x 185 poster in a 112 x 193 frame; row padding 4 / 12.
TILE_COL = 112
ROW_TOP = 158   # top of the first tile frame on the Main board (header 103 + main pt 24 + label 21 + gap 6 + row pt 4)


def tile(r, ring, pressed=False, empty=False, href="P-SV-03-Viewer-Own.dc.html"):
    chip = ""
    if r.get("chip"):
        chip = (f'<span style="position: absolute; top: 6px; left: 6px; height: 18px; box-sizing: border-box; padding: 0 5px; border-radius: 2px; background: rgba(30,34,43,0.85); display: flex; align-items: center; '
                f'font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 1.12px; color: {INK2}; font-variant-numeric: tabular-nums; white-space: nowrap">{q(r["chip"])}</span>')
    dur = (f'<span style="position: absolute; bottom: 5px; left: 5px; height: 18px; box-sizing: border-box; padding: 0 5px; border-radius: 2px; background: {OM_BADGE}; display: flex; align-items: center; '
           f'font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; color: #FFFFFF; font-variant-numeric: tabular-nums">{r["dur"]}s</span>')
    poster = (f'<div style="position: relative; width: 104px; height: 185px; border-radius: 4px; overflow: hidden; background: {BRIGHT}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px">'
              f'{ic("clapper", 18, INK3)}<span style="font-family: {MONO}; font-weight: 500; font-size: 10px; line-height: 13px; letter-spacing: 1.12px; color: {INK3}">POSTER</span>{chip}{dur}</div>')
    if empty:  # the slot the card left (open) or flies back into (close)
        poster = f'<div style="width: 104px; height: 185px; border-radius: 4px; background: {VOID}"></div>'
    border = INK if ring else "transparent"
    scale = ""  # shipped tile: plain Pressable, no press feedback
    who = r["who"]
    who = "your" + who[4:] if who.startswith("Your") else who
    label = "Watch " + who + (", unwatched" if ring else "")
    return (f'<a href="{href}" role="listitem" aria-label="{q(label)}" style="flex-shrink: 0; width: 112px; display: flex; flex-direction: column; gap: 6px; color: {INK}; {scale}">'
            f'<div style="width: 112px; height: 193px; box-sizing: border-box; padding: 2px; border: 2px solid {border}; border-radius: 6px">{poster}</div>'
            f'<div style="padding: 0 4px; min-height: 30px; display: flex; flex-direction: column; gap: 2px"><span style="font-family: {DM}; font-weight: 700; font-size: 12px; line-height: 16px; color: {INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{q(r["cap"])}</span></div></a>')


def home(rings, offset=0, pressed=None, empty=None):
    """Home with the row scrolled by `offset` px. rings: reel numbers that show the ring."""
    tiles = "".join(tile(r, r["n"] in rings, pressed == r["n"], empty == r["n"],
                         "P-SV-03-Viewer-Own.dc.html" if r.get("own") else "P-SV-04-Viewer-Friend.dc.html") for r in REELS)
    row = (f'<div role="list" aria-label="Highlights" style="display: flex; flex-direction: row; padding: 4px 12px; overflow: hidden">'
           f'<div style="display: flex; flex-direction: row; flex-shrink: 0; transform: translateX({-offset}px)">{tiles}</div></div></section>')
    inner = _LIST_RE.sub(lambda m: row, _inner)
    return f'<div style="position: absolute; inset: 0; width: 390px; height: 866px; display: flex; flex-direction: column; overflow: hidden; background: {VOID}">{inner}</div>'


# ---- boards ----
BOARDS = []


def page(title, w, h, inner):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{q(title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONTS}
<style>
body{{margin:0;background:#0D0F14;font-family:'Inter',sans-serif;color:#E8EDF2;line-height:1.25}}
a{{color:#EC6A74;text-decoration:none}}a:hover{{color:#F0556B}}
</style>
</helmet>
<div style="width: {w}px; height: {h}px; box-sizing: border-box; background: {VOID}; color: {INK}; display: flex; flex-direction: column; overflow: hidden; position: relative">
{inner}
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


def board(file, title, inner, w=390):
    h = int(HEIGHTS.get(file, 4000))
    html = page(title, w, h, inner)
    assert not any(d in html for d in BAD_DASHES), f"{file}: em or en dash"
    with open(os.path.join(OUT, file), "w") as f:
        f.write(html)
    BOARDS.append({"file": file, "title": title, "w": w, "h": h})


def sv(n, slug, title, sub, parts):
    board(f"P-SV-{n:02d}-{slug}.dc.html", f"Proposed (Dec 9): {title}", sheet(sheet_title(title, sub) + "".join(parts)))


# 01 Home row tap ---------------------------------------------------------------------------------------
RING0 = {1, 2, 3, 4, 5, 6, 8}  # every reel not yet watched (own reel 7 was watched before)
sv(1, "Home-Row-Tap", "Home row: tap a tile to open the story",
   "The Highlights row keeps its layout, order, snapping and copy (8.4, PM18). One thing changes: every unwatched reel carries the ring, "
   "other athletes' reels included (8.9, D-S3; today only your own reels can be unseen). The tapped tile is where the zoom open starts.",
   [caption("Home, row at rest; tapping your reel vs Dana Okafor"),
    phone(home(RING0, pressed=1) + mark(1, 20, 150) + mark(2, 136, 150) + mark(3, 360, 160), HOME_H, "Home with the Highlights row"),
    legend([
        (1, "Tap: the shipped tile is a plain Pressable with no press feedback (reel-tile-ready.tsx), unchanged. Release measures this tile's poster rect (measureInWindow) and opens the viewer at this reel. Building, ghost, CTA, see-all and skeleton tiles are never stories (S1)."),
        (2, "Ring on other athletes' reels (new, 8.9). Same token (`unseen-ring`, ink, 2 pt, never Signal Red). Public rings come from the new `unseen` key of `get_public_highlights` (jr_be-iirf); a missing key reads as no ring, so the client can ship first. Your reel 7 (vs Leo Tanaka, off screen) was watched before, so it has no ring."),
        (3, "The story is this lane in feed order (8 reels on page 1 here), opened at the tapped reel and paging on through `loadMore`. Home's order is unchanged: a public reel's ring does not move it (8.9)."),
    ]),
    notes_block("Unchanged", [
        "Tile 104 x 185 in a 112 x 193 ring frame; source chips YOU, YOU TIMED and FRIEND; the duration chip; captions (vs {opponent} on your reels, the name on others); snapToInterval 112.",
        "Header, Recent Activity and the tab bar are the Current app Home board, byte for byte. The Film tab carousel opens the same viewer (8.1).",
    ])])

# 02 Zoom open --------------------------------------------------------------------------------------------
# Spec 8.4: the full-screen card is scaled so the 9:16 poster fills the tile (corners at the tile's 4 pt),
# then springs to full screen while the void backdrop goes 0 to 1. Drawn about 55% through.
t = 0.55
tx, ty = 16 + 52, ROW_TOP + 4 + 92.5             # tile poster centre
s0 = max(104 / 390, 185 / 844)
sc = s0 + (1 - s0) * t
cxc, cyc = tx + (195 - tx) * t, ty + (422 - ty) * t
cw, ch = 390 * sc, 844 * sc
cx, cy = cxc - cw / 2, cyc - ch / 2
card = (f'<div style="position: absolute; z-index: 10; left: {cx:.1f}px; top: {cy:.1f}px; width: {cw:.1f}px; height: {ch:.1f}px; border-radius: {4 * (1 - t):.1f}px; overflow: hidden; background: {BRIGHT}; '
        f'display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px">'
        f'{ic("clapper", 22, INK3)}<span style="font-family: {MONO}; font-weight: 500; font-size: 10px; line-height: 13px; letter-spacing: 1.12px; color: {INK3}; text-align: center">POSTER, FIRST RENDER</span></div>')
dim = f'<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 9; background: {VOID}; opacity: {t:.2f}"></div>'
sv(2, "Zoom-Open", "Zoom open from the tile",
   "The full-screen card starts scaled down onto the tapped tile and springs to full screen while the void backdrop fades in (8.4, S26). "
   "The poster is drawn in the first render, so the zoom starts on a picture, never on black; playback starts when the card lands.",
   [caption("Mid open, about 55% through"),
    phone(home(RING0, empty=1) + dim + card + mark(1, cx + cw - 28, cy + 8) + mark(2, 20, 150) + mark(3, 340, 30) + mark(4, cx + 8, cy + 8), HOME_H, "Zoom open, mid frame"),
    legend([
        (1, "The card: the full-screen page scaled so the 9:16 poster fills the tile, corners starting at the tile's 4 pt radius, sprung to full screen (stiffness 250, damping 28; about 300 ms). Poster from the shared cache key (8.5), so it is there in the first frame."),
        (2, "The tapped tile is hidden (opacity 0) for as long as the viewer is open, so the reel reads as lifted out of the row (under the card here)."),
        (3, "The `void` backdrop goes from 0 to 1 over the open. Taps and gestures are ignored until the open settles."),
        (4, "No chrome during the open: the card is the bare poster. When the open settles and playback starts, the chrome (bars, top row, rail, meta) fades in over 150 ms (CHROME_FADE_MS); under Reduce Motion it appears instantly. Decided 2026-12-09 (was design gap B)."),
    ]),
    notes_block("Edge cases", [
        "Presentation: a transparentModal with no native animation and no native swipe-back, so Home stays mounted behind the zoom (8.1, S25).",
        "Opened without a tile (single-reel mode: push, bell, match detail, summary, deep link): no zoom; a 200 ms fade in (as Reduce Motion).",
        "Reduce Motion: a 200 ms fade in instead of the zoom (8.7).",
    ])])

# 03 Viewer own reel ---------------------------------------------------------------------------------------
segs03 = seg_window(8, 1, 0.4)
sv(3, "Viewer-Own", "Viewer: your own reel (bars on top, close top-right, rail with red Share)",
   "One reel per story segment, edge to edge. Segmented bars replace the 2 pt bottom bar; below them, mute then Close sit top-right (PM16). "
   "The meta and the right rail are unchanged: Share is the one Signal Red CTA, then Save and Improve. The swipe hint, caught-up caption and pause glyph are gone (S10).",
   [caption("Opened on reel 1 of 8 (your reel vs Dana Okafor), playing"),
    phone(viewer_face(R[1], segs03) + mark(1, 120, 64) + mark(2, 270, 108) + mark(3, 360, 118) + mark(4, 16, 108) + mark(5, 290, 590) + mark(6, 120, 758), 844, "Viewer, own reel"),
    legend([
        (1, "Segmented bars (8.2, S9): 8 pt below the top inset, 8 pt side margins, 2 pt tall, 2 pt gaps, square ends; track ON_MEDIA ink at 35%, fill ON_MEDIA ink. Earlier reels full, later ones empty, the current one filling with playback. Not tappable; hidden from accessibility."),
        (2, "Mute (44 pt, C-V3 Mute / Unmute), left of Close. Sound on by default; the last choice is remembered per device in `reels:muted:v1` (D-S4, unchanged)."),
        (3, "Close (44 pt, C-V4), top-right. Runs the same close as swipe down (P-SV-08) and lands on Home (P-SV-09)."),
        (4, "Left side of the top row: empty, decided 2026-12-09 (was design gap A). Its old contents (the swipe hint C-V1 and the caught-up caption C-V2) are removed (S10); the subject stays in the bottom meta."),
        (5, "Rail (unchanged, your reel): Share (Signal Red; \"Share to Instagram\" or \"Share reel\"), Save, Improve; Settings joins after a refused Photos permission. Any sheet or alert suspends the viewer: playback, the timer and every gesture, the dismiss included (S20)."),
        (6, "Meta (unchanged): no title on your own reel, then the date line and your @handle. Taps here go to the controls, never to a tap zone."),
    ]),
    notes_block("Playback", [
        "The reel plays once (players never loop). At its end the story cuts to the next reel, exactly as a right tap does. There is no pause after your own reel: this follows from S8, not a separate decision.",
        "Your own reel still marks itself seen and sends viewer_opened (now with layout \"stories\" and method), as today (S23).",
    ])])

# 04 Viewer friend reel ------------------------------------------------------------------------------------
segs04 = seg_window(8, 3, 0.35)
sv(4, "Viewer-Friend", "Viewer: a friend's or public reel (Report only)",
   "Another athlete's reel uses the same page with no owner actions: the subject line with its source tag, the date and handle, and Report as the only rail item (8.6, S41). "
   "No rail scrim. Bars show reels 1 and 2 before this one.",
   [caption("Reel 3 of 8, Leo Tanaka (FRIEND), playing"),
    phone(viewer_face(R[3], segs04, bg=BRIGHT) + mark(1, 150, 64) + mark(2, 130, 676) + mark(3, 290, 726), 844, "Viewer, friend's reel"),
    legend([
        (1, "Reels 1 and 2 full, reel 3 filling. One story across the whole lane, your reels and others' alike."),
        (2, "Subject line (unchanged, viewer-subject-line.tsx): the name in DM Sans 14 and the source tag on the on-media badge (FRIEND, YOU TIMED; no tag for anyone else), read as one element."),
        (3, "Report (unchanged, viewer-report.tsx): the only rail action on someone else's reel; Share, Save and Improve and their sheets can never open (S41)."),
    ]),
    notes_block("Seen state (new, 8.9)", [
        "This reel counts as watched after 1 s of cumulative playback while current, or at its end (S32). It is marked with the new `mark_public_highlight_seen` (jr_be-iirf) plus the public lane's local seen set; a function-not-found is swallowed and the ring still clears for the session (S34).",
        "Public reels are still never logged to the own-only viewer_opened funnel (S23).",
    ])])

# 05 Tap zones ---------------------------------------------------------------------------------------------
zone_top = HEADER_TOP + 44
zone_bottom = 844 - SAFE_BOTTOM - 10.5 - 70   # top of the bottom meta / rail row on this reel
zh = zone_bottom - zone_top
zones = (f'<div aria-hidden="true" style="position: absolute; z-index: 15; left: 0; top: {zone_top}px; width: 130px; height: {zh:.0f}px; background: rgba(13,15,20,0.55); border-right: 1px dashed {INK}; border-bottom: 1px dashed {INK}; box-sizing: border-box; padding-top: 180px; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px">'
         f'{mono("BACK", 14, INK, 700, 2.52)}{mono("LEFT 1/3", 10, INK2, 500, 1.68)}</div>'
         f'<div aria-hidden="true" style="position: absolute; z-index: 15; left: 130px; right: 0; top: {zone_top}px; height: {zh:.0f}px; background: rgba(13,15,20,0.30); border-bottom: 1px dashed {INK}; box-sizing: border-box; padding-top: 180px; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px">'
         f'{mono("NEXT", 14, INK, 700, 2.52)}{mono("RIGHT 2/3", 10, INK2, 500, 1.68)}</div>'
         f'<div aria-hidden="true" style="position: absolute; z-index: 16; left: 0; right: 0; top: 0; height: {zone_top}px; border-bottom: 1px dashed {INK}; box-sizing: border-box"></div>')
sv(5, "Tap-Zones", "Tap zones: left third back, right two thirds next",
   "Taps on the video move through the story; there is no tap to pause (hold pauses, P-SV-07). The zones cover the full height between the top row and the bottom meta; controls keep their own taps (8.3, S2).",
   [caption("Annotation over reel 3 (Leo Tanaka); zones are drawn here, not shown in the app"),
    phone(viewer_face(R[3], segs04, bg=BRIGHT) + zones + mark(1, 20, zone_top + 12) + mark(2, 150, zone_top + 12) + mark(3, 180, zone_top - 30) + mark(4, 160, zone_bottom + 12), 844, "Tap zones annotation"),
    legend([
        (1, "Left third (130 of 390 pt): the previous reel from its start, a cut. On the first reel it restarts the current reel from 0."),
        (2, "Right two thirds: the next reel, a cut (PM15). On the last loaded reel it follows the end-of-list rule (P-SV-10)."),
        (3, "Bars and top row: their own taps only (the bars are not tappable), never a zone."),
        (4, "Bottom meta, @handle and rail: their own taps only, never a zone."),
    ]),
    notes_block("Gesture rules (8.3)", [
        "A tap is released within 220 ms with under 8 pt of movement. A touch held still for 220 ms is a hold (P-SV-07); releasing a hold never counts as a tap.",
        "Once a touch moves 8 pt it locks to an axis: horizontal (|dx| >= |dy|) is the cube (P-SV-06), downward is the dismiss (P-SV-08), upward does nothing (PM17). A locked drag never also fires a tap or a hold.",
        "No haptics: none of these motions is a confirmation (8.11).",
    ])])

# 06 Cube swipe --------------------------------------------------------------------------------------------
TH = 36  # degrees turned, q = 0.4
face_a = viewer_face(R[3], seg_window(8, 3, 0.6), bg=BRIGHT, state="PAUSED FOR THE DRAG")
face_b = viewer_face(R[4], seg_window(8, 4, 0.0), bg=PLATE, state="FIRST FRAME, PRELOADED")
cube = (f'<div style="position: absolute; inset: 0; perspective: 1100px; background: #000">'
        f'<div style="position: absolute; inset: 0; transform-origin: 50% 50% -195px; transform: rotateY(-{TH}deg); overflow: hidden; backface-visibility: hidden">{face_a}'
        f'<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 8; background: {VOID}; opacity: 0.24"></div></div>'
        f'<div style="position: absolute; inset: 0; transform-origin: 50% 50% -195px; transform: rotateY({90 - TH}deg); overflow: hidden; backface-visibility: hidden">{face_b}'
        f'<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 8; background: {VOID}; opacity: 0.36"></div></div></div>')
sv(6, "Cube-Swipe", "Cube swipe between reels (interactive)",
   "A horizontal drag turns the current reel and its neighbour as two faces of a cube about their shared edge, with the finger, on the UI thread (8.3, S5). Playback and the timer pause while the drag is live.",
   [caption("Dragging left from reel 3 (Leo Tanaka) to reel 4 (Priya Shah), q = 0.4"),
    phone(cube + mark(1, 60, 300) + mark(2, 300, 300) + mark(3, 186, 160), 844, "Cube transition, mid drag"),
    legend([
        (1, "Outgoing face: rotates q x 90 degrees about its trailing edge, perspective 1100, with a void dimming layer of 0.6 x its share of the turn (0.24 here). Spring back (stiffness 320, damping 32) resumes it where it was."),
        (2, "Incoming face: rotates in from (1 - |q|) x 90 degrees about its leading edge, dimmed 0.36 here; already loaded and paused at 0 with its first frame decoded (S11). It starts from 0 when the turn commits."),
        (3, "Commit when |q| > 0.25 or the release is faster than 450 pt/s in the drag direction; the cube finishes on a spring (stiffness 200, damping ratio 0.95, about 350 ms) carrying the release velocity (S6)."),
    ]),
    notes_block("Edges and limits", [
        "Toward previous on the first reel: rubber band at 25% of the finger travel, capped at 18% of the width, always springs back (S7). Toward next on the last loaded reel: the end-of-list rule (P-SV-10).",
        "Tap skips and auto-advance are cuts; only a drag turns the cube (PM15). Single-reel mode has no cube.",
        "Each face carries its own bars and chrome. At most three players and three VideoViews exist; Android faces use surfaceType textureView (8.8).",
    ])])

# 07 Hold to pause -----------------------------------------------------------------------------------------
press = f'<div aria-hidden="true" style="position: absolute; z-index: 15; left: 225px; top: 470px; width: 64px; height: 64px; border-radius: 32px; border: 1px dashed {INK}; box-sizing: border-box"></div>'
sv(7, "Hold-To-Pause", "Hold to pause (chrome fades)",
   "A touch held still for 220 ms pauses the video and the progress fill and fades all chrome to 0 over 150 ms; release resumes and fades it back in over 150 ms (8.3, S3). There is no tap-to-pause and no pause glyph.",
   [caption("Holding on reel 3 (Leo Tanaka); the finger circle is an annotation"),
    phone(video(R[3], "PAUSED, HELD", BRIGHT) + scrims(False) + press + mark(1, 236, 444) + mark(2, 186, 60) + mark(3, 16, 760), 844, "Hold to pause"),
    legend([
        (1, "Hold = still (under 8 pt) for 220 ms. Video and progress fill pause at once; no glyph is shown."),
        (2, "Chrome = everything over the video except the video, poster and scrims: the bars, the top row, the rail, the bottom meta and any banner (8.2). All of it fades to 0 over 150 ms; the scrims stay."),
        (3, "A hold that moves 8 pt restores the chrome at once and becomes the drag on the locked axis (S4)."),
    ]),
    notes_block("Also pauses the story", [
        "Any sheet or alert (share, pre-share, improve, report, Instagram handle): playback, the timer and every gesture stop until it closes (S20).",
        "Backgrounding or an audio interruption pauses; foregrounding resumes at the same position unless a sheet is open or the athlete is holding. Nothing advances in the background (S21).",
        "With a screen reader running hold does not apply; Pause / Play is an action on the video area (P-SV-11). Under Reduce Motion the chrome fade is instant.",
    ])])

# 08 Swipe-down dismiss -------------------------------------------------------------------------------------
DY8 = 350
d8 = min(DY8 / 700, 1)
scale8 = 1 - 0.34 * d8
back8 = 1 - 0.9 * d8
rad8 = round(8 * d8, 1)
dismiss_card = (f'<div style="position: absolute; z-index: 10; left: 0; top: 0; width: 390px; height: 844px; transform-origin: 50% 50%; transform: translateY({DY8}px) scale({scale8:.2f}); border-radius: {rad8 / scale8:.1f}px; overflow: hidden; background: #000">'
                f'{viewer_face(R[5], seg_window(14, 5, 0.5), state="PAUSED, DRAGGED", bg=PLATE)}</div>')
dim8 = f'<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 9; background: {VOID}; opacity: {back8:.2f}"></div>'
sv(8, "Swipe-Down-Dismiss", "Swipe down to close (card shrinks, flies back into the tile)",
   "A downward drag moves the page as a card with the finger (x and y), shrinks it, rounds its corners and fades the backdrop to show Home (8.4, S27). "
   "Release past the threshold and the card flies into the current reel's tile; release early and it springs back.",
   [caption(f"Mid drag on reel 5 (Jordan Cruz), dy = {DY8} pt, past the commit point; page 2 loaded (14 reels)"),
    phone(home({5, 6, 8}, empty=1) + dim8 + dismiss_card + mark(1, 300, 440) + mark(2, 20, 150) + mark(3, 330, 40), HOME_H, "Swipe down to dismiss, mid drag"),
    legend([
        (1, f"The card: scale = 1 - 0.34 x d with d = clamp(dy / 700, 0, 1) ({scale8:.2f} here), corners rounding up to 8 pt (the brand maximum; {rad8:g} pt drawn), playback and timer paused, chrome on. Upward movement during the drag is resisted at 15%."),
        (2, "Behind it, Home with the row where you left it; the tile you tapped (reel 1) stays hidden while the viewer is open. Backdrop opacity = 1 - 0.9 x d (void, " + f"{back8:.2f} here)."),
        (3, "Commit when dy > 130 pt, or the downward velocity is above 500 pt/s with dy > 20 pt; otherwise spring back to full screen (stiffness 420, damping 36) and resume (S28)."),
    ]),
    notes_block("On commit (S29, S30)", [
        "The row scrolls without animation so the current reel's tile (Jordan Cruz) is fully visible: left alone if it already is, otherwise centred, clamped to the row's ends. The card then flies into that tile (spring stiffness 320, critically damped, about 300 ms) while the backdrop fades out; the tile shows again. Result: P-SV-09.",
        "At commit the chrome fades out over 150 ms (CHROME_FADE_MS), so the card lands in the tile as a bare poster; instant under Reduce Motion. Decided 2026-12-09 (was design gap B).",
        "Every close runs this: swipe down, Close, end of list, Android back, the accessibility escape.",
        "No tile to fly into (single-reel mode, a deep link, a reel paged in beyond the row's tiles, an unmounted row): the card fades out while scaling to 0.92 over 200 ms. A cold-start close goes to Home.",
        "Reduce Motion: the card moves vertically only (no scale, no corners) and a commit fades it out over 200 ms.",
    ])])

# 09 Home after close --------------------------------------------------------------------------------------
JORDAN_CENTRE = 12 + 4 * TILE_COL + TILE_COL / 2
OFF9 = int(JORDAN_CENTRE - 195)
sv(9, "Home-After-Close", "Home after closing: row follows, watched rings cleared",
   "Closing on reel 5 leaves Home's row resting on that reel, not on the one first tapped (8.4). Every reel you watched lost its ring, other athletes' reels included; the ones you did not reach keep it (8.9).",
   [caption("Home after watching reels 1 to 5 and closing on reel 5 (Jordan Cruz)"),
    phone(home({6, 8}, offset=OFF9) + mark(1, 160, 150) + mark(2, 270, 150) + mark(3, 360, 160), HOME_H, "Home after close"),
    legend([
        (1, f"Jordan Cruz was off screen, so the row scrolled (no animation) to centre its tile ({OFF9} pt). Programmatic only: snapping is unchanged (S31, PM18)."),
        (2, "Watched (S32): the tapped reel counts at open; any other reel after 1 s of cumulative playback while current, or at its end; a reel skipped in under 1 s or one that failed keeps its ring; each reel at most once per session. Reels 1 to 5 lost their ring, the friend and public ones included; Dana Okafor's winner reel (6) was not reached, so it keeps its ring."),
        (3, "Your reel 7 was already watched; reel 8 keeps its ring. A re-rendered reel shows its ring again (server compares versions)."),
    ]),
    notes_block("Unchanged", [
        "The order does not change: homeFeedOrder's own-unseen-first grouping stays own-only, and a public reel's ring does not move it (8.9).",
        "The bell's unread dot stays own-only; public reels never create bell rows.",
    ])])

# 10 Next page edge and end of list -------------------------------------------------------------------------
R14 = dict(n=14, cap="Priya Shah", chip=None, dur=22, date="AUG 30", handle="@priyashah", who="Priya Shah's highlight")
sv(10, "Next-Page-And-End", "Paging ahead (no spinner) and the true end",
   "The story runs across feed pages: the next page is already loaded before you get near it, so crossing into it is a plain cut (8.3, S12, S13). "
   "The viewer closes on its own only when the lane is truly out (D-S2, S14).",
   [caption("Reel 8 (Sam Whitfield), last of page 1; page 2 (6 more) already loaded"),
    phone(viewer_face(R[8], seg_window(14, 8, 0.7), bg=BRIGHT) + mark(1, 150, 64) + mark(2, 16, 112), 844, "Next page preloaded"),
    legend([
        (1, "Window (S9): at most 10 segments; start = clamp(active - 4, 0, loaded - 10). With 14 loaded and reel 8 current, reels 4 to 13 are drawn and the current one sits fifth from the left until the end of the loaded list."),
        (2, "Page-ahead: the next `loadMore` page is requested when 5 or fewer loaded reels remain after the current one (here at reel 3), and at open if the tapped reel is already within 5 of the end. Pages are de-duplicated; empty pages are skipped. Next reel loaded, the one after signed with its poster warmed (S11)."),
    ]),
    caption("Outrunning the network, or the true end: reel 14 of 14 ended"),
    phone(viewer_face(R14, seg_window(14, 14, 1.0), state="ENDED, LAST FRAME", bg=PLATE) + mark(1, 186, 64) + mark(2, 186, 520), 844, "End of the story"),
    legend([
        (1, "Last loaded reel ended (or a right tap asked for the next one) with the next page still in flight: the reel holds on its last frame with its segment full, no spinner and no message, and moves on the moment the next reel arrives."),
        (2, "A failed page read is retried after 2 s and 5 s; a next request after the last retry failed closes the viewer. If `loadMore` resolved empty (truly out), the viewer closes at the end with reason end_of_list through the normal close (P-SV-08). No caught-up message anywhere (C-V2 retired)."),
    ]),
    notes_block("Single-reel mode (S15)", [
        "Push, bell, match detail, summary, a deep link or a cold start: the same page with one segment and no cube. At the end it holds on the last frame and does not close on its own; a right tap closes it at any time and a left tap restarts the reel.",
    ])])

# 11 Reduce motion and screen readers -----------------------------------------------------------------------
vo = mark(1, 60, 300) + mark(2, 270, 108) + mark(3, 360, 118) + mark(4, 120, 758) + mark(5, 290, 590)
sv(11, "Accessibility", "Screen readers and Reduce Motion",
   "Stories gestures are not discoverable with a screen reader, so each has an accessible equivalent, and every motion has a still alternative (8.7, S36 to S38). The numbers on the frame are the focus order.",
   [caption("VoiceOver on your own reel (reel 1 of 8)"),
    phone(viewer_face(R[1], segs03) + vo, 844, "VoiceOver order"),
    legend([
        (1, "The video area: one adjustable element, label C-V11 \"Reel {n} of {total}, {subject line}\" ({total} is the loaded count, with + while more may load; here \"Reel 1 of 8+\" with the subject line). Swipe up / down: next / previous. Custom actions C-V12 Next reel, C-V13 Previous reel, C-V14 Pause / Play, C-V4 Close. Magic tap toggles pause; the two-finger scrub closes."),
        (2, "Mute / Unmute (C-V3, unchanged)."),
        (3, "Close (C-V4, unchanged)."),
        (4, "Meta: the subject line (others' reels), the date line, the @handle link."),
        (5, "Rail: Share to Instagram, Save to Photos, Improve this reel (or Report reel). The bars are hidden from accessibility (the position is in C-V11)."),
    ]),
    notes_block("Screen reader behaviour", [
        "No auto-advance while VoiceOver or TalkBack runs: a reel ends on its last frame and announces C-V15 \"Reel ended\". Each landing announces C-V11. Hold does not fade the chrome. TalkBack has the same actions.",
    ]),
    notes_block("Reduce Motion", [
        "Cube: a cross-fade by |q| during the drag with the same commit rules; a commit finishes the fade over 200 ms.",
        "Zoom open: a 200 ms fade in. Close: a 200 ms fade out.",
        "Swipe down: the card moves vertically only (no scale, no corners); a commit fades it out over 200 ms.",
        "Hold: the chrome fade is instant. The progress fill still moves (it conveys information).",
    ])])

# 12 Error -------------------------------------------------------------------------------------------------
segs12 = seg_window(14, 4, 0)  # page 2 loaded by reel 4: 10 segments
poster12 = (f'<div role="img" aria-label="Priya Shah&#39;s highlight, poster" style="position: absolute; inset: 0; box-sizing: border-box; padding-bottom: 160px; background: {BRIGHT}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px">'
            f'{ic("clapper", 22, INK3)}<span style="font-family: {MONO}; font-weight: 500; font-size: 10px; line-height: 16px; letter-spacing: 2px; color: {PH}">REEL 4 · PRIYA SHAH · POSTER</span></div>')
msg = (f'<div style="position: absolute; z-index: 4; left: 0; right: 0; top: 409px; display: flex; justify-content: center; pointer-events: none">'
       f'<span role="status" aria-live="polite" style="height: 26px; box-sizing: border-box; padding: 0 10px; border-radius: 2px; background: {OM_BADGE}; display: flex; align-items: center; font-family: {MONO}; font-weight: 500; font-size: 12px; line-height: 16px; letter-spacing: 1.12px; color: {OM_TEXT}">Couldn&#39;t play this one</span></div>')
err = (poster12 + scrims(False) + msg + bars(segs12) + header()
       + f'<div style="position: absolute; z-index: 5; left: 0; right: 0; bottom: 0; padding-bottom: {SAFE_BOTTOM}px; display: flex; flex-direction: column">'
       + f'<div style="display: flex; flex-direction: row; align-items: flex-end; gap: 10.5px; padding: 0 12px 10.5px 16px">{meta(R[4])}{rail(R[4])}</div></div>')
sv(12, "Playback-Error", "Error: a reel fails to play (skips after 1.5 s)",
   "When the current reel fails (player error, or its page resolves to failed, replaced or not found), the page shows its poster with the mono line C-V10 for 1.5 s, then advances as a right tap would (8.3, S22).",
   [caption("Reel 4 (Priya Shah) failed to play; page 2 loaded (14 reels)"),
    phone(err + mark(1, 112, 64) + mark(2, 70, 412) + mark(3, 290, 726), 844, "Playback error"),
    legend([
        (1, "Segment empty while C-V10 shows; full once the story moves on."),
        (2, "C-V10 \"Couldn't play this one\" over the poster for 1.5 s (ERROR_SKIP_MS), then the cut to reel 5, or the close at the true end. A held or sheet-suspended viewer waits. An on-media badge centred on the video area, outside the tap zones, not tappable, a polite live region (decided 2026-12-09, was design gap B). The reel is not marked watched and keeps its ring; `reels.viewer_error_skip` is logged."),
        (3, "Meta and rail stay on the page."),
    ]),
    notes_block("Single-reel mode", [
        "Nothing to skip to: the existing full-screen error state with its retry stays (\"We couldn't play this reel right now.\" and Try again, viewer-frame.tsx).",
        "A lane item re-rendered while the viewer is open plays the version it was opened with if still signed, else follows this rule.",
    ])])


# 00 Map (1440 wide) ---------------------------------------------------------------------------------------
def map_col(title, inner):
    return (f'<div style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 12px">'
            f'<div style="display: flex; flex-direction: row; align-items: center; gap: 8px">{mono(title, 10, INK3, 700, 2.52)}<div style="flex: 1; height: 1px; background: {HLF}"></div></div>{inner}</div>')


def plist(items, size=13):
    return f'<div style="display: flex; flex-direction: column; gap: 7px">{bullets(items, size, INK2)}</div>'


def flow_step(n, title, text, href):
    return (f'<a href="{href}" style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 8px; padding: 14px; border: 1px solid {HL}; border-radius: 4px; background: {PANEL}; color: {INK}">'
            f'<div style="display: flex; flex-direction: row; align-items: center; gap: 8px">{mono(f"{n:02d}", 11, INK, 700, 1.68)}{heading(title, 14)}</div>'
            f'{body(text, 12, INK2)}</a>')


def arrow():
    return f'<div aria-hidden="true" style="flex-shrink: 0; align-self: center">{ic("chev_r", 18, INK3)}</div>'


flow = arrow().join([
    flow_step(1, "Tap a tile", "Home or Film row, any ready reel. P-SV-01.", "P-SV-01-Home-Row-Tap.dc.html"),
    flow_step(2, "Zoom open", "Card springs out of the tile, about 300 ms. P-SV-02.", "P-SV-02-Zoom-Open.dc.html"),
    flow_step(3, "Watch", "Bars on top, plays once, cuts to the next. P-SV-03, 04.", "P-SV-03-Viewer-Own.dc.html"),
    flow_step(4, "Move", "Tap left 1/3 or right 2/3, drag for the cube, hold to pause. P-SV-05 to 07.", "P-SV-05-Tap-Zones.dc.html"),
    flow_step(5, "Keep going", "Next page requested when 5 or fewer remain; holds, never spins; ends only when out. P-SV-10.", "P-SV-10-Next-Page-And-End.dc.html"),
    flow_step(6, "Close", "Swipe down, Close, back or the end: flies into the tile. P-SV-08.", "P-SV-08-Swipe-Down-Dismiss.dc.html"),
    flow_step(7, "Home", "Row rests on the last reel watched; rings gone. P-SV-09.", "P-SV-09-Home-After-Close.dc.html"),
])

gesture_rows = [
    ("Tap, right 2/3", "Next reel (cut). Under 220 ms and 8 pt."),
    ("Tap, left 1/3", "Previous reel from its start (cut). On the first reel: restart it."),
    ("Hold (220 ms)", "Pause; chrome fades over 150 ms. Release resumes."),
    ("Drag sideways", "Cube; commit past 25% or 450 pt/s, else spring back."),
    ("Drag down", "Card shrinks over Home; commit past 130 pt, or 500 pt/s with 20 pt."),
    ("Drag up", "Nothing (PM17)."),
    ("Reel ends", "Cut to the next reel; never loops; none under a screen reader."),
    ("Close / back", "Close transition into the tile (or fade to 0.92)."),
]
grows = "".join(
    f'<div style="display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 12px; padding: 9px 0; border-top: 1px solid {HLF}">'
    f'{mono(g, 11, INK, 700, 1.12, True, "white-space: normal")}{body(d, 13, INK2)}</div>' for g, d in gesture_rows)

board_rows = [
    ("P-SV-01", "Home row tap: press scale, rings on every unwatched reel."),
    ("P-SV-02", "Zoom open from the tile, mid frame."),
    ("P-SV-03", "Your own reel: bars on top, mute and Close top-right, red Share."),
    ("P-SV-04", "A friend's or public reel: Report only."),
    ("P-SV-05", "Tap zones: left 1/3 back, right 2/3 next."),
    ("P-SV-06", "Cube swipe, mid transition."),
    ("P-SV-07", "Hold to pause: chrome hidden."),
    ("P-SV-08", "Swipe down to dismiss, mid drag over Home."),
    ("P-SV-09", "Home after close: row follows, rings cleared incl. public."),
    ("P-SV-10", "Paging ahead (no spinner), holding, the true end, single-reel mode."),
    ("P-SV-11", "Screen readers and Reduce Motion."),
    ("P-SV-12", "Error: C-V10 for 1.5 s, then skip."),
]
brows = "".join(
    f'<div style="display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 12px; padding: 7px 0; border-top: 1px solid {HLF}">'
    f'{mono(b, 11, INK, 700, 1.12)}{body(d, 13, INK2)}</div>' for b, d in board_rows)

map_inner = (
    f'<div style="padding: 60px 64px 64px; display: flex; flex-direction: column; gap: 36px">'
    f'<div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">'
    f'{mono("Proposed · Dec 9 2026 · owner decision · build epic jits-19w7", 11, INK3, 700, 2.52)}'
    f'{heading("Highlights viewer: Flat Stories (Option B)", 32, INK, "h1", "line-height: 38px")}'
    f'<p style="margin: 0">{body("Mattie chose Option B on 2026-12-09 and asked to go straight to build: the vertical Reels-style pager is replaced, everywhere the viewer opens (Home, the Film tab, push, bell, match detail, summary, deep links), by one horizontal story through the lane. Each reel is one segment; reels play once and cut to the next; you tap, hold and drag through them, and swipe down to put the story back into the row. The right rail and the meta stay; mute and Close sit top-right.", 15, INK2)}</p>'
    f'<p style="margin: 0">{body("Spec: specs/matches-tab/spec.md sections 2.4, 8 and 17.4 (S1 to S41), amended 2026-12-09; it wins wherever a board differs. Build: mobile epic jits-19w7 (slices .1 viewer core, .2 transitions, row and seen state, .3 integrate) plus jr_be-iirf (public seen state). Prototype: https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz (Option B). Current app boards it replaces when shipped: 34 and 34b.", 13, INK3)}</p></div>'
    f'<div style="display: flex; flex-direction: row; gap: 8px">{flow}</div>'
    f'<div style="display: flex; flex-direction: row; gap: 48px">'
    + map_col("Gesture map (8.3, 8.4)", f'<div style="display: flex; flex-direction: column">{grows}</div>')
    + map_col("What changes vs today", plist([
        "The vertical pager becomes a horizontal story with an interactive cube between reels.",
        "Reels stop looping: play once, then cut to the next; no pause after your own reel (follows from S8).",
        "Tap to pause becomes tap to move; hold pauses and fades the chrome.",
        "The 2 pt bottom bar becomes segmented bars at the top (at most 10, current fifth from the left).",
        "Close moves top-right with mute to its left (PM16).",
        "Swipe down closes into the tile; the story closes itself only when truly out; single-reel mode holds at the end.",
        "Open zooms out of the tile; close flies back; the row rests on the last reel watched.",
        "Every watched reel loses its ring, public ones included (server-side, jr_be-iirf).",
        "Removed: C-V1 swipe hint, C-V2 caught-up caption, the pause glyph, the loading page. New copy: C-V10 to C-V15.",
    ]))
    + map_col("Unchanged", plist([
        "Right rail: Share (Signal Red, the one red CTA) on your own reels, then Save and Improve; Report only on others' reels (8.6).",
        "Sound on by default; the last mute choice remembered per device (reels:muted:v1).",
        "Meta: subject line with the FRIEND / YOU TIMED tag on others' reels, the date line, the @handle link. Scrims.",
        "Row tiles, chips, order (homeFeedOrder), snapping and copy; the bell stays own-only.",
        "Player pool of 3 and signed-URL rules. Delivery is an OTA: no native change (8.11).",
    ]))
    + '</div>'
    f'<div style="display: flex; flex-direction: row; gap: 48px">'
    + map_col("Boards on this page", f'<div style="display: flex; flex-direction: column">{brows}</div>')
    + map_col("Decided (2.4, owner and PM, 2026-12-09)", plist([
        "Public seen state is server-side: a new table plus `mark_public_highlight_seen` (jr_be-iirf); the client fails safe without it.",
        "Stories applies everywhere the viewer opens, the Film (Matches) tab included; single-reel mode is the same page with one segment (PM14).",
        "Auto-advance does not pause after your own reel: follows from S8.",
        "Top row: the left side stays empty; Close and mute sit right-aligned; the subject stays in the bottom meta (was design gap A).",
        "C-V10 is an on-media badge centred on the video area, not tappable, a polite live region. Chrome is hidden during the zoom open and fades in over 150 ms when playback starts (instant under Reduce Motion); at dismiss commit it fades out over 150 ms (was design gap B).",
        "At the true end the viewer closes with no caught-up message (C-V2 retired).",
        "Watched = the tapped reel at open, or 1 s of playback, or reaching the end; once per session; a failed reel keeps its ring.",
        "Errors: C-V10 for 1.5 s, then skip. Timings are the 8.11 constants, tuned on device in jits-19w7.3.",
    ]))
    + map_col("Still open", plist([
        "Spec Q10. Should Home's order lift unwatched public reels the way it lifts unwatched own reels? Default: no.",
        "Spec Q11. Can many bars read as one long story rather than separate matches? Default: the 10-segment window; revisit after device QA."
    ]))
    + '</div></div>')

board("P-SV-00-Map.dc.html", "Proposed (Dec 9): Stories viewer map (Flat Stories, Option B): flow, gestures, what changes, decisions, open points",
      map_inner, w=1440)

BOARDS.sort(key=lambda b: b["file"])
with open(os.path.join(HERE, "boards.json"), "w") as f:
    json.dump(BOARDS, f, indent=2)
    f.write("\n")
print("\n".join(f'{b["file"]}: {b["w"]} x {b["h"]}' for b in BOARDS))
