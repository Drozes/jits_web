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
            f'{heading(t, 18, INK, "h1")}<p style="margin: 0">{body(sub, 12, INK2)}</p></div>')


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
BARS_TOP = SAFE_TOP + 4          # where the header row sat today (insets.top + 4)
HEADER_TOP = BARS_TOP + 2 + 8    # header row moves down by the bar (2) and an 8 pt gap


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


def bars(segs):
    """Segmented progress (proposed). segs: list of (fill 0..1, faded) left to right."""
    cells = "".join(
        f'<div style="flex: 1 1 0; min-width: 0; height: 2px; border-radius: 1px; overflow: hidden; position: relative; opacity: {0.4 if faded else 1}">'
        f'<div style="position: absolute; inset: 0; background: {INK3}; opacity: 0.4"></div>'
        f'<div style="position: relative; height: 2px; width: {round(fill * 100)}%; background: {INK}"></div></div>'
        for fill, faded in segs)
    return f'<div aria-hidden="true" style="position: absolute; z-index: 5; top: {BARS_TOP}px; left: 14px; right: 14px; height: 2px; display: flex; flex-direction: row; gap: 3px">{cells}</div>'


def seg_window(total, current, progress, window=10, slot=6):
    """Segments for reels 1..total with `current` playing at `progress`; a window of 10 with the current reel
    held at slot 6 once past it; an edge segment fades when more reels sit beyond it."""
    start = 1 if total <= window else max(1, min(current - (slot - 1), total - window + 1))
    end = min(total, start + window - 1)
    out = []
    for n in range(start, end + 1):
        fill = 1 if n < current else (progress if n == current else 0)
        faded = (n == start and start > 1) or (n == end and end < total)
        out.append((fill, faded))
    return out


def header():
    return (f'<div style="position: absolute; z-index: 5; top: 0; left: 0; right: 0; box-sizing: border-box; padding: {HEADER_TOP}px 14px 0 14px; min-height: 44px; display: flex; flex-direction: row; align-items: center; justify-content: space-between">'
            f'<a href="P-SV-09-Home-After-Close.dc.html" aria-label="Close" style="width: 44px; height: 44px; box-sizing: border-box; border-radius: 4px; background: {OM_SCRIM}; display: flex; align-items: center; justify-content: center; color: {OM_TEXT}">{ic("x", 22)}</a>'
            f'<button type="button" aria-label="Mute" style="width: 44px; height: 44px; box-sizing: border-box; border: 0; padding: 0; border-radius: 4px; background: {OM_SCRIM}; display: flex; align-items: center; justify-content: center; color: {OM_TEXT}; cursor: pointer">{ic("volume2", 20)}</button></div>')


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


def hint(text):
    return (f'<div style="padding: 0 84px 7px 16px"><div role="note" style="display: flex; flex-direction: row; align-items: center; gap: 3.5px">'
            f'{ic("chev_r", 14, OM_TEXT2)}<span style="font-family: {MONO}; font-weight: 400; font-size: 11px; line-height: 14px; letter-spacing: 1.12px; text-transform: uppercase; font-variant-numeric: tabular-nums; color: {OM_TEXT2}">{q(text)}</span></div></div>')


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
    scale = "transform: scale(0.97); " if pressed else ""
    label = "Watch " + r["who"][0].lower() + r["who"][1:] + (", unwatched" if ring else "")
    return (f'<a href="{href}" role="listitem" aria-label="{q(label)}" style="flex-shrink: 0; width: 112px; display: flex; flex-direction: column; gap: 6px; color: {INK}; {scale}">'
            f'<div style="width: 112px; height: 193px; box-sizing: border-box; padding: 2px; border: 2px solid {border}; border-radius: 6px">{poster}</div>'
            f'<div style="padding: 0 4px; min-height: 30px; display: flex; flex-direction: column; gap: 2px"><span style="font-family: {DM}; font-weight: 700; font-size: 12px; line-height: 16px; color: {INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{q(r["cap"])}</span></div></a>')


