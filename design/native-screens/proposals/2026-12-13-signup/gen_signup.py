#!/usr/bin/env python3
"""Boards for "Proposed (Dec 13 signup)" (PROPOSED, FOR OWNER REVIEW, 2026-12-13).

Writes project/P-SU-*.dc.html (one board per phone screen, one header card per row, one map),
boards.json (ids, titles, sizes, rows), canvas-fragment.json (the page, boards, order and row notes to
merge into project/canvas.json) and COPY-DECK.md (every on-screen string per board, extracted from the
boards themselves).

Static markup only: nothing in the boards is script-built. Format follows
../2026-11-30-timekeeper-simplified/gen_1.py (the exact support.js line, root size equal to the board's
w/h and $preview, Google Fonts link in <helmet>).

Usage:
  python3 gen_signup.py               # writes every board, measures its natural height with headless
                                      # Chrome, rewrites it at that height
  python3 gen_signup.py --no-measure  # single pass at fixed heights (no Chrome)
  python3 gen_signup.py --shots DIR   # also writes a PNG screenshot of every board to DIR

Source of truth: BRIEF.md in this folder. Row 0 is drawn from origin/development apps/mobile
(app/(auth)/signup.tsx, app/profile-setup.tsx, app/invite-setup.tsx, components/profile-setup/*,
components/legal/*, lib/legal/legal-copy.ts, TERMS.md key points). NativeWind rem = 14 px.
Tokens: apps/mobile/lib/tokens.ts (dark).
Sample data: alex@example.com, Alex Moreau, Mar 14 1996, 165 lbs, Toronto, ON, Toronto BJJ Academy;
inviter Sam at Toronto BJJ Academy.
"""
import html as htmllib
import json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "project")
os.makedirs(OUT, exist_ok=True)
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BAD_DASHES = (chr(0x2014), chr(0x2013), chr(0x2015))

PAGE_ID = "signup-dec13"
PAGE_NAME = "Proposed (Dec 13 signup)"
NOTE_PREFIX = "su-row-"
GAP_X = 80
ROW_GAP = 340  # room for the row title note (y - 280) above each row

# ---- tokens (dark), apps/mobile/lib/tokens.ts ----
VOID, PANEL, PLATE, BRIGHT = "#0D0F14", "#13151B", "#1E222B", "#262A34"
INK, INK2, INK3 = "#E8EDF2", "#9CA3AF", "#8D929D"
RED, NEG, AMBER, GREEN = "#E63946", "#EC6A74", "#F59E0B", "#22C55E"
HL, HLF, HLS = "rgba(107,114,128,0.45)", "rgba(107,114,128,0.20)", "rgba(107,114,128,0.62)"
AMBER_RULE, RED_RULE = "rgba(245,158,11,0.7)", "rgba(236,106,116,0.7)"
MONO, DM, INTER, BEBAS = "'JetBrains Mono', monospace", "'DM Sans', sans-serif", "'Inter', sans-serif", "'Bebas Neue', sans-serif"
FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;700&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;700&display=swap">'

# ---- sample data (BRIEF.md) ----
EMAIL, FIRST, LAST = "alex@example.com", "Alex", "Moreau"
DOB_LONG, WEIGHT, CITY, GYM = "March 14, 1996", "165", "Toronto, ON", "Toronto BJJ Academy"
INVITER = "Sam"
AGE_LINE = "You must be at least 18 to compete."
WAIVER = ("Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes "
          "and ELO RATED from claims, including for negligence.")

PROBLEMS = {
    1: "Age 16 vs 18 on consecutive screens",
    2: "Reset and email confirm dead-end in the app",
    3: "Primary CTA below the fold, no pinned bar",
    4: "Invite: Get Started enabled, silently does nothing",
    5: "Nested scroll box for the Terms key points",
    6: "Step counters disagree (1 of 2, 1 of 3, none)",
    7: "Asks a lot before any value",
    8: "Autofocus raises the keyboard over a long form",
    9: "Data in memory; Back and Sign out below the CTA",
    10: "The two paths look and order things differently",
    11: "Push prompt fires on Home with no priming",
}

# ---------------------------------------------------------------- atoms
I = {
    "chev_l": '<path d="m15 18-6-6 6-6"></path>',
    "chev_r": '<path d="m9 18 6-6-6-6"></path>',
    "chev_d": '<path d="m6 9 6 6 6-6"></path>',
    "check": '<path d="M20 6 9 17l-5-5"></path>',
    "bell": '<path d="M10.268 21a2 2 0 0 0 3.464 0"></path><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"></path>',
    "nav": '<polygon points="3 11 22 2 13 21 11 13 3 11"></polygon>',
    "eye": '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle>',
    "search": '<circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path>',
    "mail": '<rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>',
    "swords": '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"></polyline><line x1="13" x2="19" y1="19" y2="13"></line><line x1="16" x2="20" y1="16" y2="20"></line><line x1="19" x2="21" y1="21" y2="19"></line><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"></polyline><line x1="5" x2="9" y1="14" y2="18"></line><line x1="7" x2="4" y1="17" y2="20"></line><line x1="3" x2="5" y1="19" y2="21"></line>',
    "video": '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"></path><rect x="2" y="6" width="14" height="12" rx="2"></rect>',
    "trophy": '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path><path d="M4 22h16"></path><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>',
    "delete": '<path d="M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z"></path><path d="m12 9 6 6"></path><path d="m18 9-6 6"></path>',
    "globe": '<circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path>',
    "mic": '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" x2="12" y1="19" y2="22"></line>',
    "shift": '<path d="M9 18v-6H5l7-7 7 7h-4v6H9z"></path>',
}
APPLE = '<svg width="16" height="19" viewBox="0 0 814 1000" aria-hidden="true" style="display: block; flex-shrink: 0"><path fill="#000000" d="M788 340c-6 4-108 62-108 190 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-164-40c-77 0-104 41-167 41s-106-58-156-128C44 789 0 663 0 543c0-191 124-292 246-292 65 0 119 43 160 43 39 0 100-45 174-45 28 0 130 3 208 91zM555 162c31-36 52-87 52-138 0-7-1-14-2-20-50 2-109 33-145 75-28 32-55 84-55 135 0 8 1 15 2 18 3 1 8 1 13 1 45 0 101-30 135-71z"></path></svg>'


def ic(name, size=16, color="currentColor", sw=2, style=""):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex-shrink: 0{"; " + style if style else ""}">{I[name]}</svg>')


