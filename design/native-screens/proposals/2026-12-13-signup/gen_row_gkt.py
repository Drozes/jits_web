#!/usr/bin/env python3
"""Row G·K·T for "Proposed (Dec 13 signup)": the theme switch on Welcome (BRIEF.md, Addendum 2026-12-18, Row G·K·T).

Owner decisions (Dec 18): the app theme defaults to System (follows the phone); signup and the app follow the athlete's
theme. A very light theme widget sits top right on the Welcome screen only: a compact 3-way icon segmented control,
Auto / Light / Dark, with the kit selection treatment plus a 1 px ink-2 edge on the selected segment, a short fade on a tap
(a 240 ms crossfade with a TestFlight build, a 100 + 100 ms dip through void on OTA; an instant cut under Reduce Motion),
writing the same stored preference as Profile > Account > Theme.

Imports gen_row_g_kit.py's screen functions and tokens (it never runs its main and never rewrites its outputs), so the
Welcome screen here is byte-identical to GK-L-01 / GK-D-01 apart from the widget.

Writes:
  project/P-SU-GKT-00-Option.dc.html          option card (640, dark card style, capped at 1853 tall)
  project/P-SU-GKT-01-Welcome-Light-Auto.dc.html
  project/P-SU-GKT-02-Welcome-Dark-Auto.dc.html
  project/P-SU-GKT-03-Welcome-Light-Picked.dc.html
  project/P-SU-GKT-04-Theme-Switch-Spec.dc.html  (1440: anatomy 1:1 and 3x, states, sizes, icons, motion, VoiceOver,
                                                  Dynamic Type, contrast; Paddock and Void side by side)
  canvas-fragment-gkt.json                     board entries, order, note su-row-11, noteOrder

Usage:
  python3 gen_row_gkt.py                 # measure heights with headless Chrome, write boards and fragment, self-check
  python3 gen_row_gkt.py --no-measure    # fixed heights
  python3 gen_row_gkt.py --shots DIR     # also a PNG of every board

Self-checks (exit 1 on any failure): stray colours inside every phone and every themed control render (theme tokens
only; brand, iOS, photo and spec-annotation segments excepted), the Welcome phone with the widget removed is identical
to the GK Welcome phone (and present in the GK board file), copy parity with GK-*-01 (the only new strings are the
widget's accessible labels), Paddock/Void structure parity, board format (support.js line identical to GK-L-01, root
size = $preview), the option card height cap, no em or en dashes anywhere, text contrast (4.5, 3 large) and widget mark
contrast (3:1, including the selected segment's ink-2 edge rows), the selected edge on the right segment, no clipping
container, the state-cue rows staying below 3:1 (as the boards say), fragment keys, and no overlap with any board in canvas-fragment.json or canvas-fragment-gk.json.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen_row_g_kit as K  # noqa: E402  (components and tokens only; its main() is not called)

S = K.S
OUT = os.path.join(HERE, "project")
PAGE = "signup-dec13"
CARD_MAX_H = 1853  # Row G's G-00 option card height (the cap the GK option cards use)
SPEC_W = 1440
HC_W = 640

# ---------------------------------------------------------------- icons (lucide-react-native 1.16.0, verbatim node lists)
# Contrast = the half-filled circle (outline, as every lucide icon; the kit forbids filled icons), Sun, Moon.
K.LUCIDE.update({
    "contrast": '<circle cx="12" cy="12" r="10"/><path d="M12 18a6 6 0 0 0 0-12v12z"/>',
    "sun": ('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/>'
            '<path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/>'
            '<path d="m19.07 4.93-1.41 1.41"/>'),
    "moon": '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
})

# (value stored in elo-rated-theme-preference, icon, accessible label, short name)
SEGMENTS = [("system", "contrast", "Auto appearance, matches your phone", "Auto"),
            ("light", "sun", "Light appearance", "Light"),
            ("dark", "moon", "Dark appearance", "Dark")]
WIDGET_LABELS = ["Appearance"] + [s[2] for s in SEGMENTS]

# ---------------------------------------------------------------- widget geometry (px = pt at 1x)
SEG_W = 44        # each segment's visible width = its touch width
SEG_H = 32        # visible segment height inside the 1 px edge
CTRL_W = SEG_W * 3 + 2 + 2   # 3 segments, 2 dividers, 2 edge px = 136
CTRL_H = SEG_H + 2           # 34 visible
HIT_H = 44
# hitSlop extends the Pressable's own bounds, and the Pressable is the 32 pt segment (not the 34 pt control):
# 6 + 32 + 6 = 44.
SLOP = (HIT_H - SEG_H) // 2  # hitSlop 6 top and bottom
assert SEG_H + 2 * SLOP == HIT_H
SEG_TOP = (HIT_H - CTRL_H) // 2 + 1  # the segment's top edge inside the 44 pt hit row (control centred, 1 px edge)
ICON = 16


def theme_switch(T, sel, pressed=None, role_sfx=""):
    """The control: a 1 px hairline-strong edge (radius-tag 2), three 44 x 32 segments split by 1 px hairline-strong
    dividers. Unselected: plate fill, ink-3 glyph. Selected: plate-bright fill, ink glyph and a 1 px ink-2 edge around
    the segment (ink-2 is the kit's focused-input edge, decision 19); the edge is the non-luminance cue that carries the
    state at 3:1 or more, the surface and glyph step stay. This extends the kit's compact-selection pattern (Chip,
    OutcomeToggle). Pressed (finger down on an unselected segment): plate-bright fill, glyph unchanged
    (active:bg-surface-4), no edge.
    The container is drawn without overflow hidden, as the build must keep it (overflow hidden would drop touches in the
    hitSlop band on iOS)."""
    K.use(T, "hairline_strong", "void", "decor", "theme switch edge (kit flag 5: decorative, the glyphs carry it)")
    segs = []
    edge = ""
    for i, (val, icon, label, _) in enumerate(SEGMENTS):
        on = val == sel
        down = val == pressed and not on
        fill = "plate_bright" if (on or down) else "plate"
        glyph = "ink" if on else "ink3"
        role = ("theme switch glyph, selected" if on else ("theme switch glyph, pressed" if down else "theme switch glyph, unselected")) + role_sfx
        div = f"border-left:1px solid {T['hairline_strong']};" if i else ""
        if i:
            K.use(T, "hairline_strong", fill, "decor", "theme switch divider")
        rad = "border-radius:1px 0 0 1px;" if i == 0 else ("border-radius:0 1px 1px 0;" if i == 2 else "")
        segs.append(f'<button role="radio" aria-checked="{"true" if on else "false"}" aria-label="{label}" '
                    f'style="width:{SEG_W + (1 if i else 0)}px;height:{SEG_H}px;padding:0;border:0;{div}{rad}background:{T[fill]};'
                    f'display:flex;align-items:center;justify-content:center">{K.ic(T, icon, glyph, fill, ICON, role=role)}</button>')
        if on:
            K.use(T, "ink2", "plate_bright", "mark", "theme switch selected edge, inside" + role_sfx)
            K.use(T, "ink2", "void", "mark", "theme switch selected edge, outside" + role_sfx)
            if len(SEGMENTS) > 1:
                K.use(T, "ink2", "plate", "mark", "theme switch selected edge, beside an unselected segment" + role_sfx)
            # 1 px ink-2 edge on the selected segment's own bounds, drawn over the control edge and the dividers it meets.
            er = "2px 0 0 2px" if i == 0 else ("0 2px 2px 0" if i == 2 else "0")
            edge = (f'<span aria-hidden="true" style="position:absolute;left:{i * (SEG_W + 1) - 1}px;top:-1px;width:{SEG_W + 2}px;'
                    f'height:{CTRL_H}px;box-sizing:border-box;border:1px solid {T["ink2"]};border-radius:{er};pointer-events:none"></span>')
    return (f'<div role="radiogroup" aria-label="Appearance" style="position:relative;display:flex;width:{CTRL_W}px;height:{CTRL_H}px;'
            f'box-sizing:border-box;border:1px solid {T["hairline_strong"]};border-radius:2px;background:{T["plate"]}">{"".join(segs)}{edge}</div>')


def hit_row(T, sel, pressed=None):
    """The control centred in its 44 pt hit row (each 32 pt segment gets hitSlop 6 top and bottom = 44)."""
    return f'<div style="height:{HIT_H}px;display:flex;align-items:center">{theme_switch(T, sel, pressed)}</div>'


# ---------------------------------------------------------------- the Welcome phone with the widget
BODY_OPEN = f'<div style="padding:21px {K.GUTTER}px 0">'
# The wordmark line box is 22 px tall at body padding-top 21, so its centre is 32 px into the body; the 44 pt hit row
# is centred on it: top 10. Absolute layout = 47 (status bar) + 10 = 57 to 101; the visible control 62 to 96; the
# title starts at 47 + 21 + 22 + 28 = 118. Right edge on the 16 pt gutter.
WIDGET_TOP = 21 + 11 - HIT_H // 2


def welcome_with_switch(T, sel):
    body, bar = K.welcome(T)
    assert body.startswith(BODY_OPEN), "GK welcome body no longer starts with its padded wrapper"
    widget = (f'<!--w--><div style="position:absolute;top:{WIDGET_TOP}px;right:{K.GUTTER}px">{hit_row(T, sel)}</div><!--/w-->')
    body = BODY_OPEN.replace('0">', '0;position:relative">', 1) + widget + body[len(BODY_OPEN):]
    return K.root(T, body, bar)


def strip_widget(h):
    return re.sub(r"<!--w-->.*?<!--/w-->", "", h, flags=re.S).replace(BODY_OPEN.replace('0">', '0;position:relative">'), BODY_OPEN, 1)


# ---------------------------------------------------------------- captions
def notes_for(n):
    same = "Everything else is GK-{c}-01 unchanged: same layout, copy, buttons and pinned bar; only the switch is added, top right on the wordmark's line, clear of the status bar and the title."
    act = ("A tap switches the theme at once (a 240 ms crossfade with a TestFlight build, a 100 ms dip through void each way on OTA; "
           "an instant cut under Reduce Motion) and saves the choice as the one theme preference Profile > Account > Theme also writes "
           "(elo-rated-theme-preference). The selected segment is plate-bright with an ink glyph and a 1 pt ink-2 edge.")
    return {
        "01": ["The phone is in light mode and the athlete has never picked a theme: Auto is selected (the new default, System), so Welcome is Paddock.",
               act, same.format(c="L")],
        "02": ["The phone is in dark mode, no theme picked: Auto is selected, so Welcome is Void. The same switch, drawn by the same function with the dark tokens.",
               act, same.format(c="D")],
        "03": ["The phone is in dark mode, but the athlete tapped Light: the app switched to Paddock and saved Light. Profile > Account > Theme now shows Light, and every later signup step and the app stay light until they change it here or in Profile.",
               "The status bar follows the app theme (ThemedStatusBar); Apple's button follows it too (black on Paddock). Build note: the iOS keyboard on later steps follows the phone (dark) unless the inputs set keyboardAppearance from the app theme.",
               "Same screen as GKT-01; only the selected segment differs."],
    }[n]


# ---------------------------------------------------------------- contrast
def rgb(c):
    return K.parse_rgb(c)


def comp(fg, bg_rgb):
    (f, a) = rgb(fg)
    return tuple(a * f[i] + (1 - a) * bg_rgb[i] for i in range(3))


def cr(a_rgb, b_rgb):
    x, y = sorted([K.lum(a_rgb), K.lum(b_rgb)], reverse=True)
    return (x + 0.05) / (y + 0.05)


def opacity_press(T, fg, fill, alpha=0.7):
    """Rejected alternative: ThemeSwitcherRow's active:opacity-70 on a segment over void (glyph and fill both at 0.7)."""
    void = rgb(T["void"])[0]
    fill_rgb = comp(T[fill], void)
    g = comp(T[fg], fill_rgb)
    return cr(tuple(alpha * g[i] + (1 - alpha) * void[i] for i in range(3)), tuple(alpha * fill_rgb[i] + (1 - alpha) * void[i] for i in range(3)))


