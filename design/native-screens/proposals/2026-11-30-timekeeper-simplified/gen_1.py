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
CODE = "4827"


def href(bid):
    """Link to a board on this page. P-TKS-04 to 07 belong to gen_2.py: if its file is already in project/,
    the real id is used (matched by the P-TKS-NN prefix), else the guessed id. Rerun after gen_2.py."""
    pre = bid[:9]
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
    return corner_tag(f"OWNER DECISION {d}", "red")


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
    return (f'<div role="alert" style="min-height: 44px; box-sizing: border-box; padding: 10px 12px; display: flex; flex-direction: row; align-items: center; gap: 8px; border: 1px dashed {tone}; border-radius: 3px">'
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
    return (f'<button type="button"{a} style="margin: 0; background: none; cursor: pointer; font: inherit; color: inherit; height: 36px; box-sizing: border-box; display: flex; align-items: center; '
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


def calm_chip(t):
    """One calm deadline chip: hairline, ink, mono. Turns signal red only in the last 2:00 (unchanged rule)."""
    return (f'<span role="timer" style="display: inline-flex; align-items: center; gap: 6px; height: 28px; box-sizing: border-box; padding: 0 9px; align-self: flex-start; '
            f'border: 1px solid {HLS}; border-radius: 2px; flex-shrink: 0">{ic("timer", 13, INK2)}'
            f'<span style="font-family: {MONO}; font-weight: 700; font-size: 11px; line-height: 14px; letter-spacing: 1.12px; font-variant-numeric: tabular-nums; color: {INK}; white-space: nowrap">{q(t)}</span></span>')


def section(t, right=""):
    return row(f'<h2 style="margin: 0; font-family: {MONO}; font-weight: 400; font-size: 11px; line-height: 14px; text-transform: uppercase; letter-spacing: 1.68px; color: {INK3}">{q(t)}</h2>' + right,
               8, "center", "space-between", "margin-top: 2px; flex-shrink: 0")


def checkbox(on, name):
    if on:
        return (f'<button type="button" role="checkbox" aria-checked="true" aria-label="Ask {q(name)}" style="margin: 0; width: 44px; height: 44px; padding: 0; border: none; background: none; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0">'
                f'<span style="width: 24px; height: 24px; border-radius: 2px; background: {INK}; display: flex; align-items: center; justify-content: center">{ic("check", 16, VOID, 3)}</span></button>')
    return (f'<button type="button" role="checkbox" aria-checked="false" aria-label="Ask {q(name)}" style="margin: 0; width: 44px; height: 44px; padding: 0; border: none; background: none; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0">'
            f'<span style="width: 24px; height: 24px; box-sizing: border-box; border-radius: 2px; border: 1.5px solid {HLS}"></span></button>')


def cand(name, sub, sub_color=INK3, live=False, sel=None, right=None, dim=False):
    """A candidate row (crew/candidate-row.tsx look) with a multi-select box instead of a one-off Ask.
    No rating on the row: nothing about ratings is shown before a match (A11)."""
    r = right if right is not None else ""
    if sel is not None:
        r += checkbox(sel, name)
    op = " opacity: 0.45;" if dim else ""
    bd = f"border: 1px solid {HLS}; background: {BRIGHT};" if sel else f"border: 1px solid {PANEL}; background: {PANEL};"
    return (f'<div style="min-height: 52px; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; gap: 10px; border-radius: 3px; {bd} padding: 4px 4px 4px 10px; flex-shrink: 0;{op}">'
            f'{avatar(name)}'
            f'<span style="flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 2px">{heading(name, 14, INK, extra="white-space: nowrap; overflow: hidden; text-overflow: ellipsis")}'
            f'{mono(sub, 10, sub_color, 500, 1.12)}</span>{r}</div>')


def search_field(ph="Search anyone on ELO RATED"):
    return (f'<label style="height: 44px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 8px; background: {PLATE}; '
            f'border: 1px solid {HLS}; border-radius: 3px; flex-shrink: 0">{ic("search", 16, INK3)}'
            f'<input type="search" placeholder="{q(ph)}" aria-label="{q(ph)}" style="flex: 1; min-width: 0; margin: 0; padding: 0; border: none; outline: none; background: none; font-family: {INTER}; font-size: 14px; color: {INK}"></label>')


def weight_card(state="open", w=A_W):
    """The athlete's own stated weight in the finder: information only (owner, 2026-12-01). It is confirmed by the one
    Ready at {w} lbs tap at the face-off; there is no separate own-weight confirm anywhere. Edit changes THIS match's
    weight (reweigh_for_match), not the profile. `state` is kept for call compatibility."""
    lbl = mono("YOUR WEIGHT", 10, INK3, 500, 2.52)
    val = bebas(f"{w} LBS", 30)
    hint = mono("YOU CONFIRM IT WITH READY", 10, INK3, 500, 1.12)
    return (f'<section aria-label="Your weight" style="box-sizing: border-box; padding: 10px 12px 2px; background: {PLATE}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 0; flex-shrink: 0">'
            f'{row(col(lbl + val, 2) + hint, 12, "flex-end", "space-between")}'
            f'{link("Not my weight? Edit", 12, INK2, "Edit your weight for this match")}</section>')


def bottom_bar(inner, gap=8):
    return f'<div style="flex-shrink: 0; display: flex; flex-direction: column; gap: {gap}px; padding-top: 10px; border-top: 1px solid {HLF}">{inner}</div>'


def scroll(inner, gap=8):
    return f'<div style="flex: 1 1 0; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'


def finder_head(chip="10:00 TO FIND A TIMEKEEPER"):
    return (col(heading("Who" + APOS + "s timing?", 22, INK, tag="h1")
                + para("They start the match, run the clock and record the result. They can" + APOS + "t be either of you.", 13, INK2), 4)
            + calm_chip(chip))


def ask_status_row(name, state, tone=AMBER):
    mark = dot(tone) if tone != INK else ic("check", 13, INK, 3)
    return (f'<div style="height: 40px; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; gap: 10px; padding: 0 10px; border-top: 1px solid {HLF}">'
            f'{avatar(name, 24, 10)}<span style="flex: 1; min-width: 0">{heading(name, 13, INK)}</span>{row(mark + mono(state, 10, tone, 700, 1.68), 7)}</div>')


def asks_card(title, people, foot=None):
    rows_ = "".join(ask_status_row(*p) for p in people)
    f = foot or ""
    return (f'<section role="status" style="box-sizing: border-box; padding: 14px 4px 4px; display: flex; flex-direction: column; gap: 10px; background: {PLATE}; border: 1px solid {HL}; border-top: 2px solid {AMBER}; border-radius: 3px; flex-shrink: 0">'
            f'<div style="padding: 0 10px">{row(dot() + heading(title, 15, INK), 9, "flex-start")}</div>'
            f'<div style="padding: 0 10px">{para("First to accept times the match. The other asks are withdrawn for you.", 12, INK2)}</div>'
            f'<div>{rows_}</div>{f}</section>')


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


def ready_line(label, done):
    """An athlete's state as a plain mono line (no border, no fill, never tappable-looking): done = ink with a check,
    pending = attention amber with a dot. Never Gain Green, never red."""
    if done:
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
            f'<div style="display: flex; flex-direction: row; gap: 8px; align-items: center; flex-wrap: wrap">{mono(f["step"], 11, INK, 700, 2.52)}{"".join(f["chips"])}</div>'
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
def finder_list(selected=(TK, BENCH), dim=False):
    sel = lambda n: (n in selected) if selected is not None else None
    live_now = mono("UPDATES LIVE", 10, INK3, 500, 1.68)
    return (section("RECENT TIMEKEEPERS")
            + cand(TK, "TIMED 2 OF YOUR MATCHES", sel=sel(TK), dim=dim)
            + section("HERE NOW", live_now)
            + cand(BENCH, "ON THE MAT", INK2, sel=sel(BENCH), right=live_pill(), dim=dim)
            + cand("K. Mori", "SAME GYM", INK3, sel=sel("K. Mori"), right=live_pill(), dim=dim)
            + section("FRIENDS")
            + cand("P. Shah", "FRIEND · ONLINE", sel=sel("P. Shah"), dim=dim))


@board("P-TKS-01-Find-Timekeeper.dc.html", "Proposed (Nov 30): Find a timekeeper, one screen for both athletes (weigh-in, ask up to 3, match code, +5:00)")
def b01():
    f1 = phone(top_bar("FIND A TIMEKEEPER") + finder_head() + weight_card("open") + search_field()
               + scroll(finder_list((TK,))) +
               bottom_bar(mono("PICK UP TO 3 · 1 PICKED", 10, INK3, 500, 1.68, True, "align-self: center") + btn_red(f"Ask {TK}", 56)),
               pad="55px 16px 30px 16px", gap=12)

    asked = asks_card(f"Asked {TK}, {BENCH}.", [(TK, "WAITING · 1:42"), (BENCH, "WAITING · 1:42")],
                      f'<div style="padding: 4px 6px 6px">{btn_sec("Ask someone else", 44)}</div>')
    f2 = phone(top_bar("FIND A TIMEKEEPER") + finder_head("8:47 TO FIND A TIMEKEEPER") + weight_card("done") + asked
               + scroll(section("WHILE YOU WAIT") + para("Warm up. You can keep this screen open or lock your phone: we" + APOS + "ll buzz you when someone accepts.", 13, INK2)),
               pad="55px 16px 30px 16px", gap=12)

    asked_b = asks_card(f"{A} asked {TK}, {BENCH}.", [(TK, "WAITING · 1:42"), (BENCH, "WAITING · 1:42")],
                        f'<div style="padding: 4px 6px 6px">{btn_sec("Ask someone else", 44)}</div>')
    f2b = phone(top_bar("FIND A TIMEKEEPER") + finder_head("8:47 TO FIND A TIMEKEEPER") + weight_card("open", B_W) + asked_b
                + scroll(para("Either of you can ask. Asking more people adds to the same list (3 at most).", 12, INK3)),
                pad="55px 16px 30px 16px", gap=12)

    seated = (f'<section role="status" style="box-sizing: border-box; padding: 18px 14px; display: flex; flex-direction: column; gap: 12px; background: {PLATE}; border: 1px solid {HLS}; border-top: 2px solid {INK}; border-radius: 3px">'
              f'{row(avatar(TK, 44, 13) + col(mono("TIMEKEEPER", 10, INK3, 500, 2.52) + heading(f"{TK} is timing", 20, INK, tag="h2"), 2), 12)}'
              f'{para(f"{TK} is setting up the camera. The face-off opens now.", 13, INK2)}</section>')
    f3 = phone(top_bar("FIND A TIMEKEEPER") + toast(f"{BENCH}" + APOS + "s ask was withdrawn.") + seated + weight_card("done")
               + f'<div style="flex: 1"></div>'
               + row(mono("OPENING THE FACE-OFF", 10, INK2, 700, 2.52) + ic("arrow_r", 14, INK2), 8, "center", "center")
               + f'<a href="{href("P-TKS-03-Athlete-Faceoff")}" style="align-self: center">{mono("CONTINUES ON BOARD P-TKS-03", 10, NEG, 700, 1.68)}</a>',
               pad="55px 16px 34px 16px", gap=14)

    empty = (section("RECENT TIMEKEEPERS") + f'<p style="margin: 0; padding: 10px 0; border-top: 1px dashed {HL}; border-bottom: 1px dashed {HL}">{body("Nobody has timed for you yet.", 13, INK2)}</p>'
             + section("HERE NOW", mono("UPDATES LIVE", 10, INK3, 500, 1.68)) + f'<p style="margin: 0; padding: 10px 0; border-top: 1px dashed {HL}; border-bottom: 1px dashed {HL}">{body("Nobody nearby is live right now.", 13, INK2)}</p>'
             + section("FRIENDS") + f'<p style="margin: 0; padding: 10px 0; border-top: 1px dashed {HL}; border-bottom: 1px dashed {HL}">{body("No friends online.", 13, INK2)}</p>')
    f4 = phone(top_bar("FIND A TIMEKEEPER") + finder_head("6:30 TO FIND A TIMEKEEPER") + weight_card("done") + search_field()
               + scroll(empty)
               + bottom_bar(heading("Nobody on the app here?", 15, INK) + para("Someone on the bench can time it from their own phone with a code.", 13, INK2)
                            + btn_red("Show match code", 56)),
               pad="55px 16px 30px 16px", gap=12)

    digits = "".join(f'<span style="width: 60px; height: 76px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {PLATE}; border: 1px solid {HLS}; border-radius: 3px">{bebas(d, 52)}</span>' for d in CODE)
    qr = (f'<div role="img" aria-label="QR code for match code {CODE}" style="width: 168px; height: 168px; box-sizing: border-box; align-self: center; background: {INK}; border-radius: 3px; display: flex; align-items: center; justify-content: center">'
          f'<div style="width: 140px; height: 140px; display: flex; align-items: center; justify-content: center; border: 2px dashed {VOID}">{mono("QR PLACEHOLDER", 10, VOID, 700, 1.12)}</div></div>')
    code_sheet = (f'<div role="dialog" aria-modal="true" aria-label="Match code" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px 8px 0 0; padding: 22px 16px 30px; display: flex; flex-direction: column; gap: 18px">'
                  f'{row(mono("MATCH CODE", 10, INK3, 700, 2.52) + mono("VALID 6:12", 11, INK2, 700, 1.12), 8, "center", "space-between")}'
                  f'{row(digits, 10, "center", "center")}{qr}'
                  f'{para("Someone on the bench opens ELO RATED, taps Timekeep a match and enters this code.", 14, INK, "text-align: center")}'
                  f'{btn_sec("Done", 48)}</div>')
    f4b = frame(f'<div style="flex: 1; display: flex; flex-direction: column; justify-content: flex-end; background: rgba(0,0,0,0.6); padding-top: 120px">{code_sheet}</div>')

    end_sheet = (f'<div role="dialog" aria-modal="true" aria-label="No timekeeper yet" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px; padding: 24px 16px; display: flex; flex-direction: column; gap: 16px">'
                 f'{calm_chip("0:00 TO FIND A TIMEKEEPER")}'
                 f'{heading("No timekeeper yet", 20, INK, tag="h2")}'
                 f'{para("Keep looking for 5 more minutes, or cancel. A cancelled match won" + APOS + "t count for either of you.", 14, INK2)}'
                 f'{col(btn_red("Keep looking (+5:00)", 56) + btn_sec("Cancel match", 48, color=INK2), 10)}</div>')
    f5 = frame(f'<div style="flex: 1; box-sizing: border-box; background: rgba(0,0,0,0.6); padding: 0 16px; display: flex; flex-direction: column; justify-content: center">{end_sheet}</div>')

    frames = [
        fr("1 · ATHLETE (M. REYES)", "Who's timing?", f1,
           ["One screen for both athletes. Own stated weight first, information only: it is confirmed by the single Ready at 172.5 lbs tap at the face-off, so there is no separate weight confirm and nothing waits for the timekeeper (fixes P2-1). Not my weight? Edit opens Your weight for this match (it re-weighs this match, not the profile).",
            "Sections in order: RECENT TIMEKEEPERS (timed for either athlete before), HERE NOW (live nearby, distance band shown), FRIENDS. The list updates on its own and supports pull to refresh. Search reaches the server: any member by name.",
            "Top recent timekeeper is pre-ticked; tick more to ask up to 3. The happy path is one tap, like today: Ask J. Cruz. With more ticked the button counts them (Ask 2 people). The one red primary on the surface is the ask."],
           "Who's timing? · YOUR WEIGHT 172.5 LBS · YOU CONFIRM IT WITH READY · Not my weight? Edit · 10:00 TO FIND A TIMEKEEPER · Search anyone on ELO RATED · RECENT TIMEKEEPERS · TIMED 2 OF YOUR MATCHES · HERE NOW · ON THE MAT · FRIENDS · PICK UP TO 3 · 1 PICKED · Ask J. Cruz (Ask {n} people with more ticked); TK-P3 kept",
           [dtag("D-1"), dtag("D-3")]),
        fr("2 · ATHLETE (M. REYES)", "Asks in flight", f2,
           ["M. Reyes ticked S. Patel as well, so both asks are live at once (D-1). Each row shows its own state and answer clock (2:00 each, unchanged). The first accept seats the timekeeper; the others are withdrawn and get a quiet note: J. Cruz is timing this one.",
            "Nothing else is owed before the face-off: the own weight is confirmed there, with Ready."],
           "Asked J. Cruz, S. Patel. · First to accept times the match. · WAITING · Ask someone else",
           [dtag("D-1")]),
        fr("2b · OTHER ATHLETE (D. OKAFOR)", "The other athlete sees the same asks", f2b,
           ["Same screen, same live list of asks, named for who sent them. D. Okafor sees his own stated weight and can fix it here in parallel. Either athlete can ask; the cap of 3 is per match, not per athlete."],
           "M. Reyes asked J. Cruz, S. Patel. · YOUR WEIGHT 171.4 LBS",
           []),
        fr("3 · ATHLETE", "Seated: J. Cruz is timing", f3,
           ["J. Cruz accepted first and allowed the camera on their phone (board P-TKS-02, frame 3). Both athletes move to the face-off on their own; nobody taps here.",
            "Same seated state whether the timekeeper accepted an ask or joined by code from the bench (board P-TKS-02, frame 5): the athletes see the same card with that person's name (the toast only appears when other asks were withdrawn).",
            "S. Patel's sheet closes with: J. Cruz is timing this one."],
           "J. Cruz is timing · S. Patel's ask was withdrawn. · OPENING THE FACE-OFF",
           []),
        fr("4 · ATHLETE", "Nobody to ask: Show match code", f4,
           ["All three sections empty. The search still works. The fallback is a code a bench person enters from Home (board P-TKS-02, frame 5)."],
           "Nobody has timed for you yet. · Nobody nearby is live right now. · No friends online. · Nobody on the app here? · Show match code",
           [dtag("D-2")]),
        fr("4b · ATHLETE", "Match code and QR", f4b,
           ["A 4-digit code and QR, valid while the find deadline runs. Entering it sends the same request as an ask: the bench person accepts on their own phone (consent, camera) and is seated. Busy, deadline and one-timekeeper rules apply as for an ask."],
           "MATCH CODE · 4827 · Someone on the bench opens ELO RATED, taps Timekeep a match and enters this code. · Done",
           [dtag("D-2")]),
        fr("5 · ATHLETE", "10:00 reached: keep looking once", f5,
           ["Shown to both athletes at 0:00 instead of cancelling straight away. Keep looking adds 5:00 once per match; either athlete can take it. At the second expiry the match cancels as today (no contest, no rating).",
            "The chip turns signal red in the last 2:00 of either window (shipped rule)."],
           "No timekeeper yet · Keep looking (+5:00) · Cancel match",
           [dtag("D-4")]),
    ]
    return row_board(KICK, "Find a timekeeper (athletes)",
                     "Replaces the one-at-a-time picker. Both athletes look for a timekeeper at the same time, on one screen, with their own weight already on it. Asks go to up to 3 people at once; the first to accept times the match. If nobody is on the app, a bench person joins by code.",
                     frames)


# =========================================================== P-TKS-02 the asked person
def matchup():
    """The asked person's matchup: the shared VS fight card, no you-side, no weights (W1)."""
    return vs_card({"name": A, "init": "MR"}, {"name": B, "init": "DO"}, None, 112, stack=True)


COMMIT = "Film in portrait, run the clock, record the result. About 8 minutes. Keep the app open until the upload finishes."
# Shipped AI_CONSENT_COPY.timekeeperBody (apps/mobile/lib/moderation/moderation-copy.ts), verbatim: it already names no
# vendors, and it keeps the third-party AI disclosure that App Review 5.1.2(i) needs.
CONSENT = ("As timekeeper, you film this match. The video is uploaded to verify the result, protect against fraud and keep the "
           "rankings fair, and to make highlights and promotional content. We may use third-party AI services to analyse it.")


def ask_sheet(first=True, timer="1:52"):
    consent = ""
    if first:
        consent = (f'<div style="display: flex; flex-direction: column; gap: 6px; padding: 12px; border: 1px solid {HL}; border-radius: 3px">'
                   f'{row(ic("video", 15, INK2) + mono("BEFORE YOU FILM", 10, INK2, 700, 2.52), 8)}'
                   f'{para(CONSENT, 12, INK2)}'
                   f'<a href="#" style="align-self: flex-start; min-height: 32px; display: inline-flex; align-items: center; color: {INK}">{body("Read the Privacy Policy", 12, INK, extra="text-decoration: underline")}</a></div>')
    primary = "Accept and film" if first else "Accept"
    btns = (f'<div style="display: flex; gap: 12px">{btn_sec("Decline", 56, aria="Decline timekeeping", extra="flex: 1 1 0")}'
            f'{btn_red(primary, 56, href("P-TKS-02-Timekeeper-Ask"), extra="flex: 2 1 0")}</div>')
    m, s = timer.split(":")
    return (f'<div role="dialog" aria-modal="true" aria-label="Timekeep this match?" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px; padding: 22px 16px; display: flex; flex-direction: column; gap: 16px">'
            f'{row(mono(f"{A.upper()} ASKED YOU", 10, INK2, 700, 2.52) + f"<span role=\"timer\" aria-label=\"{int(m)} minute {int(s)} seconds to answer\">{mono("ANSWER IN " + timer, 13, INK, 700, 0.5, False)}</span>", 10, "center", "space-between")}'
            f'{heading("Timekeep this match?", 22, INK, tag="h1")}'
            f'{matchup()}'
            f'{row(corner_tag("6 MIN MATCH", "ink") + mono("ABOUT 8 MIN IN ALL", 10, INK3, 500, 1.68), 10)}'
            f'{para(COMMIT, 14, INK)}'
            f'{para("Your rating isn" + APOS + "t affected.", 13, INK2)}'
            f'{consent}{btns}</div>')


@board("P-TKS-02-Timekeeper-Ask.dc.html", "Proposed (Nov 30): The asked person (who asks, what it commits, Accept and film, camera at accept, reopen from Home, join by code)")
def b02():
    dim = "background: rgba(0,0,0,0.6)"
    f1 = frame(f'<div style="flex: 1; box-sizing: border-box; {dim}; padding: 0 12px; display: flex; flex-direction: column; justify-content: center">{ask_sheet(True)}</div>')
    f2 = frame(f'<div style="flex: 1; box-sizing: border-box; {dim}; padding: 0 12px; display: flex; flex-direction: column; justify-content: center">{ask_sheet(False)}</div>')

    perm = (f'<div style="flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 22px">'
            f'{row(f"<span style=\"width: 64px; height: 64px; box-sizing: border-box; border: 1px solid {HLS}; border-radius: 3px; display: flex; align-items: center; justify-content: center\">{ic("video", 30, INK)}</span>" + f"<span style=\"width: 64px; height: 64px; box-sizing: border-box; border: 1px solid {HLS}; border-radius: 3px; display: flex; align-items: center; justify-content: center\">{ic("mic", 30, INK)}</span>", 12)}'
            f'{mono("YOU" + APOS + "RE TIMING " + A.upper() + " VS " + B.upper(), 10, INK2, 700, 2.52)}'
            f'{heading("Allow the camera and microphone so the match can start on time.", 24, INK, tag="h1")}'
            f'{para("You film the match in portrait, with sound. Your phone asks twice now: camera, then microphone.", 14, INK2)}'
            f'</div>')
    f2b = phone(toast(f"{TK} is timing this one.", tone=HLS)
                + f'<div style="flex: 1; display: flex; align-items: center; justify-content: center; border: 1px dashed {HL}; border-radius: 3px">{mono("PREVIOUS SCREEN", 10, PH, 500, 2)}</div>', pad="60px 16px 34px 16px")
    f3 = phone(top_bar("TIMEKEEPER", "Leave", "Stop timekeeping") + perm + f'<div role="status" style="height: 64px; display: flex; align-items: center; justify-content: center; border: 1px solid {HL}; border-radius: 3px">{mono("YOUR PHONE IS ASKING", 10, INK2, 700, 2.52)}</div>', pad="55px 16px 34px 16px", gap=16)

    banner = (f'<section aria-label="Timekeeper request" style="box-sizing: border-box; padding: 4px 4px 4px 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; background: {PLATE}; border: 1px solid {HLS}; border-top: 2px solid {AMBER}; border-radius: 3px">'
              f'{ic("stopwatch", 18, AMBER)}<span style="flex: 1; min-width: 0">{body(f"{A} asked you to timekeep", 13, INK, 500)}</span>'
              f'{mono("1:20", 12, INK, 700, 0.5, False)}{btn_small("Open", "Open the timekeeper request")}</section>')
    tk_entry = (f'<a href="#" style="min-height: 56px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 12px; background: {PANEL}; border: 1px solid {HL}; border-radius: 3px; color: {INK}">'
                f'{ic("qr", 18, INK2)}<span style="flex: 1; display: flex; flex-direction: column; gap: 2px">{heading("Timekeep a match", 14, INK)}{body("Enter a match code from an athlete" + APOS + "s phone", 12, INK3)}</span>{ic("chev_r", 16, INK3)}</a>')
    home = (row(f'<span style="font-family: {BEBAS}; font-size: 26px; line-height: 30px; letter-spacing: 1px; color: {INK}">ELO RATED</span>', 8, "center", "space-between", "height: 44px; flex-shrink: 0")
            + banner
            + f'<div style="flex: 1; display: flex; align-items: center; justify-content: center; border: 1px dashed {HL}; border-radius: 3px">{mono("HOME (UNCHANGED)", 10, PH, 500, 2)}</div>'
            + tk_entry)
    f4 = phone(home, pad="55px 16px 34px 16px", gap=14)

    boxes = "".join(f'<span style="width: 64px; height: 80px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {PLATE}; border: 1px solid {INK2}; border-radius: 3px">{bebas(d, 52)}</span>' for i, d in enumerate(CODE))
    code_screen = (f'{heading("Timekeep a match", 24, INK, tag="h1")}'
                   f'{para("Enter the 4-digit code on an athlete" + APOS + "s phone, or scan their QR.", 14, INK2)}'
                   f'<label style="display: flex; flex-direction: column; gap: 10px">{mono("MATCH CODE", 10, INK3, 500, 2.52)}'
                   f'<input type="text" inputmode="numeric" maxlength="4" value="4827" aria-label="Match code" style="position: absolute; width: 1px; height: 1px; opacity: 0; margin: 0; padding: 0; border: none">'
                   f'{row(boxes, 12, "center", "flex-start")}</label>'
                   f'{btn_sec("Scan QR code", 48)}'
                   f'<div style="flex: 1"></div>'
                   f'{btn_red("Continue", 64)}')
    f5 = phone(top_bar("TIMEKEEP A MATCH", "Home", "Back to Home") + code_screen, pad="55px 16px 34px 16px", gap=16)

    frames = [
        fr("1 · ASKED PERSON (J. CRUZ), FIRST TIME", "Who asks, what it commits, Accept and film", f1,
           ["Names who is asking, shows the matchup, the match length and the commitment. The consent text is on the sheet and the button names it, so one tap records consent and accepts (merges the separate Before you film sheet; App Review 5.1.2(i) still met).",
            "The consent text is the shipped timekeeper consent, verbatim (it names no vendors; the Privacy Policy lists them) and keeps its consent version. Only the button changes: Allow and film becomes Accept and film. Legal review of the merged sheet.",
            "Decline is one tap. Only if tapped within 2 s of the sheet opening does it ask Decline? first (anti mis-tap)."],
           "M. REYES ASKED YOU · ANSWER IN 1:52 · Timekeep this match? · 6 MIN MATCH · Film in portrait, run the clock, record the result. About 8 minutes. Keep the app open until the upload finishes. · Accept and film · Decline",
           [dtag("D-5")]),
        fr("2 · ASKED PERSON, REPEAT", "Already consented: Accept", f2,
           ["Same sheet without the consent block. Accept seats J. Cruz if nobody accepted first; otherwise the sheet closes with J. Cruz is timing this one (or the other name)."],
           "Accept · Decline · Your rating isn't affected.", []),
        fr("2b · ASKED PERSON (S. PATEL)", "Someone else accepted first", f2b,
           ["S. Patel was asked too, but J. Cruz accepted first. S. Patel's sheet closes on its own and a quiet toast says who is timing; nothing to tap. The Home banner goes too."],
           "J. Cruz is timing this one.", []),
        fr("3 · TIMEKEEPER", "Right after Accept: camera and microphone", f3,
           ["Asked now, before the face-off, so the no-contest clock never runs during OS prompts. The iOS camera prompt opens over this explainer by itself, then the microphone prompt: no in-app button, so the first match costs only the 2 OS taps the tap budget counts (an Allow button here would be a third, like today's Grant Access).",
            "Denied: the shipped Open Settings path, shown here rather than on the face-off. Already granted: this screen is skipped."],
           "Allow the camera and microphone so the match can start on time. · You film the match in portrait, with sound. Your phone asks twice now: camera, then microphone. · YOUR PHONE IS ASKING", []),
        fr("4 · ASKED PERSON", "Reopen from Home until it lapses", f4,
           ["Dismissed the sheet or missed the push? A banner on Home reopens it while the 2:00 request is open. It goes when the request lapses, is withdrawn or someone else is seated.",
            "Timekeep a match is the code entry for a bench person (frame 5)."],
           "M. Reyes asked you to timekeep · Open · 1:20 · Timekeep a match", []),
        fr("5 · BENCH PERSON (S. PATEL)", "Timekeep a match by code", f5,
           ["From Home. The 4-digit code or QR from an athlete's phone (board P-TKS-01, frame 4b). Continue opens the same request sheet (frame 1 or 2), then the camera step. A wrong or expired code says so under the boxes."],
           "Timekeep a match · Enter the 4-digit code on an athlete's phone, or scan their QR. · MATCH CODE · Scan QR code · Continue",
           [dtag("D-2")]),
    ]
    return row_board(KICK, f"The asked person ({TK}'s phone)",
                     "The sheet says who is asking and what timing involves. A first-time timekeeper gives consent and accepts in one tap. Camera and microphone are allowed straight after accepting, before the face-off. A missed request can be reopened from Home, and a bench person can join by code.",
                     frames)


# =========================================================== P-TKS-03 athlete face-off
def face_plate(my_w_ok=True, my_ready=False, opp_ready=False):
    """Matchup plate: the shared VS fight card, you on the left with your own weight; no rating (A11)."""
    mine = mono(f"{A_W} LBS", 11, INK2, 500, 0, False)  # confirmed by the Ready at {w} lbs tap; the state line says READY
    st = lambda r: ready_line("READY" if r else "NOT READY", r)
    return vs_card({"name": A, "init": "MR", "sub": mine + st(my_ready)}, {"name": B, "init": "DO", "sub": mono("OPPONENT", 10, INK3, 500, 1.68) + st(opp_ready)}, "left", 84)


def opp_weight():
    """Opponent's stated weight, information only, with the optional flag link (W3). Never a button."""
    return (f'<section aria-label="Opponent weight" style="display: flex; flex-direction: column; gap: 0; padding: 10px 12px 0; border: 1px solid {HL}; border-radius: 3px; flex-shrink: 0">'
            f'{row(mono("THEIR STATED WEIGHT", 10, INK3, 500, 1.68) + mono(f"{B.upper()} · {B_W} LBS", 12, INK, 700, 1.12, True), 8, "center", "space-between")}'
            f'<div style="display: flex; justify-content: flex-end">{link("Opponent" + APOS + "s weight looks off?", 12, INK2, "Question the opponent" + APOS + "s weight")}</div></section>')


def rec_row():
    return (f'<a href="#" aria-label="Record from my phone, off. Open to change" style="height: 44px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; border: 1px solid {HLF}; border-radius: 3px; color: {INK}; flex-shrink: 0">'
            f'{ic("video", 15, INK3)}<span style="flex: 1">{body("Record from my phone", 13, INK2)}</span>{mono("OFF", 10, INK3, 700, 1.68)}{ic("chev_d", 14, INK3)}</a>')


def tk_row(state, ok=False):
    """Owner, Dec 1: the timekeeper is the third seat of the matchup, a slim strip fused under the VS plate with the
    same state line as the athletes (ready_line): CAMERA READY in ink with a check, or the amber pending state.
    No separate bordered row, no second READY TO START that repeats the status line."""
    return (f'<div role="group" aria-label="Timekeeper {TK}" style="height: 40px; flex-shrink: 0; box-sizing: border-box; margin-top: -10px; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; background: {PLATE}; border-top: 1px solid {HLF}">'
            f'<span aria-hidden="true" style="width: 24px; height: 24px; box-sizing: border-box; border-radius: 2px; border: 1px solid {HLS}; background: {BRIGHT}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-family: {MONO}; font-weight: 700; font-size: 10px; color: {INK}">JC</span>'
            f'<span style="flex: 1; min-width: 0; display: flex; flex-direction: row; align-items: baseline; gap: 6px">{mono("TIMED BY", 10, INK3, 500, 1.68)}{mono(TK, 12, INK, 700, 1.12)}</span>'
            f'{ready_line(state, ok)}</div>')


def status_line(t, color=INK):
    return f'<div role="status" style="display: flex; justify-content: center; flex-shrink: 0">{mono(t, 12, color, 700, 1.68)}</div>'


def face(pl, tk_state, tk_ok, status, bottom, my_w_ok=True):
    return phone(top_bar("FACE-OFF") + face_plate(my_w_ok, pl[0][1] == "ok", pl[1][1] == "ok") + tk_row(tk_state, tk_ok) + opp_weight()
                 + f'<div style="flex: 1; min-height: 24px"></div>'
                 + rec_row() + status_line(status) + bottom,
                 pad="55px 16px 30px 16px", gap=12)


@board("P-TKS-03-Athlete-Faceoff.dc.html", "Proposed (Nov 30): Athlete face-off, own weight only, one Ready at {w} lbs tap, optional flag link")
def b03():
    NR, RD = "NOT READY", "READY"
    f1 = face((("YOU · " + NR, "wait"), (f"{B.upper()} · {NR}", "wait")), "SETTING UP CAMERA", False,
              f"{TK.upper()} IS SETTING UP THE CAMERA",
              col(btn_red(f"Ready at {A_W} lbs", 72) + f'<div style="display: flex; justify-content: center">{link("Not my weight? Edit", 13, INK2, "Edit your weight for this match", "align-self: center")}</div>', 0))
    # 2b: edit weight sheet
    field = (f'<label style="display: flex; flex-direction: column; gap: 8px">{mono("YOUR WEIGHT FOR THIS MATCH", 10, INK3, 500, 2.52)}'
             f'<span style="display: flex; flex-direction: row; align-items: center; gap: 10px">'
             f'<input type="text" inputmode="decimal" value="173.0" aria-label="Your weight for this match, in pounds" style="width: 140px; height: 64px; box-sizing: border-box; padding: 0 12px; margin: 0; font-family: {MONO}; font-weight: 700; font-size: 26px; color: {INK}; background: {VOID}; border: 1px solid {INK2}; border-radius: 3px; outline: none">'
             f'{mono("LBS", 12, INK2, 500, 2.52)}</span></label>')
    edit_sheet = (f'<div role="dialog" aria-modal="true" aria-label="Your weight for this match" style="box-sizing: border-box; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px 8px 0 0; padding: 22px 16px 30px; display: flex; flex-direction: column; gap: 16px">'
                  f'{heading("Your weight for this match", 20, INK, tag="h2")}'
                  f'{para(f"{B} sees the new weight. It counts for this match only; your profile weight doesn" + APOS + "t change.", 13, INK2)}'
                  f'{field}{btn_red("Save and ready", 64)}{btn_ghost("Cancel", 44)}</div>')
    f1b = frame(f'<div style="flex: 1; display: flex; flex-direction: column; justify-content: flex-end; background: rgba(0,0,0,0.6)">{edit_sheet}</div>')
    f2 = face((("YOU · " + RD, "ok"), (f"{B.upper()} · {NR}", "wait")), "CAMERA READY", True,
              f"WAITING FOR {B.upper()}", f'<div style="height: 72px; display: flex; align-items: center; justify-content: center">{body("You" + APOS + "re ready. Nothing else to do.", 13, INK3)}</div>')
    f3 = face((("YOU · " + RD, "ok"), (f"{B.upper()} · {RD}", "ok")), "CAMERA READY", True,
              f"{TK.upper()} STARTS THE MATCH", f'<div style="height: 72px; display: flex; align-items: center; justify-content: center">{body("The countdown starts on every phone.", 13, INK3)}</div>')
    frames = [
        fr("1 · ATHLETE (M. REYES)", "One tap: Ready at 172.5 lbs", f1,
           ["W2: the one ready button always names my own weight: one tap confirms it and marks me ready (markMatchReady with no opponent check). Not my weight? Edit sits under it with its own 44 px target. The opponent's stated weight is information only; nobody confirms anybody else's weight.",
            "W3: the flag is a small text link by the opponent's weight at the top, far from the buttons (more than 24 px; here over 300 px). Never a full-width button.",
            "Each athlete's state is a mono line inside the VS plate (NOT READY in amber, READY in ink with a check), not a separate box. The status line names the real blocker. Record from my phone is a collapsed row (D8 keeps it optional)."],
           "THEIR STATED WEIGHT · D. OKAFOR · 171.4 LBS · Opponent's weight looks off? · NOT READY · J. CRUZ IS SETTING UP THE CAMERA · Ready at 172.5 lbs · Not my weight? Edit · Record from my phone",
           []),
        fr("1b · ATHLETE", "Not my weight? Edit: this match's weight", f1b,
           ["Changes the rated weight for this match (reweigh_for_match), not the profile weight editor. Saving clears only my own ready and marks me ready at the new weight; the opponent and timekeeper see the change. Same sheet from the finder's weight card (there it saves the weight without marking ready)."],
           "Your weight for this match · YOUR WEIGHT FOR THIS MATCH · Save and ready · Cancel", []),
        fr("2 · ATHLETE", "After ready: waiting for D. Okafor", f2,
           ["The flag link stays until the timekeeper taps Start: if D. Okafor re-weighs, I can still question it (board P-TKS-04). No second tap is owed."],
           "READY (yours) · NOT READY (D. Okafor), both inside the VS plate · WAITING FOR D. OKAFOR", []),
        fr("3 · ATHLETE", "Both ready: J. CRUZ STARTS THE MATCH", f3,
           ["No auto-start: the timekeeper's Start (board P-TKS-05) runs the shared countdown. The flag link is still there until Start; after Start, flags are closed."],
           "J. CRUZ STARTS THE MATCH", []),
    ]
    return row_board(KICK, "Athlete face-off (each athlete's phone)",
                     "Each athlete confirms only their own weight (W2), with the one tap that also marks them ready: Ready at 172.5 lbs. The opponent's stated weight is shown for information, with an optional text link to question it (W3).",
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
        "gone": (INK3, f"1px dashed {HL}", "transparent", "text-decoration: line-through; "),
        "merged": (AMBER, f"1px dashed {AMBER_RULE}", "transparent", ""),
        "os": (INK2, f"1px dotted {HLS}", "transparent", ""),
    }
    c, b, bg, deco = styles[kind]
    return (f'<span style="display: inline-flex; align-items: center; height: 26px; box-sizing: border-box; padding: 0 8px; border: {b}; border-radius: 2px; background: {bg}; '
            f'font-family: {INTER}; font-size: 12px; line-height: 16px; color: {c}; white-space: nowrap; {deco}">{q(t)}</span>')


def chips(items):
    return f'<div style="display: flex; flex-direction: row; flex-wrap: wrap; gap: 6px">{"".join(step_chip(*i) if isinstance(i, tuple) else step_chip(i) for i in items)}</div>'


def tap_table():
    th = lambda t, extra="": f'<th scope="col" style="text-align: left; padding: 10px 12px; border-bottom: 1px solid {HLS}; {extra}">{mono(t, 10, INK3, 700, 2.52)}</th>'

    def td(x, extra=""):
        return f'<td style="padding: 12px; border-bottom: 1px solid {HLF}; vertical-align: top; {extra}">{x}</td>'

    def num(n, color=INK):
        return f'<span style="font-family: {BEBAS}; font-size: 40px; line-height: 40px; color: {color}">{n}</span>'
    rows_ = [
        ("Challenger (asks)", 6, [("Roll",), ("Ask",), ("Confirm lbs", "gone"), ("Weight looks right, I'm ready", "gone"), ("Confirm result", "gone"), ("Back",)],
         4, [("Roll",), ("Ask",), ("Ready at 172.5 lbs",), ("Back",)], "Confirms own weight and ready in one tap. No confirm-result tap."),
        ("Challenged", 5, [("Accept",), ("Confirm lbs", "gone"), ("Weight looks right, I'm ready", "gone"), ("Confirm result", "gone"), ("Back",)],
         3, [("Accept",), ("Ready at 171.4 lbs",), ("Back",)], "Confirms own weight and ready in one tap."),
        ("Timekeeper", 9, [("Accept",), ("Confirm A", "gone"), ("Confirm B", "gone"), ("Start",), ("Hold",), ("Winner",), ("Finish",), ("Record",), ("Done",)],
         7, [("Accept",), ("Start",), ("Hold",), ("Winner",), ("Finish chip",), ("Record",), ("Done",)], "W1: no weight UI on the timekeeper's phone."),
    ]
    body_rows = ""
    for role, t, tchips, p, pchips, why in rows_:
        tc = [(c[0], c[1] if len(c) > 1 else "keep") for c in tchips]
        pc = [(c[0], "keep") for c in pchips]
        body_rows += ("<tr>" + td(heading(role, 15, INK), "width: 170px")
                      + td(row(num(t, INK2) + chips(tc), 14, "flex-start"))
                      + td(row(num(p) + chips(pc), 14, "flex-start"))
                      + td(body(why, 12, INK2), "width: 220px") + "</tr>")
    first = (td(heading("First match extras", 15, INK))
             + td(row(num("+4", INK2) + chips([("Before you film: Allow", "keep"), ("Grant Access", "keep"), ("Camera (OS)", "os"), ("Microphone (OS)", "os")]), 14, "flex-start"))
             + td(row(num("+2") + chips([("Accept and film", "merged"), ("Camera (OS)", "os"), ("Microphone (OS)", "os")]), 14, "flex-start"))
             + td(body("Consent merges into Accept and film. Camera asked right after Accept, not on the face-off.", 12, INK2)))
    total = (td(heading("Total, three people", 15, INK), f"border-top: 1px solid {HLS}")
             + td(row(num(20, INK2) + mono("FIRST MATCH 24", 11, INK2, 700, 1.68), 14), f"border-top: 1px solid {HLS}")
             + td(row(num(14, INK) + mono("FIRST MATCH 16", 11, INK, 700, 1.68), 14), f"border-top: 1px solid {HLS}")
             + td(body("Two-athlete flow (flag OFF) today: 15. Not changed by this page.", 12, INK2), f"border-top: 1px solid {HLS}"))
    legend = row(chips([("kept", "keep"), ("removed", "gone"), ("merged", "merged"), ("OS prompt", "os")]) + mono("REPEAT MATCH · INTERACTIONS = TAPS + HOLDS", 10, INK3, 500, 1.68), 16, "center", "space-between")
    return (legend + f'<table style="width: 100%; border-collapse: collapse; font-family: {INTER}">'
            f'<thead><tr>{th("ROLE")}{th("TODAY (SHIPPED, WEIGHT SUB-FLAG ON)")}{th("PROPOSED")}{th("WHY")}</tr></thead>'
            f'<tbody>{body_rows}<tr>{first}</tr><tr>{total}</tr></tbody></table>')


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
        flow_box("Pick a timekeeper", "One ask at a time, 2:00 each; list loaded once, search local only", AMBER), handoff(1),
        flow_box("Timekeeper accepts", "Consent sheet, Grant Access"), arrow(),
        flow_box("Weigh-in, then checks", "Each confirms own lbs and the opponent's; timekeeper confirms both", AMBER), handoff(2),
        flow_box("Ready", "Weight looks right, I'm ready"), handoff(3),
        flow_box("Start", "Camera prompts can land here, under the no-contest clock", AMBER),
    ])
    prop = lane("Proposed", "2 HANDOFFS", [
        flow_box("Challenge, accept", "Roll, Accept. TK-AR1 becomes: Accept, then one of you asks a timekeeper."), arrow(),
        flow_box("Who's timing? and own weight", "Ask up to 3 at once, live list, server search, code fallback; own weight shown, editable, no confirm here", INK), handoff(1),
        flow_box("Seated", "Accept and film, camera and mic allowed at once"), arrow(),
        flow_box("Ready at {w} lbs", "One tap confirms own weight and ready; opponent weight is information, flag optional"), handoff(2),
        flow_box("Start", "Timekeeper sees READY / NOT READY only", INK),
    ])
    arena = row(mono("ARENA COPY", 10, INK3, 700, 2.52, True, "width: 150px; flex-shrink: 0")
                + col(row(corner_tag("TK-AR1", "ink") + body("Accept, then one of you asks a timekeeper.", 13, INK), 10)
                      + row(corner_tag("TK-AR2", "ink") + body("You" + APOS + "ll pick a timekeeper the moment they accept.", 13, INK) + mono("NEW COPY", 10, AMBER, 700, 1.68), 10), 8), 0, "flex-start")
    return col(today + f'<div style="height: 1px; background: {HLF}"></div>' + prop + f'<div style="height: 1px; background: {HLF}"></div>' + arena, 18)