def q(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace("'", "&#39;")


def mono(t, size=10, color=INK3, w=500, ls=1.68, caps=True, extra="", raw=False):
    tt = "text-transform: uppercase; " if caps else ""
    return (f'<span style="font-family: {MONO}; font-weight: {w}; font-size: {size}px; line-height: {round(size * 1.3)}px; '
            f'letter-spacing: {ls}px; font-variant-numeric: tabular-nums; {tt}color: {color}{"; " + extra if extra else ""}">{t if raw else q(t)}</span>')


CODE_RE = re.compile(r"\b([A-Z][A-Z0-9]?-\d\d)\b")


def nbc(t):
    """Escape t and keep board codes (F-02, D-03, R0-02) on one line. An <i> wrapper, not a <span>, so strings_of keeps the
    sentence whole in COPY-DECK.md. Opt-in (nowrap_codes=True) so boards drawn before Row F stay byte-identical."""
    return CODE_RE.sub(r'<i style="font-style: normal; white-space: nowrap">\1</i>', q(t))


def body(t, size=14, color=INK2, w=400, lh=None, extra="", raw=False):
    lh = lh or round(size * 1.38)
    return (f'<span style="font-family: {INTER}; font-weight: {w}; font-size: {size}px; line-height: {lh}px; '
            f'color: {color}{"; " + extra if extra else ""}">{t if raw else q(t)}</span>')


def heading(t, size=16, color=INK, caps=False, ls=0, lh=None, extra="", tag="span"):
    lh = lh or round(size * 1.25)
    tt = "text-transform: uppercase; " if caps else ""
    return (f'<{tag} style="margin: 0; font-family: {DM}; font-weight: 700; font-size: {size}px; line-height: {lh}px; '
            f'letter-spacing: {ls}px; {tt}color: {color}{"; " + extra if extra else ""}">{q(t)}</{tag}>')


def bebas(t, size=48, color=INK, lh=None, extra=""):
    lh = lh or size
    return f'<span style="font-family: {BEBAS}; font-size: {size}px; line-height: {lh}px; letter-spacing: -0.07px; color: {color}{"; " + extra if extra else ""}">{q(t)}</span>'


def ulink(t, color=INK, w=500):
    """Inline underlined link inside running text."""
    return f'<a href="#" style="color: {color}; font-weight: {w}; text-decoration: underline; text-underline-offset: 3px">{q(t)}</a>'


def row(inner, gap=8, align="center", justify="flex-start", extra=""):
    return f'<div style="display: flex; flex-direction: row; align-items: {align}; justify-content: {justify}; gap: {gap}px{"; " + extra if extra else ""}">{inner}</div>'


def col(inner, gap=8, extra=""):
    return f'<div style="display: flex; flex-direction: column; gap: {gap}px{"; " + extra if extra else ""}">{inner}</div>'


def corner_tag(t, tone="amber", size=10, h=22):
    c, b = {"amber": (AMBER, AMBER_RULE), "ink": (INK, HLS), "red": (NEG, RED_RULE), "dim": (INK3, HL)}[tone]
    return (f'<span style="display: inline-flex; align-items: center; height: {h}px; box-sizing: border-box; min-width: {h}px; justify-content: center; padding: 0 {round(h * 0.36)}px; border-radius: 2px; border: 1px solid {b}; '
            f'background: {VOID}; font-family: {MONO}; font-weight: 700; font-size: {size}px; line-height: {round(size * 1.3)}px; letter-spacing: 1.68px; text-transform: uppercase; color: {c}; white-space: nowrap">{q(t)}</span>')


# ---------------------------------------------------------------- phone chrome
SB_H = 47  # iPhone 13/14 top inset


def status_bar():
    bars = "".join(f'<span style="width: 3px; height: {h}px; background: {INK}; border-radius: 1px"></span>' for h in (4, 6, 8, 10))
    wifi = ('<svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true" style="display: block"><path d="M8 11.5 5.6 9a3.4 3.4 0 0 1 4.8 0z" fill="#E8EDF2"></path>'
            '<path d="M3.4 6.8a6.5 6.5 0 0 1 9.2 0" stroke="#E8EDF2" stroke-width="1.6" fill="none" stroke-linecap="round"></path>'
            '<path d="M1.2 4.4a9.6 9.6 0 0 1 13.6 0" stroke="#E8EDF2" stroke-width="1.6" fill="none" stroke-linecap="round"></path></svg>')
    batt = (f'<span style="display: inline-flex; align-items: center; gap: 1px"><span style="width: 22px; height: 11px; box-sizing: border-box; border: 1px solid rgba(232,237,242,0.5); border-radius: 3px; padding: 1.5px; display: flex">'
            f'<span style="flex: 1; background: {INK}; border-radius: 1px"></span></span><span style="width: 1.5px; height: 4px; background: rgba(232,237,242,0.5)"></span></span>')
    return (f'<div aria-hidden="true" style="height: {SB_H}px; flex-shrink: 0; box-sizing: border-box; padding: 14px 26px 0 34px; display: flex; flex-direction: row; justify-content: space-between; align-items: flex-start">'
            f'<span style="font-family: {INTER}; font-weight: 600; font-size: 16px; line-height: 20px; color: {INK}">9:41</span>'
            f'<span style="display: flex; flex-direction: row; align-items: center; gap: 6px; padding-top: 4px"><span style="display: flex; align-items: flex-end; gap: 1.5px; height: 10px">{bars}</span>{wifi}{batt}</span></div>')


def home_indicator(top=None):
    pos = f"top: {top}px" if top is not None else "bottom: 8px"
    return f'<span aria-hidden="true" style="position: absolute; left: 128px; {pos}; width: 134px; height: 5px; border-radius: 3px; background: {INK}; z-index: 5"></span>'


KB_BG, KB_KEY, KB_FN = "#2A2B30", "#56575D", "#3B3C41"


def kkey(label, w=None, fn=False, flex=False, size=22):
    width = f"width: {w}px; " if w else ""
    fl = "flex: 1; " if flex else ""
    return (f'<span style="{width}{fl}height: 42px; box-sizing: border-box; border-radius: 5px; background: {KB_FN if fn else KB_KEY}; display: flex; align-items: center; justify-content: center; '
            f'font-family: {INTER}; font-size: {size}px; line-height: 26px; color: #FFFFFF">{label}</span>')


def keyboard(suggest=("Alex", "Alexander", "Alexa"), email=False):
    """iOS dark keyboard, 336 px tall including the bottom row with globe and mic."""
    sug = "".join(f'<span style="flex: 1; text-align: center; font-family: {INTER}; font-size: 16px; line-height: 20px; color: #FFFFFF">{q(s)}</span>' for s in suggest)
    r1 = "".join(kkey(c, 32) for c in "qwertyuiop")
    r2 = "".join(kkey(c, 32) for c in "asdfghjkl")
    r3 = kkey(ic("shift", 18, "#FFFFFF"), 44, True) + '<span style="flex: 1; display: flex; gap: 6px; justify-content: center">' + "".join(kkey(c, 32) for c in "zxcvbnm") + '</span>' + kkey(ic("delete", 20, "#FFFFFF"), 44, True)
    r4 = kkey("123", 88, True, size=16) + (kkey("@", 40, size=18) + kkey("space", None, False, True, 16) + kkey(".", 40, size=18) if email else kkey("space", None, False, True, 16)) + kkey("return", 88, True, size=16)
    bottom = (f'<div style="height: 66px; position: relative; display: flex; flex-direction: row; justify-content: space-between; align-items: flex-start; padding: 10px 26px 0">'
              f'{ic("globe", 24, "#BFC1C6", 1.6)}{ic("mic", 24, "#BFC1C6", 1.6)}</div>')
    return (f'<div aria-hidden="true" style="flex-shrink: 0; height: 336px; box-sizing: border-box; background: {KB_BG}; display: flex; flex-direction: column; position: relative">'
            f'<div style="height: 44px; display: flex; flex-direction: row; align-items: center">{sug}</div>'
            f'<div style="padding: 4px 3px 0; display: flex; flex-direction: column; gap: 11px">'
            f'{row(r1, 6, justify="center")}{row(r2, 6, justify="center")}{row(r3, 6, justify="space-between", extra="padding: 0 0")}{row(r4, 6)}</div>'
            f'{bottom}</div>')


def keypad():
    """iOS dark decimal pad, 291 px tall."""
    def k(n, letters=""):
        lt = f'<span style="font-family: {INTER}; font-size: 10px; line-height: 12px; letter-spacing: 2px; color: #FFFFFF">{letters}</span>' if letters else ""
        return (f'<span style="flex: 1; height: 46px; border-radius: 5px; background: {KB_KEY}; display: flex; flex-direction: column; align-items: center; justify-content: center">'
                f'<span style="font-family: {INTER}; font-size: 25px; line-height: 28px; color: #FFFFFF">{n}</span>{lt}</span>')
    rows = [[("1", ""), ("2", "ABC"), ("3", "DEF")], [("4", "GHI"), ("5", "JKL"), ("6", "MNO")], [("7", "PQRS"), ("8", "TUV"), ("9", "WXYZ")]]
    rr = "".join(row("".join(k(n, l) for n, l in r), 6) for r in rows)
    last = row(k(".") + k("0") + f'<span style="flex: 1; height: 46px; display: flex; align-items: center; justify-content: center">{ic("delete", 24, "#FFFFFF", 1.6)}</span>', 6)
    return (f'<div aria-hidden="true" style="flex-shrink: 0; height: 291px; box-sizing: border-box; background: {KB_BG}; padding: 6px 6px 0; display: flex; flex-direction: column; gap: 7px; position: relative">'
            f'{rr}{last}</div>')


# ---------------------------------------------------------------- buttons
BTN = f"font-family: {DM}; font-weight: 700; font-size: 14px; letter-spacing: 1.12px; text-transform: uppercase; text-align: center"


def btn_red(t, h=56, disabled=False, extra=""):
    op = "opacity: 0.5; " if disabled else ""
    return (f'<a href="#" style="{op}min-height: {h}px; box-sizing: border-box; padding: 0 16px; display: flex; align-items: center; justify-content: center; '
            f'background: {RED}; border-radius: 3px; {BTN}; color: {VOID}; flex-shrink: 0{"; " + extra if extra else ""}">{q(t)}</a>')


def btn_sec(t, h=56, disabled=False, extra="", icon=""):
    op = "opacity: 0.5; " if disabled else ""
    return (f'<a href="#" style="{op}min-height: {h}px; box-sizing: border-box; padding: 0 16px; display: flex; flex-direction: row; gap: 10px; align-items: center; justify-content: center; '
            f'background: {PLATE}; border: 1px solid {HLS}; border-radius: 3px; {BTN}; color: {INK}; flex-shrink: 0{"; " + extra if extra else ""}">{icon}{q(t)}</a>')


def btn_ghost(t, h=44, color=INK2, size=13):
    return (f'<a href="#" style="min-height: {h}px; display: flex; align-items: center; justify-content: center; font-family: {DM}; font-weight: 700; font-size: {size}px; '
            f'letter-spacing: 1.12px; text-transform: uppercase; color: {color}; flex-shrink: 0">{q(t)}</a>')


def btn_apple(disabled=False):
    op = "opacity: 0.5; " if disabled else ""
    return (f'<a href="#" style="{op}height: 56px; box-sizing: border-box; display: flex; flex-direction: row; gap: 8px; align-items: center; justify-content: center; background: #FFFFFF; border-radius: 4px; flex-shrink: 0">'
            f'{APPLE}<span style="font-family: {INTER}; font-weight: 600; font-size: 19px; line-height: 24px; color: #000000">Continue with Apple</span></a>')


def btn_google(disabled=False):
    return btn_sec("Continue with Google", disabled=disabled)


# ---------------------------------------------------------------- form atoms
def flabel(t, tag=None):
    tg = f'<span style="display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 2px; border: 1px solid {HL}; font-family: {MONO}; font-weight: 700; font-size: 10px; letter-spacing: 1.68px; text-transform: uppercase; color: {INK3}">{q(tag)}</span>' if tag else ""
    return row(f'<span style="font-family: {DM}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 2.52px; text-transform: uppercase; color: {INK3}">{q(t)}</span>{tg}', 7)


def caret():
    return f'<span style="display: inline-block; width: 2px; height: 20px; background: #4C8DFF; margin-left: 1px; vertical-align: middle"></span>'


def inp(value=None, ph="", focused=False, error=False, h=42, secure=False, right="", size=14, disabled=False, prefix=""):
    border = NEG if error else (INK2 if focused else HLS)
    if value:
        shown = ("&#8226;" * len(value)) if secure else q(value)
        txt = f'<span style="font-family: {INTER}; font-size: {size}px; line-height: 18px; color: {INK}; letter-spacing: {"2px" if secure else "0"}">{shown}</span>'
    else:
        txt = f'<span style="font-family: {INTER}; font-size: {size}px; line-height: 18px; color: {INK3}">{q(ph)}</span>'
    if focused:
        txt = f'<span style="display: inline-flex; align-items: center">{txt if value else ""}{caret()}{"" if value else txt}</span>'
    op = "opacity: 0.5; " if disabled else ""
    return (f'<div style="{op}height: {h}px; box-sizing: border-box; background: {PLATE}; border: 1px solid {border}; border-radius: 2px; padding: 0 14px; '
            f'display: flex; flex-direction: row; align-items: center; gap: 8px">{prefix}<span style="flex: 1; min-width: 0; display: flex; align-items: center">{txt}</span>{right}</div>')


def helper(t, color=INK3, size=12):
    return body(t, size, color, lh=16)


def field(label, value=None, ph="", focused=False, error=None, help_=None, tag=None, h=42, secure=False, right="", gap=7, disabled=False):
    parts = flabel(label, tag) + inp(value, ph, focused, bool(error), h, secure, right, disabled=disabled)
    if error:
        parts += helper(error, NEG)
    elif help_:
        parts += helper(help_)
    return col(parts, gap)


def checkbox_mark(on, error=False, s=22):
    border = AMBER if error else HLS
    bg = BRIGHT if on else PLATE
    mark = ic("check", round(s * 0.62), INK, 3) if on else ""
    return (f'<span aria-hidden="true" style="width: {s}px; height: {s}px; box-sizing: border-box; border-radius: 2px; border: {2 if error else 1}px solid {border}; background: {bg}; '
            f'display: flex; align-items: center; justify-content: center; flex-shrink: 0">{mark}</span>')


def check_row(on, label_html, error=False, size=14, lh=20, s=22):
    return (f'<label style="min-height: 44px; display: flex; flex-direction: row; align-items: flex-start; gap: 12px; padding: 4px 0; cursor: pointer">'
            f'<span style="padding-top: {max(0, (lh - s) // 2)}px">{checkbox_mark(on, error, s)}</span>'
            f'<span style="flex: 1; font-family: {INTER}; font-size: {size}px; line-height: {lh}px; color: {INK}">{label_html}</span></label>')


def chip(label, on):
    st = f"background: {BRIGHT}; border: 1px solid {HLS}; color: {INK}" if on else f"background: {PLATE}; border: 1px solid {HLS}; color: {INK2}"
    mark = ic("check", 13, INK, 3) if on else ""
    return (f'<a href="#" style="flex: 1; height: 44px; box-sizing: border-box; border-radius: 2px; {st}; display: flex; flex-direction: row; gap: 6px; align-items: center; justify-content: center; '
            f'font-family: {DM}; font-weight: 700; font-size: 12px; letter-spacing: 1.68px; text-transform: uppercase">{mark}{q(label)}</a>')


def choice_row(label, sub=None, on=False, tag=None, right=None):
    st = f"background: {BRIGHT}; border: 1px solid {HLS}" if on else f"background: {PLATE}; border: 1px solid {HLS}"
    s = f'<span style="font-family: {INTER}; font-size: 12px; line-height: 16px; color: {INK3}">{q(sub)}</span>' if sub else ""
    tg = corner_tag(tag, "dim", 10, 18) if tag else ""
    mark = ic("check", 16, INK, 3) if on else (right or "")
    return (f'<a href="#" style="min-height: 56px; box-sizing: border-box; border-radius: 2px; {st}; padding: 10px 14px; display: flex; flex-direction: row; gap: 12px; align-items: center">'
            f'<span style="flex: 1; display: flex; flex-direction: column; gap: 2px">{row(body(label, 14, INK if on else INK2, 500 if on else 400, lh=18) + tg, 8)}{s}</span>{mark}</a>')


def plate(inner, gap=14, pad=14, extra=""):
    return f'<div style="background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; padding: {pad}px; display: flex; flex-direction: column; gap: {gap}px{"; " + extra if extra else ""}">{inner}</div>'


def segmented(opts, sel):
    cells = ""
    for o in opts:
        on = o == sel
        st = f"background: {BRIGHT}; color: {INK}" if on else f"background: transparent; color: {INK3}"
        cells += (f'<span style="width: 52px; height: 34px; border-radius: 2px; {st}; display: flex; align-items: center; justify-content: center; gap: 4px; '
                  f'font-family: {MONO}; font-weight: 700; font-size: 11px; letter-spacing: 1.68px">{ic("check", 11, INK, 3) if on else ""}{q(o)}</span>')
    return f'<span style="display: inline-flex; padding: 3px; gap: 2px; border: 1px solid {HLS}; border-radius: 3px; background: {VOID}">{cells}</span>'


# ---------------------------------------------------------------- pins (Row 0)
def pin_dot(n):
    return (f'<span style="width: 24px; height: 24px; border-radius: 12px; background: {RED}; border: 2px solid {VOID}; display: flex; align-items: center; justify-content: center; '
            f'font-family: {DM}; font-weight: 700; font-size: 12px; line-height: 14px; color: {VOID}; flex-shrink: 0">{n}</span>')


def pinned(inner, *ns, top=-12, right=-12):
    dots = "".join(pin_dot(n) for n in ns)
    return (f'<div style="position: relative">{inner}'
            f'<span aria-hidden="true" style="position: absolute; top: {top}px; right: {right}px; display: flex; flex-direction: row; gap: 3px; z-index: 6">{dots}</span></div>')


def fold_line(y=844, side="right"):
    return (f'<div aria-hidden="true" style="position: absolute; left: 0; right: 0; top: {y}px; bottom: 0; background: rgba(245,158,11,0.06); z-index: 4; pointer-events: none">'
            f'<div style="border-top: 2px dashed {AMBER}"></div>'
            f'<div style="position: absolute; {side}: 8px; top: 6px">{corner_tag("FOLD · 844", "amber")}</div></div>')


# ---------------------------------------------------------------- Row 0 (today) chrome
def app_header(title, back=False):
    b = (f'<a href="#" aria-label="Go back" style="width: 32px; height: 32px; display: flex; align-items: center; justify-content: center">{ic("chev_l", 20, INK2)}</a>' if back else "")
    return (f'<div style="height: 56px; flex-shrink: 0; box-sizing: border-box; background: {PANEL}; border-bottom: 1px solid {HL}; padding: 0 16px; display: flex; flex-direction: row; align-items: center">'
            f'<div style="flex: 1; display: flex">{b}</div>'
            f'<span style="font-family: {DM}; font-weight: 700; font-size: 12px; line-height: 16px; letter-spacing: 1.68px; text-transform: uppercase; color: {INK2}">{q(title)}</span>'
            f'<div style="flex: 1"></div></div>')


def wordmark_block(sub):
    return (f'<div style="display: flex; flex-direction: column; align-items: center; gap: 7px">{bebas("ELO RATED", 48)}'
            f'{mono(sub, 11, INK3, 400, 1.68)}</div>')


def wizard_progress(idx, total, label):
    pips = "".join(f'<span style="width: 42px; height: 3.5px; background: {RED if i <= idx else "rgba(107,114,128,0.62)"}"></span>' for i in range(total))
    return (f'<div style="display: flex; flex-direction: column; gap: 10.5px">'
            f'<div style="display: flex; flex-direction: column; align-items: center; gap: 3.5px">{mono(f"Step {idx + 1} of {total}", 10, INK3, 400, 2.52)}'
            f'{heading(label, 14, INK, True, 1.68, 18)}</div>'
            f'<div role="progressbar" style="display: flex; flex-direction: row; justify-content: center; gap: 7px">{pips}</div></div>')


def today_screen(inner, header, tall=True, gap=24, pad=24, fold_side="right"):
    """A scrolling screen drawn at its full content height with the 844 fold marked."""
    fold = fold_line(side=fold_side) if tall else ""
    hi = home_indicator(831)
    return (f'<div style="width: 390px; min-height: 844px; position: relative; background: {VOID}; display: flex; flex-direction: column">'
            f'<div style="background: {PANEL}">{status_bar()}</div>{header}'
            f'<div style="padding: {pad}px; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>{fold}{hi}</div>')


def legal_checkbox_today(label):
    return (f'<div style="display: flex; flex-direction: row; align-items: flex-start; gap: 10.5px; padding: 0 3.5px">'
            f'<span style="margin-top: 2px; width: 17.5px; height: 17.5px; box-sizing: border-box; border-radius: 2px; border: 1px solid {HLS}; background: {PLATE}; flex-shrink: 0"></span>'
            f'<span style="flex: 1; font-family: {INTER}; font-size: 14px; line-height: 17.5px; color: {INK}">{q(label)}</span></div>')


LEGAL_AGREE = ("I agree to the Terms of Service, including the Assumption of Risk, Waiver and Release of Liability in "
               "Section 5, and I have read the Privacy Policy.")


def key_points_box(maxh):
    def strong(t):
        return f'<span style="font-weight: 500; color: {INK}">{q(t)}</span>'

    def ref(t):
        return f'<span style="font-weight: 500; color: {INK}; text-decoration: underline">{q(t)}</span>'

    prose = f"font-family: {INTER}; font-size: 14px; line-height: 21px; color: {INK2}"

    def bullet(html_):
        return (f'<div style="display: flex; flex-direction: row; gap: 7px; padding-right: 3.5px"><span style="min-width: 20px; font-family: {MONO}; font-size: 14px; line-height: 21px; color: {INK3}">&#8226;</span>'
                f'<span style="flex: 1; {prose}">{html_}</span></div>')
    b1 = bullet(strong("THESE TERMS INCLUDE AN ASSUMPTION OF RISK, WAIVER AND RELEASE OF LIABILITY (") + ref("SECTION 5") + strong(").") +
                q(" Grappling is a full-contact sport that can cause serious injury, paralysis or death. By using ELO RATED you voluntarily accept those risks and you ") +
                strong("give up legal rights, including the right to sue us for injuries or losses, even if they are caused by our negligence") +
                q(", to the fullest extent the law allows. Please read ") + ref("Section 5") + q(" carefully before you accept."))
    b2 = bullet(strong("ELO RATED is only a software platform.") + q(" We do not organize, host, supervise, referee, insure or promote matches, and we do not own or run gyms. We do not screen, vet or verify users."))
    b3 = bullet(strong("You must be 18 or older (and of age where you live)") + q(" to use ELO RATED. There are no exceptions and no parental consent option."))
    content = (f'<div style="display: flex; flex-direction: column; gap: 10.5px">'
               f'<span style="margin-top: 10.5px; font-family: {DM}; font-weight: 700; font-size: 16px; line-height: 21px; color: {INK}">Key points (please read)</span>'
               f'<span style="{prose}">{q("This summary is here to help you, but it is not a substitute for the full Terms. If anything in this summary conflicts with the full Terms below, the full Terms apply.")}</span>'
               f'<div style="display: flex; flex-direction: column; gap: 7px">{b1}{b2}{b3}</div></div>')
    bar = f'<span aria-hidden="true" style="position: absolute; right: -8px; top: 4px; width: 3px; height: 70px; border-radius: 2px; background: rgba(141,146,157,0.6)"></span>'
    return f'<div style="height: {maxh}px; position: relative"><div style="height: {maxh}px; overflow: hidden">{content}</div>{bar}</div>'


def legal_links_today():
    lk = "".join(f'<a href="#" style="min-height: 44px; display: flex; align-items: center; padding: 0 3.5px; font-family: {INTER}; font-weight: 500; font-size: 14px; color: {INK}; text-decoration: underline">{q(t)}</a>'
                 for t in ("Read the full Terms of Service", "Read the Privacy Policy"))
    return f'<div style="display: flex; flex-direction: column">{lk}</div>'


def field_today(label, value=None, ph="", focused=False, help_=None, gap=7):
    p = flabel(label) + inp(value, ph, focused)
    if help_:
        p += helper(help_)
    return col(p, gap)


# ---------------------------------------------------------------- proposal chrome
def seg_bar(n, cur, h=3, gap=4):
    cells = "".join(f'<span style="flex: 1; height: {h}px; background: {INK if i <= cur else "rgba(107,114,128,0.45)"}"></span>' for i in range(n))
    return f'<div role="progressbar" aria-label="Signup progress, step {cur + 1} of {n}" style="display: flex; flex-direction: row; gap: {gap}px">{cells}</div>'


def p_header(step=None, n=4, cur=0, back=True, right=None, label=None):
    """Proposal header: back, one counter in the middle, one text action on the right, then the segment bar."""
    b = (f'<a href="#" aria-label="Back" style="width: 44px; height: 44px; margin-left: -12px; display: flex; align-items: center; justify-content: center">{ic("chev_l", 22, INK)}</a>' if back else "")
    r = (f'<a href="#" style="min-height: 44px; display: flex; align-items: center; font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {INK2}">{q(right)}</a>' if right else "")
    mid = ""
    if step:
        mid = mono(step, 10, INK3, 700, 2.52)
        if label:
            mid = f'<span style="display: flex; flex-direction: column; align-items: center; gap: 2px">{mid}{heading(label, 12, INK, True, 1.68, 16)}</span>'
    return (f'<div style="flex-shrink: 0; background: {VOID}">'
            f'<div style="height: 52px; box-sizing: border-box; padding: 0 16px; display: flex; flex-direction: row; align-items: center">'
            f'<div style="flex: 1; display: flex">{b}</div>{mid}<div style="flex: 1; display: flex; justify-content: flex-end">{r}</div></div>'
            f'<div style="padding: 0 16px 0">{seg_bar(n, cur)}</div></div>')


def pbar(inner, kb=False, gap=10):
    pb = "10px 16px 10px" if kb else "12px 16px 42px"
    return f'<div style="flex-shrink: 0; background: {VOID}; border-top: 1px solid {HLF}; padding: {pb}; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'


def pscreen(content, bar, header="", kb="", gap=20, pad="20px 16px 16px", justify="flex-start"):
    hi = "" if kb else home_indicator()
    if kb:
        hi = home_indicator()
    return (f'<div style="width: 390px; height: 844px; position: relative; overflow: hidden; background: {VOID}; display: flex; flex-direction: column">'
            f'{status_bar()}{header}'
            f'<div style="flex: 1 1 0; min-height: 0; overflow: hidden; box-sizing: border-box; padding: {pad}; display: flex; flex-direction: column; justify-content: {justify}; gap: {gap}px">{content}</div>'
            f'{bar}{kb}{hi}</div>')


def title_block(t, lead=None, size=26, lead_size=15):
    ld = f'<p style="margin: 0">{body(lead, lead_size, INK2, lh=round(lead_size * 1.4))}</p>' if lead else ""
    return col(heading(t, size, INK, lh=round(size * 1.2), tag="h1") + ld, 8)


def divider_or(t="Or with email"):
    line = f'<span style="flex: 1; height: 1px; background: {HL}"></span>'
    return row(line + mono(t, 10, INK3, 500, 2.52) + line, 12)


def waiver_card(label="The short version", attention=False, size=14):
    b = AMBER if attention else HL
    txt = q(WAIVER) + " Read " + ulink("Section 5") + "."
    return (f'<div style="background: {PLATE}; border: 1px solid {b}; border-radius: 4px; padding: 14px; display: flex; flex-direction: column; gap: 8px">'
            f'{mono(label, 10, INK3, 700, 2.52)}<p style="margin: 0; font-family: {INTER}; font-size: {size}px; line-height: {round(size * 1.43)}px; color: {INK}">{txt}</p></div>')


TERMS_PRIV = "I agree to the " + ulink("Terms of Service") + " and " + ulink("Privacy Policy")
WAIVER_BOX = "I accept the injury waiver and release (" + ulink("Section 5") + ")"
SAVED_LINE = "We save the version you accept and the time."
CONSENT_CTA_NOTE = ("{cta} is dimmed (the Button's disabled look) until {n} ticked, but it still answers a tap "
                    "with the message from {err}, so it is never silently dead.")


# ---------------------------------------------------------------- boards
BOARDS = []  # dicts: id, title, row, kind, fn


def board(bid, title, row_key, kind="phone", fonts=None, style=None):
    # fonts / style: optional per-board <helmet> font link and extra CSS (Row G only; None keeps the page default)
    def deco(fn):
        BOARDS.append({"id": bid, "title": title, "row": row_key, "kind": kind, "fn": fn, "fonts": fonts, "style": style})
        return fn
    return deco


def fix_tags(nums, label="Fixes"):
    if not nums:
        return ""
    tags = "".join(corner_tag(str(n), "ink", 10, 20) for n in nums)
    return row(mono(label, 10, INK3, 700, 2.52) + tags, 5, extra="flex-wrap: wrap")


def caption(code, title, notes=(), fixes=(), pins=(), nowrap_codes=False):
    nt = "".join(f'<p style="margin: 0">{body(nbc(n) if nowrap_codes else n, 12, INK2, lh=17, raw=nowrap_codes)}</p>' for n in notes)
    pn = ""
    if pins:
        pn = col("".join(row(pin_dot(n) + body(PROBLEMS[n], 12, INK, lh=16), 8) for n in pins), 6)
    return (f'<div style="box-sizing: border-box; width: 390px; padding: 16px 16px 20px; background: {PANEL}; border-top: 1px solid {HLS}; display: flex; flex-direction: column; gap: 10px">'
            f'{row(mono(nbc(code) if nowrap_codes else code, 11, INK, 700, 2.52, raw=nowrap_codes), 8)}{heading(title, 16, INK, lh=21)}{pn}{nt}{fix_tags(fixes)}</div>')


def phone_board(screen, code, title, notes=(), fixes=(), pins=(), nowrap_codes=False):
    inner = f'<div style="display: flex; flex-direction: column">{screen}{caption(code, title, notes, fixes, pins, nowrap_codes)}</div>'
    return 390, inner


# ================================================================ ROW 0, TODAY
R0_KICK = "Row 0 · Today · origin/development"


@board("P-SU-R0-01-Signup", "Today 1: Signup, Step 1 of 2 / Account (from app/(auth)/signup.tsx)", "R0")
def r0_signup():
    inner = (pinned(wordmark_block("Step 1 of 2 / Account"), 6, top=40, right=40) +
             plate(btn_apple() + btn_google(), 17.5) +
             f'<div style="text-align: center">{mono("Or sign up with email", 11, INK3, 400, 1.68)}</div>' +
             plate(field_today("Email", ph="you@example.com") + field_today("Password", ph="At least 8 characters") +
                   field_today("Confirm Password", ph="Re-enter password") + pinned(btn_red("Continue"), 3), 17.5) +
             f'<div style="text-align: center">{mono("Already have an account? ", 11, INK2, 400, 1.68)}{mono("Sign in", 11, NEG, 400, 1.68)}</div>' +
             f'<div style="text-align: center">{mono("Got a challenge code?", 11, INK2, 400, 1.68)}</div>')
    screen = today_screen(inner, app_header("Create Account", back=True))
    return phone_board(screen, "R0-01 · SIGNUP", "Signup: Account",
                       ["Apple and Google sit in a plate first, then three email fields. Continue sits near the fold at rest and under the keyboard once typing (the screen does not pin it).",
                        "The counter says 1 of 2, then the wizard restarts at 1 of 3."], pins=(6, 3))


@board("P-SU-R0-02-Account-Created", "Today 2: Account created, back to Sign in (mailer_autoconfirm is on in prod)", "R0")
def r0_created():
    inner = (wordmark_block("Account Created") +
             plate(f'<p style="margin: 0">{body(f"Your account for {EMAIL} is ready. Sign in to set up your profile.", 14, INK, lh=21)}</p>' +
                   pinned(btn_red("Sign In"), 2), 14))
    screen = today_screen(inner, app_header("Create Account", back=True), tall=False)
    return phone_board(screen, "R0-02 · ACCOUNT CREATED", "Account created: sent back to Sign in",
                       ["Prod has mailer_autoconfirm on, so the account is already live, yet the user is sent to Sign in to type the password again (open question 5, answered).",
                        "With confirmation on, the link lands on Login and does not sign in; there is no reset password screen either (jits-r75.12)."], pins=(2,))


@board("P-SU-R0-03-Terms", "Today 3: Setup Step 1 of 3, Terms of Service (full height, I Acknowledge below the fold)", "R0")
def r0_terms():
    tos = (pinned(plate(key_points_box(328), 0), 5, top=-12, right=-12) + legal_links_today() + legal_checkbox_today(LEGAL_AGREE) +
           pinned(btn_red("I Acknowledge", disabled=True), 3) + pinned(btn_ghost("Exit"), 9, top=8, right=90))
    inner = (wordmark_block("What's your number?") +
             col(pinned(wizard_progress(0, 3, "Terms of Service"), 6, top=-6, right=70) + col(tos, 14), 21))
    screen = today_screen(inner, app_header("Setup"), fold_side="left")
    return phone_board(screen, "R0-03 · TERMS (STEP 1 OF 3)", "Terms of Service: 328 px scroll box",
                       ["The first screen a new user sees is a nested scroll box of the Terms' key points inside a scrolling page.",
                        "The 4-line checkbox label names the waiver; I Acknowledge (disabled until ticked) and Exit sit below the fold."],
                       pins=(5, 3, 6, 9))


@board("P-SU-R0-04-Who-Are-You", "Today 4: Setup Step 2 of 3, Who Are You (full height, autofocus, Continue near y 1020)", "R0")
def r0_who():
    gender = col(flabel("Gender") + row(chip("Male", False) + chip("Female", False), 7) + helper("Used for competition brackets."), 7)
    dob = col(flabel("Date of Birth") + f'<div style="height: 42px; box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 2px; padding: 0 14px; display: flex; align-items: center">{body("Select your date of birth", 14, INK3, lh=18)}</div>' +
              helper("You must be at least 16 to compete."), 7)
    ig = col(flabel("Instagram") + inp(None, "@yourhandle") + helper("Optional."), 7)
    form = plate(pinned(field_today("First Name", ph="First name", focused=True, help_="Your name as it will appear to other athletes."), 8) +
                 field_today("Last Name", ph="Last name") + pinned(gender, 7) + pinned(dob, 1) +
                 pinned(field_today("Weight (lbs)", ph="e.g. 155", help_="Used for weight class matching."), 7) + pinned(ig, 7) +
                 pinned(btn_red("Continue", disabled=True), 3), 17.5)
    inner = (wordmark_block("What's your number?") +
             col(pinned(wizard_progress(1, 3, "Who Are You"), 6, top=-6, right=70) + form + pinned(btn_ghost("Back") + btn_ghost("Sign Out"), 9, top=8, right=90), 21))
    screen = today_screen(inner, app_header("Setup"))
    return phone_board(screen, "R0-04 · WHO ARE YOU (STEP 2 OF 3)", "Who Are You: one long form",
                       ["First name autofocuses, so the keyboard covers most of a long form on arrival.",
                        "Gender is binary with no skip, weight is lbs only, and Instagram sits on the core identity form.",
                        "Back and Sign Out sit below Continue; the values live in memory until the last step."],
                       pins=(8, 7, 1, 3, 9, 6))


@board("P-SU-R0-05-Where-You-Train", "Today 5: Setup Step 3 of 3, Where You Train (location card, city first, Get Started)", "R0")
def r0_where():
    card = (f'<div style="background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px; padding: 14px; display: flex; flex-direction: column; gap: 14px">'
            f'{row(f"<span style=\"width: 31px; height: 31px; border-radius: 2px; border: 1px solid {HLS}; background: {BRIGHT}; display: flex; align-items: center; justify-content: center; flex-shrink: 0\">{ic("nav", 14, INK)}</span>" + col(heading("Find your city and gyms near you", 14, INK, lh=18) + body("We use your location once to fill in your city. You can change it.", 12, INK2, lh=16), 3.5, "flex: 1"), 10.5, "flex-start")}'
            f'{col(btn_red("Use my location", 48) + btn_sec("Type my city", 44), 7)}</div>')
    city = field_today("City", ph="Select your city", help_="Required to activate your profile. The city you train in.")
    gymf = col(flabel("Home Gym") + inp(None, "Select your gym", disabled=True, right=ic("chev_d", 16, INK3)) + helper("Pick your city first."), 7)
    form = plate(card + pinned(city, 7) + gymf + pinned(btn_sec("Get Started", disabled=True), 3, 11), 17.5)
    inner = (wordmark_block("What's your number?") +
             col(pinned(wizard_progress(2, 3, "Where You Train"), 6, top=-6, right=70) + form + pinned(btn_ghost("Back") + btn_ghost("Sign Out"), 9, top=8, right=90), 21))
    screen = today_screen(inner, app_header("Setup"))
    return phone_board(screen, "R0-05 · WHERE YOU TRAIN (STEP 3 OF 3)", "Where You Train: first arrival",
                       ["City is required before Home Gym. While the location card shows, Use my location is the red button and Get Started is drawn neutral.",
                        "Get Started lands on Home, where the iOS push prompt fires at once with no explanation."],
                       pins=(7, 3, 11, 9, 6))


@board("P-SU-R0-06-Invite-Your-Profile", "Today 6: Invite path, one long Your Profile page (waiver unchecked, Get Started still enabled)", "R0")
def r0_invite():
    banner = (f'<div style="border-radius: 3px; border: 1px solid {HLS}; background: {PANEL}; padding: 10.5px 14px">'
              f'{heading("Finish your profile to accept the challenge.", 14, INK, lh=18)}</div>')
    waiver = plate(pinned(key_points_box(280), 5) + legal_links_today() + legal_checkbox_today(LEGAL_AGREE), 10.5)
    gender = col(flabel("Gender") + row(chip("Male", True) + chip("Female", False), 7) + helper("Used for competition brackets."), 7)
    homegym = col(flabel("Home Gym") + choice_row(f"Join {INVITER} at {GYM}", CITY, True) + choice_row("Free agent (no gym)"), 7)
    ident = plate(field_today("First Name", FIRST, help_="Your name as it will appear to other athletes.") + field_today("Last Name", LAST) + gender +
                  pinned(col(flabel("Date of Birth") + inp(DOB_LONG), 7), 1) +
                  field_today("Weight (lbs)", WEIGHT, help_="Used for weight class matching.") +
                  col(flabel("Instagram") + inp(None, "@yourhandle") + helper("Optional."), 7) + pinned(homegym, 7) +
                  pinned(btn_red("Get Started"), 4, 3), 17.5)
    inner = (pinned(banner, 10, 6) + waiver + body("Accept the waiver to continue.", 12, INK3, lh=16) + ident + btn_ghost("Sign out"))
    screen = today_screen(inner, app_header("Your Profile"), gap=20)
    return phone_board(screen, "R0-06 · INVITE: YOUR PROFILE", "Invite setup: one long page",
                       ["Waiver first in a 280 px scroll box, then the whole identity form and the inviter gym choice, with no step counter.",
                        "Get Started is enabled with the waiver unchecked and does nothing when tapped; the only hint is a small grey line far above it.",
                        "Under 18 is not blocked here: the code checks 16. City is never asked on this path."],
                       pins=(10, 5, 1, 7, 4, 3, 6))


# ================================================================ ROW A, TIDY (4 steps: Account, Agreement, You, Gym)
A_STEPS = ["Account", "Agreement", "You", "Gym"]


def a_head(i, right=None, back=True):
    return p_header(f"Step {i + 1} of 4", 4, i, back, right, A_STEPS[i])


def account_fields(focus=None, confirm=True, email=None, pw=None):
    f = field("Email", email, "you@example.com", focused=focus == "email")
    f += field("Password", pw, "At least 8 characters", focused=focus == "pw", secure=True, right=ic("eye", 18, INK3))
    if confirm:
        f += field("Confirm password", None, "Re-enter password", focused=focus == "confirm")
    return f


@board("P-SU-A-01-Account", "Row A 1: Account, SSO first, pinned Continue, Step 1 of 4", "A")
def a1():
    c = (title_block("Create your account") + col(btn_apple() + btn_google(), 10) + divider_or() + col(account_fields(), 14))
    bar = pbar(btn_red("Continue"))
    screen = pscreen(c, bar, a_head(0, "Sign in", back=True), gap=18)
    return phone_board(screen, "A-01 · STEP 1 OF 4", "Account",
                       ["Same fields as today, without the plates. Continue is pinned above the home indicator and rides the keyboard.",
                        "Sign in moves to the header. After Continue the user is signed straight in (no Account created screen, problem 2)."], fixes=(3, 6))


@board("P-SU-A-02-Agreement", "Row A 2: Agreement, plain-language waiver card, two checkboxes, Agree and continue", "A")
def a2():
    c = (title_block("Before you step on the mat", "Read the short version. The full Terms and Privacy Policy are one tap away.") +
         waiver_card() + col(check_row(False, TERMS_PRIV) + check_row(False, WAIVER_BOX), 4) +
         body(SAVED_LINE, 12, INK3, lh=16))
    bar = pbar(btn_red("Agree and continue", disabled=True))
    screen = pscreen(c, bar, a_head(1, "Exit"), gap=18)
    return phone_board(screen, "A-02 · STEP 2 OF 4", "Agreement (consent layout 1)",
                       ["Replaces the 328 px scroll box: the waiver in plain words, then two boxes that always start unticked.",
                        CONSENT_CTA_NOTE.format(cta="Agree and continue", n="both boxes are", err="D-02") + " Exit (sign out) is a small header link.",
                        "The invite path uses this same screen (Row D)."], fixes=(5, 3, 10))


def you_fields(focus=None, values=True):
    v = (lambda x: x if values else None)
    g = col(flabel("Gender") + row(chip("Male", values) + chip("Female", False), 8) + helper("Used for competition brackets."), 7)
    dob = col(flabel("Date of birth") + inp(v(DOB_LONG), "Select your date of birth", right=ic("chev_d", 16, INK3)) + helper(AGE_LINE), 7)
    return (field("First name", v(FIRST), "First name", focused=focus == "first") + field("Last name", v(LAST), "Last name") + g + dob +
            field("Weight (lbs)", v(WEIGHT), "e.g. 155", focused=focus == "weight", help_="Used for weight class matching.") +
            field("Instagram", None, "@yourhandle", tag="Optional"))


@board("P-SU-A-03-You", "Row A 3: You, the same fields, no autofocus, pinned Continue, 18+", "A")
def a3():
    c = title_block("Who are you?", size=24) + col(you_fields(), 16)
    bar = pbar(btn_red("Continue"))
    screen = pscreen(c, bar, a_head(2, "Exit"), gap=16)
    return phone_board(screen, "A-03 · STEP 3 OF 4", "You (filled, at rest)",
                       ["Same fields as today with no autofocus: the keyboard rises only when a field is tapped. The date of birth helper says 18.",
                        "Back is the header chevron and Exit the header link, so nothing sits below Continue. Drafts are saved as you go."], fixes=(1, 3, 8, 9))


@board("P-SU-A-04-You-Keyboard", "Row A 4: You with the keyboard up, Continue rides above it", "A")
def a4():
    c = (title_block("Who are you?", size=24) +
         col(field("First name", FIRST, "First name", focused=True) + field("Last name", None, "Last name") +
             col(flabel("Gender") + row(chip("Male", False) + chip("Female", False), 8), 7), 16))
    bar = pbar(btn_red("Continue"), kb=True)
    screen = pscreen(c, bar, a_head(2, "Exit"), kb=keyboard(), gap=16)
    return phone_board(screen, "A-04 · STEP 3 OF 4 · KEYBOARD", "You, typing",
                       ["The pinned bar sits on the keyboard, so Continue is always one tap away. The form scrolls behind it.",
                        "Continue checks the whole step and scrolls to the first empty field with its message if anything is missing."], fixes=(3,))


def gym_filled(ig=True):
    city = field("City", CITY, right=ic("chev_d", 16, INK3), help_="From your location")
    gym = col(flabel("Home gym") + inp(f"{GYM} ({CITY})", right=ic("chev_d", 16, INK3)) + helper("Required to activate your profile and appear to other athletes."), 7)
    out = city + gym
    if ig:
        out += field("Gym Instagram", None, "@gymhandle", tag="Optional")
    return out


@board("P-SU-A-05-Gym", "Row A 5: Where you train, location used, Get Started pinned", "A")
def a5():
    loc = (f'<div style="border: 1px solid {HL}; border-radius: 4px; padding: 12px 14px; display: flex; flex-direction: row; gap: 10px; align-items: center">'
           f'{ic("nav", 16, INK)}{body("City filled from your location. You can change it.", 13, INK2, lh=18, extra="flex: 1")}</div>')
    c = title_block("Where do you train?", size=24) + loc + col(gym_filled(), 16)
    bar = pbar(btn_red("Get started"))
    screen = pscreen(c, bar, a_head(3, "Exit"), gap=16)
    return phone_board(screen, "A-05 · STEP 4 OF 4", "Gym (after Use my location)",
                       ["Same fields and order as today (the location card still comes first; drawn after it filled the city).",
                        "Get Started is the one red button once the card has done its job. Home then shows the push prompt as today (Row C primes it)."], fixes=(3, 6, 9))


# ================================================================ ROW B, CONSENT ON THE ACCOUNT SCREEN
B_STEPS = ["Account", "You", "Your game", "Where you train"]


def b_head(i, right=None):
    return p_header(f"Step {i + 1} of 4", 4, i, True, right, B_STEPS[i])


B_CONSENT_LABEL = ("I agree to the " + ulink("Terms of Service") + " and " + ulink("Privacy Policy") +
                   ", including the injury waiver and release in " + ulink("Section 5") + ".")


def b_consent(on=False, error=False):
    border = AMBER if error else HL
    shake = "transform: translateX(-4px); " if error else ""
    err = (row(f'<span style="width: 8px; height: 8px; border-radius: 4px; background: {AMBER}; flex-shrink: 0"></span>' +
               body("Tick the box to continue", 13, AMBER, 500, lh=18), 8)) if error else ""
    return (f'<div style="{shake}background: {PLATE}; border: {2 if error else 1}px solid {border}; border-radius: 4px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px">'
            f'<p style="margin: 0">{body(WAIVER + " Read ", 13, INK2, lh=18, raw=False)}{body(ulink("Section 5") + ".", 13, INK2, lh=18, raw=True)}</p>'
            f'{check_row(on, B_CONSENT_LABEL, error, 13, 18, 22)}{err}</div>')


def b_account(on=False, error=False, kb=False):
    if kb:
        c = (col(account_fields("pw", confirm=False, email=EMAIL, pw="trainhard8"), 14) + b_consent(False))
        return c
    c = (title_block("Create your account", size=24) + col(btn_apple() + btn_google(), 10) + divider_or() +
         col(account_fields(confirm=False), 14) + b_consent(on, error))
    return c


@board("P-SU-B-01-Account", "Row B 1: Account with consent above the pinned Continue (one box, visible waiver line)", "B")
def b1():
    screen = pscreen(b_account(), pbar(btn_red("Continue", disabled=True)), b_head(0, "Sign in"), gap=16)
    return phone_board(screen, "B-01 · STEP 1 OF 4", "Account carries the consent",
                       ["The Terms step disappears. The waiver line is always visible above one unticked box whose label names the waiver, right over the pinned Continue (consent layout 2).",
                        CONSENT_CTA_NOTE.format(cta="Continue", n="the box is", err="B-02"),
                        "The box must cover every sign-in button, not only Continue: Apple and Google look enabled, but tapping either before the tick shows the B-02 message and does not open the sheet, so no way in skips the agreement.",
                        "Confirm password goes (as on the invite path today); the eye shows the password."], fixes=(3, 5, 6, 10))


@board("P-SU-B-02-Account-Error", "Row B 2: Continue tapped without the tick: the box row shakes, turns attention, says Tick the box to continue", "B")
def b2():
    content = (title_block("Create your account", size=24) + col(btn_apple() + btn_google(), 10) + divider_or() +
               col(field("Email", EMAIL) + field("Password", "trainhard8", secure=True, right=ic("eye", 18, INK3)), 14) + b_consent(False, True))
    screen = pscreen(content, pbar(btn_red("Continue", disabled=True)), b_head(0, "Sign in"), gap=16)
    return phone_board(screen, "B-02 · STEP 1 OF 4 · ERROR", "Tapped Continue without the tick",
                       ["Motion: one Reactive shake of the consent block (3 swings, 6 px, 240 ms, one warning haptic); Reduce Motion shows the amber edge and message with no shake.",
                        "Attention amber, not red: nothing is wrong yet, it is waiting on you. VoiceOver reads the message and moves focus to the box.",
                        "The same never-silent rule fixes problem 4 on the invite path (D-02)."])


@board("P-SU-B-03-Account-Keyboard", "Row B 3: Account with the keyboard up (scrolled), Continue rides the keyboard", "B")
def b3():
    screen = pscreen(b_account(kb=True), pbar(btn_red("Continue", disabled=True), kb=True), b_head(0, "Sign in"), kb=keyboard(("trainhard8",), email=False), gap=14, pad="14px 16px 12px")
    return phone_board(screen, "B-03 · STEP 1 OF 4 · KEYBOARD", "Typing the password",
                       ["Scrolled: the title and SSO buttons are above, the consent block (still unticked) sits right under the fields, and Continue rides the keyboard, dimmed until the box is ticked.",
                        "Continue signs the user straight in and records the consent version and time on the first signed-in write (jits-rog5.2)."], fixes=(3, 8))


@board("P-SU-B-04-You", "Row B 4: You (first name, last name, date of birth only), 18+", "B")
def b4():
    dob = col(flabel("Date of birth") + inp(DOB_LONG, right=ic("chev_d", 16, INK3)) + helper(AGE_LINE), 7)
    c = (title_block("About you", "Your name as other athletes will see it.", 24) +
         col(field("First name", FIRST) + field("Last name", LAST) + dob, 16))
    screen = pscreen(c, pbar(btn_red("Continue")), b_head(1, "Exit"), gap=20)
    return phone_board(screen, "B-04 · STEP 2 OF 4", "You",
                       ["Three fields, so the whole step fits with room to spare. Apple and Google prefill the name.",
                        "Under 18 shows the age line in red under the field and Continue explains it; nothing else is asked first."], fixes=(1, 7, 8))


@board("P-SU-B-05-Your-Game", "Row B 5: Your game (gender, weight with lbs/kg, optional Instagram)", "B")
def b5():
    g = col(flabel("Gender") + row(chip("Male", True) + chip("Female", False), 8) + helper("Used for competition brackets."), 7)
    w = col(row(flabel("Weight") + '<span style="flex: 1"></span>' + segmented(["LBS", "KG"], "LBS"), 8) +
            inp(WEIGHT, right=mono("LBS", 11, INK3, 700)) + helper("Used for weight class matching."), 7)
    c = (title_block("Your game", "For brackets and weight classes.", 24) +
         col(g + w + field("Instagram", None, "@yourhandle", tag="Optional", help_="Shown on your profile and your highlight reels."), 18))
    screen = pscreen(c, pbar(btn_red("Continue")), b_head(2, "Exit"), gap=20)
    return phone_board(screen, "B-05 · STEP 3 OF 4", "Your game",
                       ["Gender and weight move off the identity step. Weight gets an lbs/kg toggle; the value is still stored in lbs (open question 4). kg display needs a brand-rule change (today: lbs only).",
                        "Instagram is optional and lives here, next to the reels it shows up on. A prefer-not-to-say option is open question 4."], fixes=(7,))


@board("P-SU-B-06-Where-You-Train", "Row B 6: Where you train, location card first, then Get Started", "B")
def b6():
    loc = (f'<div style="border: 1px solid {HL}; border-radius: 4px; padding: 12px 14px; display: flex; flex-direction: row; gap: 10px; align-items: center">'
           f'{ic("nav", 16, INK)}{body("City filled from your location. You can change it.", 13, INK2, lh=18, extra="flex: 1")}</div>')
    c = title_block("Where you train", "Pick your gym, or train as a free agent.", 24) + loc + col(gym_filled(), 16)
    screen = pscreen(c, pbar(btn_red("Get started")), b_head(3, "Exit"), gap=18)
    return phone_board(screen, "B-06 · STEP 4 OF 4", "Where you train",
                       ["Same as today's step after Use my location (Option E private gyms unchanged), drawn like A-05.",
                        "Gym Instagram shows, as today, for any member of an existing gym: editable while the gym's handle is blank, read-only with " + chr(34) + "Already set for your gym. Only a gym manager can change it." + chr(34) + " once it is set. Free agents do not see it.",
                        "Get Started goes to Home. The recommendation adds the push priming screen from Row C (C-09) here."], fixes=(3, 6))


# ================================================================ ROW C, ONE THING PER SCREEN (6 segments)
C_N = 6


def c_head(cur, back=True, right=None):
    b = (f'<a href="#" aria-label="Back" style="width: 44px; height: 44px; margin-left: -12px; display: flex; align-items: center; justify-content: center">{ic("chev_l", 22, INK)}</a>' if back else '<span style="height: 44px"></span>')
    r = (f'<a href="#" style="min-height: 44px; display: flex; align-items: center; font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {INK2}">{q(right)}</a>' if right else "")
    return (f'<div style="flex-shrink: 0; padding: 4px 16px 0; display: flex; flex-direction: column; gap: 6px">{seg_bar(C_N, cur, 4, 4)}'
            f'<div style="height: 44px; display: flex; flex-direction: row; align-items: center; justify-content: space-between">{b}{r}</div></div>')


def big_title(t, lead=None):
    ld = f'<p style="margin: 0">{body(lead, 16, INK2, lh=23)}</p>' if lead else ""
    return col(heading(t, 32, INK, lh=38, tag="h1") + ld, 10)


@board("P-SU-C-01-Welcome", "Row C 1: Welcome, What's your number?, Apple, Google or email", "C")
def c1():
    hero = (f'<div style="display: flex; flex-direction: column; gap: 18px">{bebas("ELO RATED", 34, INK2)}'
            f'{bebas("WHAT" + chr(39) + "S YOUR NUMBER?", 76, INK, 72)}'
            f'<p style="margin: 0">{body("Every match is ranked. Win, and your rating climbs. Your number shows where you stand against everyone you roll with.", 17, INK2, lh=25)}</p></div>')
    c = hero
    bar = pbar(btn_apple() + btn_google() + btn_ghost("Continue with email", 44, INK) +
               f'<div style="text-align: center">{body("Already have an account? ", 13, INK2, lh=18)}{body(ulink("Sign in"), 13, INK, lh=18, raw=True)}</div>', gap=10)
    screen = pscreen(c, bar, c_head(0, back=False), justify="center", pad="0 20px 20px")
    return phone_board(screen, "C-01 · SEGMENT 1 OF 6", "Welcome",
                       ["The value first, in big type, then the three ways in. Apple and Google sign in at once; email opens C-02.",
                        "No red button here: Apple's white button and Google's neutral one are the actions."], fixes=(3,))


@board("P-SU-C-02-Email", "Row C 2: Email and password with the keyboard up", "C")
def c2():
    c = big_title("Your email and a password") + col(field("Email", EMAIL, h=48) + field("Password", "trainhard8", focused=True, secure=True, h=48, right=ic("eye", 18, INK3), help_="At least 8 characters."), 16)
    screen = pscreen(c, pbar(btn_red("Continue"), kb=True), c_head(0), kb=keyboard(("trainhard8",)), gap=22, pad="16px 20px 16px")
    return phone_board(screen, "C-02 · SEGMENT 1 OF 6 · KEYBOARD", "Email",
                       ["Two fields, one job. Continue rides the keyboard and signs straight in (problem 2)."], fixes=(3, 8))


@board("P-SU-C-03-Agreement", "Row C 3: Agreement (consent layout 1, two boxes), big type", "C")
def c3():
    c = (big_title("Before you step on the mat") + waiver_card("The short version", size=15) +
         col(check_row(False, TERMS_PRIV, size=15, lh=21) + check_row(False, WAIVER_BOX, size=15, lh=21), 6) + body(SAVED_LINE, 12, INK3, lh=16))
    screen = pscreen(c, pbar(btn_red("Agree and continue", disabled=True)), c_head(1, right="Exit"), gap=20, pad="16px 20px 16px")
    return phone_board(screen, "C-03 · SEGMENT 2 OF 6", "Agreement",
                       ["Same consent as Row A, larger. Both boxes start unticked. SSO users meet it right after the Apple or Google sheet.",
                        CONSENT_CTA_NOTE.format(cta="Agree and continue", n="both boxes are", err="D-02")], fixes=(5,))


@board("P-SU-C-04-Name", "Row C 4: Name with the keyboard up", "C")
def c4():
    c = big_title("What's your name?", "This is how other athletes see you.") + col(field("First name", FIRST, h=48) + field("Last name", "Mor", focused=True, h=48), 16)
    screen = pscreen(c, pbar(btn_red("Continue"), kb=True), c_head(2), kb=keyboard(("Moreau", "More", "Morgan")), gap=22, pad="16px 20px 16px")
    return phone_board(screen, "C-04 · SEGMENT 3 OF 6 · KEYBOARD", "Name",
                       ["Prefilled from Apple or Google when they share it, then this screen is one tap."], fixes=(7, 8))


def wheel():
    cols = [["January", "February", "March", "April", "May"], ["12", "13", "14", "15", "16"], ["1994", "1995", "1996", "1997", "1998"]]
    widths = ["flex: 1.6", "flex: 0.8", "flex: 1"]

    def colm(items, w):
        cells = ""
        for i, it in enumerate(items):
            d = abs(i - 2)
            color = INK if d == 0 else (INK2 if d == 1 else INK3)
            op = 1 if d < 2 else 0.5
            cells += f'<span style="height: 40px; display: flex; align-items: center; justify-content: center; opacity: {op}; font-family: {INTER}; font-size: {22 if d == 0 else 19}px; color: {color}">{q(it)}</span>'
        return f'<div style="{w}; display: flex; flex-direction: column">{cells}</div>'
    band = f'<span aria-hidden="true" style="position: absolute; left: 0; right: 0; top: 80px; height: 40px; background: {BRIGHT}; border-top: 1px solid {HLS}; border-bottom: 1px solid {HLS}"></span>'
    return (f'<div role="group" aria-label="Date of birth" style="position: relative; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; padding: 0 8px">{band}'
            f'<div style="position: relative; display: flex; flex-direction: row">{"".join(colm(c, w) for c, w in zip(cols, widths))}</div></div>')


@board("P-SU-C-05-Birthday", "Row C 5: Birthday, inline wheel, 18+", "C")
def c5():
    c = (big_title("When's your birthday?", AGE_LINE) + wheel() +
         body("We use it to check you are 18 or older.", 13, INK3, lh=18))
    screen = pscreen(c, pbar(btn_red("Continue")), c_head(3), gap=22, pad="16px 20px 16px")
    return phone_board(screen, "C-05 · SEGMENT 4 OF 6", "Birthday",
                       ["The wheel sits on the screen (no sheet, no Done). The 18+ rule is the lead line, before any date is picked.",
                        "Under 18 shows the age line in red under the wheel and Continue explains it."], fixes=(1,))


@board("P-SU-C-06-Division", "Row C 6: Gender and weight (lbs/kg)", "C")
def c6():
    g = col(flabel("Gender") + row(chip("Male", True) + chip("Female", False), 8), 8)
    weight_big = (f'<div style="height: 76px; box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 2px; padding: 0 16px; display: flex; flex-direction: row; align-items: center; gap: 10px">'
                  f'<span style="flex: 1; font-family: {MONO}; font-weight: 700; font-size: 40px; line-height: 48px; font-variant-numeric: tabular-nums; color: {INK}">{WEIGHT}</span>{segmented(["LBS", "KG"], "LBS")}</div>')
    c = big_title("Your division", "For brackets and weight class matching.") + g + col(flabel("Weight") + weight_big, 8)
    screen = pscreen(c, pbar(btn_red("Continue")), c_head(4), gap=24, pad="16px 20px 16px")
    return phone_board(screen, "C-06 · SEGMENT 5 OF 6", "Gender and weight",
                       ["Two questions on one short screen. Weight is a big mono number with an lbs/kg toggle (stored in lbs). kg display needs a brand-rule change (today: lbs only).",
                        "Prefer not to say, or a skip, is open question 4."], fixes=(7,))


@board("P-SU-C-07-Location", "Row C 7: Where you train, location ask first", "C")
def c7():
    ill = (f'<div style="height: 180px; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; display: flex; align-items: center; justify-content: center">'
           f'<span style="width: 72px; height: 72px; border-radius: 4px; border: 1px solid {HLS}; background: {BRIGHT}; display: flex; align-items: center; justify-content: center">{ic("nav", 32, INK, 1.8)}</span></div>')
    c = big_title("Where do you train?", "We use your location once to fill in your city and show gyms near you. You can change it.") + ill
    bar = pbar(btn_red("Use my location") + btn_ghost("Type my city", 44, INK))
    screen = pscreen(c, bar, c_head(5), gap=24, pad="16px 20px 16px")
    return phone_board(screen, "C-07 · SEGMENT 6 OF 6", "Location ask",
                       ["The location card becomes the screen. One tap answers it, so it auto-advances to C-08 with the city filled.",
                        "Type my city opens the city search; a no from iOS lands on the same search with a neutral note."], fixes=(7,))


@board("P-SU-C-08-Gym", "Row C 8: Pick your gym from gyms near Toronto, ON", "C")
def c8():
    rows_ = (choice_row(GYM, CITY, True) + choice_row("Northside Grappling", CITY, False) + choice_row("Free agent (no gym)", "You can add a gym later", False))
    c = (big_title("Your gym") + row(ic("nav", 14, INK3) + mono("Gyms near Toronto, ON", 10, INK3, 700, 2.52) + '<span style="flex: 1"></span>' + body(ulink("Change city", INK2), 13, INK2, raw=True), 8) +
         col(rows_, 8) + inp(None, "Search or add your gym", right=ic("search", 16, INK3), h=48))
    screen = pscreen(c, pbar(btn_red("Get started")), c_head(5), gap=18, pad="16px 20px 16px")
    return phone_board(screen, "C-08 · SEGMENT 6 OF 6", "Gym",
                       ["Gyms near the city, the selected one drawn plate-bright with an ink check. Search finds the rest or adds a private gym (Option E).",
                        "Northside Grappling is a placeholder name for a second nearby gym."], fixes=(7, 3))


def priming(name_line, plate_html=None):
    items = [("swords", "When someone challenges you"), ("video", "When your match video and highlight are ready"), ("trophy", "When a result needs your confirmation")]
    lst = "".join(row(f'<span style="width: 36px; height: 36px; border-radius: 4px; border: 1px solid {HLS}; background: {PLATE}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic(i, 18, INK)}</span>' + body(t, 15, INK, lh=21), 14) for i, t in items)
    c = big_title(name_line, "Get told when someone challenges you.")
    if plate_html:
        c += plate_html
    c += col(lst, 14)
    return c


@board("P-SU-C-09-Youre-In", "Row C 9: You're in, push priming before the iOS prompt (Turn on / Not now)", "C")
def c9():
    c = priming("You" + chr(39) + "re in, Alex.")
    bar = pbar(btn_red("Turn on notifications") + btn_ghost("Not now", 44, INK2))
    screen = pscreen(c, bar, c_head(6, back=False), gap=24, pad="16px 20px 16px")
    return phone_board(screen, "C-09 · DONE", "Push priming",
                       ["Turn on shows the iOS prompt; Not now goes to Home. Proposed behaviour: the app asks again at the first challenge.",
                        "Uses expo-notifications, already in the binary, so this ships by OTA."], fixes=(11,))


# ================================================================ ROW D, INVITE PATH (same 4 steps as Row A)
D_STEPS = ["Account", "Agreement", "You", "Gym"]


def d_head(i, right=None):
    return p_header(f"Step {i + 1} of 4", 4, i, True, right, D_STEPS[i])


def invite_strip(t, sub=None):
    s = f'<span style="font-family: {INTER}; font-size: 12px; line-height: 16px; color: {INK2}">{q(sub)}</span>' if sub else ""
    return (f'<div style="background: {PANEL}; border: 1px solid {HLS}; border-radius: 3px; padding: 10px 14px; display: flex; flex-direction: row; gap: 12px; align-items: center">'
            f'<span style="width: 32px; height: 32px; border-radius: 4px; background: {BRIGHT}; border: 1px solid {HLS}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic("swords", 16, INK)}</span>'
            f'<span style="flex: 1; display: flex; flex-direction: column; gap: 2px">{heading(t, 14, INK, lh=18)}{s}</span></div>')


@board("P-SU-D-01-Signup", "Row D 1: Invite signup, banner names the challenge, Step 1 of 4", "D")
def d1():
    c = (invite_strip(f"{INVITER} challenged you", f"Create your account to accept. It's a ranked match at {GYM}.") +
         title_block("Create your account", size=24) + col(btn_apple() + btn_google(), 10) + divider_or() +
         col(account_fields(confirm=False), 14))
    screen = pscreen(c, pbar(btn_red("Continue")), d_head(0, "Sign in"), gap=16)
    return phone_board(screen, "D-01 · STEP 1 OF 4", "Invite signup",
                       ["The banner says who and what. Today the inviter's name is unknown before sign-in (it reads Your training partner); naming Sam needs a public lookup by code (jr_be).",
                        "Same counter as the normal path: Account, Agreement, You, Gym."], fixes=(6, 10))


@board("P-SU-D-02-Agreement-Error", "Row D 2: Same consent screen, Agree tapped with the waiver box empty", "D")
def d2():
    err = (f'<div role="alert" style="display: flex; flex-direction: row; gap: 8px; align-items: center">'
           f'<span style="width: 8px; height: 8px; border-radius: 4px; background: {AMBER}; flex-shrink: 0"></span>{body("Tick both boxes to continue", 13, AMBER, 500, lh=18)}</div>')
    c = (invite_strip(f"{INVITER}" + chr(39) + "s challenge is saved") +
         title_block("Before you step on the mat", "Read the short version. The full Terms and Privacy Policy are one tap away.", 24) +
         waiver_card() + col(check_row(True, TERMS_PRIV) + check_row(False, WAIVER_BOX, error=True), 4) + err)
    screen = pscreen(c, pbar(btn_red("Agree and continue", disabled=True)), d_head(1, "Exit"), gap=16)
    return phone_board(screen, "D-02 · STEP 2 OF 4 · ERROR", "Agreement, waiver box missed",
                       ["The button is never silently dead: it stays dimmed until both boxes are ticked, but a tap says what is missing, with the empty box edged in attention amber.",
                        "Proposed behaviour: the strip saying " + chr(34) + INVITER + chr(39) + "s challenge is saved" + chr(34) + " assumes the invite is kept through signup. Nothing persists the invite through signup today.",
                        "Same screen as A-02, so both paths agree to the same thing in the same order."], fixes=(4, 5, 10))


@board("P-SU-D-03-You-Keyboard", "Row D 3: A short You screen with the number pad up on weight", "D")
def d3():
    g = col(flabel("Gender") + row(chip("Male", True) + chip("Female", False), 8), 7)
    c = (title_block("About you", size=24) +
         col(row(col(field("First name", FIRST), 7, "flex: 1") + col(field("Last name", LAST), 7, "flex: 1"), 10, "flex-start") +
             col(flabel("Date of birth") + inp(DOB_LONG, right=ic("chev_d", 16, INK3)) + helper(AGE_LINE), 7) + g +
             field("Weight (lbs)", WEIGHT, focused=True), 14))
    screen = pscreen(c, pbar(btn_red("Continue"), kb=True), d_head(2, "Exit"), kb=keypad(), gap=14, pad="14px 16px 12px")
    return phone_board(screen, "D-03 · STEP 3 OF 4 · KEYPAD", "You (invite)",
                       ["Name, birthday, gender and weight only: Instagram waits for the profile. The age check is 18, as on the normal path.",
                        "The number pad is up on weight and Continue rides above it. Back and Exit sit in the header, so nothing is below the CTA."], fixes=(1, 7, 8, 9))


@board("P-SU-D-04-Gym", "Row D 4: Join Sam at Toronto BJJ Academy, preselected", "D")
def d4():
    c = (title_block("Where do you train?", "If you pick a gym, your city comes from it.", 24) +
         col(choice_row(f"Join {INVITER} at {GYM}", CITY, True) +
             choice_row("Another gym", "Search by name or city", False, right=ic("chev_r", 16, INK3)) +
             choice_row("Free agent (no gym)", None, False), 8))
    screen = pscreen(c, pbar(btn_red("Get started")), d_head(3, "Exit"), gap=20)
    return phone_board(screen, "D-04 · STEP 4 OF 4", "Gym (invite)",
                       ["The inviter's gym is preselected, so the default path is one tap. Another gym opens today's picker.",
                        "For gym members the city comes from the gym, so the invite path stores city like the normal path. A free agent still has no city (open question 3).",
                        "Back and Exit sit in the header, so nothing is below the CTA."], fixes=(7, 9, 10))


@board("P-SU-D-05-Challenge", "Row D 5: You're in, Sam's challenge next, push priming in context", "D")
def d5():
    pl = (f'<div style="background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px; padding: 14px; display: flex; flex-direction: column; gap: 6px">'
          f'{mono("Up next", 10, INK3, 700, 2.52)}{heading(f"{INVITER}" + chr(39) + "s challenge", 18, INK, lh=23)}{body(f"Ranked match at {GYM}", 13, INK2, lh=18)}</div>')
    c = priming("You" + chr(39) + "re in, Alex.", pl)
    bar = pbar(btn_red("Turn on notifications") + btn_ghost("Not now, open the challenge", 44, INK2))
    screen = pscreen(c, bar, p_header("Done", 4, 3, back=False), gap=22)
    return phone_board(screen, "D-05 · DONE", "Then the claim",
                       ["The same priming as C-09, with the challenge on top. Either button then runs today's claim (the match or the Arena).",
                        "Proposed behaviour: after Not now, the app asks again at the first challenge.",
                        "The header says Done with the bar full and no step counter or Back, as on C-09: the steps are finished."], fixes=(11,))


# ================================================================ ROW E, CONSENT VARIANTS
def e_frame(content, bar, step="Step 2 of 4", label="Agreement", right="Exit", cur=1):
    return pscreen(content, bar, p_header(step, 4, cur, True, right, label), gap=16)


def rating_caption(code, title, safety, tone, friction, notes):
    sc = corner_tag(f"Legal: {safety}", tone, 11, 24)
    fr = corner_tag(friction, "dim", 11, 24)
    nt = "".join(f'<p style="margin: 0">{body(n, 12, INK2, lh=17)}</p>' for n in notes)
    return (f'<div style="box-sizing: border-box; width: 390px; padding: 16px 16px 20px; background: {PANEL}; border-top: 1px solid {HLS}; display: flex; flex-direction: column; gap: 10px">'
            f'{mono(code, 11, INK, 700, 2.52)}{heading(title, 16, INK, lh=21)}{row(sc + fr, 6, extra="flex-wrap: wrap")}{nt}</div>')


def e_board(screen, code, title, safety, tone, friction, notes):
    return 390, f'<div style="display: flex; flex-direction: column">{screen}{rating_caption(code, title, safety, tone, friction, notes)}</div>'


@board("P-SU-E-01-Layout1-Two-Boxes", "Row E 1: Consent layout 1, two unchecked boxes (High)", "E")
def e1():
    c = (title_block("Before you step on the mat", "Read the short version. The full Terms and Privacy Policy are one tap away.", 24) +
         waiver_card() + col(check_row(False, TERMS_PRIV) + check_row(False, WAIVER_BOX), 4) + body(SAVED_LINE, 12, INK3, lh=16))
    return e_board(e_frame(c, pbar(btn_red("Agree and continue", disabled=True))), "E-01 · LAYOUT 1", "Two boxes: Terms + Privacy, and the waiver",
                   "High", "ink", "2 ticks · about 6 lines",
                   ["Strongest: the waiver has its own visible words and its own tick (the onerous-term notice Ontario courts look for).", "Used in Rows A, C and D."])


@board("P-SU-E-02-Layout2-One-Box-Waiver", "Row E 2: Consent layout 2, one box under an always-visible waiver line (Good)", "E")
def e2():
    c = (title_block("Before you step on the mat", None, 24) + waiver_card("Injury waiver") +
         check_row(False, B_CONSENT_LABEL) + body(SAVED_LINE, 12, INK3, lh=16))
    return e_board(e_frame(c, pbar(btn_red("Agree and continue", disabled=True))), "E-02 · LAYOUT 2", "One box, waiver line always visible",
                   "Good", "ink", "1 tick · about 5 lines",
                   ["The waiver is still shown in plain words before the tick, and the label names it. Row B puts this block on the account screen."])


@board("P-SU-E-03-Layout3-Account-Line", "Row E 3: Consent layout 3, moment 1: a by-continuing line on the account screen (Depends)", "E")
def e3():
    line = f'<p style="margin: 0">{body("By continuing you agree to the " + ulink("Terms of Service") + " and " + ulink("Privacy Policy") + ".", 13, INK2, lh=18, raw=True)}</p>'
    c = (title_block("Create your account", size=24) + col(line + col(btn_apple() + btn_google(), 10), 12) + divider_or() + col(account_fields(confirm=False), 14))
    bar = pbar(btn_red("Continue"))
    return e_board(e_frame(c, bar, "Step 1 of 4", "Account", "Sign in", 0), "E-03 · LAYOUT 3, MOMENT 1", "Signup: a line, no box",
                   "Depends", "amber", "0 ticks at signup",
                   ["The line must cover every sign-in button, so it sits directly above the whole group: a tap on Apple, Google or the email Continue all pass it. Under Continue alone, an Apple or Google tap would skip it.",
                    "Only safe if nothing athlete-to-athlete can happen before moment 2 (open question 2): going live, challenges, invites and timekeeping all count.", "Moment 2 is E-04."])


@board("P-SU-E-04-Layout3-Match-Sheet", "Row E 4: Consent layout 3, moment 2: the waiver sheet before the first match", "E")
def e4():
    sheet = (f'<div style="background: {PANEL}; border-top: 1px solid {HLS}; border-radius: 8px 8px 0 0; padding: 10px 16px 42px; display: flex; flex-direction: column; gap: 14px">'
             f'<span style="align-self: center; width: 36px; height: 4px; border-radius: 2px; background: {HLS}"></span>'
             f'{heading("Before your first match", 22, INK, lh=27)}{waiver_card("Injury waiver")}{check_row(False, WAIVER_BOX)}'
             f'{btn_red("Accept and go live", disabled=True)}{btn_ghost("Not now", 44, INK2)}</div>')
    under = (f'<div style="flex: 1; opacity: 0.35; padding: 8px 16px; display: flex; flex-direction: column; gap: 12px">'
             f'{row(bebas("ELO RATED", 22) + mono("1,500", 14, INK, 700, 0), 10)}{heading("Arena", 24, INK)}'
             f'<div style="height: 140px; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px"></div></div>')
    screen = (f'<div style="width: 390px; height: 844px; position: relative; overflow: hidden; background: {VOID}; display: flex; flex-direction: column">'
              f'{status_bar()}{under}<div style="position: absolute; inset: 0; background: rgba(0,0,0,0.55)"></div>'
              f'<div style="position: absolute; left: 0; right: 0; bottom: 0">{sheet}</div>{home_indicator()}</div>')
    return e_board(screen, "E-04 · LAYOUT 3, MOMENT 2", "Arena: the waiver before going live",
                   "Depends", "amber", "1 tick at the first match",
                   ["Lightest signup, but the sheet must gate every athlete-to-athlete entry (Go live, accept a challenge, an invite claim, timekeeping), not just one.",
                    "The rating and Arena behind the sheet are a dimmed sketch, not real data."])


@board("P-SU-E-05-Layout4-Links-Only", "Row E 5: Consent layout 4, one box with links only (Weak for the waiver)", "E")
def e5():
    c = (title_block("Before you step on the mat", None, 24) +
         check_row(False, "I agree to the " + ulink("Terms of Service") + " and " + ulink("Privacy Policy") + "."))
    return e_board(e_frame(c, pbar(btn_red("Agree and continue", disabled=True))), "E-05 · LAYOUT 4", "One box, links only",
                   "Weak", "amber", "1 tick · 1 line",
                   ["The owner's first idea. Fine for the Terms as a contract, weak for the negligence waiver, which sits only behind a link.",
                    "Lightest screen; the empty space shows how little it says."])


@board("P-SU-E-06-Layout5-No-Box", "Row E 6: Consent layout 5, no box at all (Not recommended)", "E")
def e6():
    c = (title_block("Create your account", size=24) + col(btn_apple() + btn_google(), 10) + divider_or() + col(account_fields(confirm=False), 14))
    bar = pbar(btn_red("Continue") + f'<p style="margin: 0; text-align: center">{body("By using ELO RATED you accept our " + ulink("Terms") + ".", 11, INK3, lh=15, raw=True)}</p>')
    return e_board(e_frame(c, bar, "Step 1 of 4", "Account", "Sign in", 0), "E-06 · LAYOUT 5", "No box, a small line",
                   "Not recommended", "red", "0 ticks",
                   ["Browsewrap-like: no act of agreement and no waiver notice. Drawn only to show what not to ship."])


# ================================================================ ROW F, PROFILE PHOTO IN SIGNUP (BRIEF.md addendum, on Row B's steps)
# Code facts (origin/development): lib/profile/use-profile-photo-upload.ts (PROFILE_PHOTO_COPY, library pick only,
# square crop, athlete-photos/{athleteId}/profile.{jpg, png or webp} by file type), components/profile/profile-photo-editor.tsx
# (ghost Add photo / Change photo / Remove, Uploading... / Removing...), components/profile/profile-avatar.tsx (h-20 square
# plate = 70 pt at rem 14, 4 px radius, mono initials, 2 px camera mark at -bottom-1 -right-1 whenever onPress is set,
# ActivityIndicator in ON_MEDIA.text over the ON_MEDIA.scrim while busy). Photos can be added today from the Profile tab
# avatar (app/(app)/(tabs)/profile/index.tsx, commit 4a9f103e) or in Edit Profile; signup never asks.
# jr_be: the current definition is supabase/migrations/20261212100000_sso_profile_photo.sql (bead jr_be-y19i, on
# origin/main). handle_new_user copies _sso_photo_url(raw_user_meta_data), i.e. avatar_url, else picture (https only),
# into athletes.profile_photo_url at signup, and the AFTER INSERT ON auth.identities trigger on_auth_identity_sso_photo
# fills an empty photo when Google is linked later (it never overwrites). Earlier: 20260217600000, 20261013100200.
# Whether 20261212100000 is applied on prod was not verified.
I["camera"] = '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"></path><circle cx="12" cy="13" r="3"></circle>'
PH = PROFILE_PHOTO_COPY = {
    "updated": "Photo updated", "too_large": "That photo is over 5 MB. Choose a smaller one.",
    "perm_title": "Allow photo access", "perm_body": "Turn on photo access for ELO RATED in Settings to choose a profile photo.",
    "sheet": "Profile photo", "choose": "Choose from library", "remove_sheet": "Remove photo",
    "add": "Add photo", "change": "Change photo", "remove": "Remove", "uploading": "Uploading...",
}
F_HELPER = "Optional. Athletes see it in the Arena and on rankings."  # proposed copy
F_GOOGLE = "From your Google account"  # proposed copy
IOS_BLUE, IOS_RED, IOS_ALERT = "#0A84FF", "#FF453A", "#2B2C31"
F_SHAPE_NOTE = "Square plate with a 4 px radius, the same as today's ProfileAvatar and DESIGN.md. Proposed: a 96 px plate (70 pt today)."
F_PORTRAIT_NOTE = "The portrait is a neutral placeholder drawn with shapes, standing in for the athlete's photo."


def portrait(size, tone=0):
    """A neutral stand-in portrait (shapes only, no image): head and shoulders on a flat ground."""
    ground, head, shoulders = [("#3A4150", "#8D929D", "#6B7280"), ("#33403F", "#9CA3AF", "#5F6E6C")][tone]
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 96 96" aria-hidden="true" style="display: block">'
            f'<rect width="96" height="96" fill="{ground}"></rect><circle cx="48" cy="39" r="17" fill="{head}"></circle>'
            f'<path d="M12 96c2-19 17-31 36-31s34 12 36 31z" fill="{shoulders}"></path></svg>')