def widget_rows():
    """[(label, kind, floor, paddock, void, note)] for every mark/ground pair the switch draws."""
    def r(T, fg, gr):
        return K.ratio(T, fg, gr)
    L, D = K.LIGHT, K.DARK
    rows = [
        ("ink glyph on plate-bright", "mark", 3.0, r(L, "ink", "plate_bright"), r(D, "ink", "plate_bright"), "selected segment"),
        ("ink-2 edge on plate-bright", "mark", 3.0, r(L, "ink2", "plate_bright"), r(D, "ink2", "plate_bright"), "selected edge, against its own fill"),
        ("ink-2 edge on void", "mark", 3.0, r(L, "ink2", "void"), r(D, "ink2", "void"), "selected edge, against the screen"),
        ("ink-2 edge on plate", "mark", 3.0, r(L, "ink2", "plate"), r(D, "ink2", "plate"), "selected edge, beside an unselected segment"),
        ("ink-3 glyph on plate", "mark", 3.0, r(L, "ink3", "plate"), r(D, "ink3", "plate"), "unselected segment at rest"),
        ("ink-3 glyph on plate-bright", "mark", 3.0, r(L, "ink3", "plate_bright"), r(D, "ink3", "plate_bright"), "unselected segment, finger down"),
        ("hairline-strong edge on void", "decor", None, r(L, "hairline_strong", "void"), r(D, "hairline_strong", "void"), "control edge; decorative (kit flag 5)"),
        ("hairline-strong divider on plate", "decor", None, r(L, "hairline_strong", "plate"), r(D, "hairline_strong", "plate"), "segment dividers; decorative"),
        ("plate-bright vs plate", "cue", None, cr(rgb(L["plate_bright"])[0], rgb(L["plate"])[0]), cr(rgb(D["plate_bright"])[0], rgb(D["plate"])[0]), "surface step of the selected segment; kept, but below 3:1 (the edge carries the state)"),
        ("ink vs ink-3 (glyph step)", "cue", None, cr(rgb(L["ink"])[0], rgb(L["ink3"])[0]), cr(rgb(D["ink"])[0], rgb(D["ink3"])[0]), "glyph step of the selected segment; kept, but below 3:1 (the edge carries the state)"),
        ("ink-3 glyph, opacity 0.7 press", "rejected", 3.0, opacity_press(L, "ink3", "plate"), opacity_press(D, "ink3", "plate"), "Profile row's active:opacity-70, not used"),
    ]
    return rows