DECISIONS = [
    ("D-1", "Ask up to 3 at once, first accept wins", "Yes. Cap at 3 per match. The others are withdrawn automatically with J. Cruz is timing this one."),
    ("D-2", "Bring back the match code and QR (Q4)", "Yes. 4 digits, valid only while the find deadline runs, same accept and consent as an ask."),
    ("D-3", "Server-wide name search", "Yes, any member by name (2+ letters), rate-limited, blocked users excluded."),
    ("D-4", "One +5:00 keep looking", "Yes, once per match, either athlete. The second expiry cancels as today."),
    ("D-5", "Merge consent into Accept and film", "Yes. Consent text visible on the sheet, the button names it (5.1.2(i)). Legal review of the wording."),
    ("D-6", "Weight flag ends after one re-weigh", "Yes: one round, flagger may cancel as no contest. Neutral for alpha (not counted); record weight_dispute per athlete and review repeat flaggers."),
    ("D-7", "Audible cues from the timekeeper's phone", "Yes, on by default with a speaker toggle: 3-2-1, 10 s double beep, time-up buzzer. Also helps audio sync."),
    ("D-8", "No required athlete confirm tap", "Yes. Silent confirm unless disputed within the window; the rating is already applied at record."),
    ("D-9", "Two-athlete flow (flag OFF) to own-weight-only?", "Not now. Dropping the recheck there reopens the re-weigh after both confirmed, then start hole. Decide separately."),
    ("D-10", "A timekeeper edit after a silent confirm", "The edit restarts the 30-min dispute window and notifies both athletes (recommended)."),
    ("D-11", "Ratings during a match", "Shipped shows current ratings in the picker rows and the live bar; these boards drop them (recommended: drop, extends A11)."),
]