ON_MEDIA_TEXT, ON_MEDIA_SCRIM = "#E8EDF2", "rgba(0,0,0,0.55)"  # lib/tokens.ts onMediaTokens.text / .scrim (ON_MEDIA in lib/theme/palette.ts)


def busy_spinner():
    """ActivityIndicator (iOS, small: 20 pt), coloured ON_MEDIA.text, as ProfileAvatar draws it while busy: 8 spokes, one frame."""
    spokes = "".join(f'<line x1="10" y1="2.5" x2="10" y2="6.5" stroke="{ON_MEDIA_TEXT}" stroke-width="2" stroke-linecap="round" '
                     f'opacity="{round(1 - i * 0.11, 2)}" transform="rotate({-45 * i} 10 10)"></line>' for i in range(8))
    return f'<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" style="display: block">{spokes}</svg>'


def avatar(size=96, photo=None, badge=False, busy=False):
    """Square avatar plate (4 px radius, as ProfileAvatar): the stand-in portrait, or mono initials. Busy: today's full-plate
    ON_MEDIA scrim with a centred ActivityIndicator. The camera mark overhangs the corner by 4 px (absolute -bottom-1 -right-1)
    and stays while busy (ProfileAvatar draws it whenever onPress is set); the outer wrapper never clips it."""
    if photo is not None:
        face = portrait(size, photo)
    else:
        face = (f'<span style="font-family: {MONO}; font-weight: 700; font-size: {round(size * 0.3)}px; line-height: {round(size * 0.36)}px; '
                f'letter-spacing: 1.68px; font-variant-numeric: tabular-nums; color: {INK}">AM</span>')
    scrim = (f'<span aria-hidden="true" style="position: absolute; inset: 0; background: {ON_MEDIA_SCRIM}; display: flex; align-items: center; justify-content: center">'
             f'{busy_spinner()}</span>') if busy else ""
    mark = (f'<span aria-hidden="true" style="position: absolute; right: -4px; bottom: -4px; width: 24px; height: 24px; box-sizing: border-box; '
            f'border-radius: 2px; background: {BRIGHT}; border: 1px solid {HLS}; display: flex; align-items: center; justify-content: center">{ic("camera", 13, INK)}</span>') if badge else ""
    return (f'<div style="position: relative; width: {size}px; height: {size}px; flex-shrink: 0; overflow: visible">'
            f'<div style="width: {size}px; height: {size}px; box-sizing: border-box; border-radius: 4px; overflow: hidden; position: relative; background: {PLATE}; '
            f'border: 1px solid {HLS}; display: flex; align-items: center; justify-content: center">{face}{scrim}</div>{mark}</div>')