# ---------------------------------------------------------------- spec board (GKT-04)
ANNOT = S.AMBER  # spec annotation colour (redline), outside the product palette by design: wrapped in x("annot")


def scaled(inner_html, w, h, s):
    return (f'<div style="width:{w * s}px;height:{h * s}px;position:relative;flex:none">'
            f'<div style="position:absolute;left:0;top:0;width:{w}px;height:{h}px;transform:scale({s});transform-origin:0 0">{inner_html}</div></div>')


def ground(T, inner, pad="20px", extra=""):
    return (f'<div class="gk gk-{T["id"]}" style="background:{T["void"]};border:1px solid {T["hairline"]};border-radius:4px;padding:{pad};'
            f'display:flex;flex-direction:column;gap:14px{";" + extra if extra else ""}">{inner}</div>')


def zoom3(T):
    s = 3
    ctrl = hit_row(T, "system")
    # Each box is the segment's own bounds (44 x 32, from the segment's edge, not the control's) grown by hitSlop 6
    # top and bottom: 44 x 44.
    top = SEG_TOP - SLOP
    assert top >= 0 and top + SEG_H + 2 * SLOP <= HIT_H
    zones = "".join(
        f'<div style="position:absolute;left:{(1 + i * (SEG_W + 1)) * s}px;top:{top * s}px;width:{SEG_W * s}px;height:{(SEG_H + 2 * SLOP) * s}px;'
        f'border:1.5px dashed {ANNOT};box-sizing:border-box"></div>' for i in range(3))
    body = (f'<div style="position:relative;width:{CTRL_W * s}px;height:{HIT_H * s}px">{scaled(ctrl, CTRL_W, HIT_H, s)}'
            + K.x("annot", zones) + '</div>')
    return body


def in_place(T):
    """1:1, as on Welcome: the wordmark left, the switch right, in the 358 pt content width."""
    return (f'<div style="width:358px;display:flex;align-items:center;justify-content:space-between">'
            f'{K.wordmark(T)}{hit_row(T, "system")}</div>')


def lbl(t):
    return S.mono(t, 10, S.INK3, 700, 1.68)


def anatomy_col(T):
    nm = f'{T["name"]} ({T["id"]})'
    inner = (lbl("1:1 in place, Welcome, 358 pt content width")
             + in_place(T)
             + f'<div style="height:1px;background:{T["hairline_faint"]}"></div>'
             + lbl("3x, dashed: each 32 pt segment plus hitSlop 6 top and bottom = 44 x 44 pt")
             + f'<div style="display:flex;justify-content:center;padding:6px 0">{zoom3(T)}</div>')
    return S.col(S.mono(nm, 12, S.INK, 700, 2.52) + ground(T, inner, "20px 24px"), 10, extra="flex:1;min-width:0")


STATES = [("Auto selected, at rest", "system", None), ("Light selected", "light", None), ("Dark selected", "dark", None),
          ("Pressed: finger on Dark, Auto still selected", "system", "dark")]


def states_grid():
    head = '<div></div>' + "".join(f'<div>{S.body(t, 12, S.INK2, lh=16)}</div>' for t, _, _ in STATES)
    rows = ""
    for T in K.THEMES:
        rows += f'<div style="display:flex;align-items:center">{S.mono(T["name"], 11, S.INK, 700, 2.52)}</div>'
        for _, sel, pr in STATES:
            rows += ground(T, f'<div style="display:flex;justify-content:center">{scaled(hit_row(T, sel, pr), CTRL_W, HIT_H, 2)}</div>', "6px 0", "align-items:stretch")
    return f'<div style="display:grid;grid-template-columns:96px repeat(4, minmax(0, 1fr));gap:12px 16px;align-items:stretch">{head}{rows}</div>'


