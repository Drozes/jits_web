#!/usr/bin/env python3
"""Designer 1 boards for "Proposed (Nov 30 Timekeeper, simplified)" (PROPOSED, FOR OWNER REVIEW, 2026-11-30).

Boards (project/): P-TKS-00-Map, P-TKS-01-Find-Timekeeper, P-TKS-02-Timekeeper-Ask, P-TKS-03-Athlete-Faceoff.
The second half (P-TKS-04 to P-TKS-07) is gen_2.py, written by another designer.

Static markup only: this script writes .dc.html files; nothing in the boards is script-built.
Format follows ../../../../../jits_web-tk-design/design/native-screens/proposals/2026-10-15-timekeeper/gen_b1.py
(the exact support.js line, root size equal to the board's w/h and $preview, rows of 390 px dark phone
frames with a caption under each, 1440 px map). Helpers are copied here so this file is self-contained.

Usage:
  python3 gen_1.py               # writes every board, measures its natural height with headless Chrome,
                                 # rewrites it at that height, writes boards_1.json
  python3 gen_1.py --no-measure  # single pass at a fixed 6000 px (no Chrome)

Source of truth: BRIEF.md in this folder (binding owner decisions W1 to W3, flow, tap budget, D-1 to D-11,
build notes). Tokens: apps/mobile/lib/tokens.ts (dark). Shipped chrome: components/match-flow/crew/,
faceoff/, lib/match-flow/timekeeper-copy.ts.
Sample data: M. Reyes (challenger, 172.5 LBS), D. Okafor (opponent, 171.4 LBS), J. Cruz (timekeeper),
S. Patel (on the bench, not a friend). No ratings or stakes are drawn anywhere (A11, A25).
"""
import json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "project")
os.makedirs(OUT, exist_ok=True)
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BAD_DASHES = (chr(0x2014), chr(0x2013), chr(0x2015))
APOS = chr(39)

# ---- tokens (dark), apps/mobile/lib/tokens.ts ----
VOID, PANEL, PLATE, BRIGHT = "#0D0F14", "#13151B", "#1E222B", "#262A34"
INK, INK2, INK3 = "#E8EDF2", "#9CA3AF", "#8D929D"
RED, NEG, AMBER, GREEN = "#E63946", "#EC6A74", "#F59E0B", "#22C55E"
HL, HLF, HLS = "rgba(107,114,128,0.45)", "rgba(107,114,128,0.20)", "rgba(107,114,128,0.62)"
AMBER_RULE, RED_RULE = "rgba(245,158,11,0.7)", "rgba(236,106,116,0.7)"
PH = "rgba(232,237,242,0.35)"
MONO, DM, INTER, BEBAS = "'JetBrains Mono', monospace", "'DM Sans', sans-serif", "'Inter', sans-serif", "'Bebas Neue', sans-serif"
FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;700&family=Inter:wght@400;500&family=JetBrains+Mono:wght@400;500;700&display=swap">'

# ---- sample data ----
A, B, TK, BENCH = "M. Reyes", "D. Okafor", "J. Cruz", "S. Patel"
A_W, B_W = "172.5", "171.4"


def href(bid):
    """Link to a board on this page. P-TKS-04 to 07 belong to gen_2.py: if its file is already in project/,
    the real id is used (matched by the P-TKS-NN prefix), else the guessed id. Rerun after gen_2.py."""
    pre = bid[:8]
    hits = sorted(f for f in os.listdir(OUT) if f.startswith(pre + "-") and f.endswith(".dc.html")) if os.path.isdir(OUT) else []
    return hits[0] if len(hits) == 1 else f"{bid}.dc.html"


# ---- lucide icons (24 grid, stroke 2) ----
I = {
    "chev_l": '<path d="m15 18-6-6 6-6"></path>',
    "chev_r": '<path d="m9 18 6-6-6-6"></path>',
    "chev_d": '<path d="m6 9 6 6 6-6"></path>',
    "search": '<circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path>',
    "timer": '<line x1="10" x2="14" y1="2" y2="2"></line><line x1="12" x2="15" y1="14" y2="11"></line><circle cx="12" cy="14" r="8"></circle>',
    "x": '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>',
    "check": '<path d="M20 6 9 17l-5-5"></path>',
    "video": '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"></path><rect x="2" y="6" width="14" height="12" rx="2"></rect>',
    "mic": '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" x2="12" y1="19" y2="22"></line>',
    "bell": '<path d="M10.268 21a2 2 0 0 0 3.464 0"></path><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"></path>',
    "mic_off": '<line x1="2" x2="22" y1="2" y2="22"></line><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"></path><path d="M5 10v2a7 7 0 0 0 12 5"></path><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"></path><path d="M9 9v3a3 3 0 0 0 5.12 2.12"></path><line x1="12" x2="12" y1="19" y2="22"></line>',
    "qr": '<rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path>',
    "stopwatch": '<line x1="10" x2="14" y1="2" y2="2"></line><line x1="12" x2="15" y1="14" y2="11"></line><circle cx="12" cy="14" r="8"></circle>',
    "refresh": '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path>',
    "arrow_r": '<path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path>',
}


def ic(name, size=16, color="currentColor", sw=2, style=""):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex-shrink: 0{"; " + style if style else ""}">{I[name]}</svg>')


def q(t):
    """Text content: & and < escaped, straight apostrophes as entities (house style of the boards)."""
    return t.replace("&", "&amp;").replace("<", "&lt;").replace("'", "&#39;")


# ---- text atoms ----
def mono(t, size=10, color=INK3, w=500, ls=1.68, caps=True, extra=""):
    tt = "text-transform: uppercase; " if caps else ""
    return (f'<span style="font-family: {MONO}; font-weight: {w}; font-size: {size}px; line-height: {round(size * 1.3)}px; '
            f'letter-spacing: {ls}px; font-variant-numeric: tabular-nums; {tt}color: {color}; white-space: nowrap{"; " + extra if extra else ""}">{q(t)}</span>')


def body(t, size=13, color=INK2, w=400, extra=""):
    return (f'<span style="font-family: {INTER}; font-weight: {w}; font-size: {size}px; line-height: {round(size * 1.38)}px; '
            f'color: {color}{"; " + extra if extra else ""}">{q(t)}</span>')


def heading(t, size=16, color=INK, caps=False, ls=0, extra="", tag="span"):
    tt = "text-transform: uppercase; " if caps else ""
    return (f'<{tag} style="margin: 0; font-family: {DM}; font-weight: 700; font-size: {size}px; line-height: {round(size * 1.25)}px; '
            f'letter-spacing: {ls}px; {tt}color: {color}{"; " + extra if extra else ""}">{q(t)}</{tag}>')


def bebas(t, size=30, color=INK, extra=""):
    return f'<span style="font-family: {BEBAS}; font-size: {size}px; line-height: {round(size * 1.1)}px; letter-spacing: 0.5px; color: {color}; white-space: nowrap{"; " + extra if extra else ""}">{q(t)}</span>'


def row(inner, gap=8, align="center", justify="flex-start", extra=""):
    return f'<div style="display: flex; flex-direction: row; align-items: {align}; justify-content: {justify}; gap: {gap}px{"; " + extra if extra else ""}">{inner}</div>'


def col(inner, gap=8, extra=""):
    return f'<div style="display: flex; flex-direction: column; gap: {gap}px{"; " + extra if extra else ""}">{inner}</div>'


def para(t, size=13, color=INK2, extra=""):
    return f'<p style="margin: 0">{body(t, size, color, extra=extra)}</p>'


def dot(c=AMBER, s=8):
    return f'<span aria-hidden="true" style="width: {s}px; height: {s}px; border-radius: {s / 2}px; background: {c}; flex-shrink: 0"></span>'


def corner_tag(t, tone="amber"):
    c, b = {"amber": (AMBER, AMBER_RULE), "ink": (INK, HLS), "red": (NEG, RED_RULE)}[tone]
    return (f'<span style="display: inline-flex; align-items: center; height: 22px; box-sizing: border-box; padding: 0 8px; border-radius: 2px; border: 1px solid {b}; '
            f'background: {VOID}; font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 1.68px; text-transform: uppercase; color: {c}; white-space: nowrap">{q(t)}</span>')


TAG = corner_tag("PROPOSED · TIMEKEEPER, SIMPLIFIED", "amber")


def dtag(d):
    """Round 2: every decision on these boards is taken (owner Dec 1, or on recommendation). Ink, not red."""
    return corner_tag(f"DECIDED · {d}", "ink")


def link(t, size=13, color=INK, aria=None, extra=""):
    """A text link with a 44 px tap height (visually small, touch target kept)."""
    a = f' aria-label="{q(aria)}"' if aria else ""
    return (f'<a href="#"{a} style="min-height: 44px; display: inline-flex; align-items: center; align-self: flex-start; color: {color}{"; " + extra if extra else ""}">'
            f'{body(t, size, color, 500, "text-decoration: underline; text-underline-offset: 3px")}</a>')


def frame(inner):
    """A full 390 x 844 screen inside the phone box."""
    return (f'<div style="width: 100%; height: 100%; box-sizing: border-box; overflow: hidden; position: relative; background: {VOID}; '
            f'display: flex; flex-direction: column">{inner}</div>')


def phone(inner, pad="55px 16px 34px 16px", gap=14):
    return frame(f'<div style="padding: {pad}; display: flex; flex-direction: column; gap: {gap}px; flex: 1 1 auto; min-height: 0">{inner}</div>')


def toast(title, desc=None, tone=INK):
    d = f'<p style="margin: 2px 0 0">{body(desc, 12, INK2)}</p>' if desc else ""
    return (f'<div role="status" style="display: flex; flex-direction: column; background: {PLATE}; border: 1px solid {HLS}; border-top: 2px solid {tone}; '
            f'border-radius: 4px; padding: 12px 14px; flex-shrink: 0">{heading(title, 13, INK)}{d}</div>')


def notice(t, tone=AMBER):
    return (f'<div role="alert" style="min-height: 44px; box-sizing: border-box; padding: 10px 12px; display: flex; flex-direction: row; align-items: center; gap: 8px; border: 1px solid {tone}; border-radius: 3px">'
            f'{dot(tone)}{body(t, 13, tone, extra="flex: 1")}</div>')


# ---- buttons (shipped face-off sizes; labels on red are Void) ----
BTN = f"font-family: {DM}; font-weight: 700; font-size: 14px; letter-spacing: 1.12px; text-transform: uppercase; text-align: center"


def btn_red(t, h=64, href_="#", aria=None, extra=""):
    a = f' aria-label="{q(aria)}"' if aria else ""
    return (f'<a href="{href_}"{a} style="height: {h}px; box-sizing: border-box; padding: 0 16px; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; '
            f'background: {RED}; border-radius: 3px; {BTN}; color: {VOID}; flex-shrink: 0{"; " + extra if extra else ""}">{q(t)}</a>')


def btn_sec(t, h=56, href_="#", aria=None, extra="", color=INK):
    a = f' aria-label="{q(aria)}"' if aria else ""
    return (f'<a href="{href_}"{a} style="height: {h}px; box-sizing: border-box; padding: 0 16px; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; '
            f'background: {PLATE}; border: 1px solid {HLS}; border-radius: 3px; {BTN}; color: {color}; flex-shrink: 0{"; " + extra if extra else ""}">{q(t)}</a>')


def btn_ghost(t, h=48, color=INK2):
    return (f'<a href="#" style="height: {h}px; display: flex; align-items: center; justify-content: center; {BTN}; color: {color}; flex-shrink: 0">{q(t)}</a>')


def btn_small(t, aria=None):
    a = f' aria-label="{q(aria)}"' if aria else ""
    return (f'<button type="button"{a} style="margin: 0; background: none; cursor: pointer; font: inherit; color: inherit; height: 44px; box-sizing: border-box; display: flex; align-items: center; '
            f'border-radius: 2px; border: 1px solid {HLS}; padding: 0 14px; flex-shrink: 0">'
            f'<span style="font-family: {DM}; font-weight: 700; font-size: 12px; line-height: 15px; text-transform: uppercase; letter-spacing: 1.12px; color: {INK}">{q(t)}</span></button>')


# ---- shipped chrome ----
def top_bar(label, back="Leave", aria="Cancel match"):
    return (f'<div style="height: 44px; display: flex; flex-direction: row; align-items: center; flex-shrink: 0">'
            f'<div style="flex: 1; min-width: 88px; display: flex; align-items: center">'
            f'<a href="#" aria-label="{q(aria)}" style="height: 44px; display: flex; flex-direction: row; align-items: center; gap: 6px; color: {INK}">{ic("chev_l", 18, INK)}'
            f'<span style="font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {INK}; white-space: nowrap">{q(back)}</span></a></div>'
            f'<div style="flex-shrink: 1; min-width: 0; display: flex; justify-content: center">{mono(label, 10, INK3, 700, 2.52)}</div>'
            f'<div style="flex: 1; min-width: 88px"></div></div>')


def initials(name):
    parts = name.replace(".", "").split()
    return f"{parts[0][0]}{parts[-1][0]}"


def avatar(name, size=28, fs=10):
    return (f'<span aria-hidden="true" style="width: {size}px; height: {size}px; box-sizing: border-box; border-radius: 2px; border: 1px solid {HLS}; background: {BRIGHT}; '
            f'display: flex; align-items: center; justify-content: center; flex-shrink: 0">{mono(initials(name), fs, INK, 700, 1.12, False)}</span>')


def live_pill():
    return row(dot(GREEN, 7) + mono("LIVE", 10, GREEN, 700, 2.52), 6)


def calm_chip(t, urgent=False):
    """The find deadline chip, as shipped (crew/deadline-chip.tsx): attention amber ALWAYS, never Signal Red. At 2:00 or
    less it only turns bold with the full amber rule (still, no animation)."""
    bc = AMBER if urgent else AMBER_RULE
    fw = 700 if urgent else 400
    return (f'<span role="timer" style="display: inline-flex; align-items: center; gap: 6px; height: 28px; box-sizing: border-box; padding: 0 9px; align-self: flex-start; '
            f'border: 1px solid {bc}; border-radius: 2px; flex-shrink: 0">{ic("timer", 13, AMBER)}'
            f'<span style="font-family: {MONO}; font-weight: {fw}; font-size: 11px; line-height: 14px; letter-spacing: 1.12px; font-variant-numeric: tabular-nums; color: {AMBER}; white-space: nowrap">{q(t)}</span></span>')


def section(t, right=""):
    return row(f'<h2 style="margin: 0; font-family: {MONO}; font-weight: 400; font-size: 11px; line-height: 14px; text-transform: uppercase; letter-spacing: 1.68px; color: {INK3}">{q(t)}</h2>' + right,
               8, "center", "space-between", "margin-top: 2px; flex-shrink: 0")


def checkbox(on, name, n=None):
    """Multi-select box with a 44 px target. A ticked box shows its place in the queue (1, 2, 3) when n is given."""
    if on:
        mark = mono(str(n), 12, VOID, 700, 0, False) if n else ic("check", 16, VOID, 3)
        return (f'<button type="button" role="checkbox" aria-checked="true" aria-label="Queue {q(name)}" style="margin: 0; width: 44px; height: 44px; padding: 0; border: none; background: none; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0">'
                f'<span style="width: 24px; height: 24px; border-radius: 2px; background: {INK}; display: flex; align-items: center; justify-content: center">{mark}</span></button>')
    return (f'<button type="button" role="checkbox" aria-checked="false" aria-label="Queue {q(name)}" style="margin: 0; width: 44px; height: 44px; padding: 0; border: none; background: none; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0">'
            f'<span style="width: 24px; height: 24px; box-sizing: border-box; border-radius: 2px; border: 1.5px solid {HLS}"></span></button>')


def small_tag(t, tone="ink"):
    """A 2 px relation or presence tag on a row (mono caps, 10 px). amber = attention (NOT NEARBY, UPDATED)."""
    c, b = {"amber": (AMBER, AMBER_RULE), "ink": (INK2, HL)}[tone]
    return (f'<span style="display: inline-flex; align-items: center; height: 18px; box-sizing: border-box; padding: 0 5px; border-radius: 2px; border: 1px solid {b}; '
            f'font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {c}; white-space: nowrap">{q(t)}</span>')


def subline(t, color=INK3):
    return mono(t, 10, color, 500, 1.12, True, "white-space: normal")


def cand(name, subs=(), sel=None, n=None, right=None, dim=False, tags=()):
    """A candidate row (crew/candidate-row.tsx look) with a queue box. subs: presence and relation lines
    (str or (str, color)), from THIS athlete's side (D-13). No rating on the row (A11, D-11)."""
    r = right if right is not None else ""
    if sel is not None:
        r += checkbox(sel, name, n)
    op = " opacity: 0.45;" if dim else ""
    bd = f"border: 1px solid {HLS}; background: {BRIGHT};" if sel else f"border: 1px solid {PANEL}; background: {PANEL};"
    lines = "".join(subline(*(s if isinstance(s, tuple) else (s,))) for s in subs)
    tg = row("".join(tags), 6, "center", "flex-start", "flex-wrap: wrap") if tags else ""
    return (f'<div style="min-height: 52px; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; gap: 10px; border-radius: 3px; {bd} padding: 4px 4px 4px 10px; flex-shrink: 0;{op}">'
            f'{avatar(name)}'
            f'<span style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 3px; padding: 4px 0">{heading(name, 14, INK, extra="white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}'
            f'{lines}{tg}</span>{r}</div>')