def photo_block(photo=None, size=96, badge=True, source=None, actions=(), dim_actions=False, note=None, err=None):
    src = body(source, 12, INK3, lh=16) if source else ""
    acts = ""
    if actions:
        op = "opacity: 0.5; " if dim_actions else ""
        acts = f'<div style="{op}display: flex; flex-direction: row; gap: 20px; justify-content: center">{"".join(btn_ghost(a, 40, INK, 13) for a in actions)}</div>'
    nt = f'<p style="margin: 0; text-align: center">{body(note, 12, INK3, lh=16)}</p>' if note else ""
    er = (f'<div role="alert" style="display: flex; flex-direction: row; gap: 8px; align-items: center; justify-content: center">'
          f'<span style="width: 8px; height: 8px; border-radius: 4px; background: {NEG}; flex-shrink: 0"></span>{body(err, 13, NEG, 500, lh=18)}</div>') if err else ""
    return (f'<div style="display: flex; flex-direction: column; align-items: center; gap: 6px">{avatar(size, photo, badge)}'
            f'{src}{acts}{nt}{er}</div>')


def photo_block_busy(photo, size=96):
    return (f'<div style="display: flex; flex-direction: column; align-items: center; gap: 6px">{avatar(size, photo, True, busy=True)}'
            f'<div style="opacity: 0.5; display: flex; flex-direction: row; justify-content: center">{btn_ghost(PH["uploading"], 40, INK, 13)}</div></div>')