def table(head, rows, cols=None):
    th = "".join(f"<th>{S.mono(h, 10, S.INK3, 700, 1.68)}</th>" for h in head)
    cg = ("<colgroup>" + "".join(f'<col style="width:{c}">' for c in cols) + "</colgroup>") if cols else ""
    tr = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<table class="t c" style="width:100%;table-layout:fixed">{cg}<thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>'


def b12(t, c=None):
    return S.body(t, 12, c or S.INK, lh=16)


def size_table():
    rows = [
        ("Control", f"{CTRL_W} x {CTRL_H} pt visible, 1 pt hairline-strong edge, radius-tag 2"),
        ("Segment", f"{SEG_W} x {SEG_H} pt, 1 pt hairline-strong divider between segments; no gaps"),
        ("Touch target", f"hitSlop {SLOP} top and bottom on each {SEG_H} pt segment = {SEG_W} x {HIT_H} pt (hitSlop grows the segment's own Pressable bounds, not the control's), no overlap (Accessibility: hitSlop, never fake margins)"),
        ("Build note", f"Keep the control's container overflow visible: overflow hidden would drop touches in the hitSlop band on iOS. Or put the hit area on a {HIT_H} pt container instead."),
        ("Place", f"Welcome only, top right on the gutter (16 pt), its {HIT_H} pt hit row centred on the wordmark's line: 57 to 101 pt from the top, clear of the status bar (47) and the title (118)"),
        ("Glyph", f"{ICON} pt lucide, stroke 2, round caps and joins (kit Icons)"),
        ("Fill", "plate; selected plate-bright; pressed plate-bright"),
        ("Glyph ink", "ink-3; selected ink. Never red, never a fill"),
        ("Selected edge", "1 pt ink-2 around the selected segment (the kit's focused-input edge, decision 19), over the control edge and dividers it meets; none when pressed or unselected"),
        ("Order", "Auto, Light, Dark (Auto first: it is the default)"),
    ]
    return table(("Part", "Spec"), [(b12(a, S.INK2), b12(b)) for a, b in rows], ("112px", None))


def icon_table():
    out = []
    for val, icon, label, short in SEGMENTS:
        sw = "".join(f'<span class="gk gk-{T["id"]}" style="display:inline-flex;width:32px;height:32px;align-items:center;justify-content:center;background:{T["plate_bright"]};border:1px solid {T["ink2"]};border-radius:2px;margin-right:6px">'
                     f'{K.ic(T, icon, "ink", "plate_bright", ICON, role="theme switch glyph, selected")}</span>' for T in K.THEMES)
        name = {"contrast": "Contrast", "sun": "Sun", "moon": "Moon"}[icon]
        out.append((f'<span style="display:flex;align-items:center">{sw}</span>', b12(short), S.mono(name, 11, S.INK, 500, 0, caps=False), b12(f'"{val}"', S.INK2)))
    t = table(("Glyph", "Choice", "lucide", "Stored"), out, ("84px", "68px", "96px", None))
    note = S.body(nwc("Contrast is lucide's half-filled circle, drawn in outline as every lucide icon is (the kit forbids filled icons). Profile's row today shows System with Monitor (a desktop screen); this switch proposes Contrast and the name Auto (open question 2 on GKT-00)."), 12, S.INK3, lh=16, raw=True)
    return S.col(t + note, 8)


def motion_block():
    w, h = 360, 72
    curve = (f'<svg width="{w + 2}" height="{h + 2}" viewBox="-1 -1 {w + 2} {h + 2}" aria-hidden="true" style="display:block">'
             f'<path d="M0 {h}H{w}" stroke="{S.HL}" stroke-width="1"/><path d="M0 0V{h}" stroke="{S.HL}" stroke-width="1"/>'
             f'<path d="M0 0C{0.22 * w:g} {h} {0.36 * w:g} {h} {w} {h}" fill="none" stroke="{S.INK}" stroke-width="2"/></svg>')
    axis = (f'<div style="display:flex;justify-content:space-between;width:{w}px">{S.mono("0 ms", 10, S.INK3, 500, 0, caps=False)}'
            f'{S.mono("120", 10, S.INK3, 500, 0, caps=False)}{S.mono("240 ms", 10, S.INK3, 500, 0, caps=False)}</div>')
    pts = [
        "Tier: Reactive (a direct response to the tap). Never on mount, and never when the phone itself changes appearance under Auto (iOS cuts; we follow).",
        "0 ms, on the tap: the selection moves at once (no sliding thumb), the select haptic fires, the preference is saved and the scheme is set. A tap on the current choice does nothing.",
        "TestFlight option, a true crossfade (drawn above): a still of the old screen fades from 1 to 0 over the new theme, duration.fast (240 ms), easing.brandOut cubic-bezier(0.22, 1, 0.36, 1), on the UI thread; the same timing as the Angle crossfade. It needs a snapshot of the old frame (for example react-native-view-shot, a native module that is not in the app today, so a TestFlight build).",
        "OTA fallback, a dip: fade to the old theme's void over duration.instant (100 ms), swap the theme, fade in from the new theme's void over duration.instant (100 ms). Existing tokens only, no new literal. Open question 3 on GKT-00.",
        "Reduce Motion, both options: an instant cut. The haptic stays (Motion rule 3).",
        "ThemeProvider restyles in place (no remount), so VoiceOver focus stays on the tapped segment.",
        "Registry: add a Theme switch row to the Motion registry in the same change, listing both: the crossfade (TestFlight) and the dip (OTA), each with its Reduce Motion cut.",
    ]
    return S.col(lbl("TestFlight option: opacity of the old frame, brand ease-out") + curve + axis + K.bullets(pts, 12), 8)