def search_field(ph="Search by name (3+ letters)", value=None):
    v = f' value="{q(value)}"' if value else ""
    edge = INK2 if value else HLS
    return (f'<label style="height: 44px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 8px; background: {PLATE}; '
            f'border: 1px solid {edge}; border-radius: 3px; flex-shrink: 0">{ic("search", 16, INK3)}'
            f'<input type="search" placeholder="{q(ph)}" aria-label="{q(ph)}"{v} style="flex: 1; min-width: 0; margin: 0; padding: 0; border: none; outline: none; background: none; font-family: {INTER}; font-size: 14px; color: {INK}"></label>')


def weight_card(w=A_W):
    """The athlete's own stated weight in the finder: information only (owner, 2026-12-01). It is confirmed by the one
    Ready at {w} lbs tap at the face-off. Edit changes THIS match's weight (reweigh_for_match), not the profile; a change
    over 5.0 lbs asks a second tap (weight trace, owner Dec 1)."""
    lbl = mono("YOUR WEIGHT", 10, INK3, 500, 2.52)
    val = mono(f"{w} LBS", 20, INK, 700, 1.12)  # round 4 (C10): numeric data in mono; Bebas only at 40 px and up (DESIGN.md:291)
    hint = mono("YOU CONFIRM IT WITH READY", 10, INK3, 500, 1.12)
    return (f'<section aria-label="Your weight" style="box-sizing: border-box; padding: 10px 12px 2px; background: {PLATE}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 0; flex-shrink: 0">'
            f'{row(col(lbl + val, 2) + hint, 12, "flex-end", "space-between")}'
            f'{link("Not my weight? Edit", 12, INK2, "Edit your weight for this match")}</section>')


def bottom_bar(inner, gap=8):
    return f'<div style="flex-shrink: 0; display: flex; flex-direction: column; gap: {gap}px; padding-top: 10px; border-top: 1px solid {HLF}">{inner}</div>'


def scroll(inner, gap=8):
    return f'<div style="flex: 1 1 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'


def finder_head(chip="10:00 TO FIND A TIMEKEEPER", lead="Pick up to 3. We ask them one at a time.", urgent=False, sub=None):
    s = para(sub, 12, INK3) if sub else ""
    return (col(heading("Who" + APOS + "s timing?", 22, INK, tag="h1") + para(lead, 13, INK2) + s, 4)
            + calm_chip(chip, urgent))


# Queue row states (owner Dec 1, D-1 as a queue; REVIEW-3 #5): QUEUED, SENT, SEEN, TIMING, SAID NO, NO ANSWER, STANDBY.
QSTATE = {
    "QUEUED": "off", "SENT": "wait", "SEEN": "wait", "STANDBY": "wait",
    "TIMING": "done", "SAID NO": "out", "NO ANSWER": "out",
}


def qrow(pos, name, rel, state, t=None, tags=(), action=""):
    kind = QSTATE[state]
    if kind == "wait":
        mark, c = dot(AMBER, 6), AMBER
    elif kind == "done":
        mark, c = ic("check", 12, INK, 3), INK
    elif kind == "out":
        mark, c = ic("x", 12, INK3, 2.5), INK3
    else:
        mark, c = "", INK3
    nc = INK3 if kind == "out" else INK
    timer = mono(t, 10, INK2, 700, 0.5, False) if t else ""
    tg = row("".join(tags), 6, "center", "flex-start", "flex-wrap: wrap") if tags else ""
    return (f'<div style="min-height: 52px; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; gap: 10px; padding: 6px 10px; border-top: 1px solid {HLF}">'
            f'{mono(str(pos), 10, INK3, 700, 0, False, "width: 10px; flex-shrink: 0")}{avatar(name, 24, 10)}'
            f'<span style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 3px">{heading(name, 13, nc, extra="white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}{subline(rel)}{tg}</span>'
            f'<span style="flex-shrink: 0; display: flex; flex-direction: column; align-items: flex-end; gap: 2px">{row(mark + mono(state, 10, c, 700, 1.12), 5)}{timer}{action}</span></div>')


def queue_card(title, rows_, foot="", lead=None):
    ld = f'<div style="padding: 0 10px">{para(lead, 12, INK2)}</div>' if lead else ""
    return (f'<section role="status" aria-label="Timekeeper queue" style="box-sizing: border-box; padding: 12px 0 0; display: flex; flex-direction: column; gap: 8px; background: {PLATE}; border: 1px solid {HL}; border-top: 2px solid {AMBER}; border-radius: 3px; flex-shrink: 0">'
            f'<div style="padding: 0 10px">{row(dot() + heading(title, 14, INK), 9, "center")}</div>{ld}'
            f'<div>{"".join(rows_)}</div>{foot}</section>')


# ---- VS fight card (owner comment on P-TKS-02 frame 1, 2026-12-01: "a bit more flashy"). Shared by gen_1.py and gen_2.py,
# kept identical in both. Two mirrored Plate corner plates cut on a diagonal; a Signal Red slanted rule runs through the cut
# with a large Bebas VS on a Void block over it. The "you" side gets a 3 px red accent edge on its outer side. Names DM Sans
# caps, stated weight in mono beneath, initials avatars; no ratings (A11). No shadows, no gradients, sharp corners (clip-path
# only cuts the inner edge). The VS is aria-hidden decoration, never a button: the one red primary per phone stays the CTA.
# Motion (Moment): the VS slams in once when the matchup first appears (scale 1.4 to 1, 180 ms, light haptic); still under
# Reduce Motion. Not drawn (static boards).
def vs_card(left, right, you=None, h=76, stack=False):
    """left/right: {"name", "init", "sub" (HTML or "")}. you: "left", "right" or None. h: 76 (default) or 56 (compact).
    sub carries the stated weight and the athlete's state line (ready_line): readiness lives inside the plate, never in a
    separate bordered box (Oct 23 owner decision, jits-o47s.45). stack=True puts the avatar above the name (narrow sheets)."""
    cut = 16 if h >= 70 else 12
    vs = 48 if h >= 70 else 40
    av = 44 if stack else (36 if h >= 70 else 28)

    def ava(p):
        return (f'<span aria-hidden="true" style="width: {av}px; height: {av}px; box-sizing: border-box; flex-shrink: 0; display: flex; align-items: center; justify-content: center; '
                f'background: {BRIGHT}; border: 1px solid {HLS}; border-radius: 2px; font-family: {MONO}; font-weight: 700; font-size: {11 if av > 30 else 10}px; letter-spacing: 1.12px; color: {INK}">{q(p["init"])}</span>')

    def txt(p, right_al):
        al = "flex-end" if right_al else "flex-start"
        nm = (f'<span style="font-family: {DM}; font-weight: 700; font-size: {15 if h >= 70 else 14}px; line-height: 18px; letter-spacing: 0.8px; text-transform: uppercase; '
              f'color: {INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%">{q(p["name"])}</span>')
        fl = "0 0 auto; max-width: 100%" if stack else "1 1 0"
        return f'<span style="flex: {fl}; min-width: 0; display: flex; flex-direction: column; align-items: {al}; gap: 4px">{nm}{p.get("sub", "")}</span>'

    def side(p, is_right):
        edge = ""
        if you == ("right" if is_right else "left"):
            edge = f'<span aria-hidden="true" style="position: absolute; top: 0; bottom: 0; {"right" if is_right else "left"}: 0; width: 3px; background: {RED}"></span>'
        clip = (f"polygon({cut}px 0, 100% 0, 100% 100%, 0 100%)" if is_right else f"polygon(0 0, 100% 0, calc(100% - {cut}px) 100%, 0 100%)")
        pad = f"0 12px 0 {cut + 14}px" if is_right else f"0 {cut + 14}px 0 12px"
        inner = (txt(p, True) + ava(p)) if is_right else (ava(p) + txt(p, False))
        fd = "row"
        if stack:
            inner, fd = ava(p) + txt(p, is_right), "column"
            pad = f"0 12px 0 {cut + 6}px" if is_right else f"0 {cut + 6}px 0 12px"
        ai = ("flex-end" if is_right else "flex-start") if stack else "center"
        jc = "center"
        return (f'<div style="position: relative; flex: 1 1 0; min-width: 0; height: 100%; box-sizing: border-box; padding: {pad}; display: flex; flex-direction: {fd}; align-items: {ai}; justify-content: {jc}; gap: {8 if stack else 10}px; '
                f'background: {PLATE}; clip-path: {clip}">{edge}{inner}</div>')
    import math
    ang = round(math.degrees(math.atan(cut / h)), 2)
    label = f'{left["name"]} versus {right["name"]}'
    return (f'<div role="group" aria-label="{q(label)}" style="position: relative; height: {h}px; flex-shrink: 0; display: flex; flex-direction: row; gap: 6px; background: {VOID}">'
            f'{side(left, False)}{side(right, True)}'
            f'<span aria-hidden="true" style="position: absolute; top: 0; bottom: 0; left: calc(50% - 2px); width: 4px; background: {RED}; transform: skewX(-{ang}deg)"></span>'
            f'<span aria-hidden="true" style="position: absolute; top: 50%; left: 50%; width: {vs + 8}px; height: {vs - 4}px; margin: -{(vs - 4) // 2}px 0 0 -{(vs + 8) // 2}px; '
            f'display: flex; align-items: center; justify-content: center; background: {VOID}; transform: skewX(-{ang}deg)">'
            f'<span style="font-family: {BEBAS}; font-size: {vs}px; line-height: {vs}px; letter-spacing: 1px; color: {RED}; transform: skewX({ang}deg); padding-top: 3px">VS</span></span></div>')


def ready_line(label, done, away=False):
    """An athlete's state as a plain mono line (no border, no fill, never tappable-looking): done = ink with a check,
    pending = attention amber with a dot. Never Gain Green, never red. Round 4 (D nit): away=True draws a small amber
    clock instead of the dot, so AWAY no longer looks like NOT READY at a glance."""
    if away:
        mark = f'<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="{AMBER}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex-shrink: 0"><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg>'
        c = AMBER
    elif done:
        mark = f'<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex-shrink: 0"><path d="M20 6 9 17l-5-5"></path></svg>'
        c = INK
    else:
        mark = f'<span aria-hidden="true" style="width: 6px; height: 6px; border-radius: 3px; background: {AMBER}; flex-shrink: 0"></span>'
        c = AMBER
    return (f'<span role="status" style="display: inline-flex; flex-direction: row; align-items: center; gap: 5px">{mark}'
            f'<span style="font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {c}; white-space: nowrap">{q(label)}</span></span>')


# =========================================================== row-board layout
BOARDS = []


def board(file, title):
    def deco(fn):
        BOARDS.append((file, title, fn))
        return fn
    return deco


PAD, GAP, PHONE_W, PHONE_H = 48, 40, 390, 844


def fr(step, title, inner, notes=(), copy="", chips=()):
    return {"step": step, "title": title, "inner": inner, "notes": list(notes), "copy": copy, "chips": list(chips)}


def phone_box(inner):
    return (f'<div style="width: {PHONE_W}px; height: {PHONE_H}px; flex-shrink: 0; position: relative; overflow: hidden; border: 1px solid {HLS}; border-radius: 4px; box-sizing: content-box; background: {VOID}">'
            f'{inner}</div>')


def frame_cell(f):
    notes = "".join(f'<p style="margin: 0">{body(n, 12, INK2)}</p>' for n in f["notes"])
    copy = mono("copy: " + f["copy"], 10, INK3, 400, 0.4, False, "white-space: normal; overflow-wrap: anywhere") if f["copy"] else ""
    return (f'<div style="width: {PHONE_W + 2}px; display: flex; flex-direction: column; gap: 14px; flex-shrink: 0">{phone_box(f["inner"])}'
            f'<div style="display: flex; flex-direction: column; gap: 8px; padding: 0 2px">'
            f'<div style="display: flex; flex-direction: row; gap: 8px; align-items: center; flex-wrap: wrap">{mono(f["step"], 11, INK, 700, 2.52, True, "white-space: normal")}{"".join(f["chips"])}</div>'
            f'{heading(f["title"], 15, INK)}{notes}'
            f'<div style="padding-top: 6px; border-top: 1px solid {HLF}">{copy}</div></div></div>')


def bullets(items, size=12, color=INK2, gap=7):
    return col("".join(row(f'<span style="width: 4px; height: 4px; margin-top: {round(size * 0.6)}px; background: {INK3}; flex-shrink: 0"></span>' + body(t, size, color), 10, "flex-start") for t in items), gap)


def row_board(kicker, title, intro, frames, notes=None, notes_title="Notes"):
    n = len(frames)
    w = PAD * 2 + n * (PHONE_W + 2) + (n - 1) * GAP
    head = (f'<div style="padding: {PAD}px {PAD}px 0; display: flex; flex-direction: column; gap: 10px">'
            f'<div style="display: flex; flex-direction: row; gap: 12px; align-items: center; flex-wrap: wrap">{TAG}{mono(kicker, 10, INK3)}</div>'
            f'{heading(title, 32, INK, tag="h1")}<p style="margin: 0; max-width: 1100px">{body(intro, 15, INK2)}</p></div>')
    cells = "".join(frame_cell(f) for f in frames)
    nb = ""
    if notes:
        nb = (f'<div style="padding: 8px {PAD}px {PAD}px; display: flex; flex-direction: column; gap: 8px; max-width: 1400px">'
              f'{heading(notes_title, 15, INK)}{bullets(notes, 13)}</div>')
    inner = head + f'<div style="padding: 32px {PAD}px {24 if notes else PAD}px; display: flex; flex-direction: row; gap: {GAP}px; align-items: flex-start">{cells}</div>' + nb
    return w, inner


KICK = "BRIEF.md · sample: M. Reyes 172.5 LBS, D. Okafor 171.4 LBS, J. Cruz timing, S. Patel on the bench"


# =========================================================== P-TKS-01 find a timekeeper
def dim_frame(inner, where="flex-end", pad="0"):
    return frame(f'<div style="flex: 1; box-sizing: border-box; display: flex; flex-direction: column; justify-content: {where}; background: rgba(0,0,0,0.6); padding: {pad}">{inner}</div>')


def board_link(bid, label):
    """A link to another board, drawn UNDER a phone (N-3: never inside the phone mock-up)."""
    return f'<a href="{href(bid)}" style="display: inline-flex; align-items: center; min-height: 32px">{mono(label, 10, NEG, 700, 1.68)}</a>'


REL_A = "TIMED 4 OF YOUR MATCHES · 0 OF D. OKAFOR" + APOS + "S"
REL_B = "TIMED 4 OF M. REYES" + APOS + "S MATCHES · 0 OF YOURS"