def f_dob(filled=True):
    return col(flabel("Date of birth") + inp(DOB_LONG if filled else None, "Select your date of birth", right=ic("chev_d", 16, INK3)) + helper(AGE_LINE), 7)


def f_you(block, dob_filled=True):
    return title_block("About you", size=24) + block + col(field("First name", FIRST) + field("Last name", LAST) + f_dob(dob_filled), 14)


def f_screen(block, dob_filled=True):
    return pscreen(f_you(block, dob_filled), pbar(btn_red("Continue")), b_head(1, "Exit"), gap=16)


def with_overlay(screen, overlay):
    assert screen.endswith("</div>")
    return screen[:-len("</div>")] + overlay + "</div>"


def ios_alert(title, msg=None, buttons=(), horizontal=False):
    """The iOS system alert (dark), which React Native's Alert.alert draws. System colours, not brand tokens."""
    m = f'<p style="margin: 0; font-family: {INTER}; font-size: 13px; line-height: 18px; color: #FFFFFF; text-align: center">{q(msg)}</p>' if msg else ""
    sep = "rgba(255,255,255,0.16)"

    def btn(label, style="default", tag=None):
        color = IOS_RED if style == "destructive" else IOS_BLUE
        w = 600 if style == "cancel" else 400
        tg = corner_tag(tag, "amber", 10, 18) if tag else ""
        return (f'<a href="#" style="flex: 1; min-height: 44px; display: flex; flex-direction: row; gap: 8px; align-items: center; justify-content: center; '
                f'font-family: {INTER}; font-weight: {w}; font-size: 17px; line-height: 22px; color: {color}">{q(label)}{tg}</a>')
    if horizontal:
        cells = f'<span style="width: 1px; background: {sep}"></span>'.join(btn(*b) for b in buttons)
        bts = f'<div style="display: flex; flex-direction: row; border-top: 1px solid {sep}">{cells}</div>'
    else:
        bts = "".join(f'<div style="display: flex; border-top: 1px solid {sep}">{btn(*b)}</div>' for b in buttons)
    return (f'<div role="alertdialog" style="width: 270px; border-radius: 14px; overflow: hidden; background: {IOS_ALERT}">'
            f'<div style="padding: 19px 16px 18px; display: flex; flex-direction: column; gap: 4px; align-items: center">'
            f'<span style="font-family: {INTER}; font-weight: 600; font-size: 17px; line-height: 22px; color: #FFFFFF; text-align: center">{q(title)}</span>{m}</div>{bts}</div>')