def home(rings, offset=0, pressed=None, empty=None):
    """Home with the row scrolled by `offset` columns. rings: reel numbers that show the ring."""
    tiles = "".join(tile(r, r["n"] in rings, pressed == r["n"], empty == r["n"],
                         "P-SV-03-Viewer-Own.dc.html" if r.get("own") else "P-SV-04-Viewer-Friend.dc.html") for r in REELS)
    row = (f'<div role="list" aria-label="Highlights" style="display: flex; flex-direction: row; padding: 4px 12px; overflow: hidden">'
           f'<div style="display: flex; flex-direction: row; flex-shrink: 0; transform: translateX({-offset * TILE_COL}px)">{tiles}</div></div></section>')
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
   "The Highlights row keeps its layout and copy. Two things change: every unwatched reel carries the ring, "
   "other athletes' reels included (today only your own reels can be unseen), and the tapped tile is where the zoom open starts.",
   [caption("Home, row at rest, finger down on your reel vs Dana Okafor"),
    phone(home(RING0, pressed=1) + mark(1, 20, 150) + mark(2, 136, 150) + mark(3, 360, 160), HOME_H, "Home with the Highlights row"),
    legend([
        (1, "Press: the shipped Press scale (0.97, PressableScale; 0.85 opacity under Reduce Motion). Release opens the viewer at THIS reel. The reels before it in the row show as full bars only if you watched them."),
        (2, "Ring on other athletes' reels (new). Same token (`unseen-ring`, ink, 2 pt, never Signal Red); it now means \"you have not watched this one\" for every reel in the row. Your reel 7 (vs Leo Tanaka, off screen) was watched before, so it has no ring."),
        (3, "The row holds the Home feed in feed order (8 reels on page 1 here). The story is that same list: tapping tile N plays N, N+1, N+2 and on into later pages."),
    ]),
    notes_block("Unchanged", [
        "Tile 104 x 185 in a 112 x 193 ring frame; source chips YOU, YOU TIMED and FRIEND; the duration chip; captions (vs {opponent} on your reels, the name on others); the row order.",
        "Header, Recent Activity and the tab bar are the Current app Home board, byte for byte.",
    ])])

# 02 Zoom open --------------------------------------------------------------------------------------------
t = 0.55
x0, y0, w0, h0 = 16, ROW_TOP + 4, 104, 185
cx, cy, cw, ch = x0 * (1 - t), y0 * (1 - t), w0 + (390 - w0) * t, h0 + (844 - h0) * t
card = (f'<div style="position: absolute; z-index: 10; left: {cx:.1f}px; top: {cy:.1f}px; width: {cw:.1f}px; height: {ch:.1f}px; border-radius: {4 * (1 - t):.1f}px; overflow: hidden; background: {BRIGHT}; '
        f'display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px">'
        f'{ic("clapper", 22, INK3)}<span style="font-family: {MONO}; font-weight: 500; font-size: 10px; line-height: 13px; letter-spacing: 1.12px; color: {INK3}; text-align: center">POSTER, UP UNTIL THE FIRST FRAME</span></div>')
dim = f'<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 9; background: #000; opacity: {t:.2f}"></div>'
sv(2, "Zoom-Open", "Zoom open from the tile",
   "The tapped tile's poster grows from its rect to full screen while Home dims to black behind it. The video starts under the poster; "
   "the chrome (bars, close, mute, meta, rail) fades in only once the card lands.",
   [caption("Mid open, about 55% through"),
    phone(home(RING0, empty=1) + dim + card + mark(1, cx + cw - 28, cy + 8) + mark(2, 20, 150) + mark(3, 340, 30), 844, "Zoom open, mid frame"),
    legend([
        (1, "The card: the tile's poster (the lane poster ViewerFrame already keeps up until the player's first frame), cover, corner radius 4 to 0. Its rect goes from the tile's on-screen rect to the full screen on a spring (about 320 ms, no overshoot)."),
        (2, "The source slot in the row (under the card here) is empty while the card is out, so the poster reads as one object leaving the row."),
        (3, "Home behind dims from 0 to 100% black. No chrome yet: it fades in over 150 ms after the card lands, so nothing scales with the card."),
    ]),
    notes_block("Edge cases", [
        "No poster on the tile (Clapperboard fallback): the card grows as the plate with the glyph, then the video fades in.",
        "Tile partly off screen: the zoom starts from the visible clipped rect.",
        "Reduce Motion: no zoom; a 200 ms crossfade from Home to the viewer (P-SV-11).",
    ])])

