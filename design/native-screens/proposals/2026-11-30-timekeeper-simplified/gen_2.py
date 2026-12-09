"""Designer 2: "Proposed (Nov 30 Timekeeper, simplified)", boards P-TKS-04 to P-TKS-08 (round 2 redraw, 2026-12-01: BRIEF.md
"Round 2" section overrides the rest), for the canvas
"ELO RATED Native Screens" (page id `timekeeper-simplified`). Boards P-TKS-00 to P-TKS-03 come from gen_1.py.

Static markup only: this script writes .dc.html files; nothing in the boards is script-built.

Usage:
  python3 gen_2.py                 # writes project/P-TKS-04..08 and boards_2.json (heights from the last run)
  python3 gen_2.py --measure       # also measures each board in headless Chrome and writes the measured heights
  python3 gen_2.py --measure --verify --shots
                                   # plus checks (root = $preview, no dashes, text >= 10 px, red CTA count per
                                   # phone) and PNG screenshots under ./_scratch/

Sources of truth:
  Spec and copy: BRIEF.md in this folder (2026-11-30): binding W1 to W3, A11/A25 (no rating before or during
          a match, none on the confirm screen; the verdict keeps the shipped rating card, A25), owner decisions D-1 to D-9, build notes. Where the
          brief gives a string, the boards use it verbatim.
  Look:   the Oct 15 generators (jits_web-tk-design .../2026-10-15-timekeeper/gen_b1.py, gen_b2.py), whose
          P-TK-B6, B7 and B8 output is byte-identical to the live canvas boards (read 2026-11-30, canvas
          version 1796089722-efe5), and the shipped code in apps/mobile/components/match-flow (faceoff/*,
          live/*, steps/result-form.tsx, steps/timekeeper-done.tsx, verdict/*), lib/match-flow/timekeeper-copy.ts
          and lib/video/capture-copy.ts.
  Layout: row-of-phones boards, 48 px padding, 40 px gap, 390 x 844 dark phone frames, caption under each.
  Tokens: apps/mobile/lib/tokens.ts (dark) and onMediaTokens. NativeWind rem = 14 px.
  Finishes: jr_be supabase/migrations/20260214015713_match_resolution.sql (seed.sql says submission_types is
          migration-supplied) display names, in the shipped COMMON_CODES order (result-form.tsx).
Sample data: M. Reyes (challenger, 172.5 LBS), D. Okafor (opponent, 171.4 LBS), J. Cruz (timekeeper).
No ratings before or during a match (A11) or on a confirm screen (A25); the athlete verdict keeps the shipped rating card. No em or en dashes anywhere.
"""
import json, os, re, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "project")
SCRATCH = os.path.join(HERE, "_scratch")
os.makedirs(OUT, exist_ok=True)
BANNED = (chr(0x2014), chr(0x2013), chr(0x2015))

# ---- tokens (dark), apps/mobile/lib/tokens.ts ----
VOID, PANEL, PLATE, BRIGHT = "#0D0F14", "#13151B", "#1E222B", "#262A34"
INK, INK2, INK3 = "#E8EDF2", "#9CA3AF", "#8D929D"
RED, NEG, AMBER, GREEN = "#E63946", "#EC6A74", "#F59E0B", "#22C55E"
HL, HLF, HLS = "rgba(107,114,128,0.45)", "rgba(107,114,128,0.20)", "rgba(107,114,128,0.62)"
AMBER_RULE = "rgba(245,158,11,0.7)"
NEG_RULE = "rgba(236,106,116,0.7)"
# onMediaTokens (BROADCAST aliases)
OM_INK, OM_INK3, OM_CHIP, OM_CHIP_B = "#0D0F14", "#575C68", "rgba(232,235,240,0.96)", "rgba(13,15,20,0.34)"
OM_RED_INK, OM_SLAB, OM_DIM, OM_TEXT2 = "#AC2B34", "rgba(13,15,20,0.92)", "rgba(232,237,242,0.62)", "rgba(232,237,242,0.72)"
OM_STRONG, OM_GLASS, OM_TAGSOFT, OM_TAGTEXT = "rgba(255,255,255,0.40)", "rgba(255,255,255,0.12)", "rgba(0,0,0,0.40)", "rgba(255,255,255,0.85)"
OM_BADGE = "rgba(0,0,0,0.62)"
OM_SCRIM = "rgba(0,0,0,0.55)"
MONO, DM, INTER, BEBAS = "'JetBrains Mono', monospace", "'DM Sans', sans-serif", "'Inter', sans-serif", "'Bebas Neue', sans-serif"
FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;700&family=Inter:wght@400;500&family=JetBrains+Mono:wght@400;500;700&display=swap">'

PAD, GAP = 48, 40
PHONE_W, PHONE_H = 390, 844

# ---- sample data (no ratings: A11, A25) ----
A = {"init": "MR", "short": "M. Reyes", "full": "Marcus Reyes", "w": "172.5"}
B = {"init": "DO", "short": "D. Okafor", "full": "Dana Okafor", "w": "171.4"}
TK = "J. Cruz"
B_NEW_W = "173.0"
B_SHORT, B_W = B["short"], B["w"]
A_SHORT = A["short"]
APOS = chr(39)

# ---- lucide icons (24 grid, stroke 2) ----
I = {
    "chev_l": '<path d="m15 18-6-6 6-6"></path>',
    "chev_r": '<path d="m9 18 6-6-6-6"></path>',
    "check": '<path d="M20 6 9 17l-5-5"></path>',
    "pause": '<rect x="14" y="3" width="5" height="18" rx="1"></rect><rect x="5" y="3" width="5" height="18" rx="1"></rect>',
    "play": '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"></path>',
    "square": '<rect width="18" height="18" x="3" y="3" rx="2"></rect>',
    "timer": '<line x1="10" x2="14" y1="2" y2="2"></line><line x1="12" x2="15" y1="14" y2="11"></line><circle cx="12" cy="14" r="8"></circle>',
    "search": '<path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle>',
    "lock": '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path>',
    "flag": '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"></path>',
    "loader": '<path d="M21 12a9 9 0 1 1-6.219-8.56"></path>',
    "video": '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"></path><rect x="2" y="6" width="14" height="12" rx="2"></rect>',
    "upload": '<path d="M12 3v12"></path><path d="m17 8-5-5-5 5"></path><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>',
    "x": '<path d="M18 6 6 18"></path><path d="m6 6 12 12"></path>',
    "sliders": '<line x1="21" x2="14" y1="4" y2="4"></line><line x1="10" x2="3" y1="4" y2="4"></line><line x1="21" x2="12" y1="12" y2="12"></line><line x1="8" x2="3" y1="12" y2="12"></line><line x1="21" x2="16" y1="20" y2="20"></line><line x1="12" x2="3" y1="20" y2="20"></line><line x1="14" x2="14" y1="2" y2="6"></line><line x1="8" x2="8" y1="10" y2="14"></line><line x1="16" x2="16" y1="18" y2="22"></line>',
    "send": '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"></path><path d="m21.854 2.147-10.94 10.939"></path>',
    "download": '<path d="M12 15V3"></path><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><path d="m7 10 5 5 5-5"></path>',
    "chev_d": '<path d="m6 9 6 6 6-6"></path>',
    "volume": '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"></path><path d="M16 9a5 5 0 0 1 0 6"></path><path d="M19.364 18.364a9 9 0 0 0 0-12.728"></path>',
    "scale": '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"></path><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"></path><path d="M7 21h10"></path><path d="M12 3v18"></path><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"></path>',
    "handshake": '<path d="m11 17 2 2a1 1 0 1 0 3-3"></path><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"></path><path d="m21 3 1 11h-2"></path><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"></path><path d="M3 4h8"></path>',
}


def ic(name, size=16, color="currentColor", sw=2, style=""):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{color}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display: block; flex-shrink: 0{"; " + style if style else ""}">{I[name]}</svg>')