@board("P-TKS-01-Find-Timekeeper.dc.html", "Proposed (Nov 30): Find a timekeeper, round 2: a queue of up to 3 asked one at a time (pre-pick, relation tags, standby, seat fallback, +5:00)")
def b01():
    # 1 · pre-pick while the challenge is pending (D-15)
    sent_vs = vs_card({"name": A, "init": "MR"}, {"name": B, "init": "DO"}, "left", 56)
    f1 = phone(top_bar("CHALLENGE", "Arena", "Back to the Arena")
               + col(row(mono("CHALLENGE SENT", 10, INK3, 700, 2.52) + mono("9:12 LEFT", 11, INK2, 700, 0.5, False), 8, "center", "space-between")
                     + heading(f"Waiting for {B}", 22, INK, tag="h1"), 6)
               + sent_vs
               + f'<div style="height: 1px; background: {HLF}; flex-shrink: 0"></div>'
               + col(heading("Pick your timekeeper now.", 17, INK, tag="h2") + para(f"We ask them the moment {B} accepts.", 13, INK2), 2)
               + search_field()
               + scroll(section("RECENT TIMEKEEPERS")
                        + cand(TK, ["ON THE MAT", "TIMED 4 OF YOUR MATCHES"], sel=True, n=1, right=live_pill())
                        + cand("R. Lima", ["OFFLINE", "TIMED 1 OF YOUR MATCHES"], sel=False)
                        + section("HERE NOW", mono("UPDATES LIVE", 10, INK3, 500, 1.68))
                        + cand(BENCH, [("ON THE MAT", INK2)], sel=False, right=live_pill()))
               + bottom_bar(mono(f"QUEUED: {TK.upper()} · ASKED WHEN {B.upper()} ACCEPTS", 10, INK3, 500, 1.12, True, "align-self: center")
                            + btn_sec("Cancel challenge", 48, color=INK2)),
               pad="55px 16px 30px 16px", gap=10)

    # 2 · the finder, both athletes (queue)
    f2 = phone(top_bar("FIND A TIMEKEEPER") + finder_head("9:58 TO FIND A TIMEKEEPER", sub=f"You challenged, you pick. {B} can ask too.")
               + weight_card() + search_field()
               + scroll(section("RECENT TIMEKEEPERS")
                        + cand(TK, ["ON THE MAT", REL_A], sel=True, n=1, right=live_pill())
                        + section("HERE NOW", mono("UPDATES LIVE", 10, INK3, 500, 1.68))
                        + cand(BENCH, [("ON THE MAT", INK2)], sel=True, n=2, right=live_pill())
                        + section("FRIENDS")
                        + cand("P. Shah", ["YOUR FRIEND"], sel=False, tags=[small_tag("NOT NEARBY", "ink")]))
               + bottom_bar(mono(f"2 OF YOUR 2 PICKS · {B.upper()} CAN ADD 1", 10, INK3, 500, 1.12, True, "align-self: center") + btn_red(f"Ask {TK} + 1", 56)),
               pad="55px 16px 30px 16px", gap=10)

    # 2b · own weight edit over 5.0 lbs asks a second tap (weight trace)
    field = (f'<label style="display: flex; flex-direction: column; gap: 8px">{mono("YOUR WEIGHT FOR THIS MATCH", 10, INK3, 500, 2.52)}'
             f'<span style="display: flex; flex-direction: row; align-items: center; gap: 10px">'
             f'<input type="text" inputmode="decimal" value="127.5" aria-label="Your weight for this match, in pounds" style="width: 140px; height: 64px; box-sizing: border-box; padding: 0 12px; margin: 0; font-family: {MONO}; font-weight: 700; font-size: 26px; color: {INK}; background: {VOID}; border: 1px solid {INK2}; border-radius: 3px; outline: none">'
             f'{mono("LBS", 12, INK2, 500, 2.52)}</span></label>')
    confirm = (f'<div role="alert" style="box-sizing: border-box; padding: 12px; display: flex; flex-direction: column; gap: 6px; border: 1px solid {AMBER_RULE}; border-left: 3px solid {AMBER}; border-radius: 3px">'
               f'{mono("BIG CHANGE", 10, AMBER, 700, 1.68)}{body(f"{A_W} to 127.5 lbs: that" + APOS + "s 45.0 lbs less. Save?", 15, INK, 500)}</div>')
    edit_sheet = (f'<div role="dialog" aria-modal="true" aria-label="Your weight for this match" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px 8px 0 0; padding: 22px 16px 30px; display: flex; flex-direction: column; gap: 16px">'
                  f'{heading("Your weight for this match", 20, INK, tag="h2")}'
                  f'{para(f"{B} sees the new weight. It counts for this match only; your profile weight doesn" + APOS + "t change.", 13, INK2)}'
                  f'{field}{confirm}{btn_red("Save 127.5 lbs", 56)}{btn_sec("Fix it", 48)}</div>')
    f2b = dim_frame(edit_sheet)

    # 3 · queue in flight, M. Reyes
    q3 = queue_card("Asking one at a time", [
        qrow(1, TK, "TIMED 4 OF YOUR MATCHES", "SEEN", "0:38"),
        qrow(2, BENCH, "ON THE MAT", "QUEUED"),
        qrow(3, "K. Mori", f"{B.upper()}" + APOS + "S PICK · SAME GYM", "QUEUED"),
    ], lead="1:00 each. If they say no or don" + APOS + "t answer, we ask the next one.")
    f3 = phone(top_bar("FIND A TIMEKEEPER") + finder_head("8:47 TO FIND A TIMEKEEPER") + weight_card() + q3
               + scroll(section("WHILE YOU WAIT") + para("Warm up. Lock your phone if you like: we" + APOS + "ll buzz you when someone says yes.", 13, INK2)),
               pad="55px 16px 30px 16px", gap=10)

    # 3b · D. Okafor, other path: a no and a lapse, two slots free
    q3b = queue_card("Asking one at a time", [
        qrow(1, TK, REL_B, "SAID NO"),
        qrow(2, BENCH, "ON THE MAT", "NO ANSWER", action=btn_small("Ask again", "Ask S. Patel again")),
        qrow(3, "K. Mori", "YOUR PICK · SAME GYM", "SENT", "0:52"),
    ], lead=f"{TK} said no. {BENCH} didn" + APOS + "t answer. 2 places free.")
    f3b = phone(top_bar("FIND A TIMEKEEPER")
                + finder_head("6:12 TO FIND A TIMEKEEPER", lead=f"{A} is picking a timekeeper. You can ask someone too.")
                + weight_card(B_W) + q3b
                + scroll(section("HERE NOW", mono("UPDATES LIVE", 10, INK3, 500, 1.68))
                         + cand("R. Lima", ["ON THE MAT", f"{A.upper()}" + APOS + "S FRIEND"], sel=True, right=live_pill()))
                + bottom_bar(btn_red("Add R. Lima", 56)),
                pad="55px 16px 30px 16px", gap=10)

    # 3c · round 4 (owner Q20, Dec 2): a first-time athlete sets up filming while waiting on Who's timing? (timekeeper mode)
    setup = (f'<section aria-label="Film your matches too" style="box-sizing: border-box; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px; flex-shrink: 0">'
             f'{row(ic("video", 20, INK) + heading("Film your matches too", 15, INK), 10)}'
             f'{para("Set it up now while you wait, so your phone is ready to film at the face-off. We ask for the camera and mic once.", 13, INK2)}'
             f'{btn_sec("Set up filming", 48)}'
             f'<div style="display: flex; justify-content: center">{link("Not now", 13, INK2, "Not now, set up filming later", "align-self: center")}</div></section>')
    f3c = phone(top_bar("FIND A TIMEKEEPER") + finder_head("8:47 TO FIND A TIMEKEEPER") + weight_card() + q3 + setup,
                pad="55px 16px 30px 16px", gap=10)

    # 4 · seated, with standby and the one no-blame swap (D-13)
    seated = (f'<section role="status" style="box-sizing: border-box; padding: 16px 14px 4px; display: flex; flex-direction: column; gap: 10px; background: {PLATE}; border: 1px solid {HLS}; border-top: 2px solid {INK}; border-radius: 3px; flex-shrink: 0">'
              f'{row(avatar(TK, 44, 13) + col(mono("TIMEKEEPER", 10, INK3, 500, 2.52) + heading(f"{TK} is timing", 20, INK, tag="h2") + subline(REL_A), 3, "flex: 1; min-width: 0"), 12)}'
              f'{para("Every match is filmed, so either of you can dispute the result.", 13, INK2)}'
              f'{link("Ask someone else instead", 13, INK, "Ask someone else instead of " + TK)}</section>')
    q4 = queue_card("Next up", [qrow(2, BENCH, "ON THE MAT", "STANDBY"), qrow(3, "K. Mori", f"{B.upper()}" + APOS + "S PICK · SAME GYM", "QUEUED")],
                    lead=f"{BENCH} is on standby until {TK} is ready.")
    f4 = phone(top_bar("FIND A TIMEKEEPER") + seated + q4 + weight_card()
               + f'<div style="flex: 1"></div>'
               + row(mono("OPENING THE FACE-OFF", 10, INK2, 700, 2.52) + ic("arrow_r", 14, INK2), 8, "center", "center"),
               pad="55px 16px 34px 16px", gap=12)

    # 5 · seat failure: next name asked automatically, both athletes keep READY
    vs5 = vs_card({"name": A, "init": "MR", "sub": ready_line("READY", True)}, {"name": B, "init": "DO", "sub": ready_line("READY", True)}, "left", 56)
    q5 = queue_card("Asking one at a time", [qrow(2, BENCH, "ON THE MAT", "SENT", "0:57"), qrow(3, "K. Mori", f"{B.upper()}" + APOS + "S PICK · SAME GYM", "QUEUED")])
    f5 = phone(top_bar("FIND A TIMEKEEPER")
               + toast(f"{TK} can" + APOS + f"t film. We asked {BENCH}.", "You both stay ready. Nothing to tap.", AMBER)
               + vs5 + q5 + weight_card()
               + f'<div style="flex: 1"></div>',
               pad="55px 16px 30px 16px", gap=12)

    # 6 · nobody here: search, pull to refresh, then Keep looking or leave
    ptr = row(ic("refresh", 14, INK3) + mono("PULL TO REFRESH", 10, INK3, 500, 1.68), 6, "center", "center", "height: 28px; flex-shrink: 0")
    empty = lambda t: f'<p style="margin: 0; padding: 10px 0; border-top: 1px solid {HLF}; border-bottom: 1px solid {HLF}">{body(t, 13, INK2)}</p>'
    f6 = phone(top_bar("FIND A TIMEKEEPER") + ptr + finder_head("1:48 TO FIND A TIMEKEEPER", urgent=True)
               + search_field(value="Sil")
               + scroll(section("SEARCH RESULTS")
                        + cand("A. Silva", ["MEMBER"], sel=False, tags=[small_tag("NOT NEARBY", "ink")])
                        + section("RECENT TIMEKEEPERS") + empty("Nobody who timed for you is here.")
                        + section("HERE NOW", mono("UPDATES LIVE", 10, INK3, 500, 1.68)) + empty("Nobody nearby is live right now."))
               + bottom_bar(para("Nobody here? When the clock runs out you can keep looking for 5 more minutes.", 13, INK2) + btn_sec("Leave match", 48, color=INK2)),
               pad="55px 16px 30px 16px", gap=10)

    # 7 · 0:00: keep looking once
    end_sheet = (f'<div role="dialog" aria-modal="true" aria-label="No timekeeper yet" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px; padding: 24px 16px; display: flex; flex-direction: column; gap: 16px">'
                 f'{calm_chip("0:00 TO FIND A TIMEKEEPER", True)}'
                 f'{heading("No timekeeper yet", 20, INK, tag="h2")}'
                 f'{para("Keep looking for 5 more minutes, or cancel. A cancelled match won" + APOS + "t count for either of you.", 14, INK2)}'
                 f'{col(btn_red("Keep looking (+5:00)", 56) + btn_sec("Cancel match", 48, color=INK2), 10)}</div>')
    f7 = dim_frame(end_sheet, "center", "0 16px")

    frames = [
        fr("1 · CHALLENGER (M. REYES), CHALLENGE PENDING", "Pre-pick while D. Okafor decides", f1,
           ["D-15: the Arena sent state shows RECENT and HERE NOW. Ticks build the queue now; the first ask fires the moment D. Okafor accepts. A recent timekeeper is pre-ticked only if they are here now (REVIEW-3 #12): J. Cruz is on the mat, R. Lima is offline, so only J. Cruz is ticked.",
            "No red primary here: ticking is the action and Cancel challenge is secondary. TK-AR2 becomes this line."],
           "CHALLENGE SENT · Waiting for D. Okafor · Pick your timekeeper now. · We ask them the moment D. Okafor accepts. · QUEUED: J. CRUZ · ASKED WHEN D. OKAFOR ACCEPTS · Cancel challenge",
           [dtag("D-15")]),
        fr("2 · CHALLENGER (M. REYES)", "Who's timing? Pick up to 3", f2,
           ["One screen for both athletes. The queue box shows the order (1, 2). Each athlete adds to one shared queue of 3; at most 2 come from one athlete, so M. Reyes's 2 picks leave 1 for D. Okafor (fixes one athlete picking the timekeeper).",
            "Relation tags on every row, from this athlete's side (D-13). Search reaches the server: 3 or more letters, rate limited, anyone who blocked either athlete is left out. A result with no nearby location tag is tagged NOT NEARBY on both phones (M-13), in neutral ink (round 4: information, not a pending state, so not amber).",
            "The deadline chip is amber always, never Signal Red (shipped DeadlineChip). Own weight is information only, in mono (round 4, C10: no longer 30 px Bebas, which is reserved for 40 px and up); Ready at 172.5 lbs on the face-off confirms it."],
           "Who's timing? · Pick up to 3. We ask them one at a time. · You challenged, you pick. D. Okafor can ask too. · 9:58 TO FIND A TIMEKEEPER · Search by name (3+ letters) · TIMED 4 OF YOUR MATCHES · 0 OF D. OKAFOR'S · YOUR FRIEND · NOT NEARBY · 2 OF YOUR 2 PICKS · D. OKAFOR CAN ADD 1 · Ask J. Cruz + 1",
           [dtag("D-1"), dtag("D-13")]),
        fr("2b · ATHLETE", "Not my weight? Edit, over 5.0 lbs", f2b,
           ["Weight trace (owner, Dec 1): a change of more than 5.0 lbs asks a second tap with both numbers, so a typo (127.5 for 172.5) cannot slip through. Under 5.0 lbs, Save is one tap. The match weight minus the profile weight is stored per match for admin review.",
            "The edit changes this match's rated weight (reweigh_for_match), not the profile."],
           "Your weight for this match · BIG CHANGE · 172.5 to 127.5 lbs: that's 45.0 lbs less. Save? · Save 127.5 lbs · Fix it",
           [dtag("TRACE")]),
        fr("3 · CHALLENGER (M. REYES)", "The queue, one ask at a time", f3,
           ["The server keeps one open ask per match (shipped request_already_open and _tk_busy_as unchanged), so other matches at the gym are never starved and there are no accept races or withdrawal notices.",
            "Each ask has 1:00 (was 2:00). SEEN means the sheet was opened (opened_at on the ask). On a no or a lapse the next name is asked automatically, with no tap. Push is live on prod, so the buzz copy stays."],
           "Asking one at a time · 1:00 each. If they say no or don't answer, we ask the next one. · SEEN 0:38 · QUEUED · D. OKAFOR'S PICK · WHILE YOU WAIT · Warm up. Lock your phone if you like: we'll buzz you when someone says yes.",
           [dtag("D-1")]),
        fr("3b · OTHER ATHLETE (D. OKAFOR), ANOTHER PATH", "A no and a lapse free 2 places", f3b,
           ["Same queue, tags from D. Okafor's side. J. Cruz said no and S. Patel didn't answer, so 2 places are free: either athlete can add someone (still at most 2 picks from one athlete). The added name goes to the end of the queue.",
            "All row states on this board: QUEUED, SENT, SEEN, TIMING, SAID NO, NO ANSWER, STANDBY.",
            "Round 4 (B-49, review #9): a NO ANSWER row carries Ask again (secondary, 44 px). It puts the person back at the end of the queue once per match; a second re-add is refused already_asked. The re-add counts toward the 3 live entries and toward the adder's 2 picks. SAID NO rows have no Ask again."],
           "M. Reyes is picking a timekeeper. You can ask someone too. · TIMED 4 OF M. REYES'S MATCHES · 0 OF YOURS · SAID NO · NO ANSWER · SENT 0:52 · J. Cruz said no. S. Patel didn't answer. 2 places free. · M. REYES'S FRIEND · Add R. Lima · Ask again",
           [dtag("D-1"), corner_tag("ROUND 4 · B-49", "ink")]),
        fr("3c · ATHLETE, FILMING NOT SET UP", "Set up filming while you wait", f3c,
           ["Owner Q20 (Dec 2), as corrected by the orchestrator: this is the ATHLETES' one-time filming set-up (camera and mic), not the timekeeper's. In timekeeper mode both athletes sit idle here while the queue runs, so an athlete whose phone has no recording consent or camera permission is offered the one-time filming set-up now: Set up filming opens the shipped Before you film sheet (Allow and film), then the OS camera and microphone prompts. The face-off film card then arrives already ON (P-TKS-03 frame 1).",
            "Shown only when set-up is missing, once per match; Not now hides it and the face-off card offers it again (P-TKS-03 frame 1b). Two-athlete mode has no waiting step, so it keeps the set-up at the film card. The timekeeper's own camera and microphone are asked right after Accept (P-TKS-02 frame 3)."],
           "Film your matches too · Set it up now while you wait, so your phone is ready to film at the face-off. We ask for the camera and mic once. · Set up filming · Not now",
           [corner_tag("ROUND 4 · A5 (Q20)", "ink")]),
        fr("4 · EITHER ATHLETE", "Seated: J. Cruz is timing", f4,
           ["J. Cruz accepted. The seated card keeps the relation tag. Round 4 (C7): the card no longer says dispute for 30 min (the server window is 24 h); it says only that every match is filmed, so either athlete can dispute the result.",
            "Either athlete may tap Ask someone else instead once per match, before Start, without giving a reason: J. Cruz is told the athletes asked someone else, and the next name is asked (D-13). No approval step.",
            "S. Patel, next in the queue, is on standby until J. Cruz's seat shows READY or 60 s pass (board P-TKS-02, frame 2b). Both athletes move to the face-off on their own; nobody taps here."],
           "TIMEKEEPER · J. Cruz is timing · TIMED 4 OF YOUR MATCHES · 0 OF D. OKAFOR'S · Every match is filmed, so either of you can dispute the result. · Ask someone else instead · Next up · S. Patel is on standby until J. Cruz is ready. · STANDBY · OPENING THE FACE-OFF",
           [dtag("D-13"), board_link("P-TKS-03-Athlete-Faceoff", "CONTINUES ON P-TKS-03")]),
        fr("5 · BOTH ATHLETES, BACK IN THE FINDER", "The seat fails: the next name is asked", f5,
           ["J. Cruz denied the camera, failed the consent check, or was away for 30 s before Start. The athletes are not sent back to an empty picker: the next queued name (S. Patel, on standby) is asked at once, with no tap, and both athletes keep their READY. They return to the face-off when S. Patel accepts.",
            "Replaces shipped TK-D1 (\"{name} left. Pick a new timekeeper.\") when the queue still has a name; with an empty queue TK-D1 stays."],
           "J. Cruz can't film. We asked S. Patel. · You both stay ready. Nothing to tap. · READY · SENT 0:57 · QUEUED",
           []),
        fr("6 · ATHLETE", "Nobody here: search, refresh, keep looking", f6,
           ["No code and no QR in timekeeper mode (owner, D-2 dropped; PM8 stands). What is left: the server search (3+ letters), pull to refresh (the list also updates live), Keep looking (+5:00) at 0:00, or leave.",
            "At 2:00 or less the chip turns bold with the full amber rule, still amber (shipped rule)."],
           "PULL TO REFRESH · 1:48 TO FIND A TIMEKEEPER · SEARCH RESULTS · NOT NEARBY · Nobody who timed for you is here. · Nobody nearby is live right now. · Nobody here? When the clock runs out you can keep looking for 5 more minutes. · Leave match",
           [dtag("D-2 DROPPED")]),
        fr("7 · BOTH ATHLETES", "0:00: keep looking once", f7,
           ["Shown to both athletes at 0:00 instead of cancelling straight away. Keep looking adds 5:00 once per match; either athlete can take it. At the second expiry the match cancels as today (no contest, no rating)."],
           "0:00 TO FIND A TIMEKEEPER · No timekeeper yet · Keep looking for 5 more minutes, or cancel. A cancelled match won't count for either of you. · Keep looking (+5:00) · Cancel match",
           [dtag("D-4")]),
    ]
    return row_board(KICK, "Find a timekeeper (athletes)",
                     "Round 2 (Dec 1). Both athletes build one queue of up to 3 names, starting while the challenge is still pending. We ask them one at a time, 1:00 each, and move to the next name on our own. Every row says how the person relates to each athlete. If the seated timekeeper can't film, the next name is asked and nobody loses their READY. No match code: search, refresh and one +5:00.",
                     frames)