# 03 Viewer own reel ---------------------------------------------------------------------------------------
segs03 = seg_window(8, 1, 0.4)
sv(3, "Viewer-Own", "Viewer: your own reel (bars on top, rail with red Share)",
   "One reel per story segment, edge to edge. The 2 pt bottom bar becomes segmented bars at the top, one per reel. Close stays top left and mute top right, "
   "10 pt lower to make room for the bars. The meta and the right rail are unchanged: Share is the one Signal Red CTA, then Save and Improve.",
   [caption("Opened on reel 1 of 8 (your reel vs Dana Okafor), playing, first open"),
    phone(viewer_face(R[1], segs03, top_line=hint("Tap for the next one")) + mark(1, 120, 60) + mark(2, 64, 100) + mark(3, 306, 100) + mark(4, 200, 562) + mark(5, 290, 590) + mark(6, 120, 758), 844, "Viewer, own reel"),
    legend([
        (1, "Segmented bars (new): top = safe inset + 4, 14 pt side insets, 2 pt tall, 3 pt gaps, ink fill on an ink-3 track at 40% (the shipped bar's tokens). Watched reels full, the current one filling with playback, later ones empty. Display only."),
        (2, "Close (X, 44 pt, on-media scrim, top left): same component and label; it now plays the fly-back into the row (P-SV-08)."),
        (3, "Mute (44 pt, top right). Sound on by default; the last choice is remembered per device for every reel (shipped reel-prefs, unchanged)."),
        (4, "First-open hint, proposed C-SV1 \"Tap for the next one\", replaces C-V1 \"Swipe up for the next one\". Once per install, gone after the first tap or 4 s."),
        (5, "Rail (unchanged, your reel): Share (Signal Red; \"Share to Instagram\" or \"Share reel\"), Save, Improve; Settings joins after a refused Photos permission. Opening a sheet from the rail pauses the story until it closes."),
        (6, "Meta (unchanged): no title on your own reel, then the date line and your @handle. The bottom 2 pt progress bar is removed; the right-edge rail scrim stays."),
    ]),
    notes_block("Playback", [
        "The reel plays once, no loop. At its end the story advances to the next reel by itself (a cut) and that reel's bar starts filling.",
        "Your own reel still marks itself seen and sends viewer_opened, as today.",
    ])])

# 04 Viewer friend reel ------------------------------------------------------------------------------------
segs04 = seg_window(8, 3, 0.35)
sv(4, "Viewer-Friend", "Viewer: a friend's or public reel (Report only)",
   "Another athlete's reel uses the same page with no owner actions: the subject line with its source tag, the date and handle, and Report as the only rail item. "
   "No rail scrim. Bars show reels 1 and 2 watched.",
   [caption("Reel 3 of 8, Leo Tanaka (FRIEND), playing"),
    phone(viewer_face(R[3], segs04, bg=BRIGHT) + mark(1, 150, 60) + mark(2, 130, 676) + mark(3, 290, 726), 844, "Viewer, friend's reel"),
    legend([
        (1, "Reels 1 and 2 full, reel 3 filling. The bars span the whole row, your reels and others' alike: one story, not one per athlete."),
        (2, "Subject line (unchanged, viewer-subject-line.tsx): the name in DM Sans 14 and the source tag on the on-media badge (FRIEND, YOU TIMED; no tag for anyone else), read as one element."),
        (3, "Report (unchanged, viewer-report.tsx): the only rail action on someone else's reel. Opening the report sheet pauses the story."),
    ]),
    notes_block("Seen state (new)", [
        "Watching this reel clears its ring in the row (P-SV-09). Public reels make no own-only calls today, so the seen record for them is new (open question Q1 on P-SV-00).",
    ])])

# 05 Tap zones ---------------------------------------------------------------------------------------------
zone_top = HEADER_TOP + 44 + 8
zones = (f'<div aria-hidden="true" style="position: absolute; z-index: 15; left: 0; top: {zone_top}px; width: 130px; bottom: 0; background: rgba(13,15,20,0.55); border-right: 1px dashed {INK}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px">'
         f'{mono("BACK", 14, INK, 700, 2.52)}{mono("LEFT 1/3", 10, INK2, 500, 1.68)}</div>'
         f'<div aria-hidden="true" style="position: absolute; z-index: 15; left: 130px; right: 0; top: {zone_top}px; bottom: 0; background: rgba(13,15,20,0.30); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px">'
         f'{mono("NEXT", 14, INK, 700, 2.52)}{mono("RIGHT 2/3", 10, INK2, 500, 1.68)}</div>'
         f'<div aria-hidden="true" style="position: absolute; z-index: 16; left: 0; right: 0; top: 0; height: {zone_top}px; border-bottom: 1px dashed {INK}; box-sizing: border-box"></div>'
         f'<div aria-hidden="true" style="position: absolute; z-index: 16; right: 10px; bottom: 40px; width: 68px; height: 72px; border: 1px dashed {INK}; box-sizing: border-box"></div>'
         f'<div aria-hidden="true" style="position: absolute; z-index: 16; left: 12px; bottom: 40px; width: 140px; height: 66px; border: 1px dashed {INK}; box-sizing: border-box"></div>')