def a11y_block():
    pts = [
        'Role: the container is accessibilityRole "radiogroup", label "Appearance". Each segment: accessibilityRole "radio" and accessibilityState { checked } only (true on the current one); no selected state, which Fabric would announce as well.',
        'Labels carry the context: "Auto appearance, matches your phone", "Light appearance", "Dark appearance". iOS does not voice the radiogroup name; TalkBack does; the labels carry the context. The exact iOS wording for the radio role is to be checked on device.',
        "Swipe order: after the wordmark, before the title (it sits first on the screen's top line). The group is one stop per segment, three in all.",
        "Dynamic Type: the control has no text, so it keeps its size at every text size (glyphs are fixed 16 pt, as lucide icons are). The Welcome wordmark takes the BrandHeader cap (maxFontSizeMultiplier 1), so the top line never wraps; the title and lead grow below it and only move down, never under the switch.",
        f"Touch: hitSlop {SLOP} top and bottom on each {SEG_H} pt segment = {SEG_W} x {HIT_H} pt. Keep the container overflow visible (overflow hidden drops touches in the slop band on iOS), or put the hit area on a {HIT_H} pt container. Bold Text and Increase Contrast change nothing (no text).",
        "Selected = plate-bright surface, ink glyph and a 1 pt ink-2 edge. The edge carries the state at 3:1 or more in both themes; the surface and glyph step alone do not reach 3:1 (state cue rows in the table). This extends the kit's compact-selection pattern (Chip, OutcomeToggle) and needs a kit card. The three choices also differ by shape (half circle, sun, moon).",
    ]
    return K.bullets(pts, 12)


def contrast_tbl(rows):
    out = []
    for name, kind, floor, lp, dv, note in rows:
        def cell(v):
            bad = floor is not None and v < floor and kind == "mark"
            return S.mono(f"{v:.2f}" + (" FLAG" if bad else ""), 11, S.AMBER if bad else S.INK, 700 if bad else 500, 0, caps=False)
        fl = {"mark": "mark 3", "decor": "decor", "cue": "state cue", "rejected": "not used"}[kind]
        out.append((b12(name), b12(note, S.INK3), S.mono(fl, 10, S.INK3, 500, 0, caps=False), cell(lp), cell(dv)))
    t = table(("Pair", "Where", "Floor", "Paddock", "Void"), out, ("200px", None, "80px", "72px", "72px"))
    note = S.body("WCAG 2, alpha composited over the ground (the generator computes it the same way as the G·K tables). The selected state is carried by the 1 pt ink-2 edge (mark 3 rows); the surface and glyph steps are kept as extra cues but do not reach 3:1 on their own. The press is a surface step, not the Profile row's opacity 0.7: at 0.7 the unselected glyph would drop to the ratios in the last row.", 12, S.INK3, lh=16)
    return S.col(t + note, 8)


def spec_board(rows):
    inner = (f'<div style="box-sizing:border-box;width:{SPEC_W}px;padding:48px;display:flex;flex-direction:column;gap:30px">'
             f'{S.row(S.corner_tag("Proposed · Signup · Dec 18", "amber", 11, 26) + S.corner_tag("New kit pattern · Paddock and Void", "ink", 12, 28), 10, extra="flex-wrap: wrap")}'
             f'<div style="display:flex;flex-direction:column;gap:6px">{S.mono("Row G·K·T spec · GKT-04", 14, S.INK3, 700, 2.52)}'
             f'{S.heading("Theme switch: a compact 3-way icon segmented control", 40, S.INK, lh=46, tag="h1")}</div>'
             f'<p style="margin:0;max-width:1060px">{S.body("Auto, Light, Dark. Welcome only, top right. It writes the one theme preference that Profile > Account > Theme writes (elo-rated-theme-preference: system, light or dark). Every colour is a kit token of the theme it sits in; the dashed amber boxes are spec annotations, not product.", 16, S.INK2, lh=23)}</p>'
             + K.section("Anatomy", f'<div style="display:flex;gap:32px;align-items:flex-start">{anatomy_col(K.LIGHT)}{anatomy_col(K.DARK)}</div>')
             + K.section("States, 2x, both themes", states_grid())
             + f'<div style="display:flex;gap:32px;align-items:flex-start">'
             f'<div style="flex:0 0 420px;min-width:0">{K.section("Size and shape", size_table())}</div>'
             f'<div style="flex:0 0 380px;min-width:0">{K.section("Icons", icon_table())}</div>'
             f'<div style="flex:1;min-width:0">{K.section("Motion: theme switch", motion_block())}</div></div>'
             f'<div style="display:flex;gap:32px;align-items:flex-start">'
             f'<div style="flex:0 0 520px;min-width:0">{K.section("VoiceOver, Dynamic Type, touch", a11y_block())}</div>'
             f'<div style="flex:1;min-width:0">{K.section("Contrast, every mark and ground pair", contrast_tbl(rows))}</div></div>'
             + '</div>')
    return SPEC_W, inner


# ---------------------------------------------------------------- option card (GKT-00)
CODE_RE = re.compile(r"\b(P-SU-GKT?-[A-Za-z0-9-]+|GKT-\d\d|GK-[LD]-\d\d|jits-[0-9a-z.]+)")


def nwc(t):
    return CODE_RE.sub(r'<span style="white-space: nowrap">\1</span>', S.q(t))


def bl(items, size=13):
    return S.col("".join(f'<p style="margin:0">{S.body(nwc(i), size, S.INK2, lh=round(size * 1.4), raw=True)}</p>' for i in items), 7)