# =========================================================== P-TKS-02 the asked person
def matchup():
    """The asked person's matchup: the shared VS fight card, no you-side, no weights (W1)."""
    return vs_card({"name": A, "init": "MR"}, {"name": B, "init": "DO"}, None, 112, stack=True)


COMMIT = "Film in portrait, run the clock, record the result. About 15 minutes, including the upload. Keep the app open until the upload finishes."
# Shipped AI_CONSENT_COPY.timekeeperBody (apps/mobile/lib/moderation/moderation-copy.ts), verbatim: it already names no
# vendors, and it keeps the third-party AI disclosure that App Review 5.1.2(i) needs.
CONSENT = ("As timekeeper, you film this match. The video is uploaded to verify the result, protect against fraud and keep the "
           "rankings fair, and to make highlights and promotional content. We may use third-party AI services to analyse it.")


def ask_sheet(consent_due=True, timer="0:52"):
    """consent_due: this account's timekeeper consent version is not current (M-11), not "first time"."""
    consent, must = "", ""
    if consent_due:
        consent = (f'<div style="display: flex; flex-direction: column; gap: 6px; padding: 12px; border: 1px solid {HL}; border-radius: 3px">'
                   f'{row(ic("video", 15, INK2) + mono("BEFORE YOU FILM", 10, INK2, 700, 2.52), 8)}'
                   f'{para(CONSENT, 12, INK2)}'
                   f'<a href="#" style="align-self: flex-start; min-height: 44px; display: inline-flex; align-items: center; color: {INK}">{body("Read the Privacy Policy", 12, INK, extra="text-decoration: underline")}</a></div>')
        must = para("To timekeep, you need to allow this. Decline if you" + APOS + "d rather not.", 12, INK3, "text-align: center")
    primary = "Accept and film" if consent_due else "Accept"
    btns = (f'<div style="display: flex; gap: 12px">{btn_sec("Decline", 56, aria="Decline timekeeping", extra="flex: 1 1 0")}'
            f'{btn_red(primary, 56, extra="flex: 2 1 0")}</div>')
    m, s = timer.split(":")
    return (f'<div role="dialog" aria-modal="true" aria-label="Timekeep this match?" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px; padding: 22px 16px; display: flex; flex-direction: column; gap: 14px">'
            f'{row(mono(f"{A.upper()} ASKED YOU", 10, INK2, 700, 2.52) + f"<span role=\"timer\" aria-label=\"{int(m)} minute {int(s)} seconds to answer\">{mono("ANSWER IN " + timer, 13, INK, 700, 0.5, False)}</span>", 10, "center", "space-between")}'
            f'{heading("Timekeep this match?", 22, INK, tag="h1")}'
            f'{matchup()}'
            f'{row(corner_tag("6 MIN MATCH", "ink"), 10)}'
            f'{para(COMMIT, 14, INK)}'
            f'{consent}{btns}{must}</div>')


def tab_header(rating="1,482", live=True):
    """Shipped tab root header (jits-1ez5): wordmark, hairline rule, the athlete's own rating (opens Your numbers),
    then the status chip and the bell. The rating is the viewer's own, on Home, outside any match.
    live=False draws the shipped offline chip (header-chip-model.ts kind "offline", tone neutral): the hollow ring glyph,
    an ink-3 outline and ink-3 caps text, no green. Its visible lead is the shipped GO LIVE (or GO LIVE · n with people
    on the mat); its accessibility label starts "Live status:" and is never exactly "Go live" (harness rule)."""
    if live:
        chip = (f'<span style="height: 28px; box-sizing: border-box; padding: 0 8px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid {HLS}; border-radius: 2px">'
                f'{dot(GREEN, 7)}{mono("LIVE", 10, GREEN, 700, 1.68)}</span>')
    else:
        chip = (f'<a href="#" aria-label="Live status: offline. Go live" style="min-height: 44px; display: inline-flex; align-items: center">'
                f'<span style="height: 28px; box-sizing: border-box; padding: 0 8px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid {INK3}; border-radius: 2px">'
                f'<span aria-hidden="true" style="width: 8px; height: 8px; box-sizing: border-box; border-radius: 4px; border: 1.5px solid {INK3}; flex-shrink: 0"></span>'
                f'{mono("GO LIVE", 10, INK3, 700, 1.68)}</span></a>')
    bell = f'<a href="#" aria-label="Notifications" style="width: 44px; height: 44px; display: flex; align-items: center; justify-content: center">{ic("bell", 20, INK)}</a>'
    left = row(f'<span style="font-family: {BEBAS}; font-size: 26px; line-height: 30px; letter-spacing: 1px; color: {INK}">ELO RATED</span>'
               + f'<span aria-hidden="true" style="width: 1px; height: 20px; background: {HLS}"></span>'
               + f'<a href="#" aria-label="Your rating {rating.replace(",", "")}" style="height: 44px; display: flex; align-items: center">{mono(rating, 16, INK, 700, 0, False)}</a>', 10)
    return row(left + row(chip + bell, 8), 12, "center", "space-between", "height: 56px; flex-shrink: 0")


def home_stub():
    """The rest of Home, unchanged: plain solid shipped-card stand-ins, no label inside the phone (N-3)."""
    card = lambda h: f'<div aria-hidden="true" style="height: {h}px; flex-shrink: 0; background: {PANEL}; border: 1px solid {HLF}; border-radius: 4px"></div>'
    return card(180) + card(120) + card(120)


def home(banner):
    return phone(tab_header() + banner + home_stub(), pad="47px 16px 34px 16px", gap=14)


def banner(kicker, text, right, tone=AMBER, icon="stopwatch"):
    return (f'<section aria-label="Timekeeper request" style="box-sizing: border-box; padding: 8px 4px 8px 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; background: {PLATE}; border: 1px solid {HLS}; border-top: 2px solid {tone}; border-radius: 3px; flex-shrink: 0">'
            f'{ic(icon, 18, tone)}<span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">{mono(kicker, 10, INK3, 700, 1.68, True, "white-space: normal")}{body(text, 13, INK, 500)}</span>'
            f'{right}</section>')


@board("P-TKS-02-Timekeeper-Ask.dc.html", "Proposed (Nov 30): The asked person, round 2 (consent by version, about 15 minutes, standby, mic denied, reopen from Home, challenge without rating)")
def b02():
    f1 = dim_frame(ask_sheet(True), "center", "0 12px")
    f2 = dim_frame(ask_sheet(False, "0:41"), "center", "0 12px")

    f2b = home(banner("STANDBY", f"{TK} is timing. You" + APOS + f"re next if {TK} can" + APOS + "t.",
                      btn_small("Not now", "Leave the standby")))
    f2c = phone(tab_header() + toast("Not needed this time", "The athletes went with someone else. Thanks for being up for it. You" + APOS + "re still live, so you can be asked for the next match.", HLS) + home_stub(),
                pad="47px 16px 34px 16px", gap=14)
    # 2d · round 4 (C11): the seated timekeeper's seat failed; shipped TK-K17 gains the reason
    # drawn as the NOT-LIVE-going-in variant (review R1): no still-live line, a secondary Go live in the toast
    t2d = (f'<div role="status" style="display: flex; flex-direction: column; gap: 10px; background: {PLATE}; border: 1px solid {HLS}; border-top: 2px solid {AMBER}; border-radius: 4px; padding: 12px 14px; flex-shrink: 0">'
           f'<div style="display: flex; flex-direction: column; gap: 2px">{heading("You" + APOS + "re no longer timekeeping this match.", 13, INK)}'
           f'<p style="margin: 2px 0 0">{body("You were away from ELO RATED for more than 30 s before the start, so we asked the next person. Nothing counts against you.", 12, INK2)}</p></div>'
           f'{btn_sec("Go live", 44)}</div>')
    f2d = phone(tab_header(live=False) + t2d + home_stub(), pad="47px 16px 34px 16px", gap=14)

    def perm(icons, kicker, title, text, foot):
        tiles = "".join(f'<span style="width: 64px; height: 64px; box-sizing: border-box; border: 1px solid {c}; border-radius: 3px; display: flex; align-items: center; justify-content: center">{ic(n, 30, col_)}</span>' for n, c, col_ in icons)
        return phone(top_bar("TIMEKEEPER", "Leave", "Stop timekeeping")
                     + f'<div style="flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 22px">{row(tiles, 12)}'
                       f'{mono(kicker, 10, INK2, 700, 2.52)}{heading(title, 24, INK, tag="h1")}{para(text, 14, INK2)}</div>' + foot,
                     pad="55px 16px 34px 16px", gap=16)

    status_box = lambda t: f'<div role="status" style="height: 64px; display: flex; align-items: center; justify-content: center">{mono(t, 10, INK2, 700, 2.52)}</div>'
    who = "YOU" + APOS + "RE TIMING " + A.upper() + " VS " + B.upper()
    f3 = perm([("video", HLS, INK), ("mic", HLS, INK)], who, "Allow the camera and microphone so the match can start on time.",
              "You film the match in portrait, with sound. Your phone asks twice now: camera, then microphone.", status_box("YOUR PHONE IS ASKING"))
    f3b = perm([("video", HLS, INK), ("mic_off", AMBER_RULE, AMBER)], who, "Camera on. Microphone off.",
               "You" + APOS + "ll film without sound. Fine to start.",
               col(para("To film with sound next time, allow the microphone for ELO RATED in Settings after the match.", 12, INK3, "text-align: center") + status_box("OPENING THE FACE-OFF"), 8))

    f4 = home(banner("TIMEKEEPER REQUEST · 0:40", f"{A} asked you to timekeep", btn_small("Open", "Open the timekeeper request")))

    # 5 · incoming challenge without a rating (REVIEW-3 #23, D-11)
    ch = (f'<div role="dialog" aria-modal="true" aria-label="Incoming challenge" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px; padding: 24px 16px; display: flex; flex-direction: column; gap: 18px">'
          f'{row(mono("INCOMING CHALLENGE", 10, INK3, 700, 2.52) + mono("9:41", 13, INK, 700, 0.5, False), 10, "center", "space-between")}'
          f'{row(avatar(A, 88, 22) + col(bebas(A.upper(), 44) + mono(f"{A_W} LBS", 12, INK2, 500, 1.12), 8, "flex: 1; min-width: 0"), 16)}'
          f'{para("Accept and we ask " + A + APOS + "s timekeeper pick straight away. You can add one too.", 14, INK)}'
          f'{para("Leave any time before the start; nothing counts.", 13, INK2)}'
          f'<div style="display: flex; gap: 12px">{btn_sec("Decline", 56, extra="flex: 1 1 0")}{btn_red("Accept", 56, extra="flex: 2 1 0")}</div>'
          f'{btn_ghost("Later", 44)}</div>')
    f5 = dim_frame(ch, "center", "0 12px")

    frames = [
        fr("1 · ASKED PERSON (J. CRUZ), CONSENT NOT CURRENT", "Who asks, what it commits, Accept and film", f1,
           ["Shown whenever this account's timekeeper consent version is not current (first time, or the text changed since): consent text on the sheet and the button names it, so one tap records consent and accepts (App Review 5.1.2(i)). The face-off consent gate stays as a fallback.",
            "Refusing consent means you cannot timekeep, said plainly under the buttons. Consent at sign-up is not drawn (needs legal).",
            "1:00 to answer (the queue's ask). One honest duration, said once: About 15 minutes, including the upload. No rating line."],
           "M. REYES ASKED YOU · ANSWER IN 0:52 · Timekeep this match? · 6 MIN MATCH · " + COMMIT + " · BEFORE YOU FILM · Accept and film · Decline · To timekeep, you need to allow this. Decline if you'd rather not.",
           [dtag("D-5")]),
        fr("2 · ASKED PERSON, CONSENT CURRENT", "Plain Accept", f2,
           ["Same sheet without the consent block or the must-allow line: plain Accept. Decline is one tap; only within 2 s of the sheet opening does it ask Decline? first (anti mis-tap). A no or a lapse moves the queue to the next name."],
           "ANSWER IN 0:41 · Accept · Decline", []),
        fr("2b · NEXT IN THE QUEUE (S. PATEL)", "Standby: you're next if J. Cruz can't", f2b,
           ["The next queued person is told they are on standby until J. Cruz's seat shows READY or 60 s pass. If the seat fails, they get the normal request sheet (frame 1 or 2) with no extra step. When J. Cruz is READY, the standby ends with a quiet toast and nothing to tap.",
            "Not now takes S. Patel out of the queue, and the next queued name (if any) becomes standby at once (designer assumption, for the owner). Home below the banner is unchanged."],
           "STANDBY · J. Cruz is timing. You're next if J. Cruz can't. · Not now · (released) Not needed this time. J. Cruz is timing this one. Thanks for being up for it. You're still live, so you can be asked for the next match.", []),
        fr("2c · SEATED TIMEKEEPER (J. CRUZ), AFTER A SWAP", "Released by Ask someone else instead", f2c,
           ["An athlete used the one no-blame swap (D-13) before Start. J. Cruz is released with a toast that names nobody and gives no reason, and returns to Home. This is the one release notice the queue keeps: it happens at most once per match, after he was seated and may be setting up, so he must be told. Wording for the owner to confirm.",
            "Round 4 (D nit): the toast ends with a next step and drops the bare All set. title. Drawn: the live-going-in variant.",
            "Rule (review R1): the next step depends on whether he was live in the Arena when he entered the match. Live going in: You\'re still live, so you can be asked again (no Go live). Not live going in: no still-live line; a secondary Go live (the shipped Arena live toggle) instead.",
            "Home below the toast is unchanged."],
           "Not needed this time · The athletes went with someone else. Thanks for being up for it. · (live going in) You're still live, so you can be asked for the next match. · (not live going in) Go live (secondary)", [dtag("D-13")]),
        fr("2d · SEATED TIMEKEEPER (J. CRUZ), SEAT FAILED", "Told why the seat ended", f2d,
           ["Round 4 (C11): shipped TK-K17 (You're no longer timekeeping this match.) exits to Home with no reason. It now says why, in one line: away for more than 30 s before the start (drawn), Camera access is off (P-TKS-05 frame 5 shows that one in full), camera not ready in time (seat_failed: present but no ready camera within the window), or consent refused (consent_refused). Each has its own one-line reason in the copy below and ends Nothing counts against you. Drawn: the not-live-going-in variant, with a secondary Go live; the header shows the shipped offline chip (ring, ink-3, GO LIVE), not LIVE.",
            "Rule (review R1): the next step depends on whether he was live in the Arena when he entered the match. Live going in: You\'re still live, so you can be asked again (no Go live). Not live going in: no still-live line; a secondary Go live (the shipped Arena live toggle) instead.",
            "Never names the athletes' choice: the no-blame swap keeps its own toast (frame 2c)."],
           "You're no longer timekeeping this match. · You were away from ELO RATED for more than 30 s before the start, so we asked the next person. Nothing counts against you. · (camera_denied) Camera access is off for ELO RATED, so we asked the next person. · (seat_failed, camera not ready) Your camera wasn't ready in time, so we asked the next person. · (consent_refused) Recording wasn't allowed, so we asked the next person. · every variant ends: Nothing counts against you. · (live going in) + and you're still live. · (not live going in) Go live (secondary)",
           [corner_tag("ROUND 4 · C11", "ink")]),
        fr("3 · TIMEKEEPER", "Right after Accept: camera and microphone", f3,
           ["Asked now, before the face-off, so the no-contest clock never runs during OS prompts. The iOS prompts open over this explainer by themselves: no in-app button, only the 2 OS taps. Already granted: skipped."],
           "YOU'RE TIMING M. REYES VS D. OKAFOR · Allow the camera and microphone so the match can start on time. · You film the match in portrait, with sound. Your phone asks twice now: camera, then microphone. · YOUR PHONE IS ASKING", []),
        fr("3b · TIMEKEEPER, MICROPHONE DENIED", "Films without sound", f3b,
           ["Camera allowed, microphone denied: shipped capture still records, without audio. The face-off opens on its own; the seat counts as READY. The reel will have no sound and no beeps for audio sync.",
            "Round 4 (B1, Settings trap): no Turn on sound in Settings link. Sound is optional, and a trip to iOS Settings backgrounds the app (AWAY, then a seat failure after 30 s) and iOS ends an app whose privacy permission changes, so the link could only cost him the seat. One quiet line says how to add sound after the match.",
            "Camera denied: no Open Settings errand either. The seat ends at once with the reason Camera access is off, the next queued name is asked, and the athletes keep READY (P-TKS-05 frame 5, P-TKS-01 frame 5)."],
           "Camera on. Microphone off. · You'll film without sound. Fine to start. · To film with sound next time, allow the microphone for ELO RATED in Settings after the match. · OPENING THE FACE-OFF", [corner_tag("ROUND 4 · B1", "ink")]),
        fr("4 · ASKED PERSON", "Reopen from Home until it lapses", f4,
           ["Dismissed the sheet or missed the push? A banner under the shipped tab header reopens it while the 1:00 ask is open. It goes when the ask lapses or is answered. No Timekeep a match code entry (D-2 dropped). Home below the banner is unchanged."],
           "TIMEKEEPER REQUEST · 0:40 · M. Reyes asked you to timekeep · Open", []),
        fr("5 · CHALLENGED ATHLETE (D. OKAFOR)", "Incoming challenge, no rating", f5,
           ["The shipped prompt without ELO {n} in the challenger meta (D-11 extended to the prompt): name and stated weight only. Adds that leaving before the start costs nothing.",
            "M. Reyes pre-picked a timekeeper while the challenge was pending (D-15), so the helper line says the ask fires on accept. With nothing pre-picked it falls back to the corrected TK-AR1: Accept, then one of you asks a timekeeper."],
           "INCOMING CHALLENGE · M. REYES · 172.5 LBS · Accept and we ask M. Reyes's timekeeper pick straight away. You can add one too. · (no pre-pick) Accept, then one of you asks a timekeeper. · Leave any time before the start; nothing counts. · Decline · Accept · Later",
           [dtag("D-11")]),
    ]
    return row_board(KICK, f"The asked person ({TK}'s phone)",
                     "Round 2 (Dec 1). The sheet says who is asking and what timing involves, in one honest duration. Consent shows whenever the consent version is not current. Camera and microphone are allowed straight after accepting. The next person in the queue waits on standby. A missed ask can be reopened from Home. The challenged athlete's prompt shows no rating.",
                     frames)