def alert_overlay(alert_html):
    return (f'<div style="position: absolute; inset: 0; z-index: 8; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center">'
            f'{alert_html}</div>')


def toast_success(t):
    """components/ui/toast.tsx: bg-surface-3, hairline-strong border, 3 px ink left edge, 4 px radius, below the status bar + 56 pt bar."""
    return (f'<div role="status" style="position: absolute; left: 14px; right: 14px; top: {SB_H + 56 + 4}px; z-index: 8; box-sizing: border-box; background: {PLATE}; '
            f'border: 1px solid {HLS}; border-left: 3px solid {INK}; border-radius: 4px; padding: 12px 14px">{heading(t, 14, INK, lh=20)}</div>')


def state_label(t):
    return f'<div style="height: 36px; box-sizing: border-box; padding: 0 14px; display: flex; align-items: center; background: {PANEL}">{mono(t, 10, INK2, 700, 2.52)}</div>'


PAIR_GAP = 24


def pair_board(states, code, title, notes=(), fixes=()):
    """Two states of one screen side by side, each under a state label, one caption across both."""
    w = 390 * len(states) + PAIR_GAP * (len(states) - 1)
    cols_ = "".join(f'<div style="width: 390px; display: flex; flex-direction: column; flex-shrink: 0">{state_label(lbl)}{scr}</div>' for lbl, scr in states)
    phones = f'<div style="display: flex; flex-direction: row; gap: {PAIR_GAP}px; background: {PANEL}">{cols_}</div>'
    nt = "".join(f'<p style="margin: 0">{body(nbc(n), 12, INK2, lh=17, raw=True)}</p>' for n in notes)
    cap = (f'<div style="box-sizing: border-box; width: {w}px; padding: 16px 16px 20px; background: {PANEL}; border-top: 1px solid {HLS}; display: flex; flex-direction: column; gap: 10px">'
           f'{row(mono(nbc(code), 11, INK, 700, 2.52, raw=True), 8)}{heading(title, 16, INK, lh=21)}{nt}{fix_tags(fixes)}</div>')
    return w, f'<div style="display: flex; flex-direction: column">{phones}{cap}</div>'


@board("P-SU-F-01-Google-You", "Row F 1: Google signup, You step (Step 2 of 4): the Google photo preset, Change photo and Remove", "F")
def f1():
    blk = photo_block(0, source=F_GOOGLE, actions=(PH["change"], PH["remove"]))
    screen = f_screen(blk, dob_filled=False)
    return phone_board(screen, "F-01 · STEP 2 OF 4 · GOOGLE", "You, with the Google photo",
                       ["Existing behaviour: at a Google signup the server already saves the Google picture's URL as the profile photo (jr_be handle_new_user reads avatar_url, else picture). Proposed: show it here, so the athlete sees what others will see and can change it first.",
                        "Remove is final: the server does not restore the Google photo.",
                        "Names prefill from Google as today. Google gives no birthday, so it is the one field left. Continue never waits on the photo.",
                        "Existing copy: Change photo, Remove (Edit Profile). Proposed copy: " + chr(34) + F_GOOGLE + chr(34) + ".",
                        F_SHAPE_NOTE, F_PORTRAIT_NOTE], nowrap_codes=True)


@board("P-SU-F-02-Add-Photo", "Row F 2: Apple or email signup, same step: initials with the camera mark, Add photo, optional", "F")
def f2():
    blk = photo_block(None, actions=(PH["add"],), note=F_HELPER)
    screen = f_screen(blk)
    return phone_board(screen, "F-02 · STEP 2 OF 4 · APPLE OR EMAIL", "You, no photo yet",
                       ["Apple returns no photo and email has none, so the avatar shows initials with the camera mark, as Edit Profile does today. Add photo, or a tap on the avatar, opens the photo library straight away.",
                        "Continue stays enabled: the photo is optional and can be added later from Profile.",
                        "Existing copy: Add photo. Proposed copy: the helper line " + chr(34) + F_HELPER + chr(34) + " Proposed: the initials follow the typed name (today's avatar reads the saved display name)."], nowrap_codes=True)