sv(5, "Tap-Zones", "Tap zones: left third back, right two thirds next",
   "Taps on the video move through the story; there is no tap to pause any more (hold pauses, P-SV-07). Controls keep their own taps.",
   [caption("Annotation over reel 3 (Leo Tanaka); zones are drawn here, not shown in the app"),
    phone(viewer_face(R[3], segs04, bg=BRIGHT) + zones + mark(1, 20, zone_top + 12) + mark(2, 150, zone_top + 12) + mark(3, 180, zone_top - 30) + mark(4, 290, 700) + mark(5, 160, 760), 844, "Tap zones annotation"),
    legend([
        (1, "Left third (130 of 390 pt): previous reel, a cut. On reel 1 it restarts reel 1 from 0."),
        (2, "Right two thirds: next reel, a cut. On the last reel with nothing more to load it ends the story and closes into the tile (P-SV-10)."),
        (3, "Top band (bars and the close / mute row, down to the header bottom + 8): no story taps, so a near miss on Close never skips a reel."),
        (4, "Rail column: its buttons take the tap; the gaps between them count as NEXT."),
        (5, "Meta: the @handle link takes the tap; the rest of the meta counts as its zone."),
    ]),
    notes_block("Gesture rules", [
        "A tap is a touch shorter than 200 ms that moves less than 10 pt. Longer is a hold (P-SV-07). A move past 10 pt locks an axis: sideways is the cube (P-SV-06), down is dismiss (P-SV-08), up does nothing.",
        "No haptics in the viewer: taps repeat fast, and the cube and dismiss commits stay silent too.",
        "Right-to-left languages mirror the zones and the cube direction.",
    ])])

# 06 Cube swipe --------------------------------------------------------------------------------------------
TH = 36  # degrees turned, q = 0.4
face_a = viewer_face(R[3], seg_window(8, 3, 0.6), bg=BRIGHT, state="PAUSED FOR THE DRAG")
face_b = viewer_face(R[4], seg_window(8, 4, 0.0), bg=PLATE, state="FIRST FRAME, PRELOADED")
cube = (f'<div style="position: absolute; inset: 0; perspective: 1100px; background: #000">'
        f'<div style="position: absolute; inset: 0; transform-origin: 50% 50% -195px; transform: rotateY(-{TH}deg); overflow: hidden; backface-visibility: hidden">{face_a}'
        f'<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 8; background: #000; opacity: 0.16"></div></div>'
        f'<div style="position: absolute; inset: 0; transform-origin: 50% 50% -195px; transform: rotateY({90 - TH}deg); overflow: hidden; backface-visibility: hidden">{face_b}'
        f'<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 8; background: #000; opacity: 0.24"></div></div></div>')
sv(6, "Cube-Swipe", "Cube swipe between reels (interactive)",
   "Dragging sideways turns a cube: the current reel rotates away and the next one turns in from the right. The turn follows the finger and can be reversed mid drag.",
   [caption("Dragging left from reel 3 (Leo Tanaka) to reel 4 (Priya Shah), about 40% turned"),
    phone(cube + mark(1, 60, 300) + mark(2, 300, 300) + mark(3, 186, 140), 844, "Cube transition, mid drag"),
    legend([
        (1, "Outgoing face: pauses when the drag starts and darkens slightly as it turns away. If the drag is cancelled it resumes from where it paused."),
        (2, "Incoming face: the next reel, already preloaded (poster plus the first seconds), on its first frame with its own bars and chrome; it starts at 0 when the turn commits."),
        (3, "Commit past 25% of the width or on a flick (over 500 pt/s); otherwise spring back. Spring: stiffness 200, near critical damping (prototype values). Dragging right goes back one reel; on reel 1 it rubber-bands."),
    ]),
    notes_block("Notes", [
        "Each face carries its own copy of the bars, so the bars turn with the cube (as in the prototype). Tap skips and auto-advance are plain cuts, not cube turns.",
        "Only two faces exist at a time; the player pool keeps the previous, current and next reel (the shipped pool of 3).",
    ])])

# 07 Hold to pause -----------------------------------------------------------------------------------------
press = f'<div aria-hidden="true" style="position: absolute; z-index: 15; left: 225px; top: 470px; width: 64px; height: 64px; border-radius: 32px; border: 1px dashed {INK}; box-sizing: border-box"></div>'
sv(7, "Hold-To-Pause", "Hold to pause (chrome fades)",
   "Pressing and holding anywhere in the tap zones pauses the reel and fades every overlay away, so the frame can be read. Release resumes and the chrome comes back.",
   [caption("Holding on reel 3 (Leo Tanaka); the finger circle is an annotation"),
    phone(video(R[3], "PAUSED, HELD", BRIGHT) + press + mark(1, 236, 444) + mark(2, 186, 60) + mark(3, 16, 760), 844, "Hold to pause"),
    legend([
        (1, "Hold = a touch longer than 200 ms that has not moved 10 pt. Playback pauses at once; no pause glyph is shown."),
        (2, "Bars, close, mute, meta, rail and scrims fade to 0 over 200 ms (they stay mounted). Release fades them back in over 200 ms and playback resumes."),
        (3, "A hold that turns into a drag becomes the cube (sideways) or the dismiss (down); playback stays paused until that gesture settles."),
    ]),
    notes_block("Also pauses the story", [
        "Any sheet from the rail (share, improve, report), the app going to the background, a phone call. Coming back resumes the same reel at the same point.",
        "VoiceOver: there is no hold; the reel element offers Pause and Play as actions (P-SV-11).",
    ])])