# =========================================================== P-TKS-03 athlete face-off
def face_plate(my_ready=False, opp_ready=False):
    """Matchup plate: the shared VS fight card, you on the left with your own weight; no rating (A11)."""
    mine = mono(f"{A_W} LBS", 11, INK2, 500, 0, False)
    st = lambda r: ready_line("READY" if r else "NOT READY", r)
    return vs_card({"name": A, "init": "MR", "sub": mine + st(my_ready)}, {"name": B, "init": "DO", "sub": mono("OPPONENT", 10, INK3, 500, 1.68) + st(opp_ready)}, "left", 84)


SEAT = {"NOT READY": False, "READY": True, "AWAY": False}


def seat(state="READY"):
    """The timekeeper seat (mirrors gen_2.py): the footer slot of the matchup plate. Same words as the athletes
    (ready_line): READY (ink check), NOT READY (amber dot), AWAY (amber dot, one missed 15 s heartbeat or the 30 s
    background grace). Source: the presence heartbeat's camera_ready boolean. The name truncates first; the state never
    truncates. Never shows the weight hold."""
    nm = mono(TK, 12, INK, 700, 1.12, True, "overflow: hidden; text-overflow: ellipsis; min-width: 0")
    return (f'<div role="group" aria-label="Timed by {TK}, {state.lower()}" style="height: 40px; flex-shrink: 0; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; background: {PLATE}; border-top: 1px solid {HLF}">'
            f'<span aria-hidden="true" style="width: 24px; height: 24px; box-sizing: border-box; border-radius: 2px; border: 1px solid {HLS}; background: {BRIGHT}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-family: {MONO}; font-weight: 700; font-size: 10px; color: {INK}">JC</span>'
            f'<span style="flex: 1; min-width: 0; display: flex; flex-direction: row; align-items: baseline; gap: 6px; overflow: hidden">{mono("TIMED BY", 10, INK3, 500, 1.68)}{nm}</span>'
            f'<span style="flex-shrink: 0">{ready_line(state, SEAT[state], state == "AWAY")}</span></div>')


def plate_group(my_ready=False, opp_ready=False, seat_state="READY"):
    """One component (mirrors gen_2.py matchup()): the VS plate with the timekeeper seat as its footer slot."""
    return f'<div style="display: flex; flex-direction: column; flex-shrink: 0">{face_plate(my_ready, opp_ready)}{seat(seat_state)}</div>'


def flag_link():
    """W3: the optional flag, a small text link by the opponent's weight, never a full-width button (44 px tap height)."""
    return (f'<a href="#" aria-label="Question the opponent{APOS}s weight" style="min-height: 44px; display: inline-flex; align-items: center; color: {INK2}">'
            f'{body("Opponent" + APOS + "s weight looks off?", 12, INK2, 500, "text-decoration: underline; text-underline-offset: 3px")}</a>')


def gap_strip(apart="1.1", division="SAME DIVISION", note=None):
    """A28 (B-2), mirrors gen_2.py: the shipped gap strip (faceoff-body.tsx: {n} LBS APART · {division}) and TK-WG1,
    without points. TK-WG1 only when the division gap is above 0 (shipped rule)."""
    if note is None:
        note = division != "SAME DIVISION"
    n = body("Weight gap: the heavier athlete is favoured.", 12, INK2) if note else ""
    return (f'<div style="display: flex; flex-direction: column; gap: 4px; padding: 8px 0 10px; border-top: 1px solid {HLF}">'
            f'{mono(apart + " LBS APART · " + division, 10, INK2, 700, 1.68)}{n}</div>')


def amber_tag(t):
    return (f'<span style="display: inline-flex; align-items: center; height: 22px; box-sizing: border-box; padding: 0 8px; border: 1px solid {AMBER_RULE}; border-radius: 2px; '
            f'font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 1.68px; text-transform: uppercase; color: {AMBER}; white-space: nowrap">{q(t)}</span>')


def opp_weight(w=B_W, tag="", line="", apart="1.1", division="SAME DIVISION", tag_tone="amber"):
    """The opponent's stated weight, information only (W2), with the optional flag link (W3), then the A28 gap strip
    (mirrors gen_2.py opp_block). tag: an amber tag beside the flag (UPDATED, 8.0 LBS UNDER PROFILE); line: one prose line."""
    wt = mono(f"{B.upper()} · {w} LBS", 12, INK, 700, 1.12)
    tg = f'<div style="display: flex; padding-top: 6px">{amber_tag(tag) if tag_tone == "amber" else small_tag(tag, "ink")}</div>' if tag else ""  # round 4 (D nit): UNDER PROFILE is information, neutral
    mid = f'{tg}<div style="display: flex; align-items: center; justify-content: flex-end">{flag_link()}</div>'
    ln = f'<p style="margin: 0; padding-bottom: 4px">{body(line, 13, INK, 500)}</p>' if line else ""
    return (f'<section aria-label="Opponent weight" style="display: flex; flex-direction: column; padding: 10px 12px 0; border: 1px solid {HL}; border-radius: 3px; flex-shrink: 0">'
            f'{row(mono("THEIR STATED WEIGHT", 10, INK3, 500, 1.68) + wt, 8, "center", "space-between")}{ln}{mid}{gap_strip(apart, division)}</section>')


def film_switch(on):
    """The one app switch (apps/mobile/components/ui/switch.tsx switchColors): ink track when on, ink-3 track when off,
    Void thumb. Never Signal Red, never Gain Green. Round 4 (C6): never drawn dimmed; after Ready the card shows a state
    line instead of a locked switch."""
    track, side = (INK, "right") if on else (INK3, "left")
    return (f'<span role="switch" aria-checked="{"true" if on else "false"}" aria-label="Film from your phone too" style="width: 51px; height: 31px; flex-shrink: 0; box-sizing: border-box; border-radius: 16px; background: {track}; position: relative">'
            f'<span style="position: absolute; {side}: 2px; top: 2px; width: 27px; height: 27px; border-radius: 14px; background: {VOID}"></span></span>')


def cam_thumb(w=54):
    """Round 4 (C1): the live 9:16 camera preview inside the film card, so filming reads as a physical set-up step.
    The recorder mounts and warms here, before Start (jits-2zpe), exactly as the shipped ready-step card does."""
    h = round(w * 16 / 9)
    return (f'<div aria-label="Your camera preview" style="width: {w}px; height: {h}px; flex-shrink: 0; position: relative; box-sizing: border-box; border: 1px solid {HLS}; border-radius: 3px; background: #000000; display: flex; align-items: center; justify-content: center">'
            f'<span style="font-family: {MONO}; font-weight: 500; font-size: 10px; line-height: 13px; letter-spacing: 1px; text-transform: uppercase; color: rgba(232,237,242,0.45)">Cam</span></div>')


def film_card(state="on", locked=False, opp="D. OKAFOR", opp_on=True, cap_line=None):
    """Owner comment on P-TKS-03 (Dec 2): "we WANT users to film when possible". A full-width card above Ready with the
    app's one neutral switch. Kept identical in gen_1.py and gen_2.py. No red, no green, no shadow, no dashes.
    state "on": ON by default (camera permission, current consent and room to record); round 4 (C1) adds the live
      preview thumbnail and the physical step: "Prop your phone up, then tap Ready."
    state "ask": consent or camera permission missing; the switch shows off with what turning it on asks for.
    state "space": under the shipped free-space estimate (lib/video/recording-space.ts); defaults OFF with the amber
      line (amber text on a solid amber rule, never a fill); the athlete can still turn it on.
    state "off": turned off for this match.
    state "cap" (round 4, A3): this athlete is at the 10 uploads per 24 h cap, checked when the face-off opens; OFF with
      a reason and no switch (the server would refuse the upload). Timekeeper angles never count toward the cap.
    locked (round 4, C6): after Ready the switch becomes a state line, YOUR PHONE FILMS THIS MATCH (or ISN'T FILMING)."""
    on = state == "on"
    oline = mono(f"{opp} RECORDING" if opp_on else f"{opp} NOT RECORDING", 10, INK if opp_on else INK3, 700, 1.68)
    if state == "cap":
        line = cap_line or "You" + APOS + "ve hit today" + APOS + "s upload limit. Your opponent" + APOS + "s and the timekeeper" + APOS + "s film still count."
        return (f'<section aria-label="Film from your phone too, off: upload limit" style="box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: row; align-items: flex-start; gap: 12px; background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px; flex-shrink: 0">'
                f'{ic("video", 20, INK3)}<span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px">'
                f'{mono("YOUR PHONE ISN" + APOS + "T FILMING TODAY", 11, INK, 700, 1.4, True, "white-space: normal")}{body(line, 13, INK2)}{oline}</span></section>')
    if locked:
        st = "YOUR PHONE FILMS THIS MATCH" if on else "YOUR PHONE ISN" + APOS + "T FILMING THIS MATCH"
        sub = "Recording starts with the match." if on else "The timekeeper" + APOS + "s phone films it."
        lead = cam_thumb() if on else ic("video", 20, INK3)
        return (f'<section aria-label="Film from your phone too, {"on" if on else "off"}" style="box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: row; align-items: center; gap: 12px; background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px; flex-shrink: 0">'
                f'{lead}<span role="status" style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px">'
                f'{mono(st, 11, INK if on else INK2, 700, 1.4, True, "white-space: normal")}{body(sub, 13, INK2)}{oline}</span></section>')
    sub = ("Prop your phone up, then tap Ready." if on else "Two angles make a better highlight.")
    extra = body("Turn it on and we ask for the camera and mic once.", 12, INK2) if state == "ask" else ""
    alert = ""
    if state == "space":
        alert = (f'<div role="alert" style="box-sizing: border-box; padding: 8px 12px; border: 1px solid {AMBER_RULE}; border-radius: 3px">'
                 f'{body("Not enough space on this phone to record. Free up 0.3 GB.", 13, AMBER)}</div>')
    lead = cam_thumb() if on else ic("video", 20, INK)
    return (f'<section aria-label="Film from your phone too" style="min-height: 76px; box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px; flex-shrink: 0">'
            f'<div style="display: flex; flex-direction: row; align-items: center; gap: 12px">'
            f'{lead}<span style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px">{heading("Film from your phone too", 15, INK, ls=0)}{body(sub, 13, INK2)}{extra}{oline}</span>'
            f'{film_switch(on)}</div>{alert}</section>')


def status_line(t, color=INK):
    return f'<div role="status" style="display: flex; justify-content: center; flex-shrink: 0">{mono(t, 12, color, 700, 1.68, True, "white-space: normal; text-align: center")}</div>'


def ready_bottom():
    return col(btn_red(f"Ready at {A_W} lbs", 72) + f'<div style="display: flex; justify-content: center">{link("Not my weight? Edit", 13, INK2, "Edit your weight for this match", "align-self: center")}</div>', 0)


def quiet_bottom(t, extra=""):
    return f'<div style="min-height: 72px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0">{body(t, 13, INK3, extra="text-align: center")}{extra}</div>'


def edit_link():
    """Round 4 (C4): Not my weight? Edit stays after Ready until Start (the server allows the edit until Start, B-03)."""
    return f'<div style="display: flex; justify-content: center">{link("Not my weight? Edit", 13, INK2, "Edit your weight for this match", "align-self: center")}</div>'


def face(my_ready, opp_ready, seat, status, bottom, opp=None, status_color=INK, film="on"):
    return phone(top_bar("FACE-OFF") + plate_group(my_ready, opp_ready, seat) + (opp or opp_weight())
                 + film_card(film, my_ready)
                 + f'<div style="flex: 1; min-height: 16px"></div>'
                 + status_line(status, status_color) + bottom,
                 pad="55px 16px 30px 16px", gap=12)


# ---- live band at the shipped clock size (round 4, C3): mirrors gen_2.py band(); clock-slab.tsx display-88 ----
OM_SLAB, OM_DIM, OM_TEXT2, OM_STRONG, OM_BADGE = "rgba(13,15,20,0.92)", "rgba(232,237,242,0.62)", "rgba(232,237,242,0.72)", "rgba(255,255,255,0.40)", "rgba(0,0,0,0.62)"
BAND_H = 216


def rec_tally(t="REC 00:03"):
    """The REC tally: a mark, not a button (Signal Red fill, Void label), as gen_2.py."""
    return (f'<div aria-label="Recording, {t[4:]}" style="height: 26px; flex-shrink: 0; box-sizing: border-box; padding: 0 8px; display: flex; flex-direction: row; align-items: center; gap: 6px; border-radius: 2px; background: {RED}">'
            f'<span style="width: 7px; height: 7px; border-radius: 3.5px; background: {VOID}"></span>{mono(t, 10, VOID, 700, 1.4)}</div>')


def athlete_band(clock="00:03", rec="REC 00:03"):
    nm = lambda t: mono(t, 10, "#FFFFFF", 700, 1.68)
    left = rec_tally(rec) if rec else ""
    return (f'<div role="status" style="position: absolute; left: 0; right: 0; top: 0; height: {BAND_H}px; box-sizing: border-box; padding: 50px 16px 8px; background: {OM_SLAB}; display: flex; flex-direction: column">'
            f'<div style="height: 44px; display: flex; flex-direction: row; align-items: center; justify-content: space-between">'
            f'<span style="width: 96px; display: flex">{left}</span>{row(dot(GREEN, 7) + mono("LIVE", 10, GREEN, 700, 2.52), 6)}<span style="width: 96px"></span></div>'
            f'<div style="height: 92px; display: flex; align-items: center; justify-content: center"><span role="timer" style="font-family: {MONO}; font-weight: 700; font-size: 88px; line-height: 92px; letter-spacing: -2px; font-variant-numeric: tabular-nums; color: #FFFFFF">{clock}</span></div>'
            f'<div style="height: 22px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 8px">{nm(A.upper())}{mono("OF 06:00", 10, OM_DIM, 500, 1.68)}{nm(B.upper())}</div></div>')


def media_strip(title, sub=None, top=BAND_H):
    """Round 4 (C10): an alert over media is amber TEXT and an amber rule on the neutral on-media slab, never a solid
    amber fill (tokens.ts:46-47 attention is text and icons, attentionRule is rules only). Mirrors gen_2.py amber_strip."""
    s = body(sub, 12, OM_TEXT2, 500) if sub else ""
    return (f'<div role="alert" style="position: absolute; left: 0; right: 0; top: {top}px; box-sizing: border-box; padding: 8px 16px 8px 19px; background: {OM_SLAB}; border-top: 1px solid {AMBER_RULE}; display: flex; flex-direction: column; gap: 2px">'
            f'<span aria-hidden="true" style="position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: {AMBER}"></span>'
            f'{mono(title, 11, AMBER, 700, 1.68, True, "white-space: normal")}{s}</div>')