def option_card(rows):
    worst = min(min(lp, dv) for _, kind, _, lp, dv, _ in rows if kind == "mark")
    edge_worst = min(min(lp, dv) for n_, kind, _, lp, dv, _ in rows if kind == "mark" and n_.startswith("ink-2 edge"))
    cue_best = max(max(lp, dv) for _, kind, _, lp, dv, _ in rows if kind == "cue")
    inner = (f'<div style="box-sizing:border-box;width:{HC_W}px;padding:48px;display:flex;flex-direction:column;gap:24px">'
             f'{S.row(S.corner_tag("Proposed · Signup · Dec 18", "amber", 11, 26) + S.corner_tag("Option G · our kit · theme", "ink", 12, 28), 10, extra="flex-wrap: wrap")}'
             f'<div style="display:flex;flex-direction:column;gap:6px">{S.mono("Row G·K·T", 14, S.INK3, 700, 2.52)}{S.heading("Your theme, from the first screen", 48, S.INK, lh=54, tag="h1")}</div>'
             f'<p style="margin:0">{S.body("The app follows the phone by default (System). Welcome gets one small Auto / Light / Dark switch, top right, so anyone can change it in one tap before they sign up. Every other G·K screen is unchanged.", 19, S.INK, lh=27)}</p>'
             + K.section("Owner decisions, Dec 18", bl([
                 "The theme defaults to System (Auto): our best guess of what the athlete wants. Signup and the app follow it; no forced light or dark.",
                 "A very light switch on Welcome only (GKT-01 to GKT-03): Auto, Light, Dark. Selected is the kit selection treatment (plate-bright, ink glyph) plus a 1 pt ink-2 edge, never red.",
                 "A tap switches the theme at once with a short fade (crossfade or dip, open question 3; an instant cut under Reduce Motion) and saves it as the same preference Profile > Account > Theme writes: one setting, not two. Not shown on any later step.",
             ]))
             + K.section("Why top right, on Welcome only", bl([
                 "Welcome is where the athlete first judges the look, and its top line is empty beside the wordmark: the switch adds nothing to the layout.",
                 "Top right sits out of the thumb zone and far from the pinned sign-in buttons, so it never competes with the one red action.",
                 "Later steps ask about the athlete; a theme control there is noise. After signup the setting lives in Profile.",
             ]))
             + K.section("Open questions", bl([
                 "1. Athletes who never picked a theme. Recommendation: System for new installs; existing athletes with no saved preference keep Dark until they change it in Profile, because today the app forces dark before first paint (app/_layout.tsx), so for them dark is what they chose by staying. There is no way to tell a new install from an existing athlete with no saved theme (the key elo-rated-theme-preference is empty for both). Proposed: a one-time migration in this release writes 'dark' when the key is empty and a signed-in session already exists; new installs stay on System. That also fixes Profile showing System while the app is dark.",
                 "2. One name and one look. Profile says System with a monitor glyph (order Light, Dark, System, buttons); this switch says Auto with a half circle (order Auto, Light, Dark, radios). Recommend aligning Profile to this switch.",
                 "3. Crossfade or dip. A true crossfade (duration.fast 240 ms, easing.brandOut) needs a snapshot module, so a TestFlight build. The OTA fallback is a dip on existing tokens: fade to the old theme's void over duration.instant (100 ms), swap, fade in from the new theme's void over duration.instant; an instant cut under Reduce Motion (GKT-04, Motion).",
                 "Build note for 1: theme-provider restores the stored preference after the first frame (requestAnimationFrame). With System as the default, someone whose saved pick differs from the phone sees one frame of the phone's theme at launch. Restore it before first paint.",
             ]))
             + K.section("New kit pattern, needs a kit card", S.row(S.corner_tag("New", "dim", 10, 20) + S.body(
                 f"<b style=\"font-weight: 500; color: {S.INK}\">Theme switch, compact 3-way icon segmented control</b>: three 44 x 32 segments (hitSlop 6 for 44 x 44 targets), lucide Contrast, Sun and Moon at 16, a radio group named Appearance, plus a Theme switch row in the Motion registry. Selected = plate-bright surface, ink glyph and a 1 pt ink-2 edge; the edge carries the state at 3:1+; this extends the kit's compact-selection pattern (Chip/OutcomeToggle) and needs a kit card. Full spec: GKT-04.",
                 13, S.INK2, lh=18, raw=True), 8, "flex-start"))
             + K.section("Light mode QA", bl([
                 "Most screens were only checked in dark. The on-device light pass, bead jits-3eeg.12, is still open. With System as the default, a real share of athletes see Paddock on day one, so that pass should land before this ships.",
                 "Kit docs to update with it: Color.md and the README say dark is the default (dark first stays the design rule).",
             ]))
             + K.section("Contrast", S.body(nwc(f"Every glyph and the selected segment's ink-2 edge pass 3:1 in both themes (lowest {worst:.2f}:1; the edge {edge_worst:.2f}:1 or more). The selection is carried by that edge: the surface step and the ink-3 to ink glyph step are kept but stay below 3:1 on their own (at most {cue_best:.2f}:1). The Welcome text is GK-L-01 / GK-D-01's and passes. Full table: GKT-04."), 13, S.INK2, lh=18, raw=True))
             + K.section("Boards in this row", S.col("".join(S.row(S.mono(c, 11, S.INK3, 700, 1.68, extra="min-width: 64px") + S.body(t, 13, S.INK, lh=18), 10) for c, t in (
                 ("GKT-01", "Welcome, phone light, Auto (Paddock)"), ("GKT-02", "Welcome, phone dark, Auto (Void)"),
                 ("GKT-03", "Welcome, phone dark, Light picked and saved"), ("GKT-04", "Theme switch spec, both themes"))), 6))
             + '</div>')
    return HC_W, inner