# 08 Swipe-down dismiss -------------------------------------------------------------------------------------
scale8, dy8 = 0.55, 380
dismiss_card = (f'<div style="position: absolute; z-index: 10; left: 0; top: 0; width: 390px; height: 844px; transform-origin: 50% 0; transform: translateY({dy8}px) scale({scale8}); border-radius: 8px; overflow: hidden">'
                f'{video(R[5], "PLAYING, DRAGGED", PLATE)}</div>')
dim8 = '<div aria-hidden="true" style="position: absolute; inset: 0; z-index: 9; background: #000; opacity: 0.55"></div>'
sv(8, "Swipe-Down-Dismiss", "Swipe down to close (card shrinks back into the tile)",
   "Dragging down lifts the reel off as a card that follows the finger and shrinks; Home shows through behind it, already scrolled to the reel you are on. "
   "Release past the threshold and the card flies into that reel's tile; release early and it springs back.",
   [caption("Mid drag on reel 5 (Jordan Cruz), past the commit point"),
    phone(home({6, 8}, offset=3, empty=5) + dim8 + dismiss_card + mark(1, 300, 400) + mark(2, 136, 150) + mark(3, 20, 40), HOME_H, "Swipe down to dismiss, mid drag"),
    legend([
        (1, "The card: chrome hidden at drag start, the video keeps playing, scale 1 to about 0.55 and corner radius 0 to 8 as it moves down. It tracks the finger on both axes."),
        (2, "Behind it the row has already scrolled so the current reel's tile (Jordan Cruz) is fully on screen; that slot is empty, and it is where the card lands (the zoom open in reverse, P-SV-02)."),
        (3, "Home is 100% black at rest and brightens as the drag grows (about 55% black here, drawn at the commit point). Commit past 120 pt or on a downward flick over 800 pt/s; otherwise spring back and resume."),
    ]),
    notes_block("Other ways out", [
        "Close (X) and the system back gesture run the same fly-back from the full screen.",
        "If the tile cannot be found (the row changed under the viewer), the card shrinks and fades to the centre instead.",
    ])])

# 09 Home after close --------------------------------------------------------------------------------------
sv(9, "Home-After-Close", "Home after closing: row follows, watched rings cleared",
   "Closing on reel 5 leaves Home's row scrolled to that reel. Every reel you watched lost its ring, other athletes' reels included; the ones you did not reach keep it.",
   [caption("Home after watching reels 1 to 5 and closing on reel 5 (Jordan Cruz)"),
    phone(home({6, 8}, offset=3) + mark(1, 136, 150) + mark(2, 248, 150) + mark(3, 360, 160), HOME_H, "Home after close"),
    legend([
        (1, "The row stays where the viewer left it: snapped so the last watched tile is the second column, with one tile of context before it (Priya Shah, watched). The scroll happens during the fly-back, not after."),
        (2, "Watched = on screen and playing for at least 1 s (proposed). Reels 1 to 5 lost their ring, the friend and public ones included. Dana Okafor's winner reel (reel 6) was not reached, so it keeps its ring."),
        (3, "Your reel 7 (vs Leo Tanaka) was already watched; reel 8 keeps its ring. Pull to refresh keeps the seen state."),
    ]),
    notes_block("Unchanged", [
        "The row does not reshuffle on close; watched reels move to the seen tier only on the next feed load (shipped homeFeedOrder).",
    ])])

# 10 Next page edge and end of list -------------------------------------------------------------------------
R14 = dict(n=14, cap="Priya Shah", chip=None, dur=22, date="AUG 30", handle="@priyashah", who="Priya Shah's highlight")
sv(10, "Next-Page-And-End", "Loading the next page (no spinner) and the end of the story",
   "The story runs across feed pages: the next page loads in the background before you reach the end of the one you are on, so the move from reel 8 to reel 9 is a plain cut. "
   "The viewer closes on its own only when there is truly nothing more.",
   [caption("Reel 8 (Sam Whitfield), last of page 1; page 2 (6 more) has already arrived"),
    phone(viewer_face(R[8], seg_window(14, 8, 0.7), bg=BRIGHT) + mark(1, 150, 112) + mark(2, 352, 112) + mark(3, 16, 112), 844, "Next page preloaded"),
    legend([
        (1, "Window of 10 bars: once you pass the 6th, the current reel holds the 6th slot and the bars slide left by one per reel. Here reels 3 to 12 are shown."),
        (2, "An edge bar fades to 40% when more reels sit beyond it, so the row does not look finished. No count, no spinner."),
        (3, "Page 2 was requested when 3 reels were left on page 1; its posters and the first seconds of reel 9 preload. If it is still loading when reel 8 ends, reel 8 holds on its last frame (bars full, no spinner) until it lands."),
    ]),
    caption("End of the story: reel 14 of 14 ended, the feed has no more pages"),
    phone(viewer_face(R14, seg_window(14, 14, 1.0), state="ENDED, LAST FRAME", bg=PLATE) + mark(1, 186, 112) + mark(2, 186, 520), 844, "End of the story"),
    legend([
        (1, "Every bar in the window is full. No loop, and no \"You're all caught up\" in the viewer (C-V2 retired here; Q3 on P-SV-00)."),
        (2, "The viewer closes by itself 300 ms after the last frame, with the same fly-back into reel 14's tile (the row scrolls to it). If page 2 fails to load, it closes the same way after reel 8."),
    ])])