@board("P-SU-F-03-Photo-Sheet", "Row F 3: The photo sheet: Profile photo, Choose from library, Take a photo (proposed), Remove photo", "F")
def f3():
    al = ios_alert(PH["sheet"], None, [(PH["choose"],), ("Take a photo", "default", "Proposed"), (PH["remove_sheet"], "destructive"), ("Cancel", "cancel")])
    screen = with_overlay(f_screen(photo_block(0, source=F_GOOGLE, actions=(PH["change"], PH["remove"])), dob_filled=False), alert_overlay(al))
    return phone_board(screen, "F-03 · STEP 2 OF 4 · PHOTO SHEET", "The photo sheet",
                       ["Existing: the sheet is the iOS alert titled Profile photo, with Choose from library, Remove photo (only when a photo is set) and Cancel (today this sheet opens from the Profile tab avatar; Edit Profile goes straight to the library). With no photo, a tap goes straight to the library. Drawn over F-01, so Remove photo shows.",
                        "Proposed: Take a photo. Today the picker is library only. The camera permission is already in the build, but its line says it is for recording matches, so a new athlete would see that wording here; a photo-specific line needs a build.",
                        "System colours: iOS draws this alert, with its blue and destructive red."], nowrap_codes=True)


@board("P-SU-F-04-Uploading-Done", "Row F 4: Uploading (spinner over the photo, Uploading...), then the toast Photo updated", "F")
def f4():
    s1 = f_screen(photo_block_busy(1))
    s2 = with_overlay(f_screen(photo_block(1, actions=(PH["change"], PH["remove"]))), toast_success(PH["updated"]))
    return pair_board([("1 · Uploading", s1), ("2 · Done", s2)], "F-04 · STEP 2 OF 4 · UPLOAD", "Uploading, then done",
                      ["Existing: while the photo uploads, the avatar shows a spinner over a scrim, the camera mark stays and the button reads Uploading...; on success the toast says Photo updated. There is no byte progress, so the spinner turns rather than counting.",
                       "The upload goes to athlete-photos/{athleteId}/profile.{jpg, png or webp} (extension from the file type). The server creates the pending athlete row when the account is made (handle_new_user), so the id exists at this step.",
                       "Proposed behaviour: Continue does not wait for the upload; a failure shows " + chr(34) + "Couldn't update your photo. Try again." + chr(34) + " on whichever screen is open.",
                       "Drawn after an Apple or email athlete picked a photo (F-02). " + F_PORTRAIT_NOTE])


@board("P-SU-F-05-Errors", "Row F 5: Errors: the 5 MB message under the avatar, and the Allow photo access system alert", "F")
def f5():
    s1 = f_screen(photo_block(None, actions=(PH["add"],), err=PH["too_large"]))
    al = ios_alert(PH["perm_title"], PH["perm_body"], [("Not now", "cancel"), ("Open Settings",)], horizontal=True)
    s2 = with_overlay(f_screen(photo_block(None, actions=(PH["add"],), note=F_HELPER)), alert_overlay(al))
    return pair_board([("1 · Over 5 MB", s1), ("2 · Photo access off", s2)], "F-05 · STEP 2 OF 4 · ERRORS", "Errors",
                      ["Existing copy in both. Today the 5 MB message is an error toast; proposed: show it under the avatar, next to the photo it is about, until the next pick.",
                       "The library picker needs no photo permission on iOS, so the alert shows only on older Android or a restricted iPhone. Open Settings opens the app's settings; Not now closes it.",
                       "Red here is error text only (text-negative); the alert is iOS's own."])


def f_c_head(cur, back=True, right=None, n=7):
    b = (f'<a href="#" aria-label="Back" style="width: 44px; height: 44px; margin-left: -12px; display: flex; align-items: center; justify-content: center">{ic("chev_l", 22, INK)}</a>' if back else '<span style="height: 44px"></span>')
    r = (f'<a href="#" style="min-height: 44px; display: flex; align-items: center; font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {INK2}">{q(right)}</a>' if right else "")
    return (f'<div style="flex-shrink: 0; padding: 4px 16px 0; display: flex; flex-direction: column; gap: 6px">{seg_bar(n, cur, 4, 4)}'
            f'<div style="height: 44px; display: flex; flex-direction: row; align-items: center; justify-content: space-between">{b}{r}</div></div>')


@board("P-SU-F-06-RowC-Add-Your-Photo", "Row F 6: Row C variant, one screen: Add your photo (Choose photo, Skip for now); Google preset (Looks good, Change photo)", "F")
def f6():
    c1 = big_title("Add your photo", F_HELPER) + f'<div style="display: flex; justify-content: center; padding-top: 12px">{avatar(168, None, True)}</div>'
    s1 = pscreen(c1, pbar(btn_red("Choose photo") + btn_ghost("Skip for now", 44, INK2)), f_c_head(3), gap=22, pad="16px 20px 16px")
    c2 = (big_title("Your photo", "From your Google account. Athletes see it in the Arena and on rankings.") +
          f'<div style="display: flex; justify-content: center; padding-top: 12px">{avatar(168, 0, False)}</div>')
    s2 = pscreen(c2, pbar(btn_red("Looks good") + btn_ghost(PH["change"], 44, INK2)), f_c_head(3), gap=22, pad="16px 20px 16px")
    return pair_board([("1 · Apple or email", s1), ("2 · Google preset", s2)], "F-06 · ROW C VARIANT · SEGMENT 4 OF 7", "Add your photo, one screen",
                      ["Row C's bar gains a seventh segment: the photo comes right after Name. Choose photo opens today's library picker; Skip for now goes on with initials.",
                       "For Google, the saved Google photo is shown, Looks good keeps it and Change photo opens the picker.",
                       "Proposed copy: Add your photo, Your photo, Choose photo, Skip for now, Looks good and both lead lines. Existing copy: Change photo.",
                       F_SHAPE_NOTE])


@board("P-SU-F-07-Invite-You", "Row F 7: Invite path, Row D's You step with the photo on top (Google preset)", "F")
def f7():
    blk = photo_block(0, size=88, source=F_GOOGLE, actions=(PH["change"], PH["remove"]))
    g = col(flabel("Gender") + row(chip("Male", False) + chip("Female", False), 8), 7)
    c = (title_block("About you", size=24) + blk +
         col(row(col(field("First name", FIRST), 7, "flex: 1") + col(field("Last name", LAST), 7, "flex: 1"), 10, "flex-start") +
             f_dob(False) + g + field("Weight (lbs)", None, "e.g. 155"), 14))
    screen = pscreen(c, pbar(btn_red("Continue")), d_head(2, "Exit"), gap=14, pad="14px 16px 12px")
    return phone_board(screen, "F-07 · STEP 3 OF 4 · INVITE", "You (invite), with the photo",
                       ["D-03's fields at rest, with the photo on top. The invitee signs up through the same Apple, Google and email buttons, so the Google preset and the Add photo path work as on F-01 and F-02.",
                        "Today's one-page invite setup has no photo either.",
                        "Proposed copy: " + chr(34) + F_GOOGLE + chr(34) + ". " + F_PORTRAIT_NOTE], nowrap_codes=True)


# ================================================================ HEADER CARDS
HC_W = 640
ALWAYS_LINE = ("Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; "
               "no button is ever silently dead.")


def header_card(row_code, name, idea, fixes, legal, legal_tone, effort, effort_note, ships, ships_note, screens, extra=None, badge=None, no_fix=None, nowrap_codes=False):
    fx = "".join(row(corner_tag(str(n), "ink", 12, 26) + body(PROBLEMS[n], 17, INK, lh=23), 10) for n in fixes) if fixes else body(no_fix or "None: this row is the reference.", 17, INK2, lh=23)
    bd = corner_tag(badge, "ink", 12, 28) if badge else ""

    def fact(label, big, note, tone=INK):
        return (f'<div style="flex: 1; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; padding: 16px; display: flex; flex-direction: column; gap: 6px">'
                f'{mono(label, 11, INK3, 700, 2.52)}{heading(big, 30, tone, lh=36)}{body(note, 14, INK2, lh=19)}</div>')
    lt = {"ink": INK, "amber": AMBER, "red": NEG}[legal_tone]
    extras = [extra] if isinstance(extra, str) else list(extra or [])
    ex = "".join(f'<p style="margin: 0">{body(nbc(e) if nowrap_codes else e, 15, INK2, lh=21, raw=nowrap_codes)}</p>' for e in extras)
    sc = col("".join(row(mono(c, 11, INK3, 700, 1.68, extra="min-width: 52px") + body(t, 15, INK, lh=20), 10) for c, t in screens), 6)
    inner = (f'<div style="box-sizing: border-box; width: {HC_W}px; padding: 48px; display: flex; flex-direction: column; gap: 26px">'
             f'{row(corner_tag("Proposed · Signup · Dec 13", "amber", 11, 26) + bd, 10, extra="flex-wrap: wrap")}'
             f'<div style="display: flex; flex-direction: column; gap: 6px">{mono(row_code, 14, INK3, 700, 2.52)}{heading(name, 52, INK, lh=58, tag="h1")}</div>'
             f'<p style="margin: 0">{body(idea, 22, INK, lh=31)}</p>{ex}'
             f'<div style="display: flex; flex-direction: column; gap: 10px">{mono("Problems fixed", 11, INK3, 700, 2.52)}{fx}</div>'
             f'<div style="border: 1px solid {AMBER_RULE}; border-radius: 4px; padding: 14px 16px; display: flex; flex-direction: column; gap: 6px">{mono("Also fix 1, 2 and 4 regardless", 11, AMBER, 700, 2.52)}'
             f'{body(ALWAYS_LINE, 15, INK, lh=21)}</div>'
             f'{row(fact("Legal safety", legal[0], legal[1], lt) + fact("Effort", effort, effort_note), 12, "stretch")}'
             f'{row(fact("Ships", ships, ships_note), 12, "stretch")}'
             f'<div style="display: flex; flex-direction: column; gap: 10px">{mono("Screens, left to right", 11, INK3, 700, 2.52)}{sc}</div></div>')
    return HC_W, inner


@board("P-SU-R0-00-Today", "Row 0. Today (reference): the shipped signup drawn from origin/development, fold at 844, problem pins", "R0", "card")
def r0_card():
    return header_card("Row 0", "Today (reference)", "The shipped normal path and the invite page, drawn from code at 390 x 844, full height, with the fold marked and the problems pinned.",
                       [], ("Good", "One box whose label names the waiver; the key points show in a scroll box."), "ink",
                       "n/a", "Reference only.", "n/a", "Problems 2 and 11 happen off these screens: see the captions of R0-02 and R0-05.",
                       [("R0-01", "Signup, Step 1 of 2 / Account"), ("R0-02", "Account created, back to Sign in"), ("R0-03", "Terms of Service, Step 1 of 3"),
                        ("R0-04", "Who Are You, Step 2 of 3"), ("R0-05", "Where You Train, Step 3 of 3"), ("R0-06", "Invite: Your Profile, one page")],
                       extra="Red pins are numbered to the problem list on the map. The amber dashed line is the bottom of a 390 x 844 screen; everything below it needs a scroll.")


@board("P-SU-A-00-Option", "Row A. Tidy (lowest change): same steps and order, pinned CTAs, a real consent screen, one counter", "A", "card")
def a_card():
    return header_card("Row A", "Tidy", "Keep today's steps and order. Pin every CTA, swap the Terms scroll box for a short consent screen, and count 4 steps the same way on both paths.",
                       [1, 3, 5, 6, 8, 9, 10], ("High", "Consent layout 1: two boxes and a visible plain-language waiver."), "ink",
                       "S", "One new consent screen, a pinned bar wrapper, one counter, no autofocus.", "OTA", "JS only. Recording both consents with version and time is jr_be work (jits-rog5.2).",
                       [("A-01", "Account (Step 1 of 4)"), ("A-02", "Agreement (Step 2 of 4)"), ("A-03", "You (Step 3 of 4)"), ("A-04", "You, keyboard up"), ("A-05", "Gym (Step 4 of 4)")],
                       extra="Does not fix 7 (asks the same things) or 11 (push).")


@board("P-SU-B-00-Option", "Row B. Consent on the account screen (fewest screens): Account carries consent, then You, Your game, Where you train", "B", "card")
def b_card():
    return header_card("Row B", "Consent on the account screen", "The Terms step disappears: the waiver line and one box sit right above the pinned Continue on the account screen. Then three short steps.",
                       [1, 3, 5, 6, 7, 8, 9, 10], ("Good", "Layout 2 (one box, visible waiver line). Two boxes here makes it High."), "ink",
                       "M", "Consent is ticked before the account exists, so it is written on the first signed-in moment; the identity step splits in two.",
                       "OTA", "JS only, plus the jr_be consent record (jits-rog5.2).",
                       [("B-01", "Account with consent (Step 1 of 4)"), ("B-02", "Continue without the tick: error"), ("B-03", "Account, keyboard up"),
                        ("B-04", "You (Step 2 of 4)"), ("B-05", "Your game (Step 3 of 4)"), ("B-06", "Where you train (Step 4 of 4)")],
                       badge="Recommended base", extra="Recommended structure, with Row C's push priming (C-09) after Get Started.")


@board("P-SU-C-00-Option", "Row C. One thing per screen (most polished): big type, segmented bar, push priming", "C", "card")
def c_card():
    return header_card("Row C", "One thing per screen", "Very short screens with one question each, big type, a pinned CTA and a thin segmented bar. Ends with a You're in screen that primes push before the iOS prompt.",
                       [1, 3, 5, 6, 7, 8, 9, 11], ("High", "Consent layout 1 (two boxes) on its own screen."), "ink",
                       "L", "Nine screens, new navigation between them, saved drafts per screen.", "OTA", "expo-notifications is already in the build, so priming ships by OTA too.",
                       [("C-01", "Welcome: What's your number?"), ("C-02", "Email, keyboard up"), ("C-03", "Agreement"), ("C-04", "Name, keyboard up"),
                        ("C-05", "Birthday, 18+"), ("C-06", "Gender and weight"), ("C-07", "Location ask"), ("C-08", "Gym"), ("C-09", "You're in: push priming")],
                       extra="Most taps of any option (about 9 screens), each one quick.")


@board("P-SU-D-00-Option", "Row D. Invite path redesign: the same 4 steps and consent screen as the normal path", "D", "card")
def d_card():
    return header_card("Row D", "Invite path redesign", "The invitee walks the same 4 steps as everyone else: a banner that names the challenge, the same consent screen, a short You, the inviter's gym preselected, then the claim.",
                       [1, 3, 4, 5, 6, 7, 8, 9, 10, 11], ("High", "The same consent screen as Rows A and C."), "ink",
                       "M", "Replaces the one-page invite setup with the shared steps.", "OTA + jr_be", "JS only, plus a new public jr_be lookup by invite code so the D-01 banner can name the inviter; without it the banner keeps Your training partner.",
                       [("D-01", "Invite signup (Step 1 of 4)"), ("D-02", "Agreement, waiver box missed"), ("D-03", "You, number pad up"),
                        ("D-04", "Join Sam at Toronto BJJ Academy"), ("D-05", "You're in, then the claim")],
                       extra=["Fixes the silent Get Started by design: the button always answers.",
                              "Drawn on Row A's structure (a separate Agreement step). Under Row B, the invite path's consent moves onto the account screen."])


@board("P-SU-E-00-Option", "Row E. Consent variants side by side: five layouts with legal safety and friction", "E", "card")
def e_card():
    return header_card("Row E", "Consent variants", "The five consent layouts, safest first, on the same screen so the trade is visible: what the athlete reads and ticks against how well the waiver holds.",
                       [5], ("High to none", "1 High · 2 Good · 3 Depends · 4 Weak · 5 Not recommended."), "ink",
                       "S to M", "1, 2, 4, 5 are copy and layout. 3 needs a waiver gate before every first athlete-to-athlete action.", "OTA", "All five are JS only.",
                       [("E-01", "1. Two boxes"), ("E-02", "2. One box, visible waiver line"), ("E-03", "3a. Account line, no box"), ("E-04", "3b. Waiver sheet before the first match"),
                        ("E-05", "4. One box, links only"), ("E-06", "5. No box")],
                       extra="Research, not legal advice. An Ontario lawyer should review the final consent screen and the Section 5 wording.")