def q(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace("'", "&#39;")


# ---- text atoms ----
def mono(t, size=10, color=INK3, w=500, ls=1.68, caps=True, extra=""):
    tt = "text-transform: uppercase; " if caps else ""
    return (f'<span style="font-family: {MONO}; font-weight: {w}; font-size: {size}px; line-height: {round(size * 1.3)}px; letter-spacing: {ls}px; '
            f'font-variant-numeric: tabular-nums; {tt}color: {color}; white-space: nowrap{"; " + extra if extra else ""}">{q(t)}</span>')


def body(t, size=13, color=INK2, w=400, extra=""):
    return f'<span style="font-family: {INTER}; font-weight: {w}; font-size: {size}px; line-height: {round(size * 1.35)}px; color: {color}{"; " + extra if extra else ""}">{q(t)}</span>'


def heading(t, size=16, color=INK, caps=False, ls=0.56, extra="", tag="span"):
    tt = "text-transform: uppercase; " if caps else ""
    return (f'<{tag} style="margin: 0; font-family: {DM}; font-weight: 700; font-size: {size}px; line-height: {round(size * 1.3)}px; letter-spacing: {ls}px; '
            f'{tt}color: {color}{"; " + extra if extra else ""}">{q(t)}</{tag}>')


def chip(t, color=AMBER, border=AMBER_RULE, bg="transparent"):
    return (f'<span style="display: inline-flex; align-items: center; height: 22px; box-sizing: border-box; padding: 0 8px; border: 1px solid {border}; border-radius: 2px; background: {bg}; '
            f'font-family: {MONO}; font-weight: 700; font-size: 10px; line-height: 13px; letter-spacing: 1.68px; text-transform: uppercase; color: {color}; white-space: nowrap">{q(t)}</span>')


def row(inner, gap=8, align="center", justify="flex-start", extra=""):
    return f'<div style="display: flex; flex-direction: row; align-items: {align}; justify-content: {justify}; gap: {gap}px{"; " + extra if extra else ""}">{inner}</div>'


def col(inner, gap=8, extra=""):
    return f'<div style="display: flex; flex-direction: column; gap: {gap}px{"; " + extra if extra else ""}">{inner}</div>'


def spacer():
    return '<div style="flex: 1"></div>'


def dot(color=AMBER, size=8):
    return f'<span aria-hidden="true" style="width: {size}px; height: {size}px; border-radius: {size / 2}px; background: {color}; flex-shrink: 0"></span>'


# ---- app chrome (shipped look, via the Oct 15 boards) ----
def screen(inner, gap=16, bg=VOID, pad="55px 16px 40px 16px"):
    return (f'<div style="position: absolute; inset: 0; box-sizing: border-box; background: {bg}; padding: {pad}; display: flex; flex-direction: column; gap: {gap}px">'
            f'{inner}</div>')


def topbar(label, leave=True, right=""):
    lv = (f'<a href="#" aria-label="Leave" style="height: 44px; display: flex; flex-direction: row; align-items: center; gap: 6px; color: {INK}">{ic("chev_l", 18, INK)}'
          f'<span style="font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {INK}; white-space: nowrap">Leave</span></a>') if leave else ""
    return (f'<div style="height: 44px; display: flex; flex-direction: row; align-items: center; flex-shrink: 0">'
            f'<div style="flex: 1; min-width: 88px; display: flex; align-items: center">{lv}</div>'
            f'<div style="flex-shrink: 1; min-width: 0">{mono(label, 10, INK3, 700, 2.52)}</div>'
            f'<div style="flex: 1; min-width: 88px; display: flex; align-items: center; justify-content: flex-end">{right}</div></div>')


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


def fight_chip(you=True, h=64, me="A", sub="weight"):
    """The shared VS fight card (vs_card). `me` goes left; you=True adds the red accent edge on the left plate.
    sub: weight (LBS only, no rating: A11) or none (W1, compact 56 px). h is kept for call compatibility."""
    L, R = (A, B) if me == "A" else (B, A)
    meta = lambda p: "" if sub == "none" else mono(f"{p['w']} LBS", 11, INK3, 400, 0, False)
    return vs_card({"name": L["short"], "init": L["init"], "sub": meta(L)}, {"name": R["short"], "init": R["init"], "sub": meta(R)},
                   "left" if you else None, 76 if sub != "none" else 56)


def mini(label, done):
    """A state line (owner, 2026-12-01: no bordered status boxes that read as buttons). Done is ink, never Gain Green."""
    return ready_line(label, done)


def btn(label, kind="primary", h=56, disabled=False, icon=None, flex=False, extra="", wrap=False):
    if kind == "primary":
        st, c = f"background: {RED}; color: {VOID}; border: none", VOID
    else:
        st, c = f"background: {PLATE}; color: {INK}; border: 1px solid {HLS}", INK
    op = "; opacity: 0.5" if disabled else ""
    fl = "flex: 1; min-width: 0; " if flex else ""
    dis = ' disabled aria-disabled="true"' if disabled else ""
    # round 4 (C6): wrap=True lets a long label run to two centred lines (min height h, 10 px vertical padding), so the
    # Record button never truncates the finish it exists to double-check
    hh = f"min-height: {h}px; padding: 10px 14px" if wrap else f"height: {h}px; padding: 0 14px"
    ws = "white-space: normal; text-align: center; line-height: 19px" if wrap else "white-space: nowrap"
    return (f'<button type="button"{dis} data-cta="{kind}" style="margin: 0; {fl}{hh}; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; '
            f'border-radius: 3px; {st}; cursor: pointer; flex-shrink: 0{op}{"; " + extra if extra else ""}">{ic(icon, 16, c) if icon else ""}'
            f'<span style="font-family: {DM}; font-weight: 700; font-size: 14px; letter-spacing: 1.12px; text-transform: uppercase; color: {c}; {ws}">{q(label)}</span></button>')


def text_btn(label, color=NEG, center=True):
    """Destructive text action: the negative token as text, never a red fill (DESIGN.md)."""
    j = "center" if center else "flex-start"
    return (f'<button type="button" style="margin: 0; height: 44px; padding: 0 4px; border: none; background: transparent; cursor: pointer; display: flex; align-items: center; justify-content: {j}; '
            f'font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {color}">{q(label)}</button>')


def hold_line(t, color=INK2):
    """Round 4 (C6): the disabled-Start reason is read at arm's length, so it is 13 px (was 10 px)."""
    return f'<div style="display: flex; justify-content: center">{mono(t, 13, color, 700, 1.2, True, "white-space: normal; text-align: center")}</div>'


def panel(inner, tone=AMBER, rule=AMBER_RULE, bg=PLATE, pad=14, gap=12, role="alert"):
    """A solid-edged information panel (owner, Dec 1: no dashed boxes; nothing that is not a button may look like one).
    Plate fill, 1 px attention rule on all sides, a 3 px attention edge on the left so it reads as a state, not a control."""
    return (f'<div role="{role}" style="position: relative; flex-shrink: 0; box-sizing: border-box; padding: {pad}px {pad}px {pad}px {pad + 3}px; display: flex; flex-direction: column; gap: {gap}px; '
            f'background: {bg}; border: 1px solid {rule}; border-radius: 3px">'
            f'<span aria-hidden="true" style="position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: {tone}"></span>{inner}</div>')


def notice(inner_text, tone=AMBER, extra_html=""):
    """Attention notice: the solid panel with a dot and the message (no dashed border, owner Dec 1)."""
    return panel(row(dot(tone) + body(inner_text, 14, tone, 500, "flex: 1"), 8, "flex-start", extra="padding-top: 1px") + extra_html, tone)


def tile(init, size=40, fs=13):
    return (f'<div aria-hidden="true" style="width: {size}px; height: {size}px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {BRIGHT}; '
            f'border: 1px solid {HLS}; border-radius: 2px; flex-shrink: 0; font-family: {DM}; font-weight: 700; font-size: {fs}px; letter-spacing: 1.12px; color: {INK}">{init}</div>')


def under(inner_screen, alpha=0.35):
    return (f'<div aria-hidden="true" style="position: absolute; inset: 0; opacity: {alpha}">{inner_screen}</div>'
            f'<div aria-hidden="true" style="position: absolute; inset: 0; background: rgba(0,0,0,0.55)"></div>')


def sheet(inner, label, top=None):
    """Bottom sheet: plate, hairline-strong edge, 8 px top corners (the max), grabber."""
    t = f"top: {top}px; " if top is not None else ""
    return (f'<div role="dialog" aria-modal="true" aria-label="{q(label)}" style="position: absolute; left: 0; right: 0; bottom: 0; {t}box-sizing: border-box; padding: 10px 16px 40px; '
            f'background: {PLATE}; border: 1px solid {HLS}; border-bottom: 0; border-radius: 8px 8px 0 0; display: flex; flex-direction: column; gap: 16px">'
            f'<div aria-hidden="true" style="align-self: center; width: 36px; height: 4px; border-radius: 2px; background: {INK3}"></div>{inner}</div>')


def timer_chip(t):
    """TK-D9 NO CONTEST IN {m:ss}: the shipped TimeoutChip, attention token, still label."""
    return (f'<span role="timer" style="display: inline-flex; align-items: center; gap: 6px; height: 28px; box-sizing: border-box; padding: 0 9px; border: 1px solid {AMBER_RULE}; border-radius: 2px; flex-shrink: 0">'
            f'{ic("timer", 13, AMBER)}<span style="font-family: {MONO}; font-weight: 700; font-size: 13px; line-height: 17px; letter-spacing: 0.5px; font-variant-numeric: tabular-nums; color: {AMBER}; white-space: nowrap">{q(t)}</span></span>')


def upload_line(pct=64, label="YOUR ANGLE: UPLOADING"):
    return (f'<div role="progressbar" aria-valuenow="{pct}" style="display: flex; flex-direction: column; gap: 6px; padding: 4px 0; flex-shrink: 0">'
            f'{row(ic("upload", 12, INK2) + mono(label, 10, INK2, 500, 1.68, True, "flex: 1") + mono(f"{pct}%", 10, INK2, 700, 0), 7)}'
            f'<div style="height: 2px; background: {HLS}"><div style="height: 2px; width: {pct}%; background: {INK2}"></div></div></div>')


# ---- portrait camera preview (camera-overlay.tsx: the recorded 9:16 card with its lines beside it) ----
def portrait_cam(wide=True, lines=(), w=120, switch=None):
    h = round((w - 2) * 16 / 9) + 2
    tag = (f'<span aria-label="Recording with the wide lens" style="position: absolute; left: 6px; top: 6px; padding: 3px 6px; border-radius: 2px; background: {OM_BADGE}">'
           f'{mono("WIDE LENS", 10, "#FFFFFF", 700, 1.68)}</span>') if wide else ""
    card = (f'<div aria-label="Camera preview" style="width: {w}px; height: {h}px; flex-shrink: 0; position: relative; box-sizing: border-box; border: 1px solid {HLS}; border-radius: 4px; background: #000000; overflow: hidden">'
            f'<div style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center">{mono("Camera", 10, "rgba(232,237,242,0.45)", 500, 2)}</div>{tag}</div>')
    side = "".join(lines) + (switch or "")
    return row(card + f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px">{side}</div>', 12, "flex-start")


# ---- athlete face-off: mirrors gen_1.py's P-TKS-03 look. Round 2 (Dec 1): the plate and the timekeeper seat are ONE
# component (the seat is the plate's footer slot, no negative margin); the seat uses the athletes' words NOT READY /
# READY / AWAY; the weight hold lives only in the status line; the A28 gap line is back under the opponent's weight. ----
def face_plate(me="A", my_ready=False, opp_ready=False, my_w=None):
    """Matchup plate: the shared VS fight card, you on the left with your own weight; no rating (A11)."""
    L, O = (A, B) if me == "A" else (B, A)
    mine = mono(f"{my_w or L['w']} LBS", 11, INK2, 500, 0, False)  # confirmed by the Ready at {w} lbs tap; the state line says READY
    st = lambda r: ready_line("READY" if r else "NOT READY", r)
    return vs_card({"name": L["short"], "init": L["init"], "sub": mine + st(my_ready)}, {"name": O["short"], "init": O["init"], "sub": mono("OPPONENT", 10, INK3, 500, 1.68) + st(opp_ready)}, "left", 84)


SEAT = {"NOT READY": False, "READY": True, "AWAY": False}


def seat(state="READY"):
    """The timekeeper seat: the footer slot of the matchup plate. Same words as the athletes (ready_line): READY (ink
    check), NOT READY (amber dot), AWAY (amber dot, one missed 15 s heartbeat or the 30 s background grace). Source: the
    presence heartbeat's camera_ready boolean. The name truncates first; the state never truncates."""
    nm = mono(TK, 12, INK, 700, 1.12, True, "overflow: hidden; text-overflow: ellipsis; min-width: 0")
    return (f'<div role="group" aria-label="Timed by {TK}, {state.lower()}" style="height: 40px; flex-shrink: 0; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; background: {PLATE}; border-top: 1px solid {HLF}">'
            f'<span aria-hidden="true" style="width: 24px; height: 24px; box-sizing: border-box; border-radius: 2px; border: 1px solid {HLS}; background: {BRIGHT}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-family: {MONO}; font-weight: 700; font-size: 10px; color: {INK}">JC</span>'
            f'<span style="flex: 1; min-width: 0; display: flex; flex-direction: row; align-items: baseline; gap: 6px; overflow: hidden">{mono("TIMED BY", 10, INK3, 500, 1.68)}{nm}</span>'
            f'<span style="flex-shrink: 0">{ready_line(state, SEAT[state], state == "AWAY")}</span></div>')


def matchup(me="A", my_ready=False, opp_ready=False, seat_state="READY", my_w=None):
    """One component: the VS plate with the timekeeper seat as its footer slot."""
    st = seat(seat_state) if seat_state else ""  # seat_state None: two-athlete mode, no timekeeper seat
    return f'<div style="display: flex; flex-direction: column; flex-shrink: 0">{face_plate(me, my_ready, opp_ready, my_w)}{st}</div>'


def flag_link():
    """W3: the optional flag, a small text link by the opponent's weight, never a full-width button (44 px tap height)."""
    return (f'<a href="#" aria-label="Question the opponent{APOS}s weight" style="min-height: 44px; display: inline-flex; align-items: center; color: {INK2}">'
            f'{body("Opponent" + APOS + "s weight looks off?", 12, INK2, 500, "text-decoration: underline; text-underline-offset: 3px")}</a>')


def gap_strip(apart="1.1", division="SAME DIVISION", note=None):
    """A28 (B-2): the shipped gap strip (faceoff-body.tsx: {n} LBS APART · {division}) and TK-WG1, without points."""
    if note is None:
        note = division != "SAME DIVISION"  # shipped faceoff-body.tsx: TK-WG1 only when the division gap is above 0
    n = body("Weight gap: the heavier athlete is favoured.", 12, INK2) if note else ""
    return (f'<div style="display: flex; flex-direction: column; gap: 4px; padding: 8px 0 10px; border-top: 1px solid {HLF}">'
            f'{mono(apart + " LBS APART · " + division, 10, INK2, 700, 1.68)}{n}</div>')


def opp_block(o, flag=True, extra="", w=None, tag="", apart="1.1", line=""):
    """The opponent's stated weight, information only (W2), with the optional flag link (W3) or a state line, then the
    A28 gap strip. tag: an amber tag beside the weight (UPDATED, RE-WEIGHED); line: one prose line under it."""
    wt = mono(o["short"] + " · " + (w or o["w"]) + " LBS", 12, INK, 700, 1.12)
    jc = "space-between" if tag else "flex-end"
    mid = (f'<div style="display: flex; align-items: center; justify-content: {jc}">{tag}{flag_link()}</div>' if flag
           else f'<div style="min-height: 44px; display: flex; align-items: center; justify-content: {jc}">{tag}{extra}</div>')
    ln = f'<p style="margin: 0; padding-bottom: 4px">{body(line, 13, INK, 500)}</p>' if line else ""
    return (f'<section aria-label="Opponent weight" style="display: flex; flex-direction: column; padding: 10px 12px 0; border: 1px solid {HL}; border-radius: 3px; flex-shrink: 0">'
            f'{row(mono("THEIR STATED WEIGHT", 10, INK3, 500, 1.68) + wt, 8, "center", "space-between")}{ln}{mid}{gap_strip(apart)}</section>')


def amber_tag(t):
    return chip(t, AMBER, AMBER_RULE)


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


def athlete_faceoff(me="A", my_ready=False, opp_ready=False, status=None, status_color=INK, foot="", flag=True, mid="", opp_extra="",
                    seat_state="READY", opp_w=None, opp_tag="", apart="1.1", opp_line="", rec=True, my_w=None, film="on"):
    L, O = (A, B) if me == "A" else (B, A)
    st = status_line(status, status_color) if status else ""
    return screen(topbar("FACE-OFF") + matchup(me, my_ready, opp_ready, seat_state, my_w) + opp_block(O, flag, opp_extra, opp_w, opp_tag, apart, opp_line)
                  + (film_card(film, my_ready, O["short"].upper()) if rec else "")
                  + f'<div style="flex: 1; min-height: 8px"></div>' + mid + st + foot, 12, pad="55px 16px 30px 16px")


def weight_field(value, label="Your weight now"):
    return (f'<div style="display: flex; flex-direction: row; align-items: center; gap: 10px">'
            f'<label style="display: flex; flex-direction: row; align-items: center; gap: 10px; flex: 1">'
            f'<span style="flex: 1">{mono(label, 10, INK2, 700, 2.0)}</span>'
            f'<input type="text" inputmode="decimal" value="{value}" aria-label="Your weight in pounds" style="width: 112px; height: 56px; box-sizing: border-box; padding: 0 12px; margin: 0; flex-shrink: 0; '
            f'font-family: {MONO}; font-weight: 700; font-size: 22px; font-variant-numeric: tabular-nums; color: {INK}; background: {VOID}; border: 1px solid {INK2}; border-radius: 3px; outline: none"></label>'
            f'{mono("LBS", 11, INK2, 700, 2.52)}</div>')


# ---- the timekeeper face-off (W1, MI-3: no weights anywhere on this phone) ----
def tk_athlete_row(p, ready):
    """An athlete row: plain list row (hairline divider, no box), state as a mono line under the name. No weight."""
    return (f'<div style="height: 56px; flex-shrink: 0; box-sizing: border-box; padding: 0 2px; display: flex; flex-direction: row; align-items: center; gap: 12px; '
            f'border-bottom: 1px solid {HLF}">{tile(p["init"], 36, 13)}'
            f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px">{heading(p["short"], 16, INK, True)}{ready_line("READY" if ready else "NOT READY", ready)}</div></div>')


def tk_cam(blocked=False, w=138):
    if blocked:
        return portrait_cam(False, [mono("WAITING FOR YOUR CAMERA", 10, AMBER, 700, 1.68, True, "white-space: normal"),
                                    body("Allow camera access to timekeep. Your camera records the match.", 13, INK2),
                                    btn("Open Settings", "secondary", 44)], 138)
    return portrait_cam(True, [body("Hold your phone upright. The wide lens keeps the whole mat in frame.", 13, INK2),
                               row(ic("lock", 13, INK2) + mono("You always record", 10, INK2, 700, 1.68), 6),
                               mono("Recording starts with the match.", 10, INK3, 500, 0.4, False, "white-space: normal")], w)


def grace_note():
    """D-17 before Start: the 30 s background grace, said once, quietly, under Start. Away longer is a seat failure:
    the next queued name is asked. (After Start, 30 s away is a no contest: P-TKS-06.)"""
    return f'<div style="display: flex; justify-content: center">{body("Stay in the app. Away for more than 30 s, we ask someone else.", 12, INK3, extra="text-align: center")}</div>'


def tk_faceoff(a_ready, b_ready, reason=None, reason_color=INK2, chip_t=None, top_extra="", start_enabled=False, below_start="", blocked=False, grace=True, cam_w=138):
    head = topbar("FACE-OFF · TIMEKEEPER") + (row(timer_chip(chip_t), 0, justify="center") if chip_t else row(mono("START WITHIN 10 MIN", 10, INK3, 500, 2.0), 0, justify="center"))
    foot = ((hold_line(reason, reason_color) if reason else "") + btn("Start match", "primary", 72, disabled=not start_enabled) + below_start + (grace_note() if grace else ""))
    return screen(head + fight_chip(False, sub="none") + tk_cam(blocked, cam_w) + top_extra + tk_athlete_row(A, a_ready) + tk_athlete_row(B, b_ready)
                  + spacer() + f'<div style="display: flex; flex-direction: column; gap: 10px; flex-shrink: 0">{foot}</div>', 14)


# ---- live (REVIEW-3 #7): slim top band, clean middle over the camera, bottom bar under the thumb ----
def cam_full():
    return (f'<div style="position: absolute; inset: 0; background: {BRIGHT}; display: flex; align-items: center; justify-content: center">'
            f'{mono("Camera", 10, "rgba(232,237,242,0.35)", 500, 2)}</div>')


def rec_tally(t="REC 02:46", on_amber=False):
    """The REC tally: a mark, not a button (Signal Red fill, Void label)."""
    return (f'<div aria-label="Recording, {t[4:]}" style="height: 26px; flex-shrink: 0; box-sizing: border-box; padding: 0 8px; display: flex; flex-direction: row; align-items: center; gap: 6px; border-radius: 2px; background: {RED}">'
            f'<span style="width: 7px; height: 7px; border-radius: 3.5px; background: {VOID}"></span>{mono(t, 10, VOID, 700, 1.4)}</div>')


def sound_btn(on=True):
    """D-7: the speaker toggle, top right of the band (44 px target)."""
    return (f'<button type="button" aria-pressed="{"true" if on else "false"}" aria-label="Match sounds, {"on" if on else "off"}" style="margin: 0; width: 44px; height: 44px; flex-shrink: 0; box-sizing: border-box; display: flex; align-items: center; justify-content: center; '
            f'border-radius: 3px; border: 1px solid {OM_STRONG}; background: transparent; cursor: pointer">{ic("volume", 18, "#FFFFFF")}</button>')


BAND_H = 216  # 50 status-bar inset + 44 tally row + 92 clock row + 22 names row + 8


def band(clock="02:46", state="LIVE", rec="REC 02:46", sound=True, big=None):
    """Top band, round 4 (C3): the clock is back at the shipped size, mono 88 px on a 92 px line (clock-slab.tsx:8,
    display-88; DESIGN.md:291: the live clock never resizes to fit a layout), and the layout is reworked around it in
    three rows: REC tally, the state and the sound icon; the clock alone; the names with OF 06:00 between them.
    Round 4 (C10): no solid amber fill. The band stays the neutral on-media slab in every state; PAUSED, SYNCING and
    TIME UP are amber TEXT with a 2 px amber rule under the band (ON_MEDIA.amber / amberRule). The digits never change
    colour (shipped). The TIME moment is the word TIME in Bebas at the clock's 88 px, amber text."""
    amber = state != "LIVE"
    if state == "LIVE":
        mid = row(f'<span aria-hidden="true" style="width: 7px; height: 7px; border-radius: 3.5px; background: {GREEN}"></span>' + mono("LIVE", 10, GREEN, 700, 2.52), 6)
    else:
        mid = mono(state, 10, AMBER, 700, 2.0)
    clk = (f'<span role="timer" aria-label="Time up" style="font-family: {BEBAS}; font-size: 88px; line-height: 92px; letter-spacing: 3px; color: {AMBER}">{q(big)}</span>' if big else
           f'<span role="timer" style="font-family: {MONO}; font-weight: 700; font-size: 88px; line-height: 92px; letter-spacing: -2px; font-variant-numeric: tabular-nums; color: #FFFFFF">{clock}</span>')
    r1 = (f'<div style="height: 44px; display: flex; flex-direction: row; align-items: center; justify-content: space-between">'
          f'<span style="width: 96px; display: flex">{rec_tally(rec) if rec else ""}</span>{mid}'
          f'<span style="width: 96px; display: flex; justify-content: flex-end">{sound_btn(True) if sound else ""}</span></div>')
    r2 = f'<div style="height: 92px; display: flex; align-items: center; justify-content: center">{clk}</div>'
    nm = lambda t: mono(t, 10, "#FFFFFF", 700, 1.68)
    r3 = f'<div style="height: 22px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 8px">{nm(A["short"])}{mono("OF 06:00", 10, OM_DIM, 500, 1.68)}{nm(B["short"])}</div>'
    rule = f"border-bottom: 2px solid {AMBER}; " if amber else ""
    return (f'<div role="status" style="position: absolute; left: 0; right: 0; top: 0; height: {BAND_H}px; box-sizing: border-box; padding: 50px 16px 8px; background: {OM_SLAB}; {rule}display: flex; flex-direction: column">{r1}{r2}{r3}</div>')


def amber_strip(title, sub=None, top=BAND_H):
    """Round 4 (C10): amber text and a 3 px amber rule on the neutral on-media slab, never a solid amber fill."""
    s = f'{body(sub, 12, OM_TEXT2, 500)}' if sub else ""
    return (f'<div role="alert" style="position: absolute; left: 0; right: 0; top: {top}px; box-sizing: border-box; padding: 8px 16px 8px 19px; background: {OM_SLAB}; border-top: 1px solid {AMBER_RULE}; display: flex; flex-direction: column; gap: 2px">'
            f'<span aria-hidden="true" style="position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: {AMBER}"></span>'
            f'{mono(title, 11, AMBER, 700, 1.68, True, "white-space: normal")}{s}</div>')


def bottom_bar(inner):
    return f'<div style="position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; padding: 12px 16px 34px; background: {OM_SLAB}">{inner}</div>'


def tk_controls(paused=False, pause_disabled=False):
    """HOLD TO END (the one red, left) opposite a big PAUSE under the right thumb (dominant-hand side, mirrors for left-handed)."""
    pr = ("RESUME", "play") if paused else ("PAUSE", "pause")
    op = "; opacity: 0.5" if pause_disabled else ""
    dis = ' disabled aria-disabled="true"' if pause_disabled else ""
    end = (f'<a href="#" data-cta="primary" aria-label="Hold to end the match" style="flex: 1; min-width: 0; height: 96px; position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; border-radius: 3px; background: {RED}; color: {VOID}">'
           f'{ic("square", 20, VOID)}<span style="font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; color: {VOID}; white-space: nowrap">HOLD TO END</span>'
           f'<span style="position: absolute; left: 12px; right: 12px; bottom: 10px; height: 2px; background: rgba(13,15,20,0.25)"></span></a>')
    # shipped pause-button.tsx: paused, it is the amber Resume (ON_MEDIA amber rule and amberSoft wash, white label)
    pb, pbg = ("#F59E0B", "rgba(245,158,11,0.16)") if paused else (OM_STRONG, OM_GLASS)
    pause = (f'<button type="button"{dis} style="flex: 1.5; min-width: 0; height: 96px; margin: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; border-radius: 3px; '
             f'border: 1px solid {pb}; background: {pbg}; cursor: pointer; color: #FFFFFF{op}">{ic(pr[1], 30, "#FFFFFF")}'
             f'<span style="font-family: {DM}; font-weight: 700; font-size: 16px; letter-spacing: 1.4px; color: #FFFFFF">{pr[0]}</span></button>')
    return bottom_bar(f'<div style="display: flex; flex-direction: row; gap: 12px">{end}{pause}</div>')


def runs_clock(name):
    return bottom_bar(f'<div role="status" style="height: 64px; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; border-radius: 3px; '
                      f'border: 1px solid {OM_STRONG}">{ic("timer", 18, OM_TEXT2)}{mono(name + " RUNS THE CLOCK", 11, OM_TEXT2, 700, 2.52)}</div>')


def live(band_html, bottom, extra=""):
    return cam_full() + band_html + extra + bottom


# ---- result (steps/result-form.tsx, timekeeper-done.tsx, verdict/*) ----
FINISHES_COMMON = ["Rear Naked Choke", "Armbar", "Triangle Choke", "Guillotine Choke", "Kimura", "Heel Hook", "Americana", "Ezekiel Choke"]
CATALOGUE = [
    ("CHOKES", ["Rear Naked Choke", "Guillotine Choke", "D'Arce Choke", "Anaconda Choke", "Triangle Choke", "North-South Choke", "Ezekiel Choke", "Loop Choke"]),
    ("JOINT LOCKS", ["Armbar", "Kimura", "Americana", "Omoplata", "Wrist Lock", "Mounted Triangle Armbar", "Belly-Down Armbar"]),
    ("LEG LOCKS", ["Heel Hook", "Inside Heel Hook", "Knee Bar", "Toe Hold", "Calf Slicer"]),
    ("OTHER", ["Neck Crank", "Twister", "Other Submission"]),
]


def section_label(t):
    return mono(t, 11, INK2, 700, 2.52)


def winner_segments(selected="A"):
    def seg(label, key, icon=None):
        on = key == selected
        return (f'<button type="button" aria-pressed="{"true" if on else "false"}" style="margin: 0; flex: {"1.25" if key != "D" else "0.9"}; min-width: 0; height: 64px; box-sizing: border-box; padding: 0 8px; '
                f'display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; background: {BRIGHT if on else PLATE}; border: 1px solid {HLS if on else HL}; border-radius: 3px; cursor: pointer">'
                f'{row((ic("check", 14, INK) if on else "") + (ic(icon, 15, INK) if icon and not on else "") + heading(label, 14, INK, True, 0.56, "white-space: nowrap"), 6, justify="center")}'
                f'{mono("WINNER" if on else ("NO WINNER" if key == "D" else "SELECT IF WON"), 10, INK if on else INK3, 500, 1.4)}</button>')
    return row(seg(A["short"], "A") + seg("Draw", "D", "handshake") + seg(B["short"], "B"), 8)


def finish_chips(selected="Rear Naked Choke"):
    tiles = ""
    for t in FINISHES_COMMON:
        on = t == selected
        tiles += (f'<button type="button" aria-pressed="{"true" if on else "false"}" style="margin: 0; height: 44px; box-sizing: border-box; padding: 0 10px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 6px; '
                  f'background: {BRIGHT if on else PLATE}; border: 1px solid {HLS if on else HL}; border-radius: 3px; cursor: pointer; text-align: left">'
                  f'<span style="font-family: {DM}; font-weight: 700; font-size: 13px; line-height: 16px; color: {INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{q(t)}</span>{ic("check", 15, INK) if on else ""}</button>')
    other = (f'<button type="button" aria-label="Other finish, search the full list" style="margin: 0; height: 44px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; '
             f'background: transparent; border: 1px solid {HLS}; border-radius: 3px; cursor: pointer">{ic("search", 15, INK2)}'
             f'<span style="flex: 1; text-align: left; font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {INK}">Other finish</span>{ic("chev_r", 16, INK2)}</button>')
    return (f'<div style="display: flex; flex-direction: column; gap: 8px">{section_label("HOW DID IT END?")}'
            f'<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px">{tiles}</div>{other}</div>')


def finish_time(t="04:12"):
    return (f'<div style="display: flex; flex-direction: column; gap: 8px">{section_label("FINISH TIME")}'
            f'<div style="height: 56px; box-sizing: border-box; padding: 0 6px 0 14px; display: flex; flex-direction: row; align-items: center; gap: 12px; background: {PLATE}; border: 1px solid {HL}; border-radius: 3px">'
            f'<span style="font-family: {MONO}; font-weight: 700; font-size: 26px; font-variant-numeric: tabular-nums; color: {INK}">{t}</span>'
            f'<span style="flex: 1">{mono("FROM MATCH CLOCK", 10, INK3, 500, 2.52)}</span>'
            f'<button type="button" aria-label="Edit finish time" style="margin: 0; width: 44px; height: 44px; border: none; background: transparent; display: flex; align-items: center; justify-content: center; cursor: pointer">'
            f'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="{INK2}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"></path></svg></button></div></div>')


def rating_block():
    """The shipped verdict rating card (verdict/rating-moment.tsx + fight-ui RatingBlock), end state: RATING label,
    before -> after in mono bold 22, the three Signal Red tap marks of a submission win, the Gain Green delta chip
    (formatDeltaChip, mono bold 26). A25 drops the rating from the CONFIRM screen only; the verdict keeps it."""
    marks = "".join(f'<span style="width: 3px; height: 14px; border-radius: 1px; background: {RED}"></span>' for _ in range(3))
    return (f'<div role="text" aria-label="Rating 1526, up 14" style="height: 64px; flex-shrink: 0; box-sizing: border-box; padding: 0 16px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px">'
            f'<div style="display: flex; flex-direction: column; gap: 6px">{mono("RATING", 10, INK3, 500, 1.68)}'
            f'<div style="display: flex; flex-direction: row; align-items: center">'
            f'<span style="font-family: {MONO}; font-weight: 700; font-size: 22px; line-height: 26px; font-variant-numeric: tabular-nums; color: {INK}">1512 &#8594; 1526</span>'
            f'<span aria-hidden="true" style="display: flex; flex-direction: row; gap: 3px; margin-left: 10px; align-items: center">{marks}</span></div></div>'
            f'<span style="font-family: {MONO}; font-weight: 700; font-size: 26px; line-height: 31px; font-variant-numeric: tabular-nums; color: {GREEN}">&#9650; +14</span></div>')


def result_plate(kicker="WINNER"):
    """The recorded result, no rating (A25)."""
    return (f'<div style="background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; flex-shrink: 0; padding: 16px; display: flex; flex-direction: column; gap: 10px">'
            f'{row(tile(A["init"], 36) + mono(kicker, 10, INK3, 500, 2.52, True, "flex: 1"), 10)}'
            f'<span style="font-family: {BEBAS}; font-size: 48px; line-height: 46px; color: {INK}">{q(A["short"])} won</span>'
            f'{body("by Rear Naked Choke · 04:12", 15, INK2)}</div>')


# ---- board layout ----
def phone(inner, kind="phone"):
    return (f'<div data-frame="{kind}" style="width: {PHONE_W}px; height: {PHONE_H}px; flex-shrink: 0; position: relative; overflow: hidden; border: 1px solid {HLS}; border-radius: 4px; box-sizing: content-box; background: {VOID}">'
            f'{inner}</div>')


def frame_cell(fr):
    n = fr["step"].split(" · ", 1)[-1]
    step = f'{n} · {fr["who"]}' if fr.get("who") else fr["step"]
    extra = "".join(fr.get("chips", []))
    notes = "".join(f'<p style="margin: 0">{body(n, 12, INK2)}</p>' for n in fr.get("notes", []))
    copy = mono("copy: " + fr["copy"], 10, INK3, 400, 0.4, False, "white-space: normal; overflow-wrap: anywhere") if fr.get("copy") else ""
    return (f'<div style="width: {PHONE_W + 2}px; display: flex; flex-direction: column; gap: 14px; flex-shrink: 0">'
            f'{phone(fr["inner"], fr.get("kind", "phone"))}'
            f'<div style="display: flex; flex-direction: column; gap: 8px; padding: 0 2px">'
            f'<div style="display: flex; flex-direction: row; gap: 8px; align-items: center; flex-wrap: wrap">{mono(step, 11, INK, 700, 2.52, True, "white-space: normal")}{extra}</div>'
            f'{heading(fr["title"], 15, INK, False, 0)}{notes}'
            f'<div style="padding-top: 6px; border-top: 1px solid {HLF}">{copy}</div></div></div>')


def header(tags, kicker, title, intro):
    return (f'<div style="padding: {PAD}px {PAD}px 0; display: flex; flex-direction: column; gap: 10px">'
            f'<div style="display: flex; flex-direction: row; gap: 12px; align-items: center; flex-wrap: wrap">{tags}{mono(kicker, 10, INK3)}</div>'
            f'<h1 style="margin: 0; font-family: {DM}; font-weight: 700; font-size: 32px; line-height: 40px; color: {INK}">{q(title)}</h1>'
            f'<p style="margin: 0; max-width: 1100px">{body(intro, 15, INK2)}</p></div>')


def bullets(items):
    return "".join(f'<div style="display: flex; flex-direction: row; gap: 10px; align-items: flex-start"><span style="width: 4px; height: 4px; margin-top: 8px; background: {INK3}; flex-shrink: 0"></span>{body(t, 13, INK2)}</div>' for t in items)


def row_board(tags, kicker, title, intro, frames, notes_title=None, notes=None):
    n = len(frames)
    w = PAD * 2 + n * (PHONE_W + 2) + (n - 1) * GAP
    cells = "".join(frame_cell(f) for f in frames)
    nb = ""
    if notes:
        nb = (f'<div style="padding: 8px {PAD}px {PAD}px; display: flex; flex-direction: column; gap: 8px; max-width: 1400px">'
              f'{heading(notes_title or "Notes", 15, INK, False, 0)}{bullets(notes)}</div>')
    inner = (header(tags, kicker, title, intro)
             + f'<div style="padding: 32px {PAD}px {PAD if not notes else 24}px; display: flex; flex-direction: row; gap: {GAP}px; align-items: flex-start">{cells}</div>' + nb)
    return w, inner


PAGE_TAG = chip("PROPOSED · TIMEKEEPER, SIMPLIFIED", AMBER, AMBER_RULE, VOID)
KICK = "BRIEF.md · W1 to W3 · sample: M. Reyes 172.5 LBS, D. Okafor 171.4 LBS, timekeeper J. Cruz"


def owner(d):
    """Round 2: every decision on these boards is taken (owner Dec 1, or on recommendation): gen_1's neutral DECIDED tag."""
    return chip("DECIDED · " + d, INK, HLS, VOID)


SAME = chip("UNCHANGED", INK2, HLS)
NEW = chip("NEW", INK, HLS)
TKW = f"TIMEKEEPER ({TK})"
ATH_A = f"ATHLETE ({A['short']}, FLAGGER)"
ATH_B = f"ATHLETE ({B['short']}, FLAGGED)"

BOARDS = []


def board(file, title):
    def deco(fn):
        BOARDS.append((file, title, fn))
        return fn
    return deco


# ================================================================ P-TKS-04
@board("P-TKS-04-Weight-Flag.dc.html", "Proposed (Nov 30, round 2 Dec 1): Weight flag, one flag per athlete, one re-weigh, the flagger has 2:00 to continue or cancel (no contest)")
def tks04():
    edit = (f'<a href="#" aria-label="Edit your weight for this match" style="min-height: 44px; display: inline-flex; align-items: center; color: {INK2}">'
            f'{body("Not my weight? Edit", 13, INK2, 500, "text-decoration: underline; text-underline-offset: 3px")}</a>')
    ready_foot = f'<div style="display: flex; flex-direction: column; align-items: center; padding: 6px 0 0">{body("Prop your phone up facing the mat.", 13, INK2)}{edit}</div>'
    f1 = athlete_faceoff("A", True, False, "WAITING FOR D. OKAFOR", INK, ready_foot)
    sh = sheet(heading(f"Question {B_SHORT}{APOS}s weight?", 20, INK, False, 0, tag="h2")
               + f'<p style="margin: 0">{body(f"{B_SHORT} stated {B_W} lbs. They re-weigh once, then you decide. Nobody else rules on it.", 14, INK2)}</p>'
               + btn("Ask them to re-weigh", "primary", 56, icon="scale")
               + btn("Never mind", "secondary", 64)
               + f'<p style="margin: 0; text-align: center">{body("You get one flag this match.", 12, INK3)}</p>', f"Question {B_SHORT}'s weight?")
    f2 = under(f1) + sh
    # 3: the flagged athlete. Opponent card unchanged; the question lives only in the amber re-weigh panel.
    reweigh = panel(mono(f"{A['short']} questioned your weight", 11, AMBER, 700, 1.68, True, "white-space: normal")
                    + f'<p style="margin: 0">{body(f"Re-weigh once and enter it here, then {A_SHORT} decides.", 13, INK2)}</p>'
                    + weight_field(B_NEW_W), gap=10)
    f3 = athlete_faceoff("B", False, True, "MATCH ON HOLD · WEIGHT CHECK", AMBER,
                         col(btn("Submit new weight", "primary", 64) + btn(f"My weight is right: {B_W} lbs", "secondary", 52), 10),
                         mid=reweigh, rec=False)
    # 4: the flagged athlete waits.
    wait = panel(row(mono("YOU RE-WEIGHED", 10, INK3, 500, 1.68) + mono(f"{B_NEW_W} LBS", 12, INK, 700, 1.12), 10, "center", "space-between")
                 + heading(f"{A['short']} is deciding.", 18, INK, False, 0)
                 + f'<p style="margin: 0">{body("If they don" + APOS + "t choose in 2:00, the match goes on at the weight you gave.", 13, INK2)}</p>', gap=8)
    f4 = athlete_faceoff("B", True, True, "MATCH ON HOLD · WEIGHT CHECK", AMBER,
                         f'<div style="height: 8px"></div>', mid=wait, my_w=B_NEW_W)
    # 5: the flagger decides, 2:00.
    decide = panel(row(dot() + heading(f"{B_SHORT} re-weighed: {B_NEW_W} lbs", 15, INK, False, 0, "flex: 1") + timer_chip("2:00"), 9)
                   + row(mono("WAS " + B["w"] + " LBS", 11, INK3, 500, 1.68) + mono("NOW " + B_NEW_W + " LBS", 11, INK, 700, 1.68), 14)
                   + f'<p style="margin: 0">{body("Your call. No choice in 2:00 and the match goes on.", 13, INK2)}</p>'
                   + btn("Weight" + APOS + "s fine, continue", "primary", 56)
                   + f'<div style="margin-top: 14px; padding-top: 4px; border-top: 1px solid {HL}">{text_btn("Still not right, cancel match")}</div>', gap=10)
    f5 = athlete_faceoff("A", True, True, "MATCH ON HOLD · WEIGHT CHECK", AMBER, decide, flag=False,
                         opp_extra=mono("YOUR FLAG IS USED", 10, INK3, 500, 1.68), opp_w=B_NEW_W, opp_tag=amber_tag("RE-WEIGHED"), apart="0.5", rec=False)
    # 8 · round 4 (owner A4, Q16): two-athlete mode, no re-weigh answer after 2:00: the flagger gets the decision card
    decide2 = panel(row(dot() + heading(f"{B_SHORT} didn" + APOS + "t answer", 15, INK, False, 0, "flex: 1") + timer_chip("1:47"), 9)
                    + row(mono("STATED " + B["w"] + " LBS", 11, INK, 700, 1.68) + mono("NO RE-WEIGH IN 2:00", 11, INK3, 500, 1.68), 14)
                    + f'<p style="margin: 0">{body("Continue at the weight they stated, or cancel. No choice in 2:00 cancels the match; it counts against no one.", 13, INK2)}</p>'
                    + btn(f"Continue at {B_W} lbs", "primary", 56)
                    + f'<div style="margin-top: 14px; padding-top: 4px; border-top: 1px solid {HL}">{text_btn("Cancel match")}</div>', gap=10)
    f8 = athlete_faceoff("A", True, False, "MATCH ON HOLD · WEIGHT CHECK", AMBER, decide2, flag=False,
                         opp_extra=mono("YOUR FLAG IS USED", 10, INK3, 500, 1.68), rec=False, seat_state=None)
    hold_note = body("Nothing for you to do. Start unlocks when the check ends.", 13, INK2, extra="text-align: center")
    f6 = tk_faceoff(True, True, "ON HOLD · WEIGHT CHECK", AMBER, grace=False,
                    below_start=f'<div style="display: flex; justify-content: center; padding-top: 2px">{hold_note}</div>')
    nc = screen(mono("MATCH OVER", 10, INK2, 700, 2.52)
                + f'<div style="display: flex; flex-direction: column; gap: 14px; padding-top: 24px">'
                f'{row(chip("NO CONTEST", AMBER, AMBER_RULE), 0)}'
                f'<span style="font-family: {BEBAS}; font-size: 56px; line-height: 54px; color: {INK}">Match cancelled</span>'
                f'<p style="margin: 0">{body(A["short"] + " cancelled after your re-weigh. This doesn" + APOS + "t count against you.", 17, INK, 500)}</p></div>'
                + fight_chip(False, me="B", sub="none")
                + f'<div style="background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; flex-shrink: 0">'
                + "".join(f'<div style="height: 48px; box-sizing: border-box; padding: 0 14px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; {bb}">'
                          f'{mono(k, 10, INK3, 500, 2.52)}{mono(v, 11, INK, 700, 1.68)}</div>'
                          for k, v, bb in [("REASON", "WEIGHT CHECK", f"border-bottom: 1px solid {HL}; "), ("RATING", "NO CHANGE", f"border-bottom: 1px solid {HL}; "), ("VIDEO", "NOT RECORDED", "")])
                + '</div>' + spacer() + btn("Back to Arena", "primary", 56), 16)
    frames = [
        dict(step="04 · 1", who=ATH_A, chips=[SAME], title="The flag is a link, not a step",
             inner=f1,
             notes=["Round 4: the footer says the one thing left to do with the phone (Prop your phone up facing the mat., C1) and keeps Not my weight? Edit until Start (C4); the film card shows the state line YOUR PHONE FILMS THIS MATCH with the live preview instead of a dimmed switch (C6).",
                    "Same face-off as P-TKS-03 frame 2: M. Reyes is ready and waiting. The flag link sits by the opponent's stated weight, far from the buttons, and stays until the timekeeper presses Start, including after ready. Tapping it does not clear M. Reyes's ready.",
                    "Plate and seat are one component: the timekeeper seat is the plate's footer slot, in the athletes' words (READY here). The A28 gap strip is back under the opponent's weight (B-2): 1.1 LBS APART · SAME DIVISION. TK-WG1 (Weight gap: the heavier athlete is favoured.) shows only when the division gap is above 0, as shipped, so not for this sample."],
             copy="P-TKS-03 Opponent's weight looks off?, THEIR STATED WEIGHT, WAITING FOR D. OKAFOR, Prop your phone up facing the mat., Not my weight? Edit, YOUR PHONE FILMS THIS MATCH, Recording starts with the match., TIMED BY; shipped 1.1 LBS APART · SAME DIVISION, Weight gap: the heavier athlete is favoured. (TK-WG1, only when divisions apart; not shown here), READY, NOT READY"),
        dict(step="04 · 2", who=ATH_A, chips=[NEW, owner("D-6")], title="Question D. Okafor's weight? No cancel here",
             inner=f2,
             notes=["D-6 refined: the first sheet has only Ask them to re-weigh (the one red primary) and Never mind (the large secondary). Cancel is offered only after the one re-weigh (frame 5), so nobody can end a match on a glance.",
                    "One flag per athlete per match. After Ask, M. Reyes's link becomes YOUR FLAG IS USED. D. Okafor keeps their own flag; flags run one at a time, so theirs opens after this check ends."],
             copy="BRIEF Question D. Okafor's weight?, Ask them to re-weigh, Never mind; NEW {OPP} stated {w} lbs. They re-weigh once, then you decide. Nobody else rules on it., You get one flag this match."),
        dict(step="04 · 3", who=ATH_B, chips=[NEW], title="Flagged: the amber re-weigh panel",
             inner=f3,
             notes=["The film card hides during the weight hold (frames 3 and 5); the filming choice is kept and the card returns when the hold ends.", "MI-6: D. Okafor's opponent card is unchanged (M. Reyes · 172.5 LBS, the gap strip and their own flag link). M. REYES QUESTIONED YOUR WEIGHT lives only in the amber panel. The hold appears once, in the status line; the timekeeper seat keeps READY (it is not the timekeeper's hold).",
                    "Submit new weight (the one primary) changes this match's rated weight (reweigh_for_match) and marks D. Okafor ready at it. My weight is right: 171.4 lbs keeps the stated weight; both answers go to M. Reyes's decision card. The flag cleared D. Okafor's ready, so both buttons re-confirm.",
                    "Solid panel with an amber edge, no dashed border (owner, Dec 1). The field is the only input on screen.",
                    "Designer choice, not in the brief: Submit (or My weight is right) also marks D. Okafor ready, so once M. Reyes continues the timekeeper can start with no further tap."],
             copy="BRIEF M. REYES QUESTIONED YOUR WEIGHT, Submit new weight, My weight is right: 171.4 lbs, MATCH ON HOLD · WEIGHT CHECK; NEW Re-weigh once and enter it here, then M. Reyes decides., Your weight now; shipped LBS"),
        dict(step="04 · 4", who=ATH_B, chips=[NEW], title="Flagged athlete waits: M. Reyes is deciding.",
             inner=f4,
             notes=["After Submit (or My weight is right) D. Okafor is READY at the weight they gave and has nothing to tap. The wait says who decides and what happens if they don't: after 2:00 the match goes on.",
                    "A hold still open when the 10:00 face-off timeout lands is recorded as weight_dispute, not faceoff_timeout (MI-5)."],
             copy="BRIEF M. Reyes is deciding.; NEW YOU RE-WEIGHED, If they don't choose in 2:00, the match goes on at the weight you gave."),
        dict(step="04 · 5", who=ATH_A, chips=[NEW, owner("D-6")], title="Flagger decides, 2:00 on the card",
             inner=f5,
             notes=["The decision card replaces M. Reyes's button. 2:00 chip in the attention token (amber, never red), bold with the full amber rule at 0:30 and under. No choice in 2:00 = Weight's fine, continue.",
                    "Weight's fine, continue is the one primary and starts the countdown path straight away: both athletes are already ready. Still not right, cancel match is destructive text in the negative token, never a fill. Round 4 (C6): it sits 14 px lower behind a hairline, so it is at least 24 px clear of the primary and cannot be hit by a slipped thumb; cancelling stays one deliberate tap, with no confirm sheet.",
                    "The opponent card updates live: D. OKAFOR · 173.0 LBS with an amber RE-WEIGHED tag and the gap strip recomputed (0.5 LBS APART). If D. Okafor kept their weight, the card reads D. Okafor kept 171.4 lbs. instead."],
             copy="BRIEF D. Okafor re-weighed: 173.0 lbs, Weight's fine, continue, Still not right, cancel match; NEW 2:00, WAS {w} LBS, NOW {w} LBS, Your call. No choice in 2:00 and the match goes on., RE-WEIGHED, YOUR FLAG IS USED, D. Okafor kept {w} lbs."),
        dict(step="04 · 6", who=TKW, chips=[NEW], title="Timekeeper during the hold: names nobody",
             inner=f6,
             notes=["MI-3: ON HOLD · WEIGHT CHECK names nobody and shows no weight. Start stays disabled; the timekeeper does nothing and the camera keeps previewing.",
                    "Both rows read READY here because the flagged athlete has already re-weighed (frame 4); Start unlocks the moment M. Reyes continues or the 2:00 runs out."],
             copy="BRIEF ON HOLD · WEIGHT CHECK; NEW Nothing for you to do. Start unlocks when the check ends.; shipped Start match, FACE-OFF · TIMEKEEPER"),
        dict(step="04 · 7", who=ATH_B, chips=[NEW, owner("D-6")], title="Cancelled after the re-weigh: the flagged athlete",
             inner=nc,
             notes=["D. Okafor's phone. No rating moves for anyone. The flagged athlete is told plainly that this does not count against them.",
                    "M. Reyes's phone: You cancelled after D. Okafor's re-weigh. No rating change. J. Cruz's phone: No contest: weight check. No rating change. (names nobody).",
                    "Recorded per athlete: cancel reason weight_dispute, who flagged and who was flagged, for admin review of repeat flaggers."],
             copy="BRIEF M. Reyes cancelled after your re-weigh. This doesn't count against you., Back to Arena; NEW Match cancelled, REASON, WEIGHT CHECK, RATING, NO CHANGE, VIDEO, NOT RECORDED, You cancelled after D. Okafor's re-weigh. No rating change., No contest: weight check. No rating change.; shipped MATCH OVER, NO CONTEST"),
        dict(step="04 · 8", who=f"TWO-ATHLETE MODE · {ATH_A}", chips=[NEW, owner("A4, DEC 2")], title="No answer in 2:00: the flagger decides",
             inner=f8,
             notes=["Owner A4 (Q16, Dec 2): in two-athlete mode there is no face-off timeout, so an unanswered flag would hold the match open forever. After 2:00 with no re-weigh answer, the flagger gets the same decision card as after a re-weigh, with its own 2:00: Continue at 171.4 lbs (the one primary) or Cancel match (destructive text, set 14 px lower behind a hairline).",
                    "If nobody acts, the match cancels as weight_dispute with the reason no answer, neutral for both (Q18: counts against no one). A late re-weigh answer from D. Okafor after the 2:00 lapse is refused by the server (BUILD-PLAN Revision 6). No timekeeper seat in this mode, so the plate has no footer. D. Okafor's phone keeps the amber re-weigh panel (frame 3) until the card is answered.",
                    "Owner A5 soft limit (not drawn): after 2 flag-then-cancels as the flagger in 7 days, that athlete's next flag for a week offers no cancel (only Continue), and admins see a repeat-flagger list. Nothing public, no rating effect."],
             copy="NEW D. Okafor didn't answer, STATED 171.4 LBS, NO RE-WEIGH IN 2:00, Continue at the weight they stated, or cancel. No choice in 2:00 cancels the match; it counts against no one., Continue at 171.4 lbs, Cancel match; shipped MATCH ON HOLD · WEIGHT CHECK"),
    ]
    notes = [
        "Bounded: one flag per athlete per match, one re-weigh per flag, flags only before Start, and the flagger alone decides, within 2:00. No arbiter, no loop, no cancel before a re-weigh.",
        "Round 4 (owner A4): in two-athlete mode, a flag with no re-weigh answer after 2:00 goes to the flagger's decision card; if nobody acts it cancels as a neutral weight_dispute (frame 8). Owner A5: after 2 flag-then-cancels in 7 days, the next flag for a week offers no cancel.",
        "The flagged athlete's opponent card never changes; the question lives in their amber panel. The timekeeper sees ON HOLD · WEIGHT CHECK and no names.",
        "A hold still open at the face-off timeout is recorded as weight_dispute (not faceoff_timeout), so repeat flaggers stay visible to admins.",
        "Race (MI-7): Start and a flag tap in the same second are ordered under the match row lock. The losing phone shows THE MATCH STARTED. YOUR CHANGE DIDN'T SAVE. (the race frame belongs with P-TKS-03's weight edit).",
    ]
    return row_board(PAGE_TAG, KICK + " · Round 2 D-6 refined, B-2, MI-3 to MI-6", "Weight flag: one re-weigh, then the flagger decides in 2:00",
                     "W3 keeps the flag as an option, not a step. The first sheet can only ask for a re-weigh. The flagged athlete re-weighs or keeps their weight in one amber panel, the flagger continues or cancels within 2:00, and the timekeeper just waits.",
                     frames, "Rules on this board", notes)


# ================================================================ P-TKS-05
@board("P-TKS-05-Timekeeper-Faceoff.dc.html", "Proposed (Nov 30, round 2 Dec 1): Timekeeper face-off, no weights, status names the blocker, 30 s grace, camera and consent fallbacks")
def tks05():
    f1 = tk_faceoff(True, False, "WAITING FOR D. OKAFOR")
    f2 = tk_faceoff(False, True, "D. OKAFOR UPDATED WEIGHT · ASK M. REYES TO TAP READY", AMBER, chip_t="NO CONTEST IN 2:59")
    f3 = tk_faceoff(True, True, None, start_enabled=True)
    swap = (f'<a href="#" aria-label="Ask someone else instead" style="min-height: 44px; display: inline-flex; align-items: center; color: {INK2}">'
            f'{body("Ask someone else instead", 13, INK2, 500, "text-decoration: underline; text-underline-offset: 3px")}</a>')
    away = athlete_faceoff("A", True, True, "WAITING FOR J. CRUZ · 0:24 TO COME BACK", AMBER,
                           f'<div style="display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 0 0">{body("You stay ready.", 13, INK2)}{swap}</div>',
                           seat_state="AWAY")
    # 5 · round 4 (B1, Settings trap): camera off ends the seat at once, with the reason; no Open Settings errand first
    camtile = (f'<span aria-hidden="true" style="width: 64px; height: 64px; box-sizing: border-box; border: 1px solid {AMBER_RULE}; border-radius: 3px; display: flex; align-items: center; justify-content: center">{ic("video", 30, AMBER)}</span>')
    f5 = screen(topbar("TIMEKEEPER", leave=False)
                + f'<div style="display: flex; flex-direction: column; gap: 16px; padding-top: 40px">{camtile}'
                + mono("YOU" + APOS + "RE NO LONGER TIMEKEEPING", 10, INK2, 700, 2.52)
                + heading("Camera access is off, so you can" + APOS + "t time this match.", 24, INK, False, 0, tag="h1")
                + f'<p style="margin: 0">{body("We asked the next person in the queue. M. Reyes and D. Okafor stay ready. Nothing counts against you.", 15, INK2)}</p></div>'
                + spacer()
                + f'<div style="display: flex; flex-direction: column; gap: 8px; padding: 12px 0 4px; border-top: 1px solid {HLF}">'
                + f'<p style="margin: 0">{body("To timekeep another match, allow the camera for ELO RATED in Settings.", 13, INK3)}</p>'
                + btn("Open Settings", "secondary", 44) + '</div>'
                + btn("Back to Home", "primary", 56), 14)
    consent = (f'<div style="display: flex; flex-direction: column; gap: 8px">'
               f'{row(dot() + body("You need to allow recording to timekeep.", 14, AMBER, 500, "flex: 1"), 8)}'
               f'{btn("Allow and film", "secondary", 44)}</div>')
    f6 = tk_faceoff(True, True, "ALLOW RECORDING TO START", AMBER, top_extra=consent, cam_w=104)

    def item(t, sub, tone="removed"):
        if tone == "removed":
            mark = ic("x", 14, NEG)
            tt = f'<span style="font-family: {INTER}; font-weight: 500; font-size: 14px; line-height: 19px; color: {INK2}; text-decoration: line-through; text-decoration-color: {NEG}">{q(t)}</span>'
        elif tone == "moved":
            mark = ic("chev_r", 14, AMBER)
            tt = body(t, 14, INK, 500)
        else:
            mark = ic("check", 14, INK)
            tt = body(t, 14, INK, 500)
        return (f'<div style="display: flex; flex-direction: row; gap: 10px; align-items: flex-start; padding: 8px 0; border-bottom: 1px solid {HLF}">'
                f'<span style="padding-top: 3px">{mark}</span><div style="flex: 1; display: flex; flex-direction: column; gap: 2px">{tt}{body(sub, 12, INK3)}</div></div>')
    compare = (f'<div style="position: absolute; inset: 0; box-sizing: border-box; padding: 22px 20px; display: flex; flex-direction: column; gap: 4px; background: {PANEL}">'
               f'{mono("COMPARE · TODAY VS PROPOSED", 10, INK3, 700, 2.52)}{heading("What changed on the timekeeper" + APOS + "s face-off", 20, INK, False, 0)}'
               f'<div style="padding-top: 8px">{mono("REMOVED", 11, NEG, 700, 2.52)}</div>'
               + item("Confirm M. Reyes's and D. Okafor's weights", "Confirm / Doesn't look right per athlete (TK-K5, W1)")
               + item("Weights anywhere on this phone", "WEIGHING IN / WEIGHED IN tags, CONFIRM BOTH WEIGHTS, live bar LBS (W1, MI-3)")
               + f'<div style="padding-top: 10px">{mono("MOVED TO FALLBACK", 11, AMBER, 700, 2.52)}</div>'
               + item("Camera permission card and Open Settings", "Asked at Accept now; refused or revoked ends the seat at once with the reason (frame 5)", "moved")
               + item("Consent gate", "Shows only if this account's consent version is not current (frame 6)", "moved")
               + f'<div style="padding-top: 10px">{mono("MOVED", 11, AMBER, 700, 2.52)}</div>'
               + item("Camera and microphone prompts", "Right after Accept, with a one-line explainer (P-TKS-02)", "moved")
               + item("Locked Record from my phone row", "Folded into the camera notes: You always record", "moved")
               + f'<div style="padding-top: 10px">{mono("KEPT", 11, INK, 700, 2.52)}</div>'
               + item("Leave, the fight chip, Start match and its reason", "The reason names the blocker; the no-contest chip shows from 3:00", "kept")
               + f'<div style="margin-top: auto; padding: 12px; border: 1px solid {HLS}; border-radius: 3px; display: flex; flex-direction: column; gap: 6px">'
               f'{mono("TIMEKEEPER TAPS ON THIS SCREEN", 10, INK3, 700, 2.0)}{row(mono("TODAY 3", 16, INK2, 700, 0) + mono("PROPOSED 1", 16, INK, 700, 0), 20)}'
               f'{body("Confirm, Confirm, Start becomes Start (W1).", 12, INK2)}</div></div>')
    frames = [
        dict(step="05 · 1", who=TKW, chips=[NEW], title="Waiting: the reason names the athlete",
             inner=f1,
             notes=["W1 and MI-3: no weights anywhere on this phone (rows, fight chip and the live screen). Two rows with READY / NOT READY, the portrait preview with WIDE LENS, one Start.",
                    "D-17: one quiet line under Start says the 30 s grace once. Before Start, away for more than 30 s is a seat failure and the next queued name is asked; after Start it is a no contest (P-TKS-06).",
                    "REVIEW-3 #21: a quiet static START WITHIN 10 MIN sits under the top bar until the NO CONTEST chip takes its place at 3:00 (round 4, C7: the old 10 MIN TO START read as a countdown that never ticked). The Start reason line is 13 px (C6)."],
             copy="BRIEF WAITING FOR D. OKAFOR; NEW Stay in the app. Away for more than 30 s, we ask someone else., START WITHIN 10 MIN, You always record; shipped FACE-OFF · TIMEKEEPER, READY, NOT READY, Start match, WIDE LENS, Hold your phone upright. The wide lens keeps the whole mat in frame., Recording starts with the match."),
        dict(step="05 · 2", who=TKW, chips=[NEW, owner("D-12")], title="D. Okafor updated weight: Start waits for M. Reyes",
             inner=f2,
             notes=["D-12: D. Okafor edited their weight after M. Reyes was ready, which cleared M. Reyes's ready. Round 4 (C4): the reason names what happened and the action, ASK M. REYES TO TAP READY, in amber at 13 px (C6: the disabled-Start reason was 10 px). Still no number: the timekeeper never sees a weight.",
                    "Also drawn: the last 3:00, when NO CONTEST IN 2:59 appears under the top bar (shipped TK-D9, attention token, still label)."],
             copy="BRIEF D. OKAFOR UPDATED WEIGHT; NEW · ASK M. REYES TO TAP READY; shipped NO CONTEST IN {m:ss} (TK-D9, now only from 3:00)"),
        dict(step="05 · 3", who=TKW, chips=[SAME], title="Both ready: Start match",
             inner=f3,
             notes=["Start is the one red primary, 72 px. One start_match call; then the shipped synced countdown on all three phones, with the 3-2-1 beeps from this phone (P-TKS-06). No auto-start (A29).",
                    "Hold reason on a flag: ON HOLD · WEIGHT CHECK, naming nobody (drawn on P-TKS-04 frame 6)."],
             copy="shipped Start match, STARTING MATCH..., SYNCED TO SERVER CLOCK · ALL PHONES"),
        dict(step="05 · 4", who=f"ATHLETE ({A['short']})", chips=[NEW, owner("D-17")], title="30 s grace before Start, seen by the athletes: AWAY",
             inner=away,
             notes=["J. Cruz backgrounded the app before Start. For 30 s the seat reads AWAY on both athletes' phones and the status line counts down. Back in time: the seat returns to READY and nothing is lost. Same AWAY state as P-TKS-03 frame 5.",
                    "Rule (D-17, designer call to confirm with the owner): before Start, 30 s away is a seat failure: the next queued name is asked and both athletes stay READY. After Start, 30 s away is a no contest (timekeeper left, TK-NC1). Ask someone else instead is the once-per-match no-blame swap (D-13).",
                    "One missed 15 s heartbeat (not backgrounded, just gone quiet) also reads AWAY."],
             copy="NEW WAITING FOR J. CRUZ · 0:24 TO COME BACK, AWAY, You stay ready., Ask someone else instead (same as P-TKS-03 frame 5)"),
        dict(step="05 · 5", who=TKW, chips=[chip("ROUND 4 · B1", INK, HLS), owner("SEAT")], title="Camera off: the seat ends at once, with the reason",
             inner=f5,
             notes=["Round 4 (B1, the Settings trap). Shipped sends a timekeeper with camera access off to iOS Settings (TK-K12 Open Settings). That trip backgrounds the app, so presence reads AWAY and the seat fails after 30 s, and iOS ends an app whose privacy permission changes: the one recovery offered was a guaranteed removal with no message. Without a camera he cannot film anyway, so the seat ends at once instead: the app calls leave_match_as_timekeeper(match, 'camera_denied') (BUILD-PLAN Revision 6). No protected trip to Settings is drawn.",
                    "Choice: end the seat at once (not protect the trip). A protected trip would need a grace timer that survives the iOS kill and a relaunch route back into the seat, for a person whose only job is to film, while two athletes wait on a no-contest clock. The queue already has the next name on standby, so ending now is faster for everyone.",
                    "When: the camera prompt is denied right after Accept (P-TKS-02 frame 3), or permission is found revoked when the face-off opens. The next queued name is asked at once and both athletes keep READY (P-TKS-01 frame 5). The reason is the C11 variant of TK-K17 (P-TKS-02 frame 2d). Open Settings is offered only now that there is no seat to lose, for next time. Back to Home is the one primary."],
             copy="NEW YOU'RE NO LONGER TIMEKEEPING, Camera access is off, so you can't time this match., We asked the next person in the queue. M. Reyes and D. Okafor stay ready. Nothing counts against you., To timekeep another match, allow the camera for ELO RATED in Settings., Back to Home; shipped Open Settings (TK-K12), now after the seat ends"),
        dict(step="05 · 6", who=TKW, chips=[chip("FALLBACK", AMBER, AMBER_RULE)], title="Fallback: consent version not current",
             inner=f6,
             notes=["Only when this account's timekeeper consent version is not current (text changed, or given on another build) and the Accept sheet did not catch it. The shipped TimekeeperConsentGate: TK-T8 and Allow and film (secondary), which opens the consent sheet.",
                    "Allow and film opens the consent sheet inside the app, so there is no Settings trip and no seat risk. Meanwhile the athletes see the seat NOT READY and, after 20 s, J. CRUZ CAN'T FILM YET (P-TKS-03 frame 5b). Refusing consent ends the seat with the reason Recording wasn't allowed (P-TKS-02 frame 2d)."],
             copy="NEW ALLOW RECORDING TO START; shipped You need to allow recording to timekeep. (TK-T8), Allow and film"),
        dict(step="05 · 7", who="COMPARE", chips=[NEW], title="Today vs proposed, every removal listed",
             inner=compare, kind="panel",
             notes=["Not a phone screen: the owner's diff against the shipped face-off (faceoff-timekeeper.tsx). MI-2: the camera card and the consent gate are moved to fallback, not removed."],
             copy="none (annotation)"),
    ]
    return row_board(PAGE_TAG, KICK + " · Round 2 W1, MI-2, MI-3, D-12, D-17, M-4", "Timekeeper face-off: no weights, the reason names the blocker",
                     "The timekeeper sees who is ready, the camera and one Start. The reason line names whoever Start waits for and what to ask them. Camera access off ends the seat at once with the reason (no Settings errand); the consent gate stays a fallback; the athletes see AWAY during the 30 s grace, and after it the next queued name is asked.",
                     frames)


# ================================================================ P-TKS-06
@board("P-TKS-06-Live.dc.html", "Proposed (Nov 30, round 2 Dec 1): Live, top band and thumb bar, audible cues, server-checked pause (syncing, not synced, refused), TIME moment")
def tks06():
    tkn = TK.upper()
    f1 = live(band("02:46", "LIVE", "REC 02:46"), tk_controls(False))
    f2 = live(band("02:46", "PAUSED · SYNCING", "REC 02:47"), tk_controls(True, True))
    f3 = live(band("02:46", "PAUSED", "REC 02:58"), tk_controls(True), amber_strip("CAMERA STILL RECORDING"))
    f4 = live(band("02:52", "LIVE", "REC 02:52"), tk_controls(False), amber_strip("NOT SYNCED · CHECK YOUR CONNECTION", "The pause didn't reach the server. The clock is back on server time."))
    handoff = bottom_bar(f'<div role="status" style="height: 64px; display: flex; align-items: center; justify-content: center">{mono("OPENING THE RESULT", 11, OM_TEXT2, 700, 2.52)}</div>')
    f5 = live(band("06:00", "TIME UP", "REC 06:00", big="TIME"), handoff)
    f6 = live(band("06:00", "TIME UP", "REC 06:00", big="TIME"), handoff, amber_strip("PAUSE CAME AFTER TIME UP · NOT COUNTED", "Time was already up on the server. Record the result next."))
    f7 = live(band("02:46", "LIVE", "REC 02:46", sound=False), runs_clock(tkn))
    f7b = live(band("02:46", "LIVE", None, sound=False), runs_clock(tkn))
    frames = [
        dict(step="06 · 1", who=TKW, chips=[NEW, owner("D-7")], title="New layout: band on top, thumb bar below, clean middle",
             inner=f1,
             notes=["Round 4 (C3): the clock is back at the shipped 88 px (clock-slab.tsx display-88; DESIGN.md:291, the live clock never resizes). The band is reworked around it in three rows: REC, LIVE and the speaker; the clock alone; the names with OF 06:00. The band is 216 px tall including the 50 px status-bar inset, and the middle of the shot stays clear.",
                    "REVIEW-3 #7: the clock and names move into a top band so the middle of the portrait shot, where the athletes are, stays clear. The middle ignores touches. PAUSE is the big target under the right thumb (mirrors for left-handed); HOLD TO END, the one red, sits opposite so a fumble never ends the match.",
                    "No weights and no ratings in the band (W1, A11, D-11): names only, M. REYES and D. OKAFOR. REC matches the clock while live (N-1): recording starts with the match.",
                    "D-17 after Start: away from the app for more than 30 s is a no contest (timekeeper left, TK-NC1). Before Start the same 30 s only hands the seat to the next queued name (P-TKS-05).",
                    "D-7: this phone plays 3-2-1 beeps, a double beep at 10 s left and the buzzer; the speaker icon top right toggles them. D-16: the beeps stay in the reel audio. Needs device proof (UNVERIFIED audio session; may need a TestFlight build)."],
             copy="NEW OF 06:00, LIVE, Match sounds on / off (speaker icon); shipped REC {mm:ss}, PAUSE, HOLD TO END"),
        dict(step="06 · 2", who=TKW, chips=[NEW], title="PAUSED · SYNCING (at most 5 s)",
             inner=f2,
             notes=["B-3: the clock freezes on this phone at the tap and the state reads PAUSED · SYNCING in amber text, with an amber rule under the band and the amber Resume (shipped pause-button.tsx). Round 4 (C10): no solid amber fill; the digits stay white, as shipped. The pause carries the tap time in server-clock terms; the server accepts it up to 3 s late. RESUME waits until the server answers.",
                    "The camera keeps recording through a pause, so REC runs on past the match clock."],
             copy="BRIEF PAUSED · SYNCING; shipped RESUME"),
        dict(step="06 · 3", who=TKW, chips=[SAME], title="Synced: PAUSED",
             inner=f3,
             notes=["Usually under a second later: the server has the pause, every phone reads it, and the shipped CAMERA STILL RECORDING line shows. The 10:00 pause timeout is unchanged."],
             copy="shipped PAUSED, CAMERA STILL RECORDING, RESUME"),
        dict(step="06 · 4", who=TKW, chips=[NEW], title="NOT SYNCED: the clock rolls back to the server",
             inner=f4,
             notes=["B-3: 5 s without an answer (or a refusal). The band goes back to the server's state (LIVE 02:52 here) and an amber line says so. The timekeeper can tap PAUSE again. No silent divergence between phones."],
             copy="BRIEF NOT SYNCED · CHECK YOUR CONNECTION; NEW The pause didn't reach the server. The clock is back on server time."),
        dict(step="06 · 5", who=TKW, chips=[NEW], title="Time up: the TIME moment",
             inner=f5,
             notes=["REVIEW-3 #15 (Moment): at 00:00 left the server ends the match, the buzzer sounds and TIME (Bebas, at the clock's 88 px, amber text; round 4: no amber band fill) slams into the clock's place once (scale 1.2 to 1, 180 ms, one heavy haptic); a still TIME under Reduce Motion. Then the result form opens with Draw preselected (P-TKS-07 frame 2)."],
             copy="NEW TIME, TIME UP, OPENING THE RESULT"),
        dict(step="06 · 6", who=TKW, chips=[NEW], title="Pause refused after time up",
             inner=f6,
             notes=["B-3: a pause tapped at 05:59 that reaches the server after time up is refused. The phone drops its local freeze, shows TIME and one amber line, and goes on to the result. The match length stays 06:00."],
             copy="NEW PAUSE CAME AFTER TIME UP · NOT COUNTED, Time was already up on the server. Record the result next."),
        dict(step="06 · 7", who=f"ATHLETE ({A['short']}), FILMING", chips=[chip("ROUND 4 · C2", INK, HLS)], title="Athlete, read-only, filming (the default)",
             inner=f7,
             notes=["Round 4 (C2): filming from the athlete's own phone is ON by default (P-TKS-03), so the default athlete live screen carries the REC tally, top left, as on the timekeeper's phone. Same band (no sound icon: only the timekeeper's phone beeps), the 88 px clock, the clean middle, and the shipped J. CRUZ RUNS THE CLOCK strip in place of the controls. Pauses show here the moment the server has them."],
             copy="shipped REC {mm:ss}, J. CRUZ RUNS THE CLOCK (TK-L2)"),
        dict(step="06 · 7b", who=f"ATHLETE ({A['short']}), FILMING OFF", chips=[SAME], title="Athlete, read-only, filming off",
             inner=f7b,
             notes=["The same screen when the athlete turned filming off for this match, is at the upload cap or has no room: no REC tally. The tally is never shown on a phone that is not recording."],
             copy="shipped J. CRUZ RUNS THE CLOCK (TK-L2)"),
    ]
    return row_board(PAGE_TAG, KICK + " · Round 2 REVIEW-3 #7, B-3, N-1, N-2, MI-3", "Live: the shot stays clear, the pause stays honest",
                     "The clock moves to a slim top band and the controls to a thumb bar, so the middle of the shot is clear. Pause freezes at once but the server still owns the clock: it syncs within 5 s, rolls back if it cannot, and is refused after time up.",
                     frames)


# ================================================================ P-TKS-07
def record_form(sel="A", label="Record M. Reyes win by RNC", kicker="ENDED AT 04:12", t="04:12", draw=False, finish="Rear Naked Choke"):
    parts = (f'<div style="display: flex; flex-direction: column; gap: 6px">{mono(kicker, 10, INK2, 500, 2.52)}'
             f'{heading("Record result", 26, INK, True, 0.56, tag="h1")}</div>'
             + col(section_label("WHO WON?") + winner_segments(sel), 8))
    if draw:
        parts += (f'<div style="display: flex; flex-direction: column; gap: 8px">{section_label("MATCH LENGTH")}'
                  f'<div style="height: 56px; box-sizing: border-box; padding: 0 14px; display: flex; flex-direction: row; align-items: center; gap: 12px; background: {PLATE}; border: 1px solid {HL}; border-radius: 3px">'
                  f'<span style="font-family: {MONO}; font-weight: 700; font-size: 26px; font-variant-numeric: tabular-nums; color: {INK}">{t}</span>{mono("FULL TIME", 10, INK3, 500, 2.52)}</div></div>'
                  + f'<p style="margin: 0">{body("Time ran out with no submission, so it" + APOS + "s a draw. A win needs a submission: select a name only if someone tapped at the buzzer.", 13, INK2)}</p>')
    else:
        parts += finish_chips(finish) + finish_time(t)
    return screen(parts + spacer() + btn(label, "primary", 56, wrap=True)
                  + f'<div style="display: flex; justify-content: center">{body("You" + APOS + "re recording for M. Reyes and D. Okafor.", 12, INK2)}</div>', 14)


def rating_card(before, after, delta, win=True):
    marks = "".join(f'<span style="width: 3px; height: 14px; border-radius: 1px; background: {RED}"></span>' for _ in range(3)) if win else ""
    dc = GREEN if win else NEG
    arrow = "&#9650;" if win else "&#9660;"
    return (f'<div role="text" aria-label="Rating {after}" style="height: 64px; flex-shrink: 0; box-sizing: border-box; padding: 0 16px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px">'
            f'<div style="display: flex; flex-direction: column; gap: 6px">{mono("RATING", 10, INK3, 500, 1.68)}'
            f'<div style="display: flex; flex-direction: row; align-items: center">'
            f'<span style="font-family: {MONO}; font-weight: 700; font-size: 22px; line-height: 26px; font-variant-numeric: tabular-nums; color: {INK}">{before} &#8594; {after}</span>'
            f'<span aria-hidden="true" style="display: flex; flex-direction: row; gap: 3px; margin-left: 10px; align-items: center">{marks}</span></div></div>'
            f'<span style="font-family: {MONO}; font-weight: 700; font-size: 26px; line-height: 31px; font-variant-numeric: tabular-nums; color: {dc}">{arrow} {delta}</span></div>')


def counts_line(full=False):
    """Owner comment on P-TKS-07 (Dec 2): "Move this lower and make it less bold". The dispute line and the Dispute result
    control sit under Back to Arena at the bottom of the verdict, in quiet type: the counts line in INK3 mono at normal
    weight, an optional one-sentence explanation (loser) in INK3 prose, and Dispute result as a plain underlined INK2 text
    link at normal weight with a 44 px hit area. No fill, no outline, no red, no dashes."""
    expl = (f'<p style="margin: 0; text-align: center">{body("Wrong result? Dispute it and an admin reviews the film. Nothing else to do if it" + APOS + "s right.", 12, INK3)}</p>' if full else "")
    d = (f'<button type="button" style="margin: 0; min-height: 44px; min-width: 120px; padding: 0 8px; border: none; background: transparent; cursor: pointer; align-self: center; '
         f'font-family: {INTER}; font-weight: 400; font-size: 13px; line-height: 18px; color: {INK2}; text-decoration: underline; text-underline-offset: 3px">Dispute result</button>')
    return (f'<div role="group" aria-label="Dispute window" style="flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; padding-top: 2px">'
            f'{mono("COUNTS NOW · OPEN TO DISPUTE UNTIL 7:12 PM TOMORROW", 10, INK3, 400, 1.2, True, "white-space: normal; text-align: center")}{expl}{d}</div>')


KEEP_OPEN = "Keep ELO RATED open until your film uploads."  # lib/video/upload-copy.ts keepOpenCopy(false); M-10: no binary has background upload


def film_row(label, pct, role=None, helper=None, first=False):
    """One Film status row (components/video-status/film-row-info.tsx and film-status-row.tsx): upload glyph, the
    angle label in caps with its role chip, the state tag (UPLOADING, progress tone ink-2), the helper, a 2 px track,
    and the percent on the right."""
    tagc = row(heading(label, 13, INK, True, 0.56) + (chip(role, INK2, HLS) if role else ""), 7)
    hl = body(helper, 12, INK2) if helper else ""
    info = (f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px">{tagc}'
            f'{mono("UPLOADING", 10, INK2, 700, 1.68)}{hl}'
            f'<div style="padding-top: 3px"><div style="height: 2px; background: {HLS}"><div style="height: 2px; width: {pct}%; background: {INK2}"></div></div></div></div>')
    bt = f"border-top: 1px solid {HL}; margin-top: 2px; " if first else f"border-top: 1px solid {HLF}; "
    return (f'<div role="progressbar" aria-valuenow="{pct}" aria-label="{q(label)}, uploading" style="display: flex; flex-direction: row; align-items: flex-start; gap: 10px; padding: 9px 0; {bt}">'
            f'<span style="width: 16px; padding-top: 1px; flex-shrink: 0">{ic("upload", 16, INK2)}</span>{info}'
            f'<span style="align-self: center; font-family: {MONO}; font-weight: 700; font-size: 14px; font-variant-numeric: tabular-nums; color: {INK2}">{pct}%</span></div>')


def film_plate(opp="D. Okafor"):
    """Owner comment on P-TKS-07 (Dec 2): "I like the larger upload component", drawn in the Round 3b default: both
    athletes film, so three angles are expected. The shipped Film status plate, verdict variant
    (components/video-status/film-status-plate.tsx, film-status-header.tsx, film-row-info.tsx; jits-n2im.25):
    title FILM (PLATE_TITLE.verdict), tag UPLOADING in the progress tone (ink-2, never amber, red or green), the line
    PHASE_COPY.collectingManyLine(3) and, with the fusion gate live (multi_angle_highlights_enabled, on in prod since
    Oct 14), collectingManyHelper; without it collectingOneHelper. Rows in the shipped order (lib/video/film-status.ts
    buildRows): your angle first with the keep-open helper (localRow, upload-copy.ts keepOpenCopy(false)), the
    opponent's angle, then the timekeeper's angle with the TIMEKEEPER chip."""
    head = row(mono("FILM", 10, INK, 700, 2.52, True, "flex: 1") + chip("UPLOADING", INK2, HLS), 10)
    lines = (f'<div style="display: flex; flex-direction: column; gap: 3px">{body("Film is coming in from 3 phones.", 15, INK, 500)}'
             f'{body("Your highlight uses every angle that arrives.", 13, INK2)}</div>')
    rows_ = (film_row("Your angle", 42, helper=KEEP_OPEN, first=True)
             + film_row(opp + APOS + "s angle", 57)
             + film_row("J. Cruz" + APOS + "s angle", 64, "TIMEKEEPER"))
    return (f'<section aria-label="Film" style="flex-shrink: 0; box-sizing: border-box; padding: 12px 14px 0; display: flex; flex-direction: column; gap: 6px; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px">'
            f'{head}{lines}<div style="display: flex; flex-direction: column">{rows_}</div></section>')


def verdict(kicker, head, how, me, rating, dispute_full=False, opp="D. Okafor"):
    """Order (owner, Dec 2): verdict, VS, rating, the Film status plate, then low on the screen the quiet dispute line,
    then Back to Arena, the one red primary."""
    return screen(f'<div style="display: flex; flex-direction: column; gap: 6px">{mono(kicker, 10, INK2, 500, 2.0, True, "white-space: normal")}'
                  f'<span style="font-family: {BEBAS}; font-size: 72px; line-height: 66px; color: {INK}">{head}</span>'
                  f'{body(how, 16, INK2)}</div>'
                  + fight_chip(True, me=me, sub="none") + rating + film_plate(opp)
                  + spacer() + counts_line(dispute_full) + btn("Back to Arena", "primary", 56),10)


@board("P-TKS-07-Result.dc.html", "Proposed (Nov 30, round 2 Dec 1): Result, Record names the outcome, time up preselects Draw, winner and loser verdicts, timekeeper done and edit")
def tks07():
    f1 = record_form("B", "Record D. Okafor win by Guillotine Choke", finish="Guillotine Choke")
    f2 = record_form("D", "Record draw", "TIME UP · NO SUBMISSION", "06:00", draw=True)
    items = ""
    for sec, names in CATALOGUE:
        items += f'<div style="padding: 12px 0 4px">{mono(sec, 10, INK3, 700, 2.52)}</div>'
        for n in names:
            items += (f'<button type="button" style="margin: 0; width: 100%; min-height: 44px; box-sizing: border-box; padding: 0 4px; display: flex; flex-direction: row; align-items: center; border: none; '
                      f'border-bottom: 1px solid {HLF}; background: transparent; cursor: pointer; text-align: left">{body(n, 15, INK)}</button>')
    search = (f'<div role="search" style="height: 44px; flex-shrink: 0; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 8px; background: {VOID}; border: 1px solid {INK2}; border-radius: 3px">'
              f'{ic("search", 16, INK3)}<span style="font-family: {INTER}; font-size: 14px; color: {INK3}">Search all finishes</span></div>')
    f3 = (under(f1)
          + f'<div role="dialog" aria-modal="true" aria-label="Other finish" style="position: absolute; left: 0; right: 0; bottom: 0; top: 60px; box-sizing: border-box; padding: 10px 16px 0; background: {PLATE}; border: 1px solid {HLS}; border-bottom: 0; border-radius: 8px 8px 0 0; display: flex; flex-direction: column; gap: 12px; overflow: hidden">'
          f'<div aria-hidden="true" style="align-self: center; width: 36px; height: 4px; border-radius: 2px; background: {INK3}"></div>'
          f'{row(heading("Other finish", 18, INK, False, 0, "flex: 1", "h2") + text_btn("Cancel", INK2), 8)}{search}'
          f'<div data-scroll="finishes" style="flex: 1; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column">{items}</div></div>')
    win = verdict("RESULT RECORDED BY J. CRUZ", "YOU WON", "by Rear Naked Choke · 04:12", "A", rating_card(1512, 1526, "+14"))
    loss = verdict("RESULT RECORDED BY J. CRUZ", "YOU LOST", "by Rear Naked Choke · 04:12", "B", rating_card(1490, 1478, "-12", False), True, "M. Reyes")
    defended = verdict("CHALLENGED BY M. REYES · DEFENDED", "YOU WON", "by Armbar · 03:05", "B", rating_card(1490, 1505, "+15"), opp="M. Reyes")
    keep = (f'<div role="progressbar" aria-valuenow="64" style="flex-shrink: 0; box-sizing: border-box; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px">'
            f'{row(ic("upload", 16, INK) + mono("KEEP ELO RATED OPEN · 64%", 13, INK, 700, 1.4, True, "flex: 1"), 8)}'
            f'<div style="height: 4px; background: {HLS}"><div style="height: 4px; width: 64%; background: {INK}"></div></div>'
            f'{body("Your film is the one that settles disputes. We" + APOS + "ll let you know when it" + APOS + "s up.", 13, INK2)}</div>')
    edit_row = (f'<div style="flex-shrink: 0; display: flex; flex-direction: row; align-items: center; gap: 10px; padding: 2px 0">'
                f'{body("You can fix it until 7:42 PM.", 13, INK2, extra="flex: 1")}{btn("Edit result", "secondary", 44)}</div>')
    done_head = (f'<div style="display: flex; flex-direction: column; gap: 10px">{mono("M. Reyes vs D. Okafor", 10, INK2, 500, 2.52)}'
                 f'{heading("Result recorded. Thanks for timing!", 26, INK, False, 0.2, tag="h1")}</div>')
    done = screen(done_head + result_plate() + edit_row + spacer() + keep + btn("Done", "secondary", 56), 16)
    warn = under(done) + sheet(heading("Your film is still uploading", 20, INK, False, 0, tag="h2")
                               + f'<p style="margin: 0">{body("It keeps going after Done while ELO RATED is open. Locking your phone or switching apps pauses it until you come back.", 14, INK2)}</p>'
                               + btn("Go to Home", "primary", 56) + text_btn("Stay here", INK2), "Your film is still uploading")
    # 7b · round 4 (owner A5): after the timekeeper's upload completes, a Go live step and the Timed N matches count
    up_plate = (f'<div role="status" style="flex-shrink: 0; box-sizing: border-box; padding: 14px; display: flex; flex-direction: column; gap: 8px; background: {PLATE}; border: 1px solid {HLS}; border-radius: 4px">'
                f'{row(ic("check", 16, INK) + mono("YOUR FILM IS UP", 13, INK, 700, 1.4, True, "flex: 1"), 8)}'
                f'{body("It settles disputes and goes into the highlights.", 13, INK2)}</div>')
    timed = (f'<div style="flex-shrink: 0; display: flex; flex-direction: row; align-items: baseline; justify-content: space-between; padding: 12px 0; border-top: 1px solid {HLF}; border-bottom: 1px solid {HLF}">'
             f'{mono("TIMED", 10, INK3, 500, 2.52)}<span style="font-family: {MONO}; font-weight: 700; font-size: 22px; font-variant-numeric: tabular-nums; color: {INK}">5 MATCHES</span></div>')
    golive = (f'<div style="display: flex; justify-content: center">{body("Up for a match yourself?", 13, INK2)}</div>')
    done_up = screen(done_head + result_plate() + edit_row + timed + spacer() + up_plate + golive + btn("Go live", "secondary", 48) + btn("Done", "primary", 56), 14)
    bg = (f'<div style="flex-shrink: 0; box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px">'
          f'{upload_line(64)}{body("Upload continues in the background. We" + APOS + "ll let you know when it" + APOS + "s up.", 13, INK2)}</div>')
    done_bg = screen(done_head + result_plate() + edit_row + spacer() + bg + btn("Done", "primary", 56), 16)
    edit = under(done) + sheet(heading("Edit result", 20, INK, False, 0, tag="h2")
                               + f'<p style="margin: 0">{body("Fix the result. M. Reyes and D. Okafor are told.", 14, INK2)}</p>'
                               + winner_segments("A")
                               + mono("EDITS CLOSE 7:42 PM · 30 MIN FROM YOUR FIRST RECORD", 10, INK3, 500, 1.2, True, "white-space: normal")
                               + btn("Save changes", "primary", 56) + text_btn("Cancel", INK2), "Edit result", top=300)
    TF = chip("AFTER A TESTFLIGHT BUILD", AMBER, AMBER_RULE)
    frames = [
        dict(step="07 · 1", who=TKW, chips=[NEW], title="Record button names the outcome",
             inner=f1,
             notes=["M-9: the button names the outcome, so a mis-tapped winner tile is caught on the button itself, at no extra tap. Round 4 (C6): drawn at its longest common case (an alternate result for this sample, so the longest label is on the board), RECORD D. OKAFOR WIN BY GUILLOTINE CHOKE, which wraps to two centred lines (the button grows from 56 px) and never truncates the finish. RNC stays the one abbreviation (RECORD M. REYES WIN BY RNC).",
                    "Round 4 (C7): unselected name tiles read SELECT IF WON (TAP IF WON read as tapped out, in jiu-jitsu).",
                    "Winner tiles, the 8 most common finishes and Other finish, the finish time prefilled from the clock. The kicker drops They confirm it next (D-8)."],
             copy="NEW Record {name} win by {finish}, Record D. Okafor win by Guillotine Choke, Record draw, WHO WON?, WINNER, SELECT IF WON, NO WINNER, Other finish, You're recording for M. Reyes and D. Okafor.; shipped ENDED AT {mm:ss}, Record result, HOW DID IT END?, FINISH TIME, FROM MATCH CLOCK"),
        dict(step="07 · 2", who=TKW, chips=[NEW], title="Time up: Draw preselected",
             inner=f2,
             notes=["REVIEW-3 #13: after the TIME moment the form opens with Draw selected, the length at 06:00 and the kicker TIME UP · NO SUBMISSION. One tap records it.",
                    "Round 4 (C5): shipped results are only a submission or a draw (result-step-fields.tsx:21-26), so a points lead cannot be recorded as a win. The old line Tap a name instead if someone won invited a made-up finish. The line now says a win needs a submission: select a name only if someone tapped at the buzzer, which brings the finishes back (select, not tap: tap means a submission in jiu-jitsu). Draw stays preselected."],
             copy="BRIEF TIME UP · NO SUBMISSION; NEW Record draw, FULL TIME, Time ran out with no submission, so it's a draw. A win needs a submission: select a name only if someone tapped at the buzzer.; shipped MATCH LENGTH (TK-R7)"),
        dict(step="07 · 3", who=TKW, chips=[SAME], title="Other finish: the full searchable list",
             inner=f3,
             notes=["One sheet, one scroll: search on top, the full catalogue (23 rows) grouped by kind. The list runs past the bottom of the phone on purpose: it is the sheet's scroll area (overflow-y auto), so the clip reported by the verifier for this frame is intentional."],
             copy="NEW Other finish, Search all finishes, CHOKES, JOINT LOCKS, LEG LOCKS, OTHER; shipped Cancel; catalogue display names"),
        dict(step="07 · 4", who=f"ATHLETE ({A['short']}, WINNER)", chips=[NEW, owner("D-8")], title="Winner: rating kept, one quiet dispute line",
             inner=win,
             notes=["D-8: no confirm tap. The rating card stays (A25, PM9). Back to Arena is the one primary. Owner (Dec 2, \"Move this lower and make it less bold\"): the dispute line moved to the bottom, just above Back to Arena, and got quieter: COUNTS NOW · OPEN TO DISPUTE UNTIL 7:12 PM TOMORROW in INK3 at normal weight (round 4: the server's dispute window is 24 h from the record; 7:42 PM was the timekeeper's 30 min edit window), with Dispute result as a plain underlined INK2 text link (44 px hit area) under it.",
                    "REVIEW-3 #3: the odometer and the ratingGain haptic play on the athlete's FIRST VIEW of the recorded result (persisted per match), not only within 5 min of recording, so a winner who opens it an hour later still gets the payoff. Never a haptic on a loss.",
                    "Owner (Dec 2, \"I like the larger upload component\"): the thin upload line is replaced by the shipped Film status plate, verdict variant (components/video-status/film-status-plate.tsx, jits-n2im.25), which the shipped verdict already renders, drawn in the Round 3b default where both athletes film: FILM with the UPLOADING tag in the neutral progress tone; Film is coming in from 3 phones. (collectingManyLine); the helper Your highlight uses every angle that arrives. shows with the fusion gate live (multi_angle_highlights_enabled, on in prod since Oct 14), otherwise Your highlight starts as soon as it's in. Rows in the shipped order (lib/video/film-status.ts buildRows): YOUR ANGLE first with Keep ELO RATED open until your film uploads. (upload-copy.ts keepOpenCopy, no binary has background upload yet), the opponent's angle, then J. CRUZ'S ANGLE with the TIMEKEEPER chip.", "Filming turned off (not drawn): the plate lists only the angles that are coming, so the YOUR ANGLE row and its keep-open line go away; with only J. Cruz filming it reads Your film is on its way. and Your highlight starts as soon as it's in."],
             copy="BRIEF COUNTS NOW · OPEN TO DISPUTE UNTIL 7:12 PM TOMORROW; shipped FILM, UPLOADING, Film is coming in from 3 phones., Your highlight uses every angle that arrives., YOUR ANGLE, Keep ELO RATED open until your film uploads., D. OKAFOR'S ANGLE, J. CRUZ'S ANGLE, TIMEKEEPER, {n}%; shipped RESULT RECORDED BY J. CRUZ (TK-R5), YOU WON, by {finish} · {mm:ss}, RATING, {before} → {after}, ▲ +{delta}"),
        dict(step="07 · 5", who=f"ATHLETE ({B['short']}, LOSER)", chips=[NEW, owner("D-8")], title="Loser: a quiet dispute link at the bottom",
             inner=loss,
             notes=["Owner (Dec 2, \"Move this lower and make it less bold\"; replaces M-9's full-width secondary under the result): Dispute result is a plain underlined INK2 text link at normal weight with a 44 px hit area, at the bottom of the screen just above Back to Arena, with the counts line and one INK3 sentence above it. No button look, no plate. The Film status plate sits above, as on the winner (frame 4), with M. REYES'S ANGLE as the opponent row. Back to Arena stays the one red primary. Disputing stays one tap.",
                    "The rating card shows the loss delta in the negative token (text, never a fill). No haptic. A draw reads DRAW in the attention token with the same layout.",
                    "Owner A1 (Dec 2): no tap marks on the loser's card, on a submission loss too. This CHANGES shipped behaviour: rating-moment.tsx:156 draws them for submissionWin || submissionLoss and DESIGN.md:695 says the loser sees them filled, still and silent; both change. The winner keeps them and the triple haptic (frames 4 and 6)."],
             copy="BRIEF Dispute result, COUNTS NOW · OPEN TO DISPUTE UNTIL 7:12 PM TOMORROW; NEW Wrong result? Dispute it and an admin reviews the film. Nothing else to do if it's right.; shipped YOU LOST, ▼ {delta}"),
        dict(step="07 · 6", who=f"ATHLETE ({B['short']}, CHALLENGED, WON)", chips=[NEW], title="Challenged and won: DEFENDED",
             inner=defended,
             notes=["Alternate result for the same match: D. Okafor (the challenged athlete) wins. REVIEW-3 #15 kicker CHALLENGED BY M. REYES · DEFENDED replaces RESULT RECORDED BY J. CRUZ for a challenged winner; the rest is the winner verdict."],
             copy="BRIEF CHALLENGED BY M. REYES · DEFENDED"),
        dict(step="07 · 7", who=TKW, chips=[NEW], title="Timekeeper done: KEEP ELO RATED OPEN (today's binary)",
             inner=done,
             notes=["M-10: background upload is not in any installed binary, so this is the default. The plate KEEP ELO RATED OPEN · 64% leads; Done is a secondary and warns before leaving (frame 8). There is no red primary on this screen: nothing should be tapped.",
                    "Thanks first (REVIEW-3 #15 Moment: the heading rises in once on record). Edit result stays for 30 min from the first record (A24, D-10). We'll let you know when it's up: a push when the film is in (push is live on prod)."],
             copy="BRIEF KEEP ELO RATED OPEN · {pct}%, Result recorded. Thanks for timing!, We'll let you know when it's up.; NEW Your film is the one that settles disputes.; shipped M. Reyes vs D. Okafor (TK-H2), Edit result, Done, You can fix it until {time}."),
        dict(step="07 · 8", who=TKW, chips=[NEW, chip("ROUND 4 · C8", INK, HLS)], title="Done mid-upload names the real risk",
             inner=warn,
             notes=["Round 4 (C8): Done never stopped the upload: the upload manager runs app-wide (video-upload-manager.ts) and keeps the screen awake while it runs. The real risk is iOS pausing it when the app goes to the background, so the sheet says that: Locking your phone or switching apps pauses it until you come back. Go to Home is the primary; Stay here is quiet text. The plate keeps the shipped Keep ELO RATED open until your film uploads. line, and the shipped background notice still fires on lock.",
                    "At 100% Done leaves straight away (and frame 8b replaces the plate)."],
             copy="NEW Your film is still uploading, It keeps going after Done while ELO RATED is open. Locking your phone or switching apps pauses it until you come back., Go to Home, Stay here; shipped Keep ELO RATED open until your film uploads. (upload-copy.ts)"),
        dict(step="07 · 8b", who=TKW + ", NOT LIVE GOING IN", chips=[NEW, owner("A5, DEC 2")], title="Film up: Go live, Timed 5 matches",
             inner=done_up,
             notes=["Owner A5 (Dec 2): the timekeeper's evening should end on a next step, not a chore. When his upload completes the plate reads YOUR FILM IS UP and the screen offers Go live as a secondary (the shipped Arena live toggle, the same location rules) above Done, which stays the one red primary (review round 4 #1: finishing is the expected action; Go live is the invitation). TIMED 5 MATCHES counts the matches he has timed; the same Timed N matches stat shows on his own Profile only (never to other people) and is hidden at 0 (BUILD-PLAN Revision 6).",
                    "Rule (review R1): Go live shows only if he was not live in the Arena when he entered the match (drawn); live going in, it is hidden and Done stands alone. Edit result stays until 7:42 PM (D-10)."],
             copy="NEW YOUR FILM IS UP, It settles disputes and goes into the highlights., TIMED, 5 MATCHES, Up for a match yourself?, Go live (secondary); shipped Done (primary), Edit result",
             ),
        dict(step="07 · 9", who=TKW, chips=[NEW, TF], title="Variant after a TestFlight build: upload in the background",
             inner=done_bg,
             notes=["Only after a native build that adds background transfer (NATIVE in the build notes; no OTA can carry it). Then Done becomes the primary and is safe at any time, and the push says when the film is up."],
             copy="BRIEF Upload continues in the background, Done; NEW We'll let you know when it's up."),
        dict(step="07 · 10", who=TKW, chips=[NEW, owner("D-10")], title="Edit result: both athletes are told",
             inner=edit,
             notes=["Tier 3 #22: TK-ED2 becomes Fix the result. M. Reyes and D. Okafor are told. TK-ED6 (Both athletes confirmed) is dropped: there is no confirm tap any more.",
                    "D-10: the timekeeper's 30-min edit window is anchored to the FIRST record and never restarts; only the athletes' dispute window restarts after an edit."],
             copy="BRIEF Fix the result. M. Reyes and D. Okafor are told.; NEW EDITS CLOSE 7:42 PM · 30 MIN FROM YOUR FIRST RECORD; shipped Edit result (TK-ED1), Save changes (TK-ED3)"),
    ]
    return row_board(PAGE_TAG, KICK + " · Round 2 M-9, M-10, D-8, D-10, REVIEW-3 #3, #13, #15", "Result: a self-checking record, honest verdicts, an honest done screen",
                     "The Record button names the outcome, time up preselects Draw, the winner keeps the rating payoff on first view, every athlete verdict has a quiet Dispute result link at the bottom, and the timekeeper is asked to keep the app open until the film is in.",
                     frames)


# ================================================================ P-TKS-08
def lock_screen(title, text, sub="now"):
    card = (f'<div style="box-sizing: border-box; padding: 12px 14px; background: {PLATE}; border: 1px solid {HLS}; border-radius: 8px; display: flex; flex-direction: row; gap: 12px; align-items: flex-start">'
            f'<span aria-hidden="true" style="width: 36px; height: 36px; flex-shrink: 0; border-radius: 8px; background: {VOID}; border: 1px solid {HLS}; display: flex; align-items: center; justify-content: center; font-family: {BEBAS}; font-size: 16px; color: {INK}">ER</span>'
            f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px">{row(mono("ELO RATED", 10, INK2, 700, 1.68, True, "flex: 1") + mono(sub, 10, INK3, 500, 0.4, False), 6)}'
            f'{heading(title, 15, INK, False, 0)}{body(text, 14, INK2)}</div></div>')
    return (f'<div style="position: absolute; inset: 0; background: {PANEL}; box-sizing: border-box; padding: 110px 12px 40px; display: flex; flex-direction: column; gap: 10px">'
            f'<div style="display: flex; flex-direction: column; align-items: center; gap: 2px; padding-bottom: 40px">{mono("Monday, December 1", 12, INK2, 500, 0.4, False)}'
            f'<span style="font-family: {DM}; font-weight: 700; font-size: 76px; line-height: 80px; color: {INK}">7:31</span></div>{card}</div>')


def reel_stage(name="M. REYES", result="WON BY RNC", endcard=False):
    """The reel itself (burned in by the server, spec 020): name and result on the frame, or the 4 s endcard."""
    if endcard:
        inner = (f'<div style="display: flex; flex-direction: column; align-items: center; gap: 14px">'
                 f'<span style="font-family: {BEBAS}; font-size: 56px; line-height: 52px; letter-spacing: 2px; color: {INK}">ELO RATED</span>'
                 f'{mono("@elorated", 13, INK, 700, 1.4, False)}'
                 f'<div style="width: 40px; height: 1px; background: {HLS}"></div>'
                 f'{mono("Filmed by @jcruz", 13, INK2, 500, 0.6, False)}</div>')
        bg = VOID
    else:
        # burned into the video by the render worker (spec 020: name, result on the frame, centred watermark); not viewer UI
        inner = (f'<div aria-hidden="true" style="position: absolute; left: 0; right: 0; top: 470px; display: flex; flex-direction: column; align-items: center; gap: 2px; opacity: 0.8">'
                 f'<span style="font-family: {BEBAS}; font-size: 34px; line-height: 34px; letter-spacing: 1px; color: {INK}">{name}</span>{mono(result, 11, INK, 700, 1.68)}</div>'
                 f'<div aria-hidden="true" style="position: absolute; left: 0; right: 0; top: 380px; display: flex; justify-content: center; opacity: 0.35">'
                 f'<span style="font-family: {BEBAS}; font-size: 26px; letter-spacing: 3px; color: {INK}">ELO RATED</span></div>'
                 f'{mono("Reel video", 10, "rgba(232,237,242,0.35)", 500, 2)}')
        bg = BRIGHT
    return f'<div style="position: absolute; inset: 0; background: {bg}; display: flex; align-items: center; justify-content: center">{inner}</div>'


def viewer_chrome(share_bar=True, handle=None, rail=("save", "improve"), private=False, owner_reel=True):
    close = (f'<button type="button" aria-label="Close" style="margin: 0; position: absolute; left: 16px; top: 50px; width: 44px; height: 44px; border: none; border-radius: 4px; background: {OM_SCRIM}; display: flex; align-items: center; justify-content: center; cursor: pointer">{ic("x", 22, INK)}</button>'
             f'<button type="button" aria-label="Mute" style="margin: 0; position: absolute; right: 16px; top: 50px; width: 44px; height: 44px; border: none; border-radius: 4px; background: {OM_SCRIM}; display: flex; align-items: center; justify-content: center; cursor: pointer">{ic("volume", 20, INK)}</button>')
    icons = {"save": ("download", "Save"), "improve": ("sliders", "Improve"), "report": ("flag", "Report"), "share": ("send", "Share")}
    rl = ""
    for r in rail:
        icn, lab = icons[r]
        rl += (f'<div style="width: 64px; display: flex; flex-direction: column; align-items: center; gap: 4px">'
               f'<button type="button" aria-label="{lab}" style="margin: 0; width: 44px; height: 44px; border: none; border-radius: 3px; background: {RED if r == "share" else OM_SCRIM}; display: flex; align-items: center; justify-content: center; cursor: pointer">{ic(icn, 20, VOID if r == "share" else INK)}</button>'
               f'{mono(lab, 10, INK, 700, 0.8, False)}</div>')
    bottom_pad = 120 if share_bar else 44
    rail_html = f'<div style="position: absolute; right: 6px; bottom: {bottom_pad + 10}px; display: flex; flex-direction: column; gap: 18px">{rl}</div>'
    tag = (f'<span style="align-self: flex-start; padding: 3px 7px; border-radius: 2px; background: {OM_BADGE}">{mono("NOT IN FEEDS", 10, INK, 700, 1.68)}</span>') if private else ""
    hd = body(handle, 13, INK, 500) if handle else ""
    meta = (f'<div style="position: absolute; left: 16px; bottom: {bottom_pad + 10}px; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; background: {OM_SCRIM}; border-radius: 4px">'
            f'{tag}{mono("DEC 01 · 0:28", 11, OM_TEXT2, 500, 1.4)}{hd}</div>')
    bar = ""
    if share_bar:
        bar = (f'<div style="position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; padding: 12px 16px 40px; background: {OM_SLAB}">'
               f'{btn("Share to Instagram", "primary", 56, icon="send", extra="width: 100%")}</div>')
    return close + rail_html + meta + bar


@board("P-TKS-08-Reel-Share.dc.html", "Proposed (Nov 30, round 2 Dec 1): Reel arrival and Instagram share, timekeeper credit and first look (winner reels only)")
def tks08():
    p1 = lock_screen("Your reel is ready", f"Your win over {B_SHORT} is ready. Watch it.")
    p2 = reel_stage() + viewer_chrome(True, None)
    handle_sheet = sheet(heading("Add your Instagram to your reels", 20, INK, False, 0, tag="h2")
                         + f'<p style="margin: 0">{body("We show it under your reels and put it in your caption. Asked once; change it in Profile.", 14, INK2)}</p>'
                         + (f'<label style="display: flex; flex-direction: column; gap: 8px">{mono("YOUR INSTAGRAM", 10, INK3, 500, 2.52)}'
                            f'<input type="text" value="@mreyes.bjj" aria-label="Your Instagram handle" style="height: 52px; box-sizing: border-box; padding: 0 12px; margin: 0; font-family: {INTER}; font-size: 16px; color: {INK}; background: {VOID}; border: 1px solid {INK2}; border-radius: 3px; outline: none"></label>')
                         + btn("Save and share", "primary", 56) + btn("Share without it", "secondary", 48), "Add your Instagram")
    p3 = under(reel_stage() + viewer_chrome(False, None)) + handle_sheet
    caption = ("Took the win against D. Okafor.\nNow 1526 ELO (+14).\nTracked on ELO RATED.\nFilmed by @jcruz\n#bjj #jiujitsu #brazilianjiujitsu #elorated")
    cap_html = "<br>".join(q(l) for l in caption.split("\n"))
    share_sheet = sheet(heading("Share your highlight", 20, INK, False, 0, tag="h2")
                        + f'<div style="display: flex; flex-direction: column; gap: 8px">{mono("SUGGESTED CAPTION", 10, INK3, 500, 2.52)}'
                          f'<div style="box-sizing: border-box; padding: 12px; background: {VOID}; border: 1px solid {HL}; border-radius: 3px"><span style="font-family: {INTER}; font-size: 14px; line-height: 20px; color: {INK}">{cap_html}</span></div></div>'
                        + btn("Copy caption", "secondary", 44)
                        + f'<p style="margin: 0">{body("Instagram opens with your reel ready to post. If iOS asks, tap Allow Paste.", 13, INK2)}</p>'
                        + btn("Open Instagram", "primary", 56), "Share your highlight", top=170)
    p4 = under(reel_stage() + viewer_chrome(False, "@mreyes.bjj")) + share_sheet
    p5 = reel_stage(endcard=True) + viewer_chrome(True, "@mreyes.bjj")
    p6 = lock_screen("Your film is up", f"Your film of {A['short']}{APOS}s win is up.")
    p7 = reel_stage("D. OKAFOR", "MATCH VS M. REYES") + viewer_chrome(False, None, ("share", "save", "improve"), private=True)
    tog = (f'<span aria-hidden="true" style="width: 46px; height: 28px; flex-shrink: 0; box-sizing: border-box; border-radius: 14px; background: {BRIGHT}; border: 1px solid {HLS}; position: relative">'
           f'<span style="position: absolute; right: 3px; top: 3px; width: 20px; height: 20px; border-radius: 10px; background: {INK}"></span></span>')
    setting = screen(topbar("SETTINGS", False)
                     + f'<div style="display: flex; flex-direction: column; gap: 4px">{mono("TIMEKEEPING", 10, INK3, 700, 2.52)}</div>'
                     + (f'<div role="switch" aria-checked="true" style="min-height: 64px; box-sizing: border-box; padding: 10px 0; display: flex; flex-direction: row; align-items: center; gap: 12px; border-bottom: 1px solid {HLF}">'
                        f'<div style="flex: 1; display: flex; flex-direction: column; gap: 4px">{body("Credit me on reels I film", 15, INK, 500)}{body("Filmed by @jcruz on the reel" + APOS + "s last frame and in the athletes" + APOS + " caption.", 13, INK3)}</div>{tog}</div>')
                     + (f'<div role="switch" aria-checked="true" style="min-height: 64px; box-sizing: border-box; padding: 10px 0; display: flex; flex-direction: row; align-items: center; gap: 12px; border-bottom: 1px solid {HLF}">'
                        f'<div style="flex: 1; display: flex; flex-direction: column; gap: 4px">{body("First look at winners" + APOS + " reels", 15, INK, 500)}{body("A push when a reel from a match you timed is up.", 13, INK3)}</div>{tog}</div>'), 14)
    frames = [
        dict(step="08 · 1", who=f"ATHLETE ({A['short']}, WINNER)", chips=[NEW], title="Push: your win is ready",
             inner=p1,
             notes=["REVIEW-3 #8: one push when the winner's reel is rendered (push is live on prod). Tapping it opens the full-screen viewer on this reel (frame 2), not the match page.",
                    "Only the winner gets a share-ready push; a loser or draw reel stays private and is never pushed for sharing (Oct 23 rule)."],
             copy="BRIEF Your win over D. Okafor is ready. Watch it.; NEW Your reel is ready"),
        dict(step="08 · 2", who=f"ATHLETE ({A['short']}, WINNER)", chips=[NEW], title="The viewer opens with SHARE TO INSTAGRAM",
             inner=p2,
             notes=["The shipped full-screen viewer, portrait (A21): Close and mute on top, the rail on the right, the mono date line bottom left. Arriving from the push, the rail's red Share moves into a full-width SHARE TO INSTAGRAM bar under the thumb (the one primary); Save and Improve stay on the rail. Later views use the shipped rail.",
                    "M. REYES / WON BY RNC and the faint centred ELO RATED are burned into the reel by the render worker (spec 020), drawn inside the video stand-in; the viewer itself adds no title (viewer-meta.tsx).",
                    "Moment (Motion Rule): reelRevealed, the shipped success haptic, fires once when the reel first plays from this push, with the poster fading into the first frame over 240 ms; no fade under Reduce Motion, the haptic still fires. Needs a Motion registry line for this trigger. Never for a loss."],
             copy="BRIEF SHARE TO INSTAGRAM; shipped Share to Instagram (SHARE_COPY.shareToInstagram), Save, Improve, Close, Mute, {MON DD} · {m:ss}"),
        dict(step="08 · 3", who=f"ATHLETE ({A['short']}, WINNER)", chips=[NEW], title="One time: add your Instagram",
             inner=p3,
             notes=["Only when the athlete has no Instagram handle yet, on their first share; never again once answered either way. Save and share stores the handle (shown under the date line, shipped) and continues to the share sheet. Share without it skips straight there."],
             copy="NEW Add your Instagram to your reels (round 4, C7: replaces so @elorated tags you, a tag nothing sends until content programs ship, BUILD-PLAN question 11), We show it under your reels and put it in your caption. Asked once; change it in Profile., YOUR INSTAGRAM, Save and share, Share without it"),
        dict(step="08 · 4", who=f"ATHLETE ({A['short']}, WINNER)", chips=[NEW, owner("D-14")], title="Share sheet: the caption credits the timekeeper",
             inner=p4,
             notes=["The shipped pre-share sheet and caption (buildHighlightCaption), plus one new line: Filmed by @jcruz, before the hashtags. Left out when J. Cruz has no handle or opted out (frame 8).",
                    "Open Instagram is the one primary; Copy caption is secondary. iOS Reels path as shipped."],
             copy="BRIEF Filmed by @jcruz; shipped Share your highlight, SUGGESTED CAPTION, Copy caption, Instagram opens with your reel ready to post. If iOS asks, tap Allow Paste., Open Instagram, Took the win against {opp}., Now {elo} ELO ({delta})., Tracked on ELO RATED."),
        dict(step="08 · 5", who=f"ATHLETE ({A['short']}, WINNER)", chips=[NEW, owner("D-14")], title="Endcard: Filmed by @jcruz",
             inner=p5,
             notes=["The reel's 4 s endcard (server render, spec 020) gains one quiet line under @elorated: Filmed by @jcruz. Burned in by the render worker (BACKEND), so it also travels with saved and shared copies. Omitted when the timekeeper opted out or has no handle."],
             copy="BRIEF Filmed by @jcruz; shipped ELO RATED, @elorated (endcard)"),
        dict(step="08 · 6", who=TKW, chips=[NEW, owner("D-14")], title="Timekeeper first look: winner reels only",
             inner=p6,
             notes=["D-14: J. Cruz gets one push when a winner's reel from a match they timed is up. It opens the same viewer as a non-owner (no Share, no Save; Report only, shipped). No push for loser or draw reels: those are private to their athlete."],
             copy="BRIEF Your film of M. Reyes's win is up.; NEW Your film is up"),
        dict(step="08 · 7", who=f"ATHLETE ({B['short']}, LOSER)", chips=[chip("ROUND 4 · C9", INK, HLS)], title="Loser and draw reels: out of feeds, still yours to share",
             inner=p7,
             notes=["Round 4 (C9): the Oct 23 rule keeps loser and draw reels out of other people's feeds, except the loser's own; it never took away the loser's own Share and Save, and BUILD-PLAN question 3 defaults to losers keeping today's sharing. So D. Okafor's own viewer keeps the shipped rail: Share (the rail's one red), Save and Improve. The NOT IN FEEDS tag says what private means here.",
                    "Still true: no share bar on arrival, no push to share, no first look for the timekeeper. Found from the Film tab, as shipped. The name and line on the frame are burned into the reel (spec 020), not viewer UI."],
             copy="NEW NOT IN FEEDS; shipped Share, Save, Improve"),
        dict(step="08 · 8", who=TKW, chips=[NEW, owner("D-14")], title="Timekeeper settings: credit opt-out",
             inner=setting,
             notes=["D-14: the credit is on by default and the timekeeper can turn it off. Off removes Filmed by @jcruz from future endcards and captions (already rendered reels keep it). The first-look push has its own switch. Neutral switches (switchColors), never red or green."],
             copy="NEW TIMEKEEPING, Credit me on reels I film, Filmed by @jcruz on the reel's last frame and in the athletes' caption., First look at winners' reels, A push when a reel from a match you timed is up.; shipped SETTINGS"),
    ]
    notes = [
        "OPEN OWNER QUESTION (house account): the house-account direction auto-posts winner reels to an ELO RATED Instagram account. If that post goes up before the athlete shares, the athlete's own post duplicates it, and if the athlete shares first the house post is the duplicate. Options: (a) the house post waits until the athlete shares or 24 h pass; (b) the house post tags the athlete and the timekeeper as collaborators and the athlete's SHARE TO INSTAGRAM becomes Accept collab; (c) independent posts. Not decided; not drawn.",
        "Winner reels only are public (Oct 23). Loser and draw reels stay out of other people's feeds, but their own athlete keeps Share and Save (round 4, C9): no share bar on arrival, no push, no timekeeper first look.",
        "BACKEND: the endcard credit line and the caption line, the timekeeper's credit and first-look settings, the reel-ready push for the winner and the first-look push for the timekeeper. MOBILE (OTA): the share bar on arrival, the one-time handle sheet, the settings rows.",
    ]
    return row_board(PAGE_TAG, KICK + " · Round 2 REVIEW-3 #8, #9, D-14", "Reel and share: the winner's payoff, the timekeeper's credit",
                     "The winner gets a push when the reel is ready, the viewer opens with Share to Instagram, and the caption and endcard credit the timekeeper. The timekeeper gets a first look at winner reels only; loser and draw reels stay private.",
                     frames, "Rules and open questions", notes)


# ================================================================ output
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


CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def _render(html, script, extra_args=()):
    s = html.replace('<script src="./support.js"></script>', "")
    s = s.replace("</body>", f'<script>window.addEventListener("load",()=>setTimeout(()=>{{{script}}},600))</script></body>')
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(s)
    out = subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--virtual-time-budget=8000", *extra_args, "file://" + f.name],
                         capture_output=True, text=True, timeout=180).stdout
    os.unlink(f.name)
    return out


def measure(html):
    s = re.sub(r'(<div style="width: \d+px; )height: \d+px;', r"\1height: auto;", html, count=1)
    out = _render(s, 'document.body.setAttribute("data-h",document.querySelector("x-dc > div").scrollHeight)', ["--dump-dom"])
    m = re.search(r'data-h="(\d+)"', out)
    return int(m.group(1)) if m else None


VERIFY_JS = r'''
const root=document.querySelector("x-dc > div");const r=root.getBoundingClientRect();
let small=[];document.querySelectorAll("x-dc *").forEach(e=>{if([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())){const fs=parseFloat(getComputedStyle(e).fontSize);if(fs<10)small.push(e.textContent.trim().slice(0,30)+"@"+fs)}});
let frames=[];document.querySelectorAll("[data-frame]").forEach((f,i)=>{let n=0;f.querySelectorAll("button,a").forEach(b=>{if(b.closest("[aria-hidden=true]"))return;const bg=getComputedStyle(b).backgroundColor;if(bg==="rgb(230, 57, 70)")n++});
 let over=0;const fr=f.getBoundingClientRect();f.querySelectorAll("*").forEach(c=>{const cr=c.getBoundingClientRect();if(cr.width&&(cr.right>fr.right+1||cr.left<fr.left-1))over++});frames.push(f.dataset.frame+":"+n+(over?" OVERFLOW"+over:""))});
document.body.setAttribute("data-v",JSON.stringify({w:Math.round(r.width),h:Math.round(r.height),sh:root.scrollHeight,small,frames}));
'''


def verify(html):
    out = _render(html, VERIFY_JS, ["--dump-dom"])
    m = re.search(r"data-v=\"([^\"]+)\"", out)
    return json.loads(m.group(1).replace("&quot;", '"').replace("&amp;", "&")) if m else None


def shot(html, w, h, path):
    s = html.replace('<script src="./support.js"></script>', "")
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False) as f:
        f.write(s)
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--virtual-time-budget=8000", f"--window-size={w},{h}", f"--screenshot={path}", "file://" + f.name],
                   capture_output=True, text=True, timeout=180)
    os.unlink(f.name)