# ---------------------------------------------------------------- main
def main():
    do_measure = "--no-measure" not in sys.argv
    shots = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
    if shots:
        os.makedirs(shots, exist_ok=True)
    failures = []
    K.PAIRS["light"].clear()
    K.PAIRS["dark"].clear()

    # phones
    ph = {"01": (K.LIGHT, "system"), "02": (K.DARK, "system"), "03": (K.LIGHT, "light")}
    phones = {n: welcome_with_switch(T, sel) for n, (T, sel) in ph.items()}

    gk_file = {"light": open(os.path.join(OUT, "P-SU-GK-L-01-Welcome.dc.html")).read(),
               "dark": open(os.path.join(OUT, "P-SU-GK-D-01-Welcome.dc.html")).read()}
    for n, (T, sel) in ph.items():
        base = K.phone(T, K.welcome)
        if strip_widget(phones[n]) != base:
            failures.append(f"GKT-{n}: the Welcome phone without the widget differs from GK-{T['code']}-01")
        if base not in gk_file[T["id"]]:
            failures.append(f"GKT-{n}: the regenerated GK-{T['code']}-01 phone is not in the GK board file (GK moved on; rerun gen_row_g_kit.py?)")
        if K.phone_strings(phones[n]) != K.phone_strings(base):
            failures.append(f"GKT-{n}: visible copy differs from GK-{T['code']}-01")
        labels = re.findall(r'aria-label="([^"]*)"', phones[n])
        base_labels = re.findall(r'aria-label="([^"]*)"', base)
        extra = list(labels)
        for b in base_labels:
            extra.remove(b)
        if sorted(extra) != sorted(WIDGET_LABELS):
            failures.append(f"GKT-{n}: new accessible labels {extra} are not exactly the widget's {WIDGET_LABELS}")
        bad = K.stray_colours(T, phones[n])
        if bad:
            failures.append(f"GKT-{n}: stray colours {sorted(bad)}")
    strip = lambda h: K.COLOR_RE.sub("C", re.sub(r"<!--x:\w+-->.*?<!--/x-->", "X", h, flags=re.S))
    if strip(phones["01"]).replace("gk-light", "gk-T") != strip(phones["02"]).replace("gk-dark", "gk-T"):
        failures.append("structure differs: GKT-01 (Paddock) vs GKT-02 (Void)")
    # 01 and 03 differ only in which segment is checked
    def norm_sel(h):
        h = re.sub(r'<span aria-hidden="true" style="position:absolute;left:-?\d+px;[^"]*"></span>', "EDGE", h)
        return re.sub(r'aria-checked="(true|false)"', 'aria-checked="?"', strip(h))
    if norm_sel(phones["01"]).replace("C", "") != norm_sel(phones["03"]).replace("C", ""):
        failures.append("GKT-03 differs from GKT-01 beyond the selected segment")
    for n, (T, sel) in ph.items():
        checked = re.findall(r'aria-checked="true" aria-label="([^"]*)"', phones[n])
        want = [s[2] for s in SEGMENTS if s[0] == sel]
        if checked != want:
            failures.append(f"GKT-{n}: checked segment {checked}, want {want}")
        # the selected segment carries the 1 px ink-2 edge, on its own bounds
        idx = [s[0] for s in SEGMENTS].index(sel)
        edges = re.findall(r'<span aria-hidden="true" style="position:absolute;left:(-?\d+)px;[^"]*border:1px solid ([^;]+);', phones[n])
        if edges != [(str(idx * (SEG_W + 1) - 1), T["ink2"])]:
            failures.append(f"GKT-{n}: selected edge {edges}, want one ink-2 edge at segment {idx}")
        if "overflow:hidden" in phones[n].split("<!--w-->", 1)[1].split("<!--/w-->", 1)[0]:
            failures.append(f"GKT-{n}: the switch container clips (overflow hidden drops hitSlop touches on iOS)")

    rows = widget_rows()
    spec_w, spec_inner = spec_board(rows)
    # stray colours in every themed render on the spec board (annotation segments excepted)
    for T in K.THEMES:
        for html in [in_place(T), zoom3(T)] + [hit_row(T, s, p) for _, s, p in STATES]:
            bad = K.stray_colours(T, re.sub(r"<!--x:annot-->.*?<!--/x-->", "", html, flags=re.S))
            if bad:
                failures.append(f"spec board {T['name']} render: stray colours {sorted(bad)}")

    # contrast: every text/mark pair the phones and renders use
    crow = K.contrast_rows()
    for fg, gr, kind, roles, lr, dr in crow:
        fl = K.FLOOR[kind]
        if fl is None:
            continue
        if kind in ("text", "large") and min(lr, dr) < fl:
            failures.append(f"text contrast: {fg} on {gr} {min(lr, dr):.2f} < {fl} ({', '.join(roles)})")
        if kind == "mark" and any("theme switch" in r for r in roles) and min(lr, dr) < fl:
            failures.append(f"widget mark contrast: {fg} on {gr} {min(lr, dr):.2f} < 3")
    for name, kind, floor, lp, dv, note in rows:
        if kind == "mark" and min(lp, dv) < floor:
            failures.append(f"widget mark contrast: {name} {min(lp, dv):.2f} < {floor}")
        if kind == "cue" and max(lp, dv) >= 3.0:
            failures.append(f"{name} now reaches 3:1; the boards say the surface and glyph steps stay below it")
    if not any(n_.startswith("ink-2 edge") for n_, *_ in rows):
        failures.append("contrast table lacks the ink-2 edge rows")
    for T in K.THEMES:
        for _, sel, pr in STATES:
            if sel and T["ink2"] not in hit_row(T, sel, pr):
                failures.append(f"spec board {T['name']} state {sel}: no ink-2 selected edge")

    card_w, card_inner = option_card(rows)
    T_ = {"01": "Row G·K·T 1: Welcome with the theme switch, Auto, phone in light mode (from GK-L-01, Paddock)",
          "02": "Row G·K·T 2: Welcome with the theme switch, Auto, phone in dark mode (from GK-D-01, Void)",
          "03": "Row G·K·T 3: Welcome, phone in dark mode, Light picked and saved (from GK-L-01, Paddock)"}
    codes = {"01": "GKT-01 · FROM GK-L-01 · WELCOME · AUTO", "02": "GKT-02 · FROM GK-D-01 · WELCOME · AUTO",
             "03": "GKT-03 · FROM GK-L-01 · WELCOME · LIGHT PICKED"}
    shorts = {"01": "Welcome, phone in light mode, Auto", "02": "Welcome, phone in dark mode, Auto", "03": "Welcome, phone dark, Light picked"}
    stems = {"01": "Welcome-Light-Auto", "02": "Welcome-Dark-Auto", "03": "Welcome-Light-Picked"}
    boards = [{"id": "P-SU-GKT-00-Option", "title": "Row G·K·T: theme switch on Welcome, defaults to System (option card)",
               "w": card_w, "inner": card_inner, "card": True}]
    for n in ("01", "02", "03"):
        w, inner = S.phone_board(phones[n], codes[n], shorts[n], notes_for(n), K.FIXES["01"], nowrap_codes=True)
        boards.append({"id": f"P-SU-GKT-{n}-{stems[n]}", "title": T_[n], "w": w, "inner": inner, "card": False})
    boards.append({"id": "P-SU-GKT-04-Theme-Switch-Spec", "title": "Row G·K·T 4: Theme switch spec: anatomy, states, motion, VoiceOver, contrast (Paddock and Void)",
                   "w": spec_w, "inner": spec_inner, "card": True})

    support_line = next(l for l in gk_file["light"].splitlines() if "support.js" in l)
    written = []
    for b in boards:
        style = (K.CARD_STYLE + K.gk_style()) if b["card"] else K.gk_style()
        for d in S.BAD_DASHES:
            if d in b["inner"] + b["title"]:
                failures.append(f"dash U+{ord(d):04X} in {b['id']}")
        path = os.path.join(OUT, b["id"] + ".dc.html")
        h = 2400 if b["card"] else 1400
        open(path, "w").write(S.page(b["title"], b["w"], h, b["inner"], style, K.GK_FONTS))
        if do_measure:
            mh = S.measure(path)
            if mh:
                h = mh
                open(path, "w").write(S.page(b["title"], b["w"], h, b["inner"], style, K.GK_FONTS))
            else:
                failures.append(f"could not measure {b['id']}")
        s = open(path).read()
        m = re.search(r'<div style="width: (\d+)px; height: (\d+)px;', s)
        pv = re.search(r'"\$preview":\{"width":(\d+),"height":(\d+)\}', s)
        if not (m and pv and m.groups() == pv.groups() == (str(b["w"]), str(h))):
            failures.append(f"root/preview size mismatch in {b['id']}")
        if [l for l in s.splitlines() if "support.js" in l] != [support_line]:
            failures.append(f"support.js line differs from GK-L-01 in {b['id']}")
        if any(d in s for d in S.BAD_DASHES):
            failures.append(f"dash in written file {b['id']}")
        if b["id"] == "P-SU-GKT-00-Option" and h > CARD_MAX_H:
            failures.append(f"{b['id']} is {h} px tall, over the {CARD_MAX_H} cap")
        if shots:
            S.shot(path, b["w"], h, os.path.join(shots, b["id"] + ".png"))
        written.append({"id": b["id"], "file": b["id"] + ".dc.html", "title": b["title"], "w": b["w"], "h": h})
        print(f"{b['id']}.dc.html {b['w']}x{h}")

    # ---- canvas fragment: under the G·K dark row
    gk = json.load(open(os.path.join(HERE, "canvas-fragment-gk.json")))
    g0 = json.load(open(os.path.join(HERE, "canvas-fragment.json")))
    dark_y = gk["notes"]["su-row-10"]["y"] + 280
    dark_bottom = max(v["y"] + v["h"] for v in gk["boards"].values() if v["y"] == dark_y)
    y = dark_bottom + 560
    x, xs = 0, []
    for b in written:
        xs.append(x)
        x = 720 if x == 0 else x + (470 if b["w"] == 390 else (884 if b["w"] == 804 else 1520))
    frag = {"boards": {}, "order": [], "notes": {}, "noteOrder": ["su-row-11"]}
    right = 0
    for b, bx in zip(written, xs):
        frag["boards"][b["file"]] = {"h": b["h"], "page": PAGE, "title": "Proposed (Dec 18): " + b["title"], "w": b["w"], "x": bx, "y": y}
        frag["order"].append(b["file"])
        right = max(right, bx + b["w"])
    frag["notes"]["su-row-11"] = {"kind": "title1", "maxW": right, "page": PAGE, "text": "Row G·K·T: theme switch on Welcome (defaults to System)",
                                  "w": 240, "x": 0, "y": y - 280}
    ref_note = gk["notes"]["su-row-10"]
    if sorted(frag["notes"]["su-row-11"]) != sorted(ref_note) or frag["notes"]["su-row-11"]["kind"] != ref_note["kind"]:
        failures.append("su-row-11 note shape differs from su-row-10")
    for k, v in frag["boards"].items():
        if sorted(v) != ["h", "page", "title", "w", "x", "y"]:
            failures.append(f"fragment entry {k} has keys {sorted(v)}")
    existing = [(v["x"], v["y"], v["x"] + v["w"], v["y"] + v["h"], k) for src in (g0, gk) for k, v in src["boards"].items()
                if v.get("page", PAGE) == PAGE]
    mine = [(v["x"], v["y"], v["x"] + v["w"], v["y"] + v["h"], k) for k, v in frag["boards"].items()]
    for i, a in enumerate(mine):
        for b2 in existing + mine[i + 1:]:
            if a[0] < b2[2] and b2[0] < a[2] and a[1] < b2[3] and b2[1] < a[3]:
                failures.append(f"overlap {a[4]} {b2[4]}")
    note_y = y - 280
    if note_y < max(e[3] for e in existing) + 200:
        failures.append("su-row-11 note too close to the boards above")
    txt = json.dumps(frag, ensure_ascii=False)
    if any(d in txt for d in S.BAD_DASHES):
        failures.append("dash in the fragment")
    json.dump(frag, open(os.path.join(HERE, "canvas-fragment-gkt.json"), "w"), indent=1, ensure_ascii=False)

    print("\nWidget contrast (Paddock, Void):")
    for name, kind, floor, lp, dv, note in rows:
        print(f"  {name:<34} {kind:<9} {lp:5.2f} {dv:5.2f}   [{note}]")
    print("\nAll pairs used (fg on ground, kind, Paddock, Void):")
    for fg, gr, kind, roles, lr, dr in crow:
        fl = K.FLOOR[kind]
        mark = "" if fl is None or min(lr, dr) >= fl else "  <-- below floor"
        print(f"  {K.TOKENS[fg][0]:>16} on {K.TOKENS[gr][0]:<13} {kind:<8} {lr:5.2f} {dr:5.2f}{mark}   [{', '.join(sorted(roles))[:90]}]")
    print(f"\n{len(written)} boards. G·K dark row bottom {dark_bottom}; row y {y}; su-row-11 note y {note_y}; right edge {right}.")
    if failures:
        print("\nSELF-CHECK FAILURES:")
        for f in failures:
            print("  " + f)
        sys.exit(1)
    print("Self-checks passed: colours, GK parity (layout, copy, labels), structure, board format, card cap, dashes, contrast, fragment keys, overlap.")


if __name__ == "__main__":
    main()