@board("P-SU-F-00-Option", "Row F. Profile photo in signup: the Google photo preset, one tap for everyone else (on Row B's steps)", "F", "card")
def f_card():
    return header_card("Row F", "Profile photo", "Your face on the mat: preset from Google, one tap for everyone else. Optional, and it never blocks Continue.",
                       [], ("Unchanged", "Consent is not touched. The photo is optional; other athletes see it."), "ink",
                       "S/M", "One photo block on Row B's You step, reusing the Edit Profile upload hook. The Row C variant adds one screen.",
                       "OTA", "expo-image-picker is already in the binary. Plus a decision on SSO photo storage (open question 6). Take a photo can ride OTA, but its permission prompt says 'record your matches'; a photo-specific line needs a TestFlight build.",
                       [("F-01", "Google signup, You step: Google photo preset"), ("F-02", "Apple or email, You step: Add photo"), ("F-03", "The photo sheet"),
                        ("F-04", "Uploading, then Photo updated"), ("F-05", "Errors: over 5 MB, photo access"), ("F-06", "Row C variant: Add your photo"),
                        ("F-07", "Invite path, You step with the photo")],
                       badge="On Row B's steps", no_fix="None on the list: this is a new ask from the owner.", nowrap_codes=True,
                       extra=["Today a photo can be added from the Profile tab avatar or in Edit Profile; signup never asks. For a Google signup the server already saves the Google picture's URL as the profile photo (jr_be handle_new_user reads avatar_url, else picture), so those athletes have a photo they never saw.",
                              "Apple returns no photo, so Apple and email athletes get the Add photo path.",
                              "Take a photo (F-03) is proposed: today the picker is library only."])


# ================================================================ MAP
MAP_W = 1440
OPT_FIXES = {"A": [1, 3, 5, 6, 8, 9, 10], "B": [1, 3, 5, 6, 7, 8, 9, 10], "C": [1, 3, 5, 6, 7, 8, 9, 11], "D": [1, 3, 4, 5, 6, 7, 8, 9, 10, 11], "E": [5]}
ALWAYS = {1, 2, 4}


@board("P-SU-00-Map", "Signup map: problems by option, recommendation, open questions (Dec 13)", "MAP", "map")
def map_board():
    cols = ["A", "B", "C", "D", "E"]
    head = (f'<tr><th scope="col" style="width: 46%; text-align: left">{mono("Problem (today, ranked)", 11, INK3, 700, 2.52)}</th>' +
            "".join(f'<th scope="col" style="width: 9%; text-align: center">{mono("Row " + c, 11, INK3, 700, 2.52)}</th>' for c in cols) + "</tr>")
    rows_ = ""
    for n, t in PROBLEMS.items():
        cells = ""
        for c in cols:
            hit = n in OPT_FIXES[c]
            mark = f'<span style="display: inline-flex">{ic("check", 22, INK, 3)}</span>' if hit else f'<span style="font-family: {MONO}; color: {INK3}">·</span>'
            cells += f'<td style="text-align: center"><div style="display: flex; justify-content: center">{mark}</div></td>'
        al = corner_tag("Fix now", "amber", 10, 20) if n in ALWAYS else ""
        rows_ += (f'<tr><th scope="row" style="text-align: left"><div style="display: flex; flex-direction: row; align-items: center; gap: 12px">{corner_tag(str(n), "ink", 12, 26)}'
                  f'{body(t, 17, INK, lh=23)}{al}</div></th>{cells}</tr>')
    table = f'<table class="t" style="width: 100%">' + f'<thead>{head}</thead><tbody>{rows_}</tbody></table>'

    rec = (f'<div style="background: {PLATE}; border: 1px solid {HLS}; border-top: 3px solid {INK}; border-radius: 4px; padding: 24px; display: flex; flex-direction: column; gap: 12px">'
           f'{mono("Recommendation", 12, INK3, 700, 2.52)}'
           f'{heading("Row B" + chr(39) + "s structure with Row C" + chr(39) + "s polish where it is cheap", 30, INK, lh=36)}'
           f'<p style="margin: 0">{body("Consent on the account screen, then You, Your game and Where you train (4 steps, one counter on both paths). The invite path follows the same steps as the chosen option: Row D shows the pattern on Row A" + chr(39) + "s structure, and under B its consent moves onto the account screen. Take from Row C: pinned CTAs on every screen and the push priming screen before the iOS prompt.", 18, INK, lh=26)}</p>'
           f'<p style="margin: 0">{body("Consent: layout 1 (two boxes) or layout 2 (one box under a visible waiver line), pending a look from an Ontario lawyer at the final screen and the Section 5 wording.", 18, INK, lh=26)}</p>'
           f'<p style="margin: 0">{body("Fix problems 1, 2 and 4 now, whichever option is chosen: the age check moves to 18 everywhere (PR #144), every option signs the user straight in after Continue and needs a reset password screen (jits-r75.12, drawn in G-10), and no button is ever silently dead.", 18, INK, lh=26)}</p></div>')

    qs = [("1", "Consent: two checkboxes (safest) or one checkbox with a visible waiver line?"),
          ("2", "Can anything athlete-to-athlete happen before the consent step? This decides whether layout 3 is possible."),
          ("3", "Keep city required at signup, or make it optional (jits-r75.6)?"),
          ("4", "Add kg, and a prefer-not-to-say or skip for gender, or keep brackets strict?"),
          ("5", "Answered: prod has mailer_autoconfirm on, so email signup needs no confirmation. Today the screen says Account created and sends the user back to Sign in; every option signs the user straight in after Continue."),
          ("6", "SSO photo: the owner approved storing the Google picture's URL on Dec 9 (jr_be-y19i). Revisit: copy it into our athlete-photos bucket instead (stable if Google's URL changes)? Apple has no photo, so Apple users always get the Add photo path.")]
    keep = lambda t: q(t).replace("jr_be-y19i", '<i style="font-style: normal; white-space: nowrap">jr_be-y19i</i>')  # Q6's bead id on one line
    ql = "".join(row(corner_tag(n, "amber" if n != "5" else "dim", 12, 26) + body(keep(t) if n == "6" else t, 17, INK if n != "5" else INK2, lh=24, raw=n == "6"), 12, "flex-start") for n, t in qs)
    questions = (f'<div style="background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; padding: 24px; display: flex; flex-direction: column; gap: 14px">'
                 f'{mono("Open questions", 12, INK3, 700, 2.52)}{ql}</div>')

    legal = (f'<div style="border: 1px solid {HL}; border-radius: 4px; padding: 24px; display: flex; flex-direction: column; gap: 10px">'
             f'{mono("The consent decision (research, not legal advice)", 12, INK3, 700, 2.52)}'
             f'<p style="margin: 0">{body("An unchecked box with linked Terms is clickwrap, the strongest form of assent. The negligence waiver in Section 5 is the exception: Ontario asks for reasonable notice of onerous terms, so a waiver that sits only behind a link is the weak point. The safe lighter design shows a short plain-language waiver line on the consent screen, ideally with its own box, the full Terms one tap away, an Agree and continue button right under it, and the accepted version and time recorded (jits-rog5.2).", 16, INK2, lh=24)}</p>'
             f'<p style="margin: 0">{body("Draft waiver line on every option: " + chr(34) + WAIVER + " Read Section 5." + chr(34), 16, INK, lh=24)}</p></div>')

    rows_legend = "".join(row(mono(c, 12, INK, 700, 2.52, extra="min-width: 64px") + body(t, 17, INK2, lh=23), 12) for c, t in [
        ("Row 0", "Today, drawn from code, fold and pins"), ("Row A", "Tidy: same steps, pinned CTAs, consent screen"), ("Row B", "Consent on the account screen (recommended base)"),
        ("Row C", "One thing per screen, push priming"), ("Row D", "Invite path on the same 4 steps"), ("Row E", "Consent layouts 1 to 5 side by side"),
        ("Row F", "Profile photo in signup: Google preset, one tap for everyone else"),
        ("Row G", "Clean Light look (L4) on the Dec 13 flow")])

    inner = (f'<div style="box-sizing: border-box; width: {MAP_W}px; padding: 64px; display: flex; flex-direction: column; gap: 36px">'
             f'{row(corner_tag("Proposed · Signup · Dec 13", "amber", 11, 26) + mono("BRIEF.md · draws origin/development · sample: Alex Moreau, Sam at Toronto BJJ Academy", 11, INK3, 500, 1.68), 14)}'
             f'<div style="display: flex; flex-direction: column; gap: 12px">{heading("Signup flow options", 64, INK, lh=72, tag="h1")}'
             f'<p style="margin: 0; max-width: 1150px">{body("Signup does not feel great on a phone: the space is badly used and the whole Terms step is heavier than the common pattern. One row per option below, each starting with a header card. Age is 18 everywhere.", 21, INK2, lh=30)}</p></div>'
             f'<div style="display: flex; flex-direction: row; gap: 32px; align-items: flex-start"><div style="flex: 1.45; display: flex; flex-direction: column; gap: 14px">{mono("Which option fixes which problem", 12, INK3, 700, 2.52)}{table}'
             f'{row(corner_tag("Fix now", "amber", 10, 20) + body("Fix regardless of the option chosen.", 15, INK2, lh=20), 10)}</div>'
             f'<div style="flex: 1; display: flex; flex-direction: column; gap: 20px">{rec}<div style="display: flex; flex-direction: column; gap: 10px">{mono("Rows on this page", 12, INK3, 700, 2.52)}{rows_legend}</div></div></div>'
             f'<div style="display: flex; flex-direction: row; gap: 32px; align-items: flex-start"><div style="flex: 1.45">{questions}</div><div style="flex: 1">{legal}</div></div></div>')
    return MAP_W, inner


MAP_STYLE = (".t{border-collapse: separate; border-spacing: 0; overflow: clip; border: 1px solid rgba(107,114,128,0.45); border-radius: 4px}"
             ".t th,.t td{padding: 12px 14px; border-bottom: 1px solid rgba(107,114,128,0.20); vertical-align: middle; background: #13151B}"
             ".t thead th{background: #1E222B; border-bottom: 1px solid rgba(107,114,128,0.62)}"
             ".t tbody tr:last-child th,.t tbody tr:last-child td{border-bottom: 0}")


# ================================================================ page + measure
def page(title, w, h, inner, extra_style="", fonts=FONTS):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{q(title)}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{fonts}
<style>
body{{margin:0;background:#0D0F14;font-family:'Inter',sans-serif;color:#E8EDF2}}
a{{color:#E8EDF2;text-decoration:none}}a:hover{{color:#FFFFFF}}
{extra_style}
</style>
</helmet>
<div style="width: {w}px; height: {h}px; box-sizing: border-box; background: #0D0F14; color: #E8EDF2; display: flex; flex-direction: column; overflow: hidden; position: relative">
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
"""


def local_html(path):
    s = open(path).read()
    return s.replace('<script src="./support.js"></script>', '')


def measure(path):
    s = local_html(path)
    s = re.sub(r'(<div style="width: \d+px; )height: \d+px;', r'\1height: auto;', s, count=1)
    s = s.replace('</body>', '<script>window.addEventListener("load",()=>setTimeout(()=>{document.body.setAttribute("data-h",document.querySelector("x-dc > div").scrollHeight)},400))</script></body>')
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "m.html")
        open(p, "w").write(s)
        out = subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--virtual-time-budget=8000", "--dump-dom", "file://" + p],
                             capture_output=True, text=True, timeout=120).stdout
    m = re.search(r'data-h="(\d+)"', out)
    return int(m.group(1)) if m else None


def shot(path, w, h, png):
    s = local_html(path)
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "s.html")
        open(p, "w").write(s)
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--virtual-time-budget=8000", f"--window-size={w},{h}",
                        f"--screenshot={png}", "file://" + p], capture_output=True, text=True, timeout=120)


# ---------------------------------------------------------------- copy deck
def strings_of(inner):
    s = re.sub(r"<svg.*?</svg>", " ", inner, flags=re.S)
    s = re.sub(r"<(div|p|span|a|label|h1|th|td|tr|section)\b", r"\n<\1", s)
    s = re.sub(r"<[^>]+>", "", s)
    out = []
    for line in s.split("\n"):
        t = htmllib.unescape(line).strip()
        t = re.sub(r"\s+", " ", t)
        if t and t != "·" and (not out or out[-1] != t):
            out.append(t)
    return out


# ================================================================ ROW G, CLEAN LIGHT (L4) ON THE DEC 13 FLOW (BRIEF.md addendum 2026-12-15)
import gen_row_g  # noqa: E402  (its own module: L4's components, copied, plus the G boards)
gen_row_g.register(sys.modules[__name__])


# ---------------------------------------------------------------- layout
ROWS = [
    ("MAP", "Dec 13 signup: map, recommendation and open questions"),
    ("R0", "Row 0. Today (reference): drawn from code, fold at 844, problem pins"),
    ("A", "Row A. Tidy: same steps, pinned CTAs, a real consent screen"),
    ("B", "Row B. Consent on the account screen (recommended base)"),
    ("C", "Row C. One thing per screen, push priming"),
    ("D", "Row D. Invite path on the same 4 steps"),
    ("E", "Row E. Consent layouts 1 to 5, safest first"),
    ("F", "Row F. Profile photo in signup: Google preset, one tap for everyone else"),
    ("G", "Row G. Clean Light look (L4) on the Dec 13 flow"),
]


def main():
    do_measure = "--no-measure" not in sys.argv
    shots = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
    if shots:
        os.makedirs(shots, exist_ok=True)
    written = []
    copy = []
    for b in BOARDS:
        w, inner = b["fn"]()
        title = b["title"]
        assert not any(d in inner + title for d in BAD_DASHES), f"dash in {b['id']}"
        style = b["style"] or (MAP_STYLE if b["kind"] == "map" else "")
        fonts = b["fonts"] or FONTS
        file = b["id"] + ".dc.html"
        path = os.path.join(OUT, file)
        h = 2400 if b["kind"] == "map" else 1400
        open(path, "w").write(page(title, w, h, inner, style, fonts))
        if do_measure:
            mh = measure(path)
            if mh:
                h = mh
                open(path, "w").write(page(title, w, h, inner, style, fonts))
        if shots:
            shot(path, w, h, os.path.join(shots, b["id"] + ".png"))
        written.append({"id": b["id"], "file": file, "title": "Proposed (Dec 13): " + title, "row": b["row"], "w": w, "h": h})
        copy.append((b["id"], title, strings_of(inner)))
        print(f"{file} {w}x{h}")
    json.dump(written, open(os.path.join(HERE, "boards.json"), "w"), indent=2, ensure_ascii=False)

    # canvas fragment: one row per option, rows top to bottom
    frag = {"page": {"id": PAGE_ID, "name": PAGE_NAME}, "boards": {}, "order": [], "notes": {}}
    y = 0
    for i, (rk, rtitle) in enumerate(ROWS):
        items = [b for b in written if b["row"] == rk]
        items.sort(key=lambda b: (0 if b["id"].endswith(("-00-Today", "-00-Option", "00-Map")) else 1, b["id"]))
        total_w = sum(b["w"] for b in items) + GAP_X * (len(items) - 1)
        frag["notes"][f"{NOTE_PREFIX}{i}"] = {"kind": "title1", "maxW": total_w, "page": PAGE_ID, "text": rtitle, "w": 240, "x": 0, "y": y - 280}
        x = 0
        rh = 0
        for b in items:
            frag["boards"][b["file"]] = {"x": x, "y": y, "w": b["w"], "h": b["h"], "page": PAGE_ID, "title": b["title"]}
            frag["order"].append(b["file"])
            x += b["w"] + GAP_X
            rh = max(rh, b["h"])
        y += rh + ROW_GAP
    json.dump(frag, open(os.path.join(HERE, "canvas-fragment.json"), "w"), indent=1, ensure_ascii=False)

    lines = ["# Copy deck: Proposed (Dec 13 signup)", "",
             "Every string drawn on each board, in reading order, extracted from the generated boards by `gen_signup.py`",
             "(phone copy first, then the caption under the phone). Mono and caps labels are listed in source case; the board sets them in capitals with CSS. Regenerate with `python3 gen_signup.py`; do not edit by hand.", ""]
    for bid, title, strs in sorted(copy, key=lambda c: [r[0] for r in ROWS].index(next(b["row"] for b in written if b["id"] == c[0]))):
        lines += [f"## {bid}", "", f"_{title}_", ""] + [f"- {s}" for s in strs] + [""]
    open(os.path.join(HERE, "COPY-DECK.md"), "w").write("\n".join(lines))
    print(f"{len(written)} boards, page height {y}")


if __name__ == "__main__":
    main()