@board("P-TKS-03-Athlete-Faceoff.dc.html", "Proposed (Nov 30): Athlete face-off, round 2 (Ready at {w} lbs, weight gap restored, timekeeper seat in the plate, D-12 update, away, can't film, race)")
def b03():
    swap = link("Ask someone else instead", 13, INK, "Ask someone else instead of " + TK, "align-self: center")
    getting = f"READY WHEN YOU ARE · {TK.upper()} IS GETTING THE CAMERA UP"
    f1 = face(False, False, "NOT READY", getting, ready_bottom())
    f1b = face(False, False, "NOT READY", getting, ready_bottom(), film="ask")
    f1c = face(False, False, "NOT READY", getting, ready_bottom(), film="space")
    f1d = face(False, False, "NOT READY", getting, ready_bottom(), film="cap")

    f2 = face(True, False, "READY", f"WAITING FOR {B.upper()}", quiet_bottom("Prop your phone up facing the mat.", edit_link()),
              opp=opp_weight(tag="8.0 LBS UNDER PROFILE", tag_tone="ink"))

    # 2c · own-weight edit refused at the cap (round 4, C4): 2 own edits after Ready per match, then the server refuses
    refuse = (f'<div role="alert" style="position: relative; box-sizing: border-box; padding: 12px 12px 12px 15px; display: flex; flex-direction: column; gap: 6px; border: 1px solid {AMBER_RULE}; border-radius: 3px">'
              f'<span aria-hidden="true" style="position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: {AMBER}"></span>'
              f'{mono("WEIGHT LOCKED FOR THIS MATCH", 10, AMBER, 700, 1.68)}'
              f'{body("You" + APOS + "ve changed your weight twice since Ready. That" + APOS + "s the limit for one match.", 15, INK, 500)}'
              f'{body(f"If {A_W} lbs is wrong, leave the match. Nothing counts before the start.", 13, INK2)}</div>')
    cap_sheet = (f'<div role="dialog" aria-modal="true" aria-label="Your weight for this match" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px 8px 0 0; padding: 22px 16px 30px; display: flex; flex-direction: column; gap: 16px">'
                 f'{heading("Your weight for this match", 20, INK, tag="h2")}{refuse}'
                 f'{btn_sec("Back to the face-off", 56)}{btn_ghost("Leave match", 48, INK2)}</div>')
    f2c = dim_frame(cap_sheet)

    f3 = face(True, True, "READY", f"{TK.upper()} STARTS THE MATCH", quiet_bottom("The countdown starts on every phone.", edit_link()))
    f4 = face(False, True, "READY", "YOUR READY WAS CLEARED · TAP READY AGAIN", ready_bottom(),
              opp=opp_weight("175.0", "UPDATED", f"{B} changed their weight to 175.0 lbs. Check it, then tap Ready again.", "2.5"), status_color=AMBER)
    f5 = face(True, True, "AWAY", f"WAITING FOR {TK.upper()} · 0:24 TO COME BACK", quiet_bottom("You stay ready.", swap + edit_link()), status_color=AMBER)
    f5b = face(True, True, "NOT READY", f"{TK.upper()} CAN" + APOS + "T FILM YET · ASK SOMEONE ELSE", quiet_bottom("You stay ready.", swap + edit_link()), status_color=AMBER)

    # 6 · MI-7 race: Start won over Save and ready; the losing phone says so. The athlete live layout of P-TKS-06 frame 7
    # (round 4: the 88 px clock, the REC tally since this phone films, and a neutral strip with amber text and rule).
    cam = (f'<div style="position: absolute; inset: 0; background: {BRIGHT}; display: flex; align-items: center; justify-content: center">'
           f'{mono("Camera", 10, "rgba(232,237,242,0.35)", 500, 2)}</div>')
    strip = media_strip("THE MATCH STARTED. YOUR CHANGE DIDN" + APOS + "T SAVE.", f"You" + APOS + f"re in at {A_W} lbs, the weight {B} saw.")
    runs = (f'<div style="position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; padding: 12px 16px 34px; background: {OM_SLAB}">'
            f'<div role="status" style="height: 64px; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; border-radius: 3px; border: 1px solid {OM_STRONG}">'
            f'{ic("timer", 18, OM_TEXT2)}{mono(TK.upper() + " RUNS THE CLOCK", 11, OM_TEXT2, 700, 2.52)}</div></div>')
    f6 = frame(cam + athlete_band() + strip + runs)

    # 7 · two-athlete mode (no timekeeper), a phone films: the pre-start countdown runs 10 s (round 4, C1, assumption)
    bar = (f'<div aria-hidden="true" style="height: 4px; background: rgba(255,255,255,0.18)"><div style="height: 4px; width: 70%; background: {RED}"></div></div>')
    cd = (f'<div style="position: absolute; inset: 0; background: {BRIGHT}"></div>'
          + f'<div style="position: absolute; inset: 0; background: rgba(13,15,20,0.55)"></div>'
          + f'<div style="position: absolute; left: 0; right: 0; top: 0; bottom: 0; box-sizing: border-box; padding: 96px 20px 48px; display: flex; flex-direction: column; align-items: center; gap: 18px">'
          + f'<span style="padding: 6px 10px; border-radius: 2px; background: {OM_BADGE}">{mono(A.upper() + " VS " + B.upper(), 11, "#FFFFFF", 700, 1.68)}</span>'
          + f'<div style="flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px">'
          + f'<span role="timer" aria-label="Match starts in 7 seconds" style="font-family: {BEBAS}; font-size: 240px; line-height: 220px; color: #FFFFFF">7</span>'
          + f'<span style="padding: 8px 12px; border-radius: 2px; background: {OM_BADGE}; text-align: center">{mono("SET YOUR PHONE DOWN FACING THE MAT", 12, "#FFFFFF", 700, 1.4, True, "white-space: normal")}</span></div>'
          + f'<div style="align-self: stretch; display: flex; flex-direction: column; gap: 10px">{bar}'
          + f'<div style="display: flex; justify-content: center">{mono("SYNCED TO SERVER CLOCK · BOTH PHONES", 10, OM_TEXT2, 700, 1.68)}</div></div></div>')
    f7 = frame(cd)

    frames = [
        fr("1 · ATHLETE (M. REYES)", "One tap: Ready at 172.5 lbs", f1,
           ["W2: the one ready button names my own weight; one tap confirms it and marks me ready. The opponent's stated weight is information only, with the A28 gap strip restored under it (shipped faceoff-body.tsx). The shipped TK-WG1 note shows only when the division gap is above zero; both sample athletes are in the same division, so no frame shows it (the variant is on the map, P-TKS-00).",
            "The timekeeper is the plate's footer slot, with the athletes' words: NOT READY, READY, AWAY. The camera detail lives only in the status line (REVIEW-3 #17 wording). The flag link sits at the top, far from the buttons.",
            "Not my weight? Edit opens the same sheet as the finder (board P-TKS-01, frame 2b) with Save and ready: it changes this match's rated weight, clears my ready and the opponent's (D-12), then marks me ready at the new weight.",
            "Round 4 (C1): filming is a physical step. The film card shows this phone's live 9:16 camera preview next to the switch and says what to do with the phone: Prop your phone up, then tap Ready. The recorder mounts and warms here, before Start (jits-2zpe), as the shipped ready-step card does today.",
            "Film from your phone too (owner, Dec 2): ON by default when this phone already has camera permission, current recording consent and room for the recording, so the happy path costs 0 taps. Turning it off counts for this match only (owner Q19, Dec 2: after 3 OFFs in a row on one device it starts OFF until turned on again). Frame 1b is the first-time state, 1c a phone without room, 1d an athlete at the upload cap.",
            "The opponent's shipped choice line (D. OKAFOR RECORDING, NOT RECORDING or CHOOSING, faceoff-body.tsx 191-205) stays inside the card in timekeeper mode too."],
           "THEIR STATED WEIGHT · D. OKAFOR · 171.4 LBS · 1.1 LBS APART · SAME DIVISION · Opponent's weight looks off? · TIMED BY J. CRUZ · NOT READY · READY WHEN YOU ARE · J. CRUZ IS GETTING THE CAMERA UP · Ready at 172.5 lbs · Not my weight? Edit · Film from your phone too · Prop your phone up, then tap Ready. · D. OKAFOR RECORDING",
           [dtag("SEAT"), corner_tag("ROUND 4 · C1", "ink")]),
        fr("1b · ATHLETE, FIRST TIME", "Filming not set up yet", f1b,
           ["No recording consent or no camera permission on this phone yet, so the switch shows off and one line says what turning it on asks for. One tap on the switch opens the shipped Before you film consent sheet (Allow and film), then the OS camera and microphone prompts straight away. Not now leaves it off and the match still counts.",
            "In timekeeper mode this set-up is offered earlier, on the Who's timing? waiting screen (P-TKS-01 frame 3c, owner Q20, Dec 2), so most athletes arrive here already ON. In two-athlete mode there is no waiting step, so this card is where it happens.",
            "Ready never waits on this card. A denied OS prompt sets the card back to off with this same line. Mic denied: films without sound, no tap."],
           "Film from your phone too · Two angles make a better highlight. · D. OKAFOR RECORDING · Turn it on and we ask for the camera and mic once. · Ready at 172.5 lbs",
           [corner_tag("FIRST TIME", "ink")]),
        fr("1c · ATHLETE, LOW SPACE", "Not enough room to film", f1c,
           ["Shipped threshold (lib/video/recording-space.ts): match seconds x 1 MB/s x 1.2, so 432 MB for a 6:00 match. With less free space the card defaults OFF and carries the shipped line in amber text on a solid amber rule (never a fill, never dashed). The athlete can still turn it on: the check is advice, never a gate (shipped). The space check runs when the face-off opens.",
            "Ready is unchanged. The match is filmed by the timekeeper either way."],
           "Film from your phone too · Two angles make a better highlight. · D. OKAFOR RECORDING · Not enough space on this phone to record. Free up 0.3 GB.",
           [corner_tag("LOW SPACE", "ink")]),
        fr("1d · ATHLETE, AT THE UPLOAD CAP", "Today's upload limit reached", f1d,
           ["Owner A3 (Dec 2): the 10 uploads per 24 h cap is checked when the face-off opens. At the cap filming is OFF and the switch is disabled (BUILD-PLAN Revision 6), since the server would refuse the upload; the card draws the disabled switch as a state line with the reason, not a dimmed switch that reads as a plain OFF (C6). Timekeeper angles never count toward anyone's cap (server change: the cap query excludes timekeeper uploads, with a test).",
            "True to the mode: in timekeeper mode with the opponent filming, as drawn. Opponent not filming: The timekeeper's film still counts. Two-athlete mode: Your opponent's film still counts, or with nobody else filming: This match won't have video from your phone."],
           "YOUR PHONE ISN'T FILMING TODAY · You've hit today's upload limit. Your opponent's and the timekeeper's film still count. · D. OKAFOR RECORDING",
           [corner_tag("ROUND 4 · A3", "ink")]),
        fr("2 · ATHLETE", "Ready: prop the phone, Edit still there", f2,
           ["Round 4 (C1, C6): after Ready the switch becomes a state line, YOUR PHONE FILMS THIS MATCH, with the preview still live (the recording intent is written at Ready, recording-intent.ts). The footer gives the one thing left to do: Prop your phone up facing the mat.",
            "Round 4 (C4): Not my weight? Edit stays until Start, because the server allows the edit until Start (B-03). Own edits after Ready are capped at 2 per match (frame 2c).",
            "Weight trace (owner, Dec 1): D. Okafor's match weight is more than 5.0 lbs under his profile weight (179.4), so his card carries a neutral 8.0 LBS UNDER PROFILE tag (round 4: neutral ink, not amber; it is information, not a pending state). It shows weight, not points, so A11 holds."],
           "8.0 LBS UNDER PROFILE · READY (yours) · NOT READY (D. Okafor) · TIMED BY J. CRUZ · READY · WAITING FOR D. OKAFOR · YOUR PHONE FILMS THIS MATCH · Recording starts with the match. · Prop your phone up facing the mat. · Not my weight? Edit",
           [dtag("TRACE"), corner_tag("ROUND 4 · C4, C6", "ink")]),
        fr("2c · ATHLETE, EDIT REFUSED", "Weight locked: the edit cap", f2c,
           ["Round 4 (C4): own-weight edits while ready are capped at 2 per match (the BUILD-PLAN Revision 6 default). The third is refused by the server with a reason, so one athlete cannot stall the face-off by clearing both readies again and again (two-athlete mode has no face-off timeout).",
            "Back to the face-off keeps the current weight and ready state. Leave match is the shipped Leave (nothing counts before the start)."],
           "Your weight for this match · WEIGHT LOCKED FOR THIS MATCH · You've changed your weight twice since Ready. That's the limit for one match. · If 172.5 lbs is wrong, leave the match. Nothing counts before the start. · Back to the face-off · Leave match",
           [corner_tag("PLAN DEFAULT · CAP 2", "ink")]),
        fr("3 · ATHLETE", "Everyone ready: J. Cruz starts", f3,
           ["No auto-start: the timekeeper's Start runs the shared countdown (D-7). After Start, flags and weight edits are closed.",
            "Round 4 (C7): the status line adds · LISTEN FOR THE BEEPS only when the beep capability is on (the device spike passed) and the timekeeper's speaker is not muted. Without it, as drawn, the line is J. CRUZ STARTS THE MATCH and the footer says the countdown shows on every phone."],
           "J. CRUZ STARTS THE MATCH · (with the beep capability) J. CRUZ STARTS THE MATCH · LISTEN FOR THE BEEPS · The countdown starts on every phone. · Not my weight? Edit", [corner_tag("ROUND 4 · C7", "ink")]),
        fr("4 · ATHLETE (M. REYES), READY CLEARED", "D. Okafor changed his weight", f4,
           ["D-12: an opponent's weight edit after I'm ready clears MY ready. Round 4 (C4): the phone may be propped on the mat edge, so the clear always fires a warning haptic (Moment) and the status line says it in amber; the one short sound plays only if the audio device spike passes (the same capability as the beeps), otherwise the haptic and the line ship alone: YOUR READY WAS CLEARED · TAP READY AGAIN. The card shows the new weight with an amber UPDATED tag and one line that says what to do.",
            "The gap strip updates live (2.5 LBS APART; 175.0 is still the same division). The timekeeper sees D. OKAFOR UPDATED WEIGHT · ASK M. REYES TO TAP READY (P-TKS-05 frame 2) and Start waits for me."],
           "UPDATED · D. Okafor changed their weight to 175.0 lbs. Check it, then tap Ready again. · 2.5 LBS APART · SAME DIVISION · NOT READY · YOUR READY WAS CLEARED · TAP READY AGAIN · Ready at 172.5 lbs",
           [dtag("D-12"), corner_tag("HAPTIC + LINE · SOUND IF SPIKE PASSES", "ink")]),
        fr("5 · ATHLETE", "Timekeeper away", f5,
           ["One missed heartbeat: the seat shows AWAY with a small amber clock (round 4: distinct from NOT READY's dot) and the status line counts down. Rule: before Start, 30 s away is a seat failure and the next queued name is asked, with both athletes staying READY (board P-TKS-01, frame 5). After Start, 30 s away is a no contest (D-17).",
            "Ask someone else instead is the one no-blame swap (D-13), either athlete, once per match. Not my weight? Edit stays until Start (round 4, C4)."],
           "TIMED BY J. CRUZ · AWAY · WAITING FOR J. CRUZ · 0:24 TO COME BACK · You stay ready. · Ask someone else instead · Not my weight? Edit",
           [dtag("D-17"), corner_tag("DESIGNER ASSUMPTION · BEFORE START", "amber")]),
        fr("5b · ATHLETE", "J. Cruz can't film yet", f5b,
           ["J. Cruz is present (fresh heartbeat) but timekeeper consent or the preview has been missing for more than 20 s: the seat stays NOT READY and the status line says so in amber. Both athletes keep READY and can swap. If the seat fails, the next queued name is asked.",
            "Round 4 (B1): a camera permission that is off no longer waits here. The timekeeper's seat ends at once with a reason (P-TKS-05 frame 5) and the athletes see the next name asked (P-TKS-01 frame 5)."],
           "TIMED BY J. CRUZ · NOT READY · J. CRUZ CAN'T FILM YET · ASK SOMEONE ELSE · You stay ready. · Ask someone else instead · Not my weight? Edit",
           [dtag("SEAT")]),
        fr("6 · ATHLETE, RACE AT START", "Start won: the change didn't save", f6,
           ["MI-7: Start, a flag tap and Save and ready are ordered by the server under the match row lock. Here J. Cruz's Start landed first, so M. Reyes's weight edit was refused and the athlete's live screen (P-TKS-06, frame 7) opens with one strip under the band. A lost flag tap gets the same line.",
            "Round 4: the band carries the shipped 88 px clock (C3) and the REC tally, since this phone films by default (C2). The strip is amber text and an amber rule on the neutral on-media slab, no amber fill (C10)."],
           "THE MATCH STARTED. YOUR CHANGE DIDN'T SAVE. · You're in at 172.5 lbs, the weight D. Okafor saw. · REC 00:03 · 00:03 · OF 06:00 · LIVE · J. CRUZ RUNS THE CLOCK",
           [corner_tag("ROUND 4 · C2, C3, C10", "ink")]),
        fr("7 · TWO-ATHLETE MODE, A PHONE FILMS", "10 s to set the phone down", f7,
           ["Two-athlete mode (no timekeeper, own-weight rules, D-9): the match still starts on its own when both athletes are ready. With filming ON by default, the athlete who tapped Ready last is still holding the filming phone, so when either phone films the pre-start countdown runs 10 s instead of the shipped 3 s (countdown.tsx COUNTDOWN_MS), with one line: SET YOUR PHONE DOWN FACING THE MAT.",
            "DESIGNER ASSUMPTION: 10 s, for the owner. It applies only in two-athlete matches where a phone films (BUILD-PLAN Revision 6); with no phone filming it stays 3 s. Same synced countdown, slam and red drain bar as shipped (display-240 numeral over the camera, ON_MEDIA); the recorder is already warm from the face-off (jits-2zpe), so recording starts at GO. Timekeeper mode is unchanged: the timekeeper's Start runs the shipped 3 s."],
           "M. REYES VS D. OKAFOR · {n} · SET YOUR PHONE DOWN FACING THE MAT · SYNCED TO SERVER CLOCK · BOTH PHONES (shipped)",
           [corner_tag("DESIGNER ASSUMPTION · 10 S", "amber"), dtag("D-9")]),
    ]
    return row_board(KICK, "Athlete face-off (each athlete's phone)",
                     "Round 4 (Dec 2). Each athlete confirms only their own weight (W2), with the one tap that also marks them ready. Filming is drawn as a physical step: a live preview in the card, prop the phone, then Ready, and in two-athlete mode a longer countdown to set it down. Edit stays until Start, with a cap. An opponent's weight change clears my ready with a haptic and a sound. A film card for the upload cap.",
                     frames)