# 11 Reduce motion and VoiceOver ----------------------------------------------------------------------------
vo = mark(1, 50, 56) + mark(2, 120, 66) + mark(3, 320, 56) + mark(4, 186, 400) + mark(5, 150, 712) + mark(6, 280, 590)
sv(11, "Accessibility", "Reduce Motion and VoiceOver",
   "Everything the story does with a gesture has a non-gesture path, and every motion has a still alternative. The numbers on the frame are the VoiceOver focus order.",
   [caption("VoiceOver focus order on your own reel (reel 1 of 8)"),
    phone(viewer_face(R[1], segs03) + vo, 844, "VoiceOver order"),
    legend([
        (1, "Close: \"Close\". First in order; the two-finger scrub (escape) also closes."),
        (2, "Progress: one element, \"Reel 1 of 8\" (proposed C-SV3: \"Reel {n} of {total}\", or \"Reel {n}\" while more pages may follow). Adjustable: swipe up for the next reel, down for the previous."),
        (3, "Mute / Unmute (unchanged labels)."),
        (4, "The reel: \"Your highlight reel, 28 seconds\" (shipped reelPlayerLabel). Actions: Pause or Play, Next reel, Previous reel. Magic tap toggles play."),
        (5, "Meta: the subject line (others' reels), the date line, the @handle link."),
        (6, "Rail: Share to Instagram, Save to Photos, Improve this reel (or Report reel)."),
    ]),
    notes_block("VoiceOver behaviour", [
        "No auto-advance while VoiceOver is on: a reel that ends stops on its last frame and announces \"Reel ended\" (proposed C-SV4); the next one starts only on Next reel, so focus never jumps away mid-reading.",
        "Tap zones and hold are off under VoiceOver (taps go to the focused element).",
    ]),
    notes_block("Reduce Motion", [
        "Zoom open and the fly-back close become a 200 ms crossfade (no scale, no rect).",
        "The cube becomes a flat horizontal slide during the drag and a 150 ms crossfade on commit.",
        "Swipe down still works; the card moves with the finger but does not scale; release fades it out.",
        "Bars still fill (they carry information, as the shipped progress bar does under Reduce Motion).",
        "The tile press dips to 0.85 opacity instead of scaling (shipped PressableScale).",
    ])])

# 12 Error -------------------------------------------------------------------------------------------------
segs12 = [(1, False), (1, False), (1, False), (0, False), (0, False), (0, False), (0, False), (0, False)]
msg = (f'<div style="position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; padding: 0 21px">'
       f'<p style="margin: 0; font-family: {INTER}; font-weight: 400; font-size: 14px; line-height: 18px; color: {INK}; text-align: center">We couldn&#39;t play this reel right now.</p>'
       f'<button type="button" style="margin: 0; height: 44px; box-sizing: border-box; padding: 0 16px; border: 1px solid {HLS}; border-radius: 3px; background: {PLATE}; display: flex; align-items: center; justify-content: center; cursor: pointer">'
       f'<span style="font-family: {DM}; font-weight: 700; font-size: 14px; line-height: 18px; text-transform: uppercase; letter-spacing: 1.12px; color: {INK}">Try again</span></button>'
       f'<span style="font-family: {MONO}; font-weight: 400; font-size: 11px; line-height: 14px; letter-spacing: 1.12px; text-transform: uppercase; color: {INK2}">Skipping in a moment</span></div>')
err = (f'<div style="position: absolute; inset: 0; background: {VOID}"></div>' + msg + bars(segs12) + header()
       + f'<div style="position: absolute; z-index: 5; left: 0; right: 0; bottom: 0; padding-bottom: {SAFE_BOTTOM}px; display: flex; flex-direction: column">'
       + f'<div style="display: flex; flex-direction: row; align-items: flex-end; gap: 10.5px; padding: 0 12px 10.5px 16px">{meta(R[4])}{rail(R[4])}</div></div>')
