"""Designer 2: "Proposed (Nov 30 Timekeeper, simplified)", boards P-TKS-04 to P-TKS-07, for the canvas
"ELO RATED Native Screens" (page id `timekeeper-simplified`). Boards P-TKS-00 to P-TKS-03 come from gen_1.py.

Static markup only: this script writes .dc.html files; nothing in the boards is script-built.

Usage:
  python3 gen_2.py                 # writes project/P-TKS-04..07 and boards_2.json (heights from the last run)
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


def btn(label, kind="primary", h=56, disabled=False, icon=None, flex=False, extra=""):
    if kind == "primary":
        st, c = f"background: {RED}; color: {VOID}; border: none", VOID
    else:
        st, c = f"background: {PLATE}; color: {INK}; border: 1px solid {HLS}", INK
    op = "; opacity: 0.5" if disabled else ""
    fl = "flex: 1; min-width: 0; " if flex else ""
    dis = ' disabled aria-disabled="true"' if disabled else ""
    return (f'<button type="button"{dis} data-cta="{kind}" style="margin: 0; {fl}height: {h}px; box-sizing: border-box; padding: 0 14px; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; '
            f'border-radius: 3px; {st}; cursor: pointer; flex-shrink: 0{op}{"; " + extra if extra else ""}">{ic(icon, 16, c) if icon else ""}'
            f'<span style="font-family: {DM}; font-weight: 700; font-size: 14px; letter-spacing: 1.12px; text-transform: uppercase; color: {c}; white-space: nowrap">{q(label)}</span></button>')


def text_btn(label, color=NEG, center=True):
    """Destructive text action: the negative token as text, never a red fill (DESIGN.md)."""
    j = "center" if center else "flex-start"
    return (f'<button type="button" style="margin: 0; height: 44px; padding: 0 4px; border: none; background: transparent; cursor: pointer; display: flex; align-items: center; justify-content: {j}; '
            f'font-family: {DM}; font-weight: 700; font-size: 13px; letter-spacing: 1.12px; text-transform: uppercase; color: {color}">{q(label)}</button>')


def hold_line(t, color=INK2):
    return f'<div style="display: flex; justify-content: center">{mono(t, 10, color, 700, 2.0, True, "white-space: normal; text-align: center")}</div>'


def notice(inner_text, tone=AMBER, extra_html=""):
    """The shipped amber dashed Notice (alert) row."""
    return (f'<div role="alert" style="flex-shrink: 0; box-sizing: border-box; padding: 12px; display: flex; flex-direction: column; gap: 12px; border: 1px dashed {tone}; border-radius: 3px">'
            f'{row(dot(tone) + body(inner_text, 14, tone, 500, "flex: 1"), 8, "flex-start", extra="padding-top: 1px")}{extra_html}</div>')


def tile(init, size=40, fs=13):
    return (f'<div aria-hidden="true" style="width: {size}px; height: {size}px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; background: {BRIGHT}; '
            f'border: 1px solid {HLS}; border-radius: 2px; flex-shrink: 0; font-family: {DM}; font-weight: 700; font-size: {fs}px; letter-spacing: 1.12px; color: {INK}">{init}</div>')


def under(inner_screen, alpha=0.35):
    return (f'<div aria-hidden="true" style="position: absolute; inset: 0; opacity: {alpha}">{inner_screen}</div>'
            f'<div aria-hidden="true" style="position: absolute; inset: 0; background: rgba(0,0,0,0.55)"></div>')


def sheet(inner, label):
    """Bottom sheet: plate, hairline-strong edge, 8 px top corners (the max), grabber."""
    return (f'<div role="dialog" aria-modal="true" aria-label="{q(label)}" style="position: absolute; left: 0; right: 0; bottom: 0; box-sizing: border-box; padding: 10px 16px 40px; '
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


# ---- athlete face-off: mirrors gen_1.py's P-TKS-03 look (face(), face_plate(), opp_weight(), rec_row(), tk_row()) ----
def face_plate(me="A", my_ready=False, opp_ready=False):
    """Matchup plate: the shared VS fight card, you on the left with your own weight; no rating (A11)."""
    L, O = (A, B) if me == "A" else (B, A)
    mine = mono(f"{L['w']} LBS", 11, INK2, 500, 0, False)  # confirmed by the Ready at {w} lbs tap; the state line says READY
    st = lambda r: ready_line("READY" if r else "NOT READY", r)
    return vs_card({"name": L["short"], "init": L["init"], "sub": mine + st(my_ready)}, {"name": O["short"], "init": O["init"], "sub": mono("OPPONENT", 10, INK3, 500, 1.68) + st(opp_ready)}, "left", 84)


def flag_link():
    """W3: the optional flag, a small text link by the opponent's weight, never a full-width button (44 px tap height)."""
    return (f'<a href="#" aria-label="Question the opponent{APOS}s weight" style="min-height: 44px; display: inline-flex; align-items: center; color: {INK2}">'
            f'{body("Opponent" + APOS + "s weight looks off?", 12, INK2, 500, "text-decoration: underline; text-underline-offset: 3px")}</a>')


def opp_block(o, flag=True, extra=""):
    """The opponent's stated weight, information only (W2), with the optional flag link (W3) or a state tag."""
    bottom = (f'<div style="display: flex; justify-content: flex-end">{flag_link()}</div>' if flag
              else f'<div style="min-height: 44px; display: flex; align-items: center; justify-content: flex-end">{extra}</div>')
    return (f'<section aria-label="Opponent weight" style="display: flex; flex-direction: column; padding: 10px 12px 0; border: 1px solid {HL}; border-radius: 3px; flex-shrink: 0">'
            f'{row(mono("THEIR STATED WEIGHT", 10, INK3, 500, 1.68) + mono(o["short"] + " · " + o["w"] + " LBS", 12, INK, 700, 1.12), 8, "center", "space-between")}{bottom}</section>')


def rec_row():
    return (f'<a href="#" aria-label="Record from my phone, off. Open to change" style="height: 44px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; border: 1px solid {HLF}; border-radius: 3px; color: {INK}; flex-shrink: 0">'
            f'{ic("video", 15, INK3)}<span style="flex: 1">{body("Record from my phone", 13, INK2)}</span>{mono("OFF", 10, INK3, 700, 1.68)}{ic("chev_d", 14, INK3)}</a>')