# =========================================================== P-TKS-00 map (1440)
def map_card(title, inner, tone=None, w=None, tag=""):
    ww = f"width: {w}px; flex-shrink: 0; " if w else "flex: 1 1 0; "
    bt = f"border-top: 3px solid {tone}; " if tone else ""
    return (f'<section style="{ww}min-width: 0; box-sizing: border-box; background: {PLATE}; border: 1px solid {HL}; {bt}border-radius: 4px; padding: 20px; display: flex; flex-direction: column; gap: 12px">'
            f'{row(mono(title, 11, INK3, 700, 2.52, True, "white-space: normal") + tag, 8, "center", "space-between")}{inner}</section>')


def step_chip(t, kind="keep"):
    """keep: an interaction that stays; gone: removed; merged: folded into another; os: OS prompt."""
    styles = {
        "keep": (INK, f"1px solid {HLS}", PANEL, ""),
        "gone": (INK3, f"1px solid {HLF}", "transparent", "text-decoration: line-through; "),
        "merged": (AMBER, f"1px solid {AMBER_RULE}", "transparent", ""),
        "os": (INK2, f"1px solid {HLF}", "transparent", "font-style: italic; "),
    }
    c, b, bg, deco = styles[kind]
    return (f'<span style="display: inline-flex; align-items: center; height: 26px; box-sizing: border-box; padding: 0 8px; border: {b}; border-radius: 2px; background: {bg}; '
            f'font-family: {INTER}; font-size: 12px; line-height: 16px; color: {c}; white-space: nowrap; {deco}">{q(t)}</span>')


def chips(items):
    return f'<div style="display: flex; flex-direction: row; flex-wrap: wrap; gap: 6px">{"".join(step_chip(*i) if isinstance(i, tuple) else step_chip(i) for i in items)}</div>'


def th(t, extra=""):
    return f'<th scope="col" style="text-align: left; padding: 10px 12px; border-bottom: 1px solid {HLS}; {extra}">{mono(t, 10, INK3, 700, 2.52)}</th>'


def td(x, extra=""):
    return f'<td style="padding: 12px; border-bottom: 1px solid {HLF}; vertical-align: top; {extra}">{x}</td>'


def num(n, color=INK, size=40):
    return f'<span style="font-family: {BEBAS}; font-size: {size}px; line-height: {size}px; color: {color}; white-space: nowrap">{q(str(n))}</span>'


def tap_table():
    rows_ = [
        ("Challenger (asks)", 6, [("Roll",), ("Ask",), ("Confirm lbs", "gone"), ("Weight looks right, I'm ready", "gone"), ("Confirm result", "gone"), ("Back",)],
         4, [("Roll",), ("Ask J. Cruz + 1",), ("Ready at 172.5 lbs",), ("Back",)], "Own weight merged into Ready; no confirm-result tap (D-8). The ask can be ticked while the challenge is pending (D-15): same tap, earlier."),
        ("Challenged", 5, [("Accept",), ("Confirm lbs", "gone"), ("Weight looks right, I'm ready", "gone"), ("Confirm result", "gone"), ("Back",)],
         3, [("Accept",), ("Ready at 171.4 lbs",), ("Back",)], "Own weight merged into Ready; no confirm-result tap (D-8)."),
        ("Timekeeper", 9, [("Accept",), ("Confirm A", "gone"), ("Confirm B", "gone"), ("Start",), ("Hold",), ("Winner",), ("Finish",), ("Record",), ("Done",)],
         7, [("Accept",), ("Start",), ("Hold",), ("Winner",), ("Finish chip",), ("Record M. Reyes win by RNC",), ("Done",)], "W1: no weight UI on the timekeeper's phone."),
    ]
    body_rows = ""
    for role, t, tchips, p, pchips, why in rows_:
        tc = [(c[0], c[1] if len(c) > 1 else "keep") for c in tchips]
        pc = [(c[0], "keep") for c in pchips]
        body_rows += ("<tr>" + td(heading(role, 15, INK), "width: 160px")
                      + td(row(num(t, INK2) + chips(tc), 14, "flex-start"))
                      + td(row(num(p) + chips(pc), 14, "flex-start"))
                      + td(body(why, 12, INK2), "width: 260px") + "</tr>")
    first = (td(heading("First match extras", 15, INK))
             + td(row(num("+4", INK2) + chips([("Before you film: Allow", "keep"), ("Grant Access", "keep"), ("Camera (OS)", "os"), ("Microphone (OS)", "os")]), 14, "flex-start"))
             + td(row(num("+2") + chips([("Accept and film", "merged"), ("Camera (OS)", "os"), ("Microphone (OS)", "os")]), 14, "flex-start"))
             + td(body("Counts the timekeeper's first time only. Accept and film also returns whenever the consent version changes.", 12, INK2)))
    total = (td(heading("Total, three people", 15, INK), f"border-top: 1px solid {HLS}")
             + td(row(num(20, INK2) + mono("FIRST MATCH 24", 11, INK2, 700, 1.68), 14), f"border-top: 1px solid {HLS}")
             + td(row(num(14, INK) + mono("FIRST MATCH 16", 11, INK, 700, 1.68), 14), f"border-top: 1px solid {HLS}")
             + td(body("Timekeeper mode. The two-athlete flow is the next row (D-9).", 12, INK2), f"border-top: 1px solid {HLS}"))
    two = (td(col(heading("Two-athlete flow (no timekeeper)", 15, INK) + mono("BOTH ATHLETES · D-9, OWNER DEC 2", 10, INK3, 500, 1.12, True, "white-space: normal"), 4), f"border-top: 1px solid {HLS}")
           + td(row(num(15, INK2) + chips([("Confirm lbs, each", "gone"), ("Opponent check Confirm, each", "gone"), ("Ready, each", "gone"), ("9 others unchanged", "keep")]), 14, "flex-start"), f"border-top: 1px solid {HLS}")
           + td(row(num(11) + chips([("Ready at {w} lbs, each", "merged"), ("9 others unchanged", "keep")]), 14, "flex-start"), f"border-top: 1px solid {HLS}")
           + td(body("Each athlete loses Confirm {w} lbs and the opponent check and keeps one Ready at {w} lbs tap: 15 to 11. Expected count, to be recounted by the PM and counted by the harness (BRIEF Round 3). Who starts (auto-start on both ready), live, result and the confirm step do not change.", 12, INK2), f"border-top: 1px solid {HLS}"))
    legend = row(chips([("kept", "keep"), ("removed", "gone"), ("merged", "merged"), ("OS prompt", "os")]) + mono("REPEAT MATCH, HAPPY PATH · INTERACTIONS = TAPS + HOLDS", 10, INK3, 500, 1.68), 16, "center", "space-between")
    return (legend + f'<table style="width: 100%; border-collapse: collapse; font-family: {INTER}">'
            f'<thead><tr>{th("ROLE")}{th("TODAY (SHIPPED, WEIGHT SUB-FLAG ON)")}{th("PROPOSED")}{th("WHY")}</tr></thead>'
            f'<tbody>{body_rows}<tr>{first}</tr><tr>{total}</tr><tr>{two}</tr></tbody></table>')


def ladder():
    """MI-12: honest attribution of the 6 saved taps."""
    steps = [("20", "TODAY", "Repeat match, three people.", INK2),
             ("18", "MINUS 2 · W1", "The timekeeper no longer confirms either athlete's weight.", INK),
             ("16", "MINUS 2 · OWN WEIGHT IN READY", "Each athlete's own-weight confirm merges into Ready at {w} lbs.", INK),
             ("14", "MINUS 2 · D-8", "No required confirm-result tap for either athlete.", INK)]
    cells = ""
    for i, (n, k, t, c) in enumerate(steps):
        if i:
            cells += f'<div style="width: 32px; flex-shrink: 0; display: flex; align-items: center; justify-content: center">{ic("arrow_r", 18, INK3)}</div>'
        cells += (f'<div style="flex: 1 1 0; min-width: 0; box-sizing: border-box; padding: 12px; background: {PANEL}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 6px">'
                  f'{num(n, c, 44)}{mono(k, 10, INK3, 700, 1.68, True, "white-space: normal")}{body(t, 12, INK2)}</div>')
    return (row(cells, 0, "stretch")
            + para("Finding the timekeeper while both athletes wait, the queue and pre-pick save time and handoffs, not taps. The 3 to 2 handoffs come from the timekeeper being found while the athletes are already weighed in.", 13, INK2))


OFF_PATH = [
    ("Weight flag (W3, D-6)", "+3 to +5", "Two phones: Opponent's weight looks off?, Ask them to re-weigh; the flagged athlete Submit new weight or My weight is right; the flagger Weight's fine or Still not right (only after the one re-weigh)."),
    ("Own weight edit", "+1 / +2", "At the face-off: Edit, then Save and ready, which replaces Ready (+1), until Start; at most 2 own edits after Ready (round 4). From the finder: Edit, Save (+2). One more tap when the change is over 5.0 lbs."),
    ("Opponent changed weight (D-12)", "+1", "My ready is cleared; one Ready at {w} lbs again."),
    ("No recent timekeeper here", "+1 or more", "Nothing is pre-ticked unless they are here now: one tick, or a search (3+ letters) and a tick."),
    ("Keep looking (+5:00)", "+1", "Either athlete, once per match, at 0:00."),
    ("Ask someone else instead (D-13)", "+1 or +2", "Either athlete, once per match, before Start; plus a tick if the queue is empty."),
    ("Film from your phone too", "0 / +1 / +2", "ON by default when the phone has camera permission, recording consent and room to record: 0 taps. Off for one match, or on despite low space: +1. First time: the switch and Allow and film on the consent sheet (+2), then the OS camera and microphone prompts."),
    ("Seat fails, mic denied, timekeeper away before Start", "0", "The next name is asked automatically; READY survives; filming without sound needs no tap."),
]


def off_table():
    rows_ = "".join("<tr>" + td(heading(a, 14, INK), "width: 280px") + td(num(b, INK, 28), "width: 130px") + td(body(c, 13, INK2)) + "</tr>" for a, b, c in OFF_PATH)
    return (f'<table style="width: 100%; border-collapse: collapse; font-family: {INTER}">'
            f'<thead><tr>{th("OFF THE HAPPY PATH")}{th("EXTRA")}{th("WHAT IT COSTS")}</tr></thead><tbody>{rows_}</tbody></table>')


def flow_box(t, sub="", tone=INK, w=None):
    ww = f"width: {w}px; " if w else "flex: 1 1 0; "
    return (f'<div style="{ww}min-width: 0; box-sizing: border-box; padding: 10px 12px; background: {PANEL}; border: 1px solid {HL}; border-top: 2px solid {tone}; border-radius: 3px; display: flex; flex-direction: column; gap: 4px">'
            f'{heading(t, 13, INK)}{body(sub, 11, INK2) if sub else ""}</div>')


def handoff(n):
    return (f'<div style="width: 92px; flex-shrink: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px">'
            f'{ic("arrow_r", 18, AMBER)}{mono(f"HANDOFF {n}", 10, AMBER, 700, 1.12)}</div>')


def arrow():
    return f'<div style="width: 28px; flex-shrink: 0; display: flex; align-items: center; justify-content: center">{ic("arrow_r", 16, INK3)}</div>'


def lane(label, sub, items):
    return (f'<div style="display: flex; flex-direction: row; align-items: stretch; gap: 0">'
            f'<div style="width: 150px; flex-shrink: 0; display: flex; flex-direction: column; justify-content: center; gap: 4px; padding-right: 12px">{heading(label, 15, INK)}{mono(sub, 10, INK3, 500, 1.68, True, "white-space: normal")}</div>'
            f'{"".join(items)}</div>')


def flows():
    today = lane("Today", "3 SERIAL HANDOFFS", [
        flow_box("Challenge, accept", "Roll, Accept"), arrow(),
        flow_box("Pick a timekeeper", "One ask at a time, 2:00 each, picked by hand; list loaded once, search local only", AMBER), handoff(1),
        flow_box("Timekeeper accepts", "Consent sheet, Grant Access"), arrow(),
        flow_box("Weigh-in, then checks", "Each confirms own lbs and the opponent's; timekeeper confirms both", AMBER), handoff(2),
        flow_box("Ready", "Weight looks right, I'm ready"), handoff(3),
        flow_box("Start", "Camera prompts can land here, under the no-contest clock", AMBER),
    ])
    prop = lane("Proposed", "2 HANDOFFS", [
        flow_box("Challenge, accept", "Pre-pick while pending (D-15); the first ask fires on accept. The challenged athlete can add one."), arrow(),
        flow_box("Who's timing? and own weight", "Queue of up to 3 (2 per athlete), asked one at a time, 1:00 each, auto-advance; live list, server search; own weight shown", INK), handoff(1),
        flow_box("Seated", "Accept (and film when consent is due); camera and mic at once; next name on standby"), arrow(),
        flow_box("Ready at {w} lbs", "One tap; gap strip; seat READY / NOT READY / AWAY; flag optional"), handoff(2),
        flow_box("Start", "Timekeeper sees READY / NOT READY only, no weights", INK),
    ])
    arena = row(mono("ARENA COPY", 10, INK3, 700, 2.52, True, "width: 150px; flex-shrink: 0")
                + col(row(corner_tag("TK-AR1", "ink") + body("Accept and we ask M. Reyes" + APOS + "s timekeeper pick straight away. You can add one too.", 13, INK) + mono("WITH A PRE-PICK", 10, AMBER, 700, 1.68), 10)
                      + row(corner_tag("TK-AR1", "ink") + body("Accept, then one of you asks a timekeeper.", 13, INK) + mono("NO PRE-PICK", 10, INK3, 700, 1.68), 10)
                      + row(corner_tag("TK-AR2", "ink") + body("Pick your timekeeper now. We ask them the moment D. Okafor accepts.", 13, INK) + mono("NEW COPY", 10, AMBER, 700, 1.68), 10), 8), 0, "flex-start")
    return col(today + f'<div style="height: 1px; background: {HLF}"></div>' + prop + f'<div style="height: 1px; background: {HLF}"></div>' + arena, 18)