sv(12, "Playback-Error", "Error: a reel fails to play (skips on its own)",
   "When a reel cannot play, the shipped message and Try again show on that reel, and the story moves on by itself after a short wait, so one bad file never stalls the row.",
   [caption("Reel 4 (Priya Shah) failed to load"),
    phone(err + mark(1, 120, 60) + mark(2, 30, 395) + mark(3, 100, 468) + mark(4, 290, 726), 844, "Playback error"),
    legend([
        (1, "The failed reel's bar stays empty while the message shows."),
        (2, "Shipped copy and button (ViewerMessage via viewer-frame.tsx): \"We couldn't play this reel right now.\" and Try again (secondary)."),
        (3, "Proposed C-SV2 \"Skipping in a moment\": after 3 s the story cuts to the next reel. Try again cancels the skip and retries (re-read and re-sign, as today). Tap zones and the cube still work."),
        (4, "Meta and rail stay, so the reel can still be reported. A reel that stopped being public is skipped silently (no message) and drops out of the bars."),
    ]),
    notes_block("Offline", [
        "With no connection the current and preloaded reels still play; at the first reel that cannot load, the message shows without the auto-skip (skipping would only fail again). The shipped offline banner stays on Home.",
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
    flow_step(1, "Tap a tile", "Home row, any reel. P-SV-01.", "P-SV-01-Home-Row-Tap.dc.html"),
    flow_step(2, "Zoom open", "Poster grows from the tile. P-SV-02.", "P-SV-02-Zoom-Open.dc.html"),
    flow_step(3, "Watch", "Bars on top, plays once, auto-advances. P-SV-03, 04.", "P-SV-03-Viewer-Own.dc.html"),
    flow_step(4, "Move", "Tap left 1/3 or right 2/3, drag for the cube, hold to pause. P-SV-05 to 07.", "P-SV-05-Tap-Zones.dc.html"),
    flow_step(5, "Keep going", "Next page preloads; ends only when out. P-SV-10.", "P-SV-10-Next-Page-And-End.dc.html"),
    flow_step(6, "Close", "Swipe down, X or the end: flies back into the tile. P-SV-08.", "P-SV-08-Swipe-Down-Dismiss.dc.html"),
    flow_step(7, "Home", "Row follows, watched rings gone. P-SV-09.", "P-SV-09-Home-After-Close.dc.html"),
])

gesture_rows = [
    ("Tap, right 2/3", "Next reel (cut). On the last reel with nothing left: close."),
    ("Tap, left 1/3", "Previous reel (cut). On reel 1: restart it."),
    ("Hold (200 ms)", "Pause, chrome fades. Release resumes."),
    ("Drag sideways", "Cube to the next or previous reel; commit past 25% or on a flick."),
    ("Drag down", "Card shrinks over Home; past 120 pt or a flick closes into the tile."),
    ("Drag up", "Nothing (reserved)."),
    ("Reel ends", "Auto-advance to the next reel, preloaded; no loop."),
    ("X / system back", "Close with the fly-back."),
]
grows = "".join(
    f'<div style="display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 12px; padding: 9px 0; border-top: 1px solid {HLF}">'
    f'{mono(g, 11, INK, 700, 1.12, True, "white-space: normal")}{body(d, 13, INK2)}</div>' for g, d in gesture_rows)

board_rows = [
    ("P-SV-01", "Home row tap: press scale, rings on every unwatched reel."),
    ("P-SV-02", "Zoom open from the tile, mid frame."),
    ("P-SV-03", "Viewer, your own reel: bars on top, rail with red Share, mute, X."),
    ("P-SV-04", "Viewer, a friend's or public reel: Report only."),
    ("P-SV-05", "Tap zones: left 1/3 back, right 2/3 next, control areas."),
    ("P-SV-06", "Cube swipe, mid transition."),
    ("P-SV-07", "Hold to pause: chrome hidden."),
    ("P-SV-08", "Swipe down to dismiss, mid drag over dimmed Home."),
    ("P-SV-09", "Home after close: row follows, rings cleared incl. public."),
    ("P-SV-10", "Next page preloaded (no spinner) and the end of the story."),
    ("P-SV-11", "Reduce Motion and VoiceOver."),
    ("P-SV-12", "Error: reel fails, skips in a moment."),
]
brows = "".join(
    f'<div style="display: grid; grid-template-columns: 90px minmax(0, 1fr); gap: 12px; padding: 7px 0; border-top: 1px solid {HLF}">'
    f'{mono(b, 11, INK, 700, 1.12)}{body(d, 13, INK2)}</div>' for b, d in board_rows)

map_inner = (
    f'<div style="padding: 60px 64px 64px; display: flex; flex-direction: column; gap: 36px">'
    f'<div style="display: flex; flex-direction: column; gap: 10px; max-width: 980px">'
    f'{mono("Proposed · Dec 9 2026 · owner decision · not built", 11, INK3, 700, 2.52)}'
    f'{heading("Highlights viewer: Flat Stories (Option B)", 32, INK, "h1", "line-height: 38px")}'
    f'<p style="margin: 0">{body("Mattie chose Option B on 2026-12-09: the vertical Reels-style pager is replaced by one horizontal story that runs through the whole Home Highlights row. Each reel is one segment; reels play once and advance on their own; you tap, hold and drag through them, and swipe down to put the story back into the row. The chrome you already know stays: close top left, mute top right, the meta and the right rail.", 15, INK2)}</p>'
    f'<p style="margin: 0">{body("Prototype (Option B column): https://claude.ai/artifact/QuHauXrqUXLHNU7M1dcdwz. Current app boards it replaces: 34 Highlight viewer and 34b Highlight viewer, public. It reverses the vertical paging of specs/matches-tab section 8.3.", 13, INK3)}</p></div>'
    f'<div style="display: flex; flex-direction: row; gap: 8px">{flow}</div>'
    f'<div style="display: flex; flex-direction: row; gap: 48px">'
    + map_col("Gesture map", f'<div style="display: flex; flex-direction: column">{grows}</div>')
    + map_col("What changes vs today", plist([
        "The vertical pager (swipe up / down) becomes a horizontal story with a cube between reels.",
        "Reels that loop until you swipe become play once, then auto-advance; no loop at the end.",
        "Tap to pause becomes tap to move (left 1/3 back, right 2/3 next); hold pauses and hides the chrome.",
        "The 2 pt bottom bar becomes segmented bars at the top (a window of 10).",
        "Close is no longer the only way out: swipe down closes into the tile, and the story closes itself when it runs out.",
        "Open zooms from the tile; close flies back; the Home row scrolls to the last watched reel.",
        "Every watched reel loses its ring, other athletes' reels included (today public reels never show a ring).",
        "C-V1 \"Swipe up for the next one\" and C-V2 \"You're all caught up\" are retired; C-SV1 to C-SV4 are new (COPY-DECK.md).",
    ]))
    + map_col("Unchanged", plist([
        "Close (X) top left and mute top right: same components and labels, 10 pt lower to make room for the bars.",
        "Sound on by default; the last mute choice is remembered per device (shipped reel-prefs).",
        "Right rail: Share (Signal Red, the page's one red CTA) on your own reels, then Save and Improve; Report only on others' reels.",
        "Meta: the subject line with the FRIEND / YOU TIMED tag on others' reels, the date line, the @handle link. Scrims: top 120, bottom 400, rail 96 on your own reels.",
        "Row tiles, chips, order and copy; the cannot-play message and Try again.",
        "The player pool of 3 and the signed-URL rules; your own reels still mark seen and send viewer_opened.",
    ]))
    + '</div>'
    f'<div style="display: flex; flex-direction: row; gap: 48px">'
    + map_col("Boards on this page", f'<div style="display: flex; flex-direction: column">{brows}</div>')
    + map_col("Assumptions", plist([
        "The story is the Home feed list itself, starting at the tapped reel.",
        "Watched = on screen and playing for at least 1 s. A tap-through faster than that leaves the ring.",
        "A window of 10 bars with the current reel held at the 6th slot; edge bars fade when more exist.",
        "The next page is requested with 3 reels left; the last reel holds on its last frame if the page is late; a failed page ends the story.",
        "No haptics in the viewer. VoiceOver turns auto-advance off.",
        "Timings (320 ms open, 200 ms fades, 25% or 500 pt/s cube commit, 120 pt or 800 pt/s dismiss) come from the prototype and platform norms; tune them on device.",
    ]))
    + map_col("Open questions", plist([
        "Q1. Where does the seen state for other athletes' reels live: on the device only, or in a new server record (public reels make no own-only calls today)?",
        "Q2. The Matches tab carousel (Your highlights): the same Stories viewer, or keep the vertical pager there? This page assumes Stories wherever the viewer opens from a row; single-reel entries (push, share link) open one reel with one bar.",
        "Q3. Keep an end-of-story moment (C-V2 \"You're all caught up\" as a toast on Home after the auto close), or close silently as drawn?",
        "Q4. Should auto-advance wait after your own reel so the Share CTA gets a beat, or always cut?",
        "Q5. Is the 3 s auto-skip on error right, or should errors wait for a tap?",
        "Q6. Which epic carries the build (a new mobile epic, plus a jr_be task if Q1 needs a server record)?",
    ]))
    + '</div></div>')

board("P-SV-00-Map.dc.html", "Proposed (Dec 9): Stories viewer map (Flat Stories, Option B): flow, gestures, what changes, open questions",
      map_inner, w=1440)

BOARDS.sort(key=lambda b: b["file"])
with open(os.path.join(HERE, "boards.json"), "w") as f:
    json.dump(BOARDS, f, indent=2)
    f.write("\n")
print("\n".join(f'{b["file"]}: {b["w"]} x {b["h"]}' for b in BOARDS))