def tk_card(state, ok=False):
    """Owner, Dec 1: the timekeeper is the third seat of the matchup, a slim strip fused under the VS plate with the
    same state line as the athletes (ready_line): CAMERA READY in ink with a check, or the amber pending state.
    No separate bordered row, no second READY TO START that repeats the status line."""
    return (f'<div role="group" aria-label="Timekeeper {TK}" style="height: 40px; flex-shrink: 0; box-sizing: border-box; margin-top: -10px; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 10px; background: {PLATE}; border-top: 1px solid {HLF}">'
            f'<span aria-hidden="true" style="width: 24px; height: 24px; box-sizing: border-box; border-radius: 2px; border: 1px solid {HLS}; background: {BRIGHT}; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-family: {MONO}; font-weight: 700; font-size: 10px; color: {INK}">JC</span>'
            f'<span style="flex: 1; min-width: 0; display: flex; flex-direction: row; align-items: baseline; gap: 6px">{mono("TIMED BY", 10, INK3, 500, 1.68)}{mono(TK, 12, INK, 700, 1.12)}</span>'
            f'{ready_line(state, ok)}</div>')


def status_line(t, color=INK):
    return f'<div role="status" style="display: flex; justify-content: center; flex-shrink: 0">{mono(t, 12, color, 700, 1.68, True, "white-space: normal; text-align: center")}</div>'


def athlete_faceoff(me="A", my_ready=False, opp_ready=False, status=None, status_color=INK, foot="", flag=True, mid="", opp_extra="", tk_state=("CAMERA READY", True)):
    L, O = (A, B) if me == "A" else (B, A)
    st = status_line(status, status_color) if status else ""
    return screen(topbar("FACE-OFF") + face_plate(me, my_ready, opp_ready) + tk_card(*tk_state) + opp_block(O, flag, opp_extra)
                  + f'<div style="flex: 1; min-height: 16px"></div>' + mid
                  + rec_row() + st + foot, 12, pad="55px 16px 30px 16px")


def weight_field(value):
    return (f'<div style="display: flex; flex-direction: row; align-items: center; gap: 10px">'
            f'<label style="display: flex; flex-direction: row; align-items: center; gap: 10px; flex: 1">'
            f'<span style="flex: 1">{mono("Your weight now", 10, INK2, 700, 2.0)}</span>'
            f'<input type="text" inputmode="decimal" value="{value}" aria-label="Your new weight in pounds" style="width: 112px; height: 56px; box-sizing: border-box; padding: 0 12px; margin: 0; flex-shrink: 0; '
            f'font-family: {MONO}; font-weight: 700; font-size: 22px; font-variant-numeric: tabular-nums; color: {INK}; background: {PLATE}; border: 1px solid {INK2}; border-radius: 3px; outline: none"></label>'
            f'{mono("LBS", 11, INK2, 700, 2.52)}</div>')