@board("P-TKS-00-Map.dc.html", "Proposed (Nov 30): Timekeeper, simplified: map (why, owner decisions, taps 20 to 14, handoffs 3 to 2, decisions D-1 to D-11, build)")
def b00():
    w = 1440
    status = corner_tag("PROPOSED · FOR OWNER REVIEW · NOV 30", "amber")
    head = (f'<div style="display: flex; flex-direction: column; gap: 12px">'
            f'{row(status + mono("PAGE: PROPOSED (NOV 30 TIMEKEEPER, SIMPLIFIED) · NOTHING HERE IS BUILT", 10, INK3), 12)}'
            f'{heading("Timekeeper, simplified: map", 44, INK, tag="h1")}'
            f'<p style="margin: 0; max-width: 1100px">{body("The shipped timekeeper flow costs 20 interactions across three people for a repeat match. This proposal gets it to 14 by finding the timekeeper while both athletes wait together, asking up to 3 people at once, one Ready at {w} lbs tap per athlete, taking weight off the timekeeper, and dropping taps nobody needs.", 16, INK2)}</p></div>')

    why = map_card("WHY: AUDIT FINDINGS (SHIPPED, 40047BDA)", bullets([
        "A repeat match costs 20 interactions (challenger 6, challenged 5, timekeeper 9 incl. a hold); a first match 24. The two-athlete flow costs 15.",
        "Recruitment only finds in-app friends or people live in the Arena; the picker never refreshes and search never reaches the server.",
        "A strict serial three-person handshake, with its own timer at each step (2:00 ask, 10:00 pick, 10:00 face-off, 10:00 pause, 10:00 result stall).",
        "A failed timer throws progress away, and each phone hides why it is waiting.",
        "The phone is a poor gym tool: silent cues, pause waits for the server, a nested scrolling finish list, upload babysitting.",
    ], 13, INK2, 9))
    owner = map_card("OWNER DECISIONS ALREADY MADE (NOV 30, OVERRIDE D5, A19, R12)", col(
        "".join(row(corner_tag(k, "ink") + body(v, 13, INK), 12, "flex-start") for k, v in [
            ("W1", "The timekeeper does NOT confirm weights. No weight UI on the timekeeper's phone."),
            ("W2", "Each athlete confirms ONLY their own weight. Nobody is required to confirm the opponent's weight."),
            ("W3", "An athlete can still optionally flag if the opponent looks heavier. The flag is an option, not a step."),
        ]), 12), tone=AMBER)
    top = row(why + owner, 20, "stretch")

    taps = map_card("TAP BUDGET PER ROLE: 20 TO 14 (FIRST MATCH 24 TO 16)", tap_table()
                    + para("Counts assume the top recent timekeeper is pre-ticked and athletes use the single Ready at {w} lbs tap.", 13, INK2))
    flow_card = map_card("FLOW: TODAY VS PROPOSED (HANDOFFS PER ATHLETE BEFORE THE CLOCK: 3 TO 2)", flows())

    links = row("".join(f'<a href="{href(b)}" style="display: inline-flex; align-items: center; min-height: 32px">{mono(t, 10, NEG, 700, 1.68)}</a>' for b, t in [
        ("P-TKS-01-Find-Timekeeper", "P-TKS-01 FIND"), ("P-TKS-02-Timekeeper-Ask", "P-TKS-02 ASKED PERSON"), ("P-TKS-03-Athlete-Faceoff", "P-TKS-03 ATHLETE FACE-OFF"),
        ("P-TKS-04-Weight-Flag", "P-TKS-04 WEIGHT FLAG"), ("P-TKS-05-Timekeeper-Faceoff", "P-TKS-05 TIMEKEEPER FACE-OFF"), ("P-TKS-06-Live", "P-TKS-06 LIVE"), ("P-TKS-07-Result", "P-TKS-07 RESULT")]), 18, "center", "flex-start", "flex-wrap: wrap")

    dec_cells = "".join(
        f'<div style="box-sizing: border-box; padding: 14px; background: {PANEL}; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 8px">'
        f'{row(corner_tag(k, "red") + heading(t, 14, INK), 10, "flex-start")}'
        f'{row(mono("RECOMMEND", 10, INK3, 700, 1.68) + body(r, 12, INK2), 10, "flex-start")}</div>' for k, t, r in DECISIONS)
    decisions = map_card("DECISIONS FOR THE OWNER", f'<div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px">{dec_cells}</div>', tone=RED)

    build = map_card("WHAT IT TAKES TO BUILD (FROM THE CODE AUDIT)", col(
        para("The weight decision is not a flag flip: today the server hard-requires both athletes' opponent checks in timekeeper mode, and Weight looks right, I'm ready silently writes a confirmed opponent check.", 13, INK)
        + bullets([
            "Backend: _tk_start_blockers drops the athlete weight_check_pending rule (keeps weight_flagged); mark_match_ready allows a plain ready; _tk_reweigh_for_match treats a voluntary own-weight correction as the rated weight and clears only that athlete's ready; timekeeper_weight_check set false per match.",
            "Mobile: TK-F4 becomes Ready at {w} lbs, always (markMatchReady with false); the flag link stays until Start; Not my weight? Edit calls reweigh_for_match, not the profile editor.",
            "Tests: harness flows and pgTAP for start blockers, ready and reweigh are rewritten.",
        ], 13, INK2, 8)
        + row("".join(
            f'<div style="flex: 1 1 0; box-sizing: border-box; padding: 12px; border: 1px solid {HL}; border-radius: 3px; display: flex; flex-direction: column; gap: 4px">'
            f'<span style="font-family: {BEBAS}; font-size: 34px; line-height: 36px; color: {INK}">{q(n)}</span>{body(t, 12, INK2)}</div>' for n, t in [
                ("20 to 18", "Weight change alone (timekeeper 9 to 7)"),
                ("16", "Plus own-weight confirm merged into the one Ready at {w} lbs tap"),
                ("14", "Plus parallel timekeeper finding and no athlete confirm-result tap"),
            ]), 12, "stretch"), 14))
    unchanged = map_card("NOT CHANGED", bullets([
        "The two-athlete flow (flag OFF): not drawn, not changed (see D-9).",
        "Portrait recording for every phone (A21).",
        "No Elo stakes or hints before or during a match; the confirm and face-off show no rating (A11, A25).",
        "Result edit only in the first 30 minutes (A24). Timekeeper leaving mid-match is a no contest.",
    ], 13, INK2, 8), w=460)
    bottom = row(build + unchanged, 20, "stretch")

    inner = (f'<div style="padding: 56px; display: flex; flex-direction: column; gap: 24px">'
             f'{head}{top}{taps}{flow_card}{decisions}{bottom}'
             f'{row(mono("BOARDS ON THIS PAGE", 10, INK3, 700, 2.52) + links, 16)}</div>')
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