def main():
    do_measure, do_verify, do_shots = "--measure" in sys.argv, "--verify" in sys.argv, "--shots" in sys.argv
    bj = os.path.join(HERE, "boards_2.json")
    prev = {b["id"]: b["h"] for b in json.load(open(bj))} if os.path.exists(bj) else {}
    written = []
    for file, title, fn in BOARDS:
        bid = file.replace(".dc.html", "")
        w, inner = fn()
        h = prev.get(bid, 1600)
        if do_measure:
            mh = measure(page(title, w, h, inner))
            assert mh, f"measure failed for {file}"
            h = mh
        html = page(title, w, h, inner)
        assert not any(c in html for c in BANNED), f"dash in {file}"
        assert "!" not in re.sub(r"<!doctype html>|Thanks for timing!", "", html), f"exclamation in {file}"
        pv = re.search(r'"\$preview":\{"width":(\d+),"height":(\d+)\}', html)
        assert pv and (int(pv.group(1)), int(pv.group(2))) == (w, h), f"$preview mismatch in {file}"
        open(os.path.join(OUT, file), "w").write(html)
        written.append({"id": bid, "file": file, "title": title, "w": w, "h": h})
        if do_verify:
            v = verify(html)
            print(file, json.dumps(v))
        if do_shots:
            os.makedirs(SCRATCH, exist_ok=True)
            shot(html, w, h, os.path.join(SCRATCH, bid + ".png"))
    json.dump(written, open(bj, "w"), indent=2, ensure_ascii=False)
    print("\n".join(f'{b["file"]} {b["w"]}x{b["h"]}' for b in written))


if __name__ == "__main__":
    main()