# ---- the timekeeper face-off (W1: no weight UI) ----
def tk_athlete_row(p, ready):
    """An athlete row: plain list row (hairline divider, no box), state as a mono line under the name."""
    return (f'<div style="height: 56px; flex-shrink: 0; box-sizing: border-box; padding: 0 2px; display: flex; flex-direction: row; align-items: center; gap: 12px; '
            f'border-bottom: 1px solid {HLF}">{tile(p["init"], 36, 13)}'
            f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px">{heading(p["short"], 16, INK, True)}{ready_line("READY" if ready else "NOT READY", ready)}</div></div>')


def tk_faceoff(a_ready, b_ready, reason=None, reason_color=INK2, chip_t=None, top_extra="", start_enabled=False, below_start=""):
    cam = portrait_cam(True, [body("Hold your phone upright. The wide lens keeps the whole mat in frame.", 13, INK2),
                              row(ic("lock", 13, INK2) + mono("You always record", 10, INK2, 700, 1.68), 6),
                              mono("Recording starts with the match.", 10, INK3, 500, 0.4, False, "white-space: normal")], 138)
    head = topbar("FACE-OFF · TIMEKEEPER") + (row(timer_chip(chip_t), 0, justify="center") if chip_t else "")
    foot = ((hold_line(reason, reason_color) if reason else "") + btn("Start match", "primary", 72, disabled=not start_enabled) + below_start)
    return screen(head + fight_chip(False, sub="none") + cam + top_extra + tk_athlete_row(A, a_ready) + tk_athlete_row(B, b_ready)
                  + spacer() + f'<div style="display: flex; flex-direction: column; gap: 10px; flex-shrink: 0">{foot}</div>', 14)


# ---- live broadcast (board 24, live/*) ----
def cam_bg():
    return (f'<div style="position: absolute; left: 0; top: 0; width: 390px; height: 693px; background: {BRIGHT}; display: flex; align-items: center; justify-content: center">'
            f'{mono("Camera", 10, "rgba(232,237,242,0.35)", 500, 2)}</div>'
            f'<div style="position: absolute; left: 0; right: 0; top: 0; height: 133px; background: linear-gradient(to bottom, rgba(0,0,0,0.7), rgba(0,0,0,0))"></div>'
            f'<div style="position: absolute; left: 0; right: 0; bottom: 0; height: 380px; background: linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.85))"></div>')


def rec_tally(t="REC 02:14"):
    return (f'<div style="height: 28px; box-sizing: border-box; padding: 0 10px; display: flex; flex-direction: row; align-items: center; gap: 7px; border-radius: 2px; background: {RED}">'
            f'<span style="width: 8px; height: 8px; border-radius: 4px; background: {VOID}"></span>{mono(t, 11, VOID, 700, 1.68)}</div>')


def hud_tag(t):
    return (f'<span style="height: 28px; box-sizing: border-box; padding: 0 9px; display: inline-flex; align-items: center; border: 1px solid {OM_STRONG}; border-radius: 2px; background: {OM_TAGSOFT}">'
            f'{mono(t, 10, OM_TAGTEXT, 700, 1.68)}</span>')


def sound_toggle(on=True):
    """D-7: the timekeeper's speaker toggle, an on-media glass button (44 px target)."""
    t = "SOUND ON" if on else "SOUND OFF"
    return (f'<button type="button" aria-pressed="{"true" if on else "false"}" aria-label="Match sounds, {"on" if on else "off"}" style="margin: 0; height: 44px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 8px; '
            f'border-radius: 3px; border: 1px solid {OM_STRONG}; background: {OM_BADGE}; cursor: pointer">{ic("volume", 16, "#FFFFFF")}{mono(t, 10, "#FFFFFF", 700, 1.68)}</button>')


def state_strip(left, right=None, amber=True):
    bg, lc, rc = (AMBER, OM_INK, OM_INK) if amber else (OM_SLAB, "#FFFFFF", OM_DIM)
    r = mono(right, 10, rc, 700, 2.0) if right else ""
    return (f'<div role="status" style="height: 32px; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 8px; '
            f'background: {bg}; border-top-left-radius: 4px; border-top-right-radius: 4px">{mono(left, 11, lc, 700, 2.52)}{r}</div>')


def athlete_bar(you=True, flat_top=False):
    rad = "" if flat_top else "border-top-left-radius: 4px; border-top-right-radius: 4px; "
    d = f'<span role="img" aria-label="You" style="width: 4px; height: 4px; background: {RED}; flex-shrink: 0"></span>' if you else ""
    pl = "11px" if you else "0"
    nm = lambda t: f'<span style="font-family: {DM}; font-weight: 700; font-size: 16px; line-height: 18px; letter-spacing: 0.56px; color: {OM_INK}; white-space: nowrap">{q(t.upper())}</span>'
    mt = lambda p: f'<span style="font-family: {MONO}; font-size: 11px; line-height: 13px; letter-spacing: 0.56px; font-variant-numeric: tabular-nums; color: {OM_INK3}">{p["w"]} LBS</span>'
    return (f'<div style="height: 56px; box-sizing: border-box; display: flex; flex-direction: row; background: {OM_CHIP}; border: 1px solid {OM_CHIP_B}; border-bottom: 0; {rad}">'
            f'<div style="flex: 1; min-width: 0; padding-left: 12px; display: flex; flex-direction: column; justify-content: center; gap: 4px">{row(d + nm(A["full"]), 7)}<span style="padding-left: {pl}">{mt(A)}</span></div>'
            f'<div aria-hidden="true" style="width: 44px; display: flex; flex-direction: column; align-items: center; padding-top: 7px; gap: 3px"><span style="font-family: {BEBAS}; font-size: 22px; line-height: 19px; color: {OM_RED_INK}">VS</span>'
            f'<span style="width: 1px; flex-grow: 1; background: {RED}"></span></div>'
            f'<div style="flex: 1; min-width: 0; padding-right: 12px; display: flex; flex-direction: column; justify-content: center; align-items: flex-end; gap: 4px">{nm(B["full"])}{mt(B)}</div></div>')


def clock_slab(label="LIVE", clock="02:46", of="OF 06:00"):
    lc = {"LIVE": GREEN, "PAUSED": AMBER}[label]
    d = f'<span aria-hidden="true" style="width: 7px; height: 7px; border-radius: 3.5px; background: {lc}"></span>' if label == "LIVE" else ""
    return (f'<div style="height: 104px; position: relative; display: flex; align-items: center; justify-content: center; background: {OM_SLAB}; border-bottom-left-radius: 4px; border-bottom-right-radius: 4px">'
            f'<div style="position: absolute; left: 12px; top: 10px; display: flex; flex-direction: row; align-items: center; gap: 6px">{d}{mono(label, 10, lc, 700, 2.52)}</div>'
            f'<span style="position: absolute; right: 12px; top: 10px">{mono(of, 10, OM_DIM, 500, 1.68)}</span>'
            f'<span role="timer" style="padding-top: 22px; font-family: {MONO}; font-weight: 700; font-size: 88px; line-height: 80px; letter-spacing: -3.52px; font-variant-numeric: tabular-nums; color: {INK}">{clock}</span></div>')


def live_controls(paused=False):
    pr = ("RESUME", "play") if paused else ("PAUSE", "pause")
    return (f'<div style="height: 64px; display: flex; flex-direction: row; gap: 12px">'
            f'<button type="button" style="flex: 1; min-width: 0; height: 64px; margin: 0; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; border-radius: 3px; '
            f'border: 1px solid {OM_STRONG}; background: {OM_GLASS}; cursor: pointer; color: #FFFFFF">{ic(pr[1], 22, "#FFFFFF")}'
            f'<span style="font-family: {DM}; font-weight: 700; font-size: 14px; letter-spacing: 1.12px; color: #FFFFFF">{pr[0]}</span></button>'
            f'<a href="#" data-cta="primary" style="flex: 1.4; min-width: 0; height: 64px; position: relative; overflow: hidden; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; border-radius: 3px; background: {RED}; color: {VOID}">'
            f'{ic("square", 20, VOID)}<span style="font-family: {DM}; font-weight: 700; font-size: 14px; letter-spacing: 1.12px; color: {VOID}; white-space: nowrap">HOLD TO END</span>'
            f'<span style="position: absolute; left: 12px; right: 12px; bottom: 10px; height: 2px; background: rgba(13,15,20,0.25)"></span></a></div>')


def runs_clock(name):
    return (f'<div role="status" style="height: 64px; box-sizing: border-box; display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 10px; border-radius: 3px; '
            f'background: {OM_SLAB}; border: 1px solid {OM_STRONG}">{ic("timer", 18, OM_TEXT2)}{mono(name + " RUNS THE CLOCK", 11, OM_TEXT2, 700, 2.52)}</div>')


def live(hud_right="", strip=None, you=True, slab=("LIVE", "02:46"), bottom="", above="", tally="REC 02:14"):
    t = rec_tally(tally) if tally else "<span></span>"
    pl = (state_strip(*strip) if strip else "") + athlete_bar(you, bool(strip)) + clock_slab(*slab)
    return (cam_bg()
            + f'<div style="position: absolute; inset: 0; box-sizing: border-box; padding: 59px 16px 42px 16px; display: flex; flex-direction: column">'
            f'<div style="height: 28px; display: flex; flex-direction: row; align-items: center; justify-content: space-between">{t}{row(hud_right, 8)}</div>'
            f'{spacer()}<div style="display: flex; flex-direction: column; gap: 12px">{above}<div>{pl}</div>{bottom}</div></div>')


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
                f'{mono("WINNER" if on else ("NO WINNER" if key == "D" else "TAP IF WON"), 10, INK if on else INK3, 500, 1.4)}</button>')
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
    who = chip(fr["who"], INK, HLS) if fr.get("who") else ""
    extra = "".join(fr.get("chips", []))
    notes = "".join(f'<p style="margin: 0">{body(n, 12, INK2)}</p>' for n in fr.get("notes", []))
    copy = mono("copy: " + fr["copy"], 10, INK3, 400, 0.4, False, "white-space: normal; overflow-wrap: anywhere") if fr.get("copy") else ""
    return (f'<div style="width: {PHONE_W + 2}px; display: flex; flex-direction: column; gap: 14px; flex-shrink: 0">'
            f'{phone(fr["inner"], fr.get("kind", "phone"))}'
            f'<div style="display: flex; flex-direction: column; gap: 8px; padding: 0 2px">'
            f'<div style="display: flex; flex-direction: row; gap: 8px; align-items: center; flex-wrap: wrap">{mono(fr["step"], 11, INK, 700, 2.52)}{who}{extra}</div>'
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
    return chip("OWNER DECISION " + d, NEG, NEG_RULE, VOID)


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
@board("P-TKS-04-Weight-Flag.dc.html", "Proposed (Nov 30): Weight flag, one re-weigh, then the flagger continues or cancels (no contest)")
def tks04():
    ready_foot = f'<div style="display: flex; justify-content: center; padding: 18px 0 6px">{body("You" + APOS + "re ready. Nothing else to do.", 13, INK2)}</div>'
    f1 = athlete_faceoff("A", True, False, "WAITING FOR D. OKAFOR", INK, ready_foot)
    sh = sheet(heading(f"Question {B['short']}{APOS}s weight?", 20, INK, False, 0, tag="h2")
               + f'<p style="margin: 0">{body(f"{B_SHORT} stated {B_W} lbs. Ask once for a re-weigh, then you decide. Nobody else rules on it.", 14, INK2)}</p>'
               + btn("Ask them to re-weigh", "primary", 56, icon="scale")
               + btn("Never mind", "secondary", 64)
               + f'<div style="height: 1px; background: {HL}; margin-top: 4px"></div>'
               + text_btn("Cancel match (no contest)"), f"Question {B['short']}'s weight?")
    f2 = under(f1) + sh
    f3 = athlete_faceoff("B", False, True, "MATCH ON HOLD · WEIGHT CHECK", AMBER,
                         btn("Submit new weight", "primary", 64),
                         flag=False,
                         mid=notice(f"{A['short']} questioned your weight. Re-weigh once, then {A['short']} decides.", AMBER, weight_field(B_NEW_W)),
                         opp_extra=mini("FLAGGED YOUR WEIGHT", False), tk_state=("ON HOLD", False))
    decide = (f'<div role="alert" style="flex-shrink: 0; box-sizing: border-box; padding: 14px; display: flex; flex-direction: column; gap: 12px; background: {PLATE}; border: 1px dashed {AMBER}; border-radius: 3px">'
              f'{row(dot() + heading(f"{B_SHORT} re-weighed: {B_NEW_W} lbs", 17, INK, False, 0), 9)}'
              f'{row(mono("WAS " + B["w"] + " LBS", 11, INK3, 500, 1.68) + mono("NOW " + B_NEW_W + " LBS", 11, INK, 700, 1.68), 14)}'
              f'<p style="margin: 0">{body("Your call. Continue with the new weight, or cancel the match as a no contest.", 13, INK2)}</p>'
              f'{btn("Weight" + APOS + "s fine, continue", "primary", 56)}'
              f'{text_btn("Still not right, cancel match")}</div>')
    f4 = athlete_faceoff("A", True, False, None, INK, decide, flag=False,
                         opp_extra=mini("RE-WEIGHED", True), tk_state=("ON HOLD", False))
    hold_note = body("Nothing for you to do. Start unlocks when the check ends.", 13, INK2, extra="text-align: center")
    f5 = tk_faceoff(True, False, "ON HOLD · D. OKAFOR" + APOS + "S WEIGHT IS BEING CHECKED", AMBER,
                    below_start=f'<div style="display: flex; justify-content: center; padding-top: 2px">{hold_note}</div>')
    nc = screen(mono("MATCH OVER", 10, INK2, 700, 2.52)
                + f'<div style="display: flex; flex-direction: column; gap: 14px; padding-top: 24px">'
                f'{row(chip("NO CONTEST", AMBER, AMBER_RULE), 0)}'
                f'<span style="font-family: {BEBAS}; font-size: 56px; line-height: 54px; color: {INK}">Match cancelled</span>'
                f'<p style="margin: 0">{body("No contest: weight disagreement. No rating change.", 17, INK, 500)}</p></div>'
                + fight_chip(False, sub="none")
                + f'<div style="background: {PLATE}; border: 1px solid {HL}; border-radius: 4px; flex-shrink: 0">'
                + "".join(f'<div style="height: 48px; box-sizing: border-box; padding: 0 14px; display: flex; flex-direction: row; align-items: center; justify-content: space-between; {bb}">'
                          f'{mono(k, 10, INK3, 500, 2.52)}{mono(v, 11, INK, 700, 1.68)}</div>'
                          for k, v, bb in [("REASON", "WEIGHT DISAGREEMENT", f"border-bottom: 1px solid {HL}; "), ("RAISED BY", "M. REYES", f"border-bottom: 1px solid {HL}; "), ("VIDEO", "NOT RECORDED", "")])
                + '</div>' + spacer() + btn("Back to Arena", "primary", 56), 16)
    frames = [
        dict(step="04 · 1", who=ATH_A, chips=[NEW], title="The flag is a link, not a step",
             inner=f1,
             notes=["Same face-off as P-TKS-03 frame 3: M. Reyes is already ready and waiting. The flag stays available from the face-off until the timekeeper presses Start, including after ready (coordinator update 2026-11-30). Tapping it does not clear M. Reyes's ready.",
                    "W3: a small text link by the opponent's stated weight at the top, at least 24 px from any button, never a full-width button. The opponent's weight is information only (W2): no confirm tap.",
                    "Flags only before the start: after Start the link is gone everywhere."],
             copy="P-TKS-03 Opponent's weight looks off?, THEIR STATED WEIGHT, WAITING FOR D. OKAFOR, You're ready. Nothing else to do., Record from my phone; shipped FACE-OFF, READY and NOT READY as state lines inside the VS plate, TIMEKEEPER"),
        dict(step="04 · 2", who=ATH_A, chips=[NEW, owner("D-6")], title="Question D. Okafor's weight?",
             inner=f2,
             notes=["Ask them to re-weigh is the one red primary. Never mind is the large secondary, so a mis-tap lands on the harmless choice. Cancel match (no contest) is destructive text in the negative token, below a rule and never the default.",
                    "Cancel here ends the match at once as a no contest (frame 6), with cancel reason weight_dispute recorded against M. Reyes (the athlete who cancelled). OWNER DECISION D-6: neutral, or does it ever count against the flagger?",
                    "After Ask, M. Reyes's status line reads WAITING FOR D. OKAFOR TO RE-WEIGH and the link is gone (one flag at a time)."],
             copy="BRIEF Question D. Okafor's weight?, Ask them to re-weigh, Cancel match (no contest), Never mind; NEW {OPP} stated {w} lbs. Ask once for a re-weigh, then you decide. Nobody else rules on it.; NEW WAITING FOR {OPP} TO RE-WEIGH"),
        dict(step="04 · 3", who=ATH_B, chips=[NEW], title="Flagged: re-weigh once",
             inner=f3,
             notes=["The flag clears D. Okafor's ready (server side) and holds the start. One weight field (drawn after typing 173.0); Submit new weight is the one primary.",
                    "This re-weigh CHANGES THE MATCH'S RATED WEIGHT (reweigh_for_match), not the profile. It is the only re-weigh round for this match: a second flag is not offered.",
                    "Contrast: a voluntary own-weight correction (Edit weight, no flag) also updates the rated weight but does NOT pull the opponent back in; it only clears that athlete's own ready (build notes, coordinator update 2026-11-30)."],
             copy="BRIEF M. Reyes questioned your weight. Re-weigh once, then M. Reyes decides., Submit new weight; NEW Your weight now, FLAGGED YOUR WEIGHT; shipped LBS, MATCH ON HOLD · WEIGHT CHECK"),
        dict(step="04 · 4", who=ATH_A, chips=[NEW, owner("D-6")], title="Flagger decides: continue or cancel",
             inner=f4,
             notes=["The decision card replaces M. Reyes's ready button. Weight's fine, continue clears the flag and keeps M. Reyes's ready; D. Okafor then taps Ready at 173.0 lbs (one tap) and the timekeeper can start.",
                    "Still not right, cancel match is destructive text (negative token), never a red fill. It ends the match as a no contest with cancel reason weight_dispute recorded per athlete: flagger M. Reyes, flagged D. Okafor (OWNER DECISION D-6).",
                    "No arbiter: the timekeeper does not rule on weight (W1). One round only, so this card has no Ask again."],
             copy="BRIEF D. Okafor re-weighed: 173.0 lbs (brief has LBS; lbs in prose per DESIGN.md), Weight's fine, continue, Still not right, cancel match; NEW WAS {w} LBS, NOW {w} LBS, Your call. Continue with the new weight, or cancel the match as a no contest., RE-WEIGHED"),
        dict(step="04 · 5", who=TKW, chips=[NEW], title="Timekeeper during the hold: nothing to do",
             inner=f5,
             notes=["Start stays disabled and the reason names the hold in the attention token. No weight numbers and no buttons for the timekeeper (W1). The camera keeps previewing; the no-contest chip only appears in the last 3:00 (P-TKS-05).",
                    "The hold ends on Weight's fine, continue (back to WAITING FOR D. OKAFOR until they tap ready) or on a cancel (frame 6)."],
             copy="BRIEF ON HOLD · D. OKAFOR'S WEIGHT IS BEING CHECKED; NEW Nothing for you to do. Start unlocks when the check ends.; shipped Start match, FACE-OFF · TIMEKEEPER"),
        dict(step="04 · 6", who="ALL THREE PHONES", chips=[NEW, owner("D-6")], title="No contest: weight disagreement",
             inner=nc,
             notes=["Same screen on M. Reyes's, D. Okafor's and J. Cruz's phones. No rating moves for anyone, and nothing in the copy suggests otherwise. Back to Arena is the one primary (the timekeeper's goes back where they came from, with the same label).",
                    "Recorded: match status no contest, cancel reason weight_dispute per athlete (who raised it and who was flagged), for the owner's D-6 call on whether repeat cancels ever count against a flagger."],
             copy="BRIEF No contest: weight disagreement. No rating change., Back to Arena; NEW Match cancelled, REASON, WEIGHT DISAGREEMENT, RAISED BY, VIDEO, NOT RECORDED; shipped MATCH OVER, NO CONTEST"),
    ]
    notes = [
        "Bounded by design: one re-weigh round per match, flags only before the start, and the flagger alone decides after the re-weigh. There is no arbiter and no loop.",
        "An athlete can flag any time from the face-off until the timekeeper presses Start, including after tapping ready.",
        "The flagged athlete's re-weigh changes the match's rated weight. A voluntary own-weight correction (no flag) does not pull the opponent back in; it only clears that athlete's own ready.",
        "OWNER DECISION D-6: is a weight_dispute cancel always neutral, or can repeat cancels count against the flagger? The reason is recorded per athlete either way.",
    ]
    return row_board(PAGE_TAG, KICK + " · brief 5, W3", "Weight flag: one re-weigh, then the flagger decides",
                     "W3 keeps the flag as an option, not a step. Tapping the link asks once for a re-weigh; after it, the flagger continues or cancels as a no contest. The timekeeper never rules on weight and just waits.",
                     frames, "Rules on this board", notes)


# ================================================================ P-TKS-05
@board("P-TKS-05-Timekeeper-Faceoff.dc.html", "Proposed (Nov 30): Timekeeper face-off, no weight UI, Start names the athlete, no-contest chip in the last 3:00")
def tks05():
    f1 = tk_faceoff(True, False, "WAITING FOR D. OKAFOR")
    f2 = tk_faceoff(True, True, None, start_enabled=True)
    f3 = tk_faceoff(True, False, "WAITING FOR D. OKAFOR", chip_t="NO CONTEST IN 2:59")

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
        return (f'<div style="display: flex; flex-direction: row; gap: 10px; align-items: flex-start; padding: 10px 0; border-bottom: 1px solid {HLF}">'
                f'<span style="padding-top: 3px">{mark}</span><div style="flex: 1; display: flex; flex-direction: column; gap: 3px">{tt}{body(sub, 12, INK3)}</div></div>')
    compare = (f'<div style="position: absolute; inset: 0; box-sizing: border-box; padding: 24px 20px; display: flex; flex-direction: column; gap: 6px; background: {PANEL}">'
               f'{mono("COMPARE · TODAY VS PROPOSED", 10, INK3, 700, 2.52)}{heading("What left the timekeeper" + APOS + "s face-off", 20, INK, False, 0)}'
               f'<div style="padding-top: 10px">{mono("REMOVED", 11, NEG, 700, 2.52)}</div>'
               + item(f"Confirm {A['short']}{APOS}s weight", "Confirm / Doesn't look right on the row (TK-K5, W1)")
               + item(f"Confirm {B['short']}{APOS}s weight", "Same pair for the second athlete (W1)")
               + item("Camera permission card", "Allow camera access to timekeep. / Open Settings (TK-K10 to TK-K12)")
               + item("WEIGHING IN / WEIGHED IN tags, CONFIRM BOTH WEIGHTS reason", "Each athlete weighs in on their own phone (W2)")
               + f'<div style="padding-top: 12px">{mono("MOVED", 11, AMBER, 700, 2.52)}</div>'
               + item("Camera and microphone permission", "Asked right after Accept, with a one-line explainer (P-TKS-02)", "moved")
               + item("Locked Record from my phone row", "Folded into the camera notes: You always record", "moved")
               + f'<div style="padding-top: 12px">{mono("KEPT", 11, INK, 700, 2.52)}</div>'
               + item("Leave, the fight chip, Start match and its reason", "Start reason now names the athlete", "kept")
               + f'<div style="margin-top: auto; padding: 12px; border: 1px solid {HLS}; border-radius: 3px; display: flex; flex-direction: column; gap: 6px">'
               f'{mono("TIMEKEEPER TAPS ON THIS SCREEN", 10, INK3, 700, 2.0)}{row(mono("TODAY 3", 16, INK2, 700, 0) + mono("PROPOSED 1", 16, INK, 700, 0), 20)}'
               f'{body("Confirm, Confirm, Start becomes Start.", 12, INK2)}</div></div>')
    frames = [
        dict(step="05 · 1", who=TKW, chips=[NEW], title="Waiting: no weight UI, Start names the athlete",
             inner=f1,
             notes=["W1: no weight UI on this phone: no weight checks, fields or flags, and the fight chip drops the weights. (The shipped live athlete bar still shows each stated weight as plain information, P-TKS-06.) Two athlete rows with READY / NOT READY, the portrait preview (A21) with the shipped WIDE LENS tag (iOS, ultrawide selected) and the TK-REC1 hint beside it, and one Start.",
                    "Camera was granted at Accept, so there is no permission card here. The reason line names the blocker: WAITING FOR D. OKAFOR (or WAITING FOR BOTH ATHLETES)."],
             copy="BRIEF WAITING FOR D. OKAFOR; NEW You always record; shipped FACE-OFF · TIMEKEEPER, READY, NOT READY, Start match, WIDE LENS, Hold your phone upright. The wide lens keeps the whole mat in frame., Recording starts with the match."),
        dict(step="05 · 2", who=TKW, chips=[SAME], title="Both ready: Start match",
             inner=f2,
             notes=["Start is the one red primary, 72 px. One start_match call from this phone only; then the shipped STARTING MATCH... line and the synced countdown on all three phones (unchanged).",
                    "No auto-start, never retried by itself (A29)."],
             copy="shipped Start match, STARTING MATCH..., SYNCED TO SERVER CLOCK · ALL PHONES"),
        dict(step="05 · 3", who=TKW, chips=[NEW], title="Last 3 minutes: the no-contest chip appears",
             inner=f3,
             notes=["The 10:00 face-off timeout still runs (A26), but the chip is hidden until 3:00 is left, so nobody watches a countdown while setting up. At 2:59 it appears under the top bar in the attention token (still label, no motion). The same rule on the athletes' face-offs.",
                    "The server's sweep, not the chip, ends the match as a no contest."],
             copy="BRIEF NO CONTEST IN 2:59 (shipped TK-D9 NO CONTEST IN {m:ss}, now shown only at 3:00 and under)"),
        dict(step="05 · 4", who="COMPARE", chips=[NEW], title="Removed from today's screen",
             inner=compare, kind="panel",
             notes=["Not a phone screen: a compare strip against the shipped face-off (P-TK-B6 on the Oct 15 page, faceoff-timekeeper.tsx).",
                    "Removed: Confirm M. Reyes's weight, Confirm D. Okafor's weight, camera permission card."],
             copy="none (annotation)"),
    ]
    return row_board(PAGE_TAG, KICK + " · brief 6, W1", "Timekeeper face-off: no weight UI",
                     "The timekeeper sees who is ready, the camera and one Start. Weights belong to the athletes (W1, W2); camera permission was asked at Accept; the no-contest timer stays out of sight until the last 3 minutes.",
                     frames)


# ================================================================ P-TKS-06
@board("P-TKS-06-Live.dc.html", "Proposed (Nov 30): Live, audible cues from the timekeeper, instant pause, athletes unchanged")
def tks06():
    tk_tag = hud_tag("YOU RUN THE CLOCK")
    snd = row(spacer() + sound_toggle(True), 0)
    frames = [
        dict(step="06 · 1", who=TKW, chips=[NEW, owner("D-7")], title="Timekeeper live, with match sounds",
             inner=live(hud_right=tk_tag, you=False, above=snd, bottom=live_controls(False)),
             notes=["OWNER DECISION D-7: the timekeeper's phone plays the cues out loud: 3-2-1 beeps into the start, a double beep at 10 s left, and a buzzer at time up. Gym etiquette, and a shared audio mark that helps sync the angles (jr_be-zya.15).",
                    "SOUND ON / SOUND OFF toggles it (44 px target, on-media badge fill). Only this phone plays the cues; athletes' phones stay silent so three phones never beep out of step.",
                    "Clock, PAUSE and HOLD TO END are shipped. The athlete bar shows each stated weight in LBS. Shipped, the bar meta is {rating} · {w} LBS (formatAthleteMeta; PM9 keeps current ratings on the fight card); drawn here without the rating, which is an owner call (A11 strict reading), not yet decided."],
             copy="NEW SOUND ON, SOUND OFF; shipped YOU RUN THE CLOCK, LIVE, PAUSE, HOLD TO END, REC {mm:ss}, OF {mm:ss}"),
        dict(step="06 · 2", who=TKW, chips=[NEW], title="Pause is instant: PAUSED · SYNCING",
             inner=live(hud_right=tk_tag, strip=("PAUSED", "SYNCING"), you=False, slab=("PAUSED", "02:46"), above=snd, bottom=live_controls(True)),
             notes=["The tap freezes the clock on this phone at once (local first). The strip says SYNCING until the server has the pause, so the clock never runs on after a tap.",
                    "If the sync fails it retries quietly; the clock stays frozen on this phone either way."],
             copy="BRIEF PAUSED · SYNCING; shipped PAUSED, RESUME"),
        dict(step="06 · 2b", who=TKW, chips=[SAME], title="Synced: PAUSED",
             inner=live(hud_right=tk_tag, strip=("PAUSED", "CAMERA STILL RECORDING"), you=False, slab=("PAUSED", "02:46"), above=snd, bottom=live_controls(True)),
             notes=["Under a second later: the shipped paused strip. Every phone reads the pause from the server, as today; the 10:00 pause timeout is unchanged."],
             copy="shipped PAUSED · CAMERA STILL RECORDING, PAUSED, RESUME"),
        dict(step="06 · 3", who=f"ATHLETE ({A['short']})", chips=[SAME], title="Athlete, read-only",
             inner=live(you=True, bottom=runs_clock(TK.upper())),
             notes=["Unchanged: the clock, the REC tally and the athlete bar, with the controls replaced by the read-only strip. The athlete hears the cues from the timekeeper's phone, not their own."],
             copy="shipped J. CRUZ RUNS THE CLOCK (TK-L2)"),
    ]
    return row_board(PAGE_TAG, KICK + " · brief 7", "Live: audible cues and an instant pause",
                     "The phone becomes a better gym tool: the timekeeper's phone beeps the start, the last 10 seconds and time up, and Pause stops the clock the moment it is tapped. Athletes' screens do not change.",
                     frames)


# ================================================================ P-TKS-07
@board("P-TKS-07-Result.dc.html", "Proposed (Nov 30): Result, one-screen record, Other finish search, no athlete confirm tap, timekeeper done")
def tks07():
    tk_form = screen(f'<div style="display: flex; flex-direction: column; gap: 6px">{mono("ENDED AT 04:12", 10, INK2, 500, 2.52)}'
                     f'{heading("Record result", 26, INK, True, 0.56, tag="h1")}</div>'
                     + col(section_label("WHO WON?") + winner_segments("A"), 8)
                     + finish_chips() + finish_time() + spacer() + btn("Record result", "primary", 56)
                     + f'<div style="display: flex; justify-content: center">{body("You" + APOS + "re recording for M. Reyes and D. Okafor.", 12, INK2)}</div>', 14)
    items = ""
    for sec, names in CATALOGUE:
        items += f'<div style="padding: 12px 0 4px">{mono(sec, 10, INK3, 700, 2.52)}</div>'
        for n in names:
            items += (f'<button type="button" style="margin: 0; width: 100%; min-height: 44px; box-sizing: border-box; padding: 0 4px; display: flex; flex-direction: row; align-items: center; border: none; '
                      f'border-bottom: 1px solid {HLF}; background: transparent; cursor: pointer; text-align: left">{body(n, 15, INK)}</button>')
    search = (f'<div role="search" style="height: 44px; flex-shrink: 0; box-sizing: border-box; padding: 0 12px; display: flex; flex-direction: row; align-items: center; gap: 8px; background: {VOID}; border: 1px solid {INK2}; border-radius: 3px">'
              f'{ic("search", 16, INK3)}<span style="font-family: {INTER}; font-size: 14px; color: {INK3}">Search all finishes</span></div>')
    other = (under(tk_form)
             + f'<div role="dialog" aria-modal="true" aria-label="Other finish" style="position: absolute; left: 0; right: 0; bottom: 0; top: 60px; box-sizing: border-box; padding: 10px 16px 0; background: {PLATE}; border: 1px solid {HLS}; border-bottom: 0; border-radius: 8px 8px 0 0; display: flex; flex-direction: column; gap: 12px; overflow: hidden">'
             f'<div aria-hidden="true" style="align-self: center; width: 36px; height: 4px; border-radius: 2px; background: {INK3}"></div>'
             f'{row(heading("Other finish", 18, INK, False, 0, "flex: 1", "h2") + text_btn("Cancel", INK2), 8)}{search}'
             f'<div style="flex: 1; overflow: hidden; display: flex; flex-direction: column">{items}</div></div>')
    verdict = screen(f'<div style="display: flex; flex-direction: column; gap: 8px">{mono("RESULT RECORDED BY J. CRUZ", 10, INK2, 500, 2.52)}'
                     f'<span style="font-family: {BEBAS}; font-size: 72px; line-height: 66px; color: {INK}">YOU WON</span>'
                     f'{body("by Rear Naked Choke · 04:12", 16, INK2)}</div>'
                     + fight_chip(True, sub="none")
                     + rating_block()
                     + (f'<div role="status" style="flex-shrink: 0; box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px">'
                        f'{row(ic("check", 14, INK) + mono("NOTHING TO CONFIRM", 10, INK, 700, 1.68), 7)}'
                        f'{body("Not disputed in 30 min counts as confirmed", 13, INK2)}{mono("DISPUTE OPEN FOR 29:41", 10, INK3, 500, 1.68)}</div>')
                     + upload_line(42) + spacer()
                     + btn("Back to Arena", "primary", 56) + btn("Dispute result", "secondary", 56, icon="flag"), 16)
    done = screen(f'<div style="display: flex; flex-direction: column; gap: 10px">{mono("M. Reyes vs D. Okafor", 10, INK2, 500, 2.52)}'
                  f'{heading("Result recorded. Thanks for timing!", 26, INK, False, 0.2, tag="h1")}</div>'
                  + result_plate()
                  + (f'<div style="flex-shrink: 0; display: flex; flex-direction: row; align-items: center; gap: 10px; padding: 4px 0">'
                     f'{body("You can fix it until 7:42 PM.", 13, INK2, extra="flex: 1")}{btn("Edit result", "secondary", 44)}</div>')
                  + spacer()
                  + (f'<div style="flex-shrink: 0; box-sizing: border-box; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; background: {PLATE}; border: 1px solid {HL}; border-radius: 4px">'
                     f'{upload_line(64)}{body("Upload continues in the background", 13, INK2)}</div>')
                  + btn("Done", "primary", 56), 16)
    frames = [
        dict(step="07 · 1", who=TKW, chips=[NEW], title="Record the result on one screen",
             inner=tk_form,
             notes=["Winner as three compact tiles (M. Reyes / Draw / D. Okafor) instead of two 260 px tiles, so the winner, the finish and the time fit without scrolling. Draw hides the finishes and time.",
                    "The 8 most common finishes as chips, catalogue names in the shipped COMMON_CODES order: Rear Naked Choke, Armbar, Triangle Choke, Guillotine Choke, Kimura, Heel Hook, Americana, Ezekiel Choke. Other finish opens the full list (frame 2): A12 keeps the whole catalogue.",
                    "Finish time is prefilled from the match clock (04:12, FROM MATCH CLOCK) and editable. Record result is the one red primary. The athletes no longer confirm, so the kicker drops They confirm it next."],
             copy="NEW WHO WON?, WINNER, TAP IF WON, NO WINNER, Other finish, You're recording for M. Reyes and D. Okafor.; shipped ENDED AT {mm:ss}, Record result, Draw, HOW DID IT END?, FINISH TIME, FROM MATCH CLOCK; catalogue display names (jr_be submission_types)"),
        dict(step="07 · 2", who=TKW, chips=[NEW], title="Other finish: the full searchable list",
             inner=other,
             notes=["One sheet, one scroll: the search field on top (it searches the whole catalogue as you type) and the full list grouped by kind, so there is no nested scrolling inside the form. Tapping a row picks it and closes the sheet; the chip area then shows it as selected.",
                    "Lists every submission_types row (23), including Other Submission."],
             copy="NEW Other finish, Search all finishes, CHOKES, JOINT LOCKS, LEG LOCKS, OTHER; shipped Cancel; catalogue display names"),
        dict(step="07 · 3", who=f"ATHLETE ({A['short']})", chips=[NEW, owner("D-8")], title="Athlete verdict: no confirm tap, rating kept",
             inner=verdict,
             notes=["OWNER DECISION D-8: no required Confirm result tap. The result shows with Dispute result (secondary) and Back to Arena (the one red primary). Not disputed in 30 min counts as confirmed, the shipped rule for leaving, now the only path.",
                    "The rating card is the shipped verdict payoff, unchanged (RATING 1512 to 1526, the tap marks of a submission win, the Gain Green delta): A25 removes the rating from the confirm screen only, and says the rating shows on the verdict. With no confirm screen left, the verdict is the first place the athlete sees it, after the result, never before or during the match (A11). Watch film moves to the match page.",
                    "The loser's screen is the same with YOU LOST; a draw shows DRAW in the attention token."],
             copy="BRIEF Not disputed in 30 min counts as confirmed, Dispute result, Back to Arena; NEW NOTHING TO CONFIRM, DISPUTE OPEN FOR {m:ss}; shipped RESULT RECORDED BY J. CRUZ (TK-R5), YOU WON, by {finish} · {mm:ss}, RATING, {before} → {after}, ▲ +{delta}, YOUR ANGLE: UPLOADING"),
        dict(step="07 · 4", who=TKW, chips=[NEW], title="Timekeeper done: thanks, upload, Done",
             inner=done,
             notes=["Thanks first. The result plate shows no rating (the timekeeper's rating is never affected). Edit result stays available for the first 30 min (A24), as shipped.",
                    "Where background upload is supported, the progress line carries Upload continues in the background and Done is safe to tap at any time. Where it is not, the line reads the shipped Keep ELO RATED open until your film uploads. instead.",
                    "Done is the one red primary (today it is a secondary under the upload line)."],
             copy="BRIEF Result recorded. Thanks for timing!, Upload continues in the background, Done; shipped M. Reyes vs D. Okafor (TK-H2), WINNER, Edit result, YOUR ANGLE: UPLOADING; NEW You can fix it until {time}."),
    ]
    return row_board(PAGE_TAG, KICK + " · brief 8", "Result: record on one screen, no athlete confirm tap",
                     "The timekeeper records winner, finish and time on one screen, with the full catalogue one tap away. Athletes see the result and can dispute it; silence for 30 minutes confirms it. The timekeeper is thanked and can leave while the film uploads.",
                     frames)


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