DECISIONS = [
    ("D-1", "OWNER", "A queue, not parallel asks", "Pick up to 3. We ask them one at a time. 1:00 per ask, the next name asked automatically on a no or a lapse. At most 2 of the 3 from one athlete. One open ask per match on the server (request_already_open, _tk_busy_as unchanged). The next name waits on standby until the seat shows READY or 60 s pass."),
    ("D-2", "OWNER", "Match code and QR: DROPPED", "No code join in timekeeper mode; PM8 stands. Nobody here: search, pull to refresh, Keep looking (+5:00), or leave."),
    ("SEAT", "OWNER", "Timekeeper readiness on the athletes' phones", "Yes, as the plate's footer slot: NOT READY, READY, AWAY, from the 15 s presence heartbeat plus one camera_ready boolean. Camera detail only in the status line; the weight hold never in the seat."),
    ("TRACE", "OWNER", "Weight trace", "8.0 LBS UNDER PROFILE tag for the opponent when the match weight is more than 5.0 lbs under the profile; a second tap on an own edit over 5.0 lbs; the delta stored per match for admin review."),
    ("D-3", "REC", "Server-wide name search", "3 or more letters, rate limited, anyone who blocked either athlete left out; a result with no nearby tag is NOT NEARBY on both phones."),
    ("D-4", "REC", "One +5:00 keep looking", "Once per match, either athlete, at 0:00. The second expiry cancels as today."),
    ("D-5", "REC", "Consent in Accept and film", "Shown whenever the account's timekeeper consent version is not current, else plain Accept. To timekeep, you need to allow this. The face-off consent gate stays as a fallback."),
    ("D-6", "REC", "Weight flag, refined", "No cancel from the first flag sheet; one re-weigh; My weight is right: 171.4 lbs; one flag per athlete; the flagger has 2:00 to decide, then the match continues; a hold open at the face-off timeout is weight_dispute."),
    ("D-7", "REC", "Audible cues", "3-2-1, 10 s double beep, time-up buzzer from the timekeeper's phone, with a speaker toggle. Native audio session unverified."),
    ("D-8", "REC", "No required athlete confirm tap", "Silent confirm unless disputed. The Record button names the outcome; Dispute result is a quiet text link low on the verdict, just above Back to Arena (owner, Dec 2)."),
    ("D-9", "OWNER2", "Own weight only, in every match", "Owner, Dec 2: no athlete verifies the opponent's weight in any match, only their own, with the flag. The two-athlete flow goes from 15 to 11 interactions. Built per match from the own_weight_v1 capability; a match with an old-bundle phone keeps the legacy check rules."),
    ("D-10", "REC", "Edit after a silent confirm", "The timekeeper's 30-min edit window is anchored to the first record and never restarts; only the athletes' dispute window restarts, and both are told."),
    ("D-11", "REC", "No ratings before or during a match", "Dropped from the picker rows, the live bar and the incoming challenge prompt. The verdict keeps the rating."),
    ("D-12", "REC", "Opponent edits weight after I'm ready", "Clears my ready; amber UPDATED tag and one line; the timekeeper sees D. OKAFOR UPDATED WEIGHT; Start waits."),
    ("D-13", "REC", "Fair timekeeper choice", "Relation tags on every queue row and the seated card, from each athlete's side; one no-blame Ask someone else instead before Start; Every match is filmed, so either of you can dispute the result (the server window is 24 h; round 4 dropped the 30 min wording)."),
    ("D-14", "REC", "Credit for the timekeeper", "Filmed by @jcruz on the reel endcard and the share caption (opt-out in settings); a first-look push for winner reels only."),
    ("D-15", "REC", "Pre-pick while the challenge is pending", "The first ask fires on accept. The 2-per-athlete cap and the one swap keep it fair."),
    ("D-16", "REC", "Beeps in the reel audio", "Kept: authentic, no backend work."),
    ("D-17", "ASSUME", "Before Start: 30 s away, we ask the next name", "The seat shows AWAY with a countdown; after 30 s it is a seat failure, the next queued name is asked and both athletes stay READY. Designer assumption: shipped TK-NC1 makes it a no contest."),
    ("D-17", "REC", "After Start: 30 s away, no contest", "A 30 s background grace before timekeeper left = no contest (A7); the seat shows AWAY on both athletes' phones meanwhile."),
]

BUILD = [
    ("BACKEND", "jr_be migrations, no app release", [
        "_tk_start_blockers drops weight_check_pending (keeps weight_flagged); plain ready in mark_match_ready.",
        "Own-weight edit via reweigh_for_match clears own ready and the opponent's ready (D-12); profile delta stored per match.",
        "Ask queue: ordered names, 1:00 lapse, auto-advance, standby, 2-per-athlete cap, one swap; opened_at on asks.",
        "camera_ready on the presence heartbeat; 30 s grace (D-17).",
        "Pause backdating: tap time in server-clock terms, 3 s bound, refused after time up.",
        "Server search RPC: 3+ letters, rate limit, blocks.",
        "Flag rules: one per athlete, 2:00 decision, weight_dispute at timeout; D-10 window anchoring.",
        "D-9: own-weight rules in the two-athlete flow, per match from the own_weight_v1 capability (M3b).",
        "Round 4: the upload cap query excludes timekeeper uploads (A3); own-weight edits after Ready capped at 2 (C4); repeat flag-then-cancel soft limit and admin list (A5).",
    ]),
    ("MOBILE (OTA)", "JS only, rides an EAS Update", [
        "All screens on P-TKS-01 to P-TKS-08 except the native lines below.",
        "Verdict payoff (odometer, ratingGain haptic) re-keyed to the first view of the recorded result.",
        "Record button naming the outcome.",
    ]),
    ("NATIVE (TESTFLIGHT)", "needs a new binary", [
        "Background upload (no binary supports it today; the done screen defaults to KEEP ELO RATED OPEN).",
        "Audible cues while recording: UNVERIFIED, an iOS audio session that mixes with recording and plays on silent may need native config.",
    ]),
]

INDEX = [
    ("P-TKS-01-Find-Timekeeper", "P-TKS-01", "Find a timekeeper", "Queue of 3, pre-pick, relation tags, standby, filming set-up while waiting, seat fallback, +5:00"),
    ("P-TKS-02-Timekeeper-Ask", "P-TKS-02", "The asked person", "Consent by version, 15 minutes, standby, seat failed with a reason, mic denied, Home, challenge prompt"),
    ("P-TKS-03-Athlete-Faceoff", "P-TKS-03", "Athlete face-off", "Ready at {w} lbs, filming step, upload cap, edit cap, D-12, away, race, 10 s countdown"),
    ("P-TKS-04-Weight-Flag", "P-TKS-04", "Weight flag", "One re-weigh, then continue or cancel; two-athlete no-answer card"),
    ("P-TKS-05-Timekeeper-Faceoff", "P-TKS-05", "Timekeeper face-off", "No weight UI, Start names the blocker, camera off ends the seat"),
    ("P-TKS-06-Live", "P-TKS-06", "Live", "88 px clock band, big Pause, cues, pause sync, athlete REC"),
    ("P-TKS-07-Result", "P-TKS-07", "Result", "Record names the outcome, verdicts, done screen, Go live"),
    ("P-TKS-08-Reel-Share", "P-TKS-08", "Reel and share", "Reel arrival and Instagram share"),
]


@board("P-TKS-00-Map.dc.html", "Proposed (Nov 30): Timekeeper, simplified: map, round 2 (Dec 1 owner decisions, queue, readiness seat, weight trace, honest tap ladder, off-path costs, build by OTA and TestFlight)")
def b00():
    w = 1440
    status = corner_tag("PROPOSED · ROUND 4 · FOR OWNER REVIEW · DEC 2", "amber")
    head = (f'<div style="display: flex; flex-direction: column; gap: 12px">'
            f'{row(status + mono("PAGE: PROPOSED (NOV 30 TIMEKEEPER, SIMPLIFIED) · NOTHING HERE IS BUILT", 10, INK3), 12)}'
            f'{heading("Timekeeper, simplified: map", 44, INK, tag="h1")}'
            f'<p style="margin: 0; max-width: 1150px">{body("Round 4 (Dec 2) folds in the owner" + APOS + "s Dec 2 decisions (D-9 and A1 to A5 below) and the verified expert review. Round 2 folded in the Dec 1 answers, the three-actor review and the adversarial review. In timekeeper mode a repeat match drops from 20 interactions to 14; the two-athlete flow drops from 15 to 11 (own weight only, D-9): the timekeeper stops confirming weights, each athlete confirms their own weight with Ready, and nobody owes a confirm-result tap. The timekeeper is found from a queue of up to 3, asked one at a time, while both athletes wait together. No match code.", 16, INK2)}</p></div>')

    why = map_card("WHY: AUDIT FINDINGS (SHIPPED, 40047BDA)", bullets([
        "A repeat match costs 20 interactions (challenger 6, challenged 5, timekeeper 9 incl. a hold); a first match 24. The two-athlete flow costs 15.",
        "Recruitment only finds in-app friends or people live in the Arena; the picker never refreshes and search never reaches the server.",
        "A strict serial three-person handshake, with its own timer at each step (2:00 ask, 10:00 pick, 10:00 face-off, 10:00 pause, 10:00 result stall).",
        "A failed timer throws progress away, and each phone hides why it is waiting.",
        "The phone is a poor gym tool: silent cues, pause waits for the server, a nested scrolling finish list, upload babysitting.",
    ], 13, INK2, 9))
    binding = map_card("BINDING OWNER DECISIONS (NOV 30, OVERRIDE D5, A19, R12)", col(
        "".join(row(corner_tag(k, "ink") + body(v, 13, INK), 12, "flex-start") for k, v in [
            ("W1", "The timekeeper does NOT confirm weights. No weight UI on the timekeeper's phone, not even in the live bar."),
            ("W2", "Each athlete confirms ONLY their own weight. Nobody is required to confirm the opponent's weight."),
            ("W3", "An athlete can still optionally flag if the opponent looks heavier. The flag is an option, not a step."),
        ]), 12), tone=AMBER)
    top = row(why + binding, 20, "stretch")
    r4 = [
        ("A1", "Tap marks: winner only", "The three tap marks and the triple haptic stay on the winner's verdict. The loser never sees them, on a submission loss too (changes shipped rating-moment.tsx)."),
        ("A2", "No third person: rule kept for the alpha", "Timekeeper mode still needs a timekeeper. The build logs the no_timekeeper cancel rate. Open question: a Play without a timekeeper fallback before the mode widens."),
        ("A3", "Upload cap: timekeeper angles exempt", "Timekeeper uploads never count toward the 10 per 24 h cap. An athlete at the cap sees the film card OFF with a reason when the face-off opens."),
        ("A4", "Two-athlete flag with no answer", "After 2:00 with no re-weigh answer the flagger gets the decision card (play anyway or cancel). Nobody acts: a neutral weight_dispute cancel."),
        ("A5", "Soft limits and set-up timing", "After 2 flag-then-cancels in 7 days, no cancel on the next flag for a week. 3 filming OFFs in a row start the card OFF. Athletes set up filming on Who's timing? in timekeeper mode. Go live after the timekeeper's upload; Timed N matches on Profile."),
    ]
    r4_cells = "".join(
        f'<div style="box-sizing: border-box; padding: 14px; background: {PANEL}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 8px">'
        f'{row(corner_tag(k, "ink") + corner_tag("OWNER, DEC 2", "ink"), 8, "center")}{heading(t, 14, INK)}{body(r, 12, INK2)}</div>' for k, t, r in r4)
    round4 = map_card("ROUND 4 DECISIONS (OWNER, DEC 2): A1 TO A5",
                      f'<div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px">{r4_cells}</div>', tone=INK)

    def src_tag(s):
        return corner_tag({"OWNER": "OWNER, DEC 1", "OWNER2": "OWNER, DEC 2", "REC": "REC, ADOPTED", "ASSUME": "DESIGNER ASSUMPTION"}[s], "amber" if s == "ASSUME" else "ink")
    dec_cells = "".join(
        f'<div style="box-sizing: border-box; padding: 14px; background: {PANEL}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 8px">'
        f'{row(corner_tag(k, "ink") + src_tag(s), 8, "center")}{heading(t, 14, INK)}{body(r, 12, INK2)}</div>' for k, s, t, r in DECISIONS)
    decisions = map_card("OWNER DECISIONS (DEC 1, D-9 ON DEC 2): OWNER ANSWERED 6, THE REST TAKEN ON RECOMMENDATION",
                         f'<div style="display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 12px">{dec_cells}</div>', tone=INK)

    taps = map_card("TAP LADDER: TIMEKEEPER MODE 20 TO 14 (FIRST MATCH 24 TO 16); TWO-ATHLETE FLOW 15 TO 11 (D-9)", ladder() + tap_table())
    off = map_card("OFF THE HAPPY PATH (NOT IN THE 14)", off_table())
    gap_demo = lambda w, apart, div, line: (
        f'<div style="box-sizing: border-box; padding: 10px 12px 0; background: {VOID}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column">'
        f'{row(mono("THEIR STATED WEIGHT", 10, INK3, 500, 1.68) + mono(f"{B.upper()} · {w} LBS", 12, INK, 700, 1.12), 8, "center", "space-between")}'
        f'<div style="height: 12px"></div>{gap_strip(apart, div)}</div>{para(line, 12, INK3)}')
    gaps = map_card("WEIGHT GAP STRIP (A28, B-2)", col(
        para("Shipped faceoff-body.tsx: the strip always shows; the note shows only when the division gap is above 0. The boards draw it inside the opponent's card (shipped draws it as its own strip).", 13, INK2)
        + gap_demo(B_W, "1.1", "SAME DIVISION", "The sample on every board: same division, no note.")
        + gap_demo("186.1", "13.6", "1 DIVISION APART", "Variant, one division apart: the shipped note appears (TK-WG1)."), 12), w=420)
    off = row(off + gaps, 20, "stretch")
    flow_card = map_card("FLOW: TODAY VS PROPOSED (HANDOFFS PER ATHLETE BEFORE THE CLOCK: 3 TO 2)", flows())

    build_rows = "".join(
        "<tr>" + td(col(heading(k, 15, INK) + mono(s, 10, INK3, 500, 1.12, True, "white-space: normal"), 4), "width: 220px") + td(bullets(items, 13, INK2, 6)) + "</tr>"
        for k, s, items in BUILD)
    build = map_card("WHAT IT TAKES TO BUILD: BACKEND, MOBILE (OTA), NATIVE (TESTFLIGHT)",
                     para("The weight decision is not a flag flip: today the server hard-requires both athletes' opponent checks in timekeeper mode, and Weight looks right, I'm ready silently writes a confirmed opponent check.", 13, INK)
                     + f'<table style="width: 100%; border-collapse: collapse; font-family: {INTER}"><tbody>{build_rows}</tbody></table>')
    unchanged = map_card("NOT CHANGED", bullets([
        "The two-athlete flow, apart from its face-off weight rules (D-9): who starts (the match starts on its own when both are ready), live, result entry and the confirm step stay as shipped. A match with an old-bundle phone keeps the legacy check rules.",
        "Portrait recording for every phone (A21).",
        "No Elo stakes or hints before or during a match; the confirm and face-off show no rating (A11, A25). The verdict keeps it.",
        "Result edit only in the first 30 minutes after the first record (A24, D-10).",
        "After Start, a timekeeper away for 30 s is a no contest (A7, D-17). Before Start, 30 s away asks the next queued name instead (designer assumption, see D-17).",
        "Pause stays server-authoritative (B-3).",
        "No match code in timekeeper mode (PM8).",
    ], 13, INK2, 8), w=420)
    bottom = row(build + unchanged, 20, "stretch")

    idx = "".join(
        f'<a href="{href(b)}" style="box-sizing: border-box; padding: 12px; background: {PANEL}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 6px; min-height: 44px">'
        f'{mono(k, 10, NEG, 700, 1.68)}{heading(t, 14, INK)}{body(d, 12, INK2)}</a>' for b, k, t, d in INDEX)
    index = map_card("BOARDS ON THIS PAGE", f'<div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px">{idx}</div>')

    inner = (f'<div style="padding: 56px; display: flex; flex-direction: column; gap: 24px">'
             f'{head}{top}{round4}{decisions}{taps}{off}{flow_card}{bottom}{index}</div>')
    return w, inner


# =========================================================== page, measure, main
def page(title, w, h, inner):
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title.replace("&", "&amp;").replace("<", "&lt;")}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
{FONTS}
<style>
body{{margin:0;background:#0D0F14;font-family:'Inter',sans-serif;color:#E8EDF2}}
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


def measure(path):
    """Natural height with headless Chrome (the measure approach of the Oct 15 page)."""
    s = open(path).read()
    s = s.replace('<script src="./support.js"></script>', '')
    s = re.sub(r'(<div style="width: \d+px; )height: \d+px;', r'\1height: auto;', s, count=1)
    s = s.replace('</body>', '<script>window.addEventListener("load",()=>setTimeout(()=>{document.body.setAttribute("data-h",document.querySelector("x-dc > div").scrollHeight)},300))</script></body>')
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "m.html")
        open(p, "w").write(s)
        out = subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--virtual-time-budget=6000", "--dump-dom", "file://" + p],
                             capture_output=True, text=True, timeout=120).stdout
    m = re.search(r'data-h="(\d+)"', out)
    return int(m.group(1)) if m else None


def main():
    do_measure = "--no-measure" not in sys.argv
    written = []
    for file, title, fn in BOARDS:
        w, inner = fn()
        assert not any(d in inner + title for d in BAD_DASHES), f"dash in {file}"
        path = os.path.join(OUT, file)
        t = title.replace("Proposed (Nov 30): ", "")
        h = 6000
        open(path, "w").write(page(t, w, h, inner))
        if do_measure:
            mh = measure(path)
            if mh:
                h = mh
                open(path, "w").write(page(t, w, h, inner))
        written.append({"id": file[:-len(".dc.html")], "file": file, "title": title, "w": w, "h": h})
        print(f"{file} {w}x{h}")
    order = ["P-TKS-00-Map", "P-TKS-01-Find-Timekeeper", "P-TKS-02-Timekeeper-Ask", "P-TKS-03-Athlete-Faceoff"]
    written.sort(key=lambda b: order.index(b["id"]))
    json.dump(written, open(os.path.join(HERE, "boards_1.json"), "w"), indent=2, ensure_ascii=False)


if __name__ == "__main__":
    main()
