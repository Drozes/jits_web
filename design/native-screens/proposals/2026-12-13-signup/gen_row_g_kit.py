#!/usr/bin/env python3
"""Row G·K for "Proposed (Dec 13 signup)": Option G (look L4 "Clean Light") redrawn on the ELO RATED design kit,
once in the light theme (Paddock) and once in the dark theme (Void). BRIEF.md, Addendum 2026-12-18.

One set of screen components, parameterised by a theme dict (LIGHT / DARK, copied from apps/mobile/lib/tokens.ts on
origin/development: lightTokens / darkTokens, kit names from design/system/project/tokens.json). Every phone in both
rows is drawn by the same function with only the theme swapped, so the two rows share structure by construction.
Same screens, order, copy and sample data as Row G (gen_row_g.py); only the skin changes.

Usage:
  python3 gen_row_g_kit.py                # writes project/P-SU-GK-*.dc.html (22 phone and option boards plus the GK-11
                                          # reference board), measures heights with headless Chrome,
                                          # writes canvas-fragment-gk.json, runs every self-check
  python3 gen_row_g_kit.py --no-measure   # single pass at fixed heights
  python3 gen_row_g_kit.py --shots DIR    # also a PNG of every board

Self-checks (the script exits non-zero if one fails):
  * stray colours: every colour inside a phone frame must be a kit token value of that phone's theme; the only
    exceptions are segments wrapped in <!--x:KIND--> ... <!--/x--> (KIND brand: Apple and Google marks and the
    Apple button; ios: the system keyboard; photo: the stand-in portrait for the athlete's Google photo);
  * fonts: Inter only at 400/500, DM Sans 400/500/700, JetBrains Mono 400/500/700, Bebas 400 (asserted in tx());
  * the board root's width/height equal $preview and the support.js line is present (every board, GK-11 included);
  * the light option card (GK-L-00) is no taller than Row G's G-00 (1853);
  * no em/en dashes (every board, GK-11 included);
  * canvas fragment: entries carry only h, page, title, w, x, y; no overlaps; the dark row starts below the light
    row (GK-11 included) with room for its note; GK-11 is last in the light row's order;
  * WCAG contrast for every text/ground and mark/ground pair the phones use, in both themes (printed, and drawn on
    the option card);
  * copy parity with Row G: the phone strings of every GK board are compared with the matching G board.

Reuses gen_signup's caption, pair board, page and measure helpers (imported, not copied) so the captions match the
G boards exactly.
"""
import html as htmllib
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen_signup as S  # noqa: E402  (its import also registers Row G into S.BOARDS; nothing is written)
import gen_row_g as G  # noqa: E402

OUT = os.path.join(HERE, "project")

# ---------------------------------------------------------------- themes (apps/mobile/lib/tokens.ts, origin/development)
# key: (kit name, light value, dark value)
TOKENS = {
    "void": ("void", "#F8FAFC", "#0D0F14"),
    "panel": ("panel", "#E8EBF0", "#13151B"),
    "plate": ("plate", "#DEE2E9", "#1E222B"),
    "plate_bright": ("plate-bright", "#D2D7E0", "#262A34"),
    "ink": ("ink", "#0D0F14", "#E8EDF2"),
    "ink2": ("ink-2", "#4B5563", "#9CA3AF"),
    "ink3": ("ink-3", "#575C68", "#8D929D"),
    "on_signal": ("on-signal", "#0D0F14", "#0D0F14"),
    "red": ("signal-red", "#E63946", "#E63946"),
    "red_text": ("signal-red-text", "#AC2B34", "#EC6A74"),
    "red_lift": ("signal-red-lift", "#F0556B", "#F0556B"),
    "negative": ("negative", "#AC2B34", "#EC6A74"),
    "gain": ("gain-green", "#116A33", "#22C55E"),
    "attention": ("attention", "#92400E", "#F59E0B"),
    "attention_rule": ("attention-rule", "rgba(146,64,14,0.6)", "rgba(245,158,11,0.7)"),
    "hairline": ("hairline", "rgba(13, 15, 20, 0.22)", "rgba(107, 114, 128, 0.45)"),
    "hairline_faint": ("hairline-faint", "rgba(13, 15, 20, 0.11)", "rgba(107, 114, 128, 0.20)"),
    "hairline_strong": ("hairline-strong", "rgba(13, 15, 20, 0.34)", "rgba(107, 114, 128, 0.62)"),
}


def theme(tid):
    i = 1 if tid == "light" else 2
    t = {k: v[i] for k, v in TOKENS.items()}
    t["id"] = tid
    t["code"] = "L" if tid == "light" else "D"
    t["name"] = "Paddock" if tid == "light" else "Void"
    return t


LIGHT, DARK = theme("light"), theme("dark")
THEMES = (LIGHT, DARK)

# ---------------------------------------------------------------- kit type (Typography.md, tokens.json)
STEPS = {"micro": (10, 13), "caption": (11, 14), "small": (12, 16), "body": (13, 17), "callout": (14, 18), "subhead": (16, 21),
         "title": (18, 22), "title-l": (20, 24), "title-xl": (22, 26), "headline": (24, 29), "headline-xl": (28, 34),
         "headline-2xl": (30, 36), "display-36": (36, 40), "display-96": (96, 106)}
TRACK = {"mark": -0.07, "normal": 0, "caps": 1.12, "caps-l": 1.68, "caps-xl": 2.52}
FAM = {"body": "Inter, sans-serif", "heading": "'DM Sans', sans-serif", "mono": "'JetBrains Mono', monospace", "display": "'Bebas Neue', sans-serif"}
ALLOWED_W = {"body": {400, 500}, "heading": {400, 500, 700}, "mono": {400, 500, 700}, "display": {400}}
GUTTER = 16

# ---------------------------------------------------------------- contrast bookkeeping
PAIRS = {"light": {}, "dark": {}}  # (fg key, ground key, kind) -> set of roles


def use(T, fg, ground, kind, role):
    """kind: text (4.5:1), large (3:1), mark (3:1), decor (decorative, no floor), disabled (exempt)."""
    PAIRS[T["id"]].setdefault((fg, ground, kind), set()).add(role)


def style_txt(T, fam, step, color, ground, w=400, caps=False, track="normal", lh=None, role="text"):
    assert w in ALLOWED_W[fam], (fam, w)
    size, line = STEPS[step]
    line = lh or line
    large = size >= 24 or (size >= 18.66 and w >= 700)
    use(T, color, ground, "large" if large else "text", role)
    tr = TRACK[track] if isinstance(track, str) else track
    s = f"font-family:{FAM[fam]};font-weight:{w};font-size:{size}px;line-height:{line}px;color:{T[color]}"
    if tr:
        s += f";letter-spacing:{tr}px"
    if caps:
        s += ";text-transform:uppercase"
    if fam == "mono":
        s += ";font-variant-numeric:tabular-nums"
    return s


def tx(T, text, fam, step, color, ground, tag="span", extra="", attrs="", **k):
    return f'<{tag}{attrs} style="margin:0;{style_txt(T, fam, step, color, ground, **k)}{";" + extra if extra else ""}">{text}</{tag}>'


def link(T, text, ground, href, w=500, step=None):
    use(T, "ink", ground, "text", "link")
    sz = f"font-size:{STEPS[step][0]}px;" if step else ""
    return (f'<a href="{href}" style="{sz}font-family:Inter,sans-serif;font-weight:{w};color:{T["ink"]};text-decoration:underline;'
            f'text-underline-offset:3px;text-decoration-thickness:1px">{text}</a>')


def x(kind, html):
    """An exception segment for the stray-colour check (brand marks, iOS keyboard, photo stand-in)."""
    return f"<!--x:{kind}-->{html}<!--/x-->"


# ---------------------------------------------------------------- lucide icons (24 grid, stroke 2, round caps)
LUCIDE = {
    "chevron-left": '<path d="m15 18-6-6 6-6"/>',
    "chevron-right": '<path d="m9 18 6-6-6-6"/>',
    "check": '<path d="M20 6 9 17l-5-5"/>',
    "trending-up": '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
    "video": '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    "star": ('<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878'
             'l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795'
             'a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>'),
    "circle-alert": '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
    "navigation": '<path d="M3 11 22 2l-9 19-2-8z"/>',
    "search": '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    "plus": '<path d="M5 12h14"/><path d="M12 5v14"/>',
    "bell": ('<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8'
             'c0 4.499-1.411 5.956-2.738 7.326"/>'),
    "camera": '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    # the kit Arena icon at rest: lucide Swords (README, Iconography)
    "swords": ('<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/>'
               '<line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/>'
               '<line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>'),
}


def ic(T, name, color, ground, size=20, sw=2, role="icon"):
    use(T, color, ground, "mark", role)
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="{T[color]}" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" style="display:block;flex:none">{LUCIDE[name]}</svg>')


# ---------------------------------------------------------------- brand marks (exceptions)
APPLE_GLYPH = G.APPLE  # {c} placeholder
GOOGLE_G = G.GOOGLE


def apple_button(T):
    """AppleSignInButton: Apple's own button, black on light, white on dark (resolved scheme), cornerRadius 4, 56 tall."""
    bg, fg = ("#000000", "#FFFFFF") if T["id"] == "light" else ("#FFFFFF", "#000000")
    return x("brand", f'<button style="width:100%;height:56px;border-radius:4px;border:0;background:{bg};color:{fg};display:flex;align-items:center;justify-content:center;gap:7px;'
                      f'font-family:-apple-system,\'SF Pro Text\',system-ui,sans-serif;font-weight:500;font-size:19px;line-height:1;letter-spacing:-0.2px">'
                      f'{APPLE_GLYPH.format(c=fg)}Continue with Apple</button>')


# ---------------------------------------------------------------- iOS chrome
def status_bar(T):
    c = T["ink"]
    return (f'<div aria-hidden="true" style="height:47px;display:flex;align-items:center;justify-content:space-between;padding:4px 26px 0 36px">'
            f'<span style="font-family:-apple-system,\'SF Pro Text\',system-ui,sans-serif;font-weight:600;font-size:16px;line-height:1;color:{c};letter-spacing:-0.2px">9:41</span>'
            f'<svg aria-hidden="true" width="70" height="13" viewBox="0 0 70 13"><g fill="{c}"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="6" width="3" height="6" rx="1"/><rect x="10" y="3.5" width="3" height="8.5" rx="1"/><rect x="15" y="1" width="3" height="11" rx="1"/></g>'
            f'<path d="M24 5.2a10 10 0 0 1 14 0M27.2 8.3a5.6 5.6 0 0 1 7.6 0" fill="none" stroke="{c}" stroke-width="1.8" stroke-linecap="round"/><circle cx="31" cy="11" r="1.4" fill="{c}"/>'
            f'<rect x="44" y="1" width="22" height="11" rx="3" fill="none" stroke="{c}" stroke-opacity=".45"/><rect x="46" y="3" width="16" height="7" rx="1.5" fill="{c}"/><rect x="67" y="4.5" width="1.6" height="4" rx=".8" fill="{c}" fill-opacity=".45"/></svg></div>')


def home_ind(T):
    return f'<div aria-hidden="true" style="position:absolute;left:128px;bottom:8px;width:134px;height:5px;border-radius:3px;background:{T["ink"]}"></div>'


KB_H = 291


def numpad(T):
    """The iOS number pad in the phone's appearance: the light keyboard on Paddock, the dark keyboard on Void (system UI)."""
    if T["id"] == "light":
        bg, key, ink, sub, home = "#D1D4DA", "#FFFFFF", "#000000", "#3C3C43", "#000000"
    else:
        bg, key, ink, sub, home = "#2A2B30", "#56575D", "#FFFFFF", "#FFFFFF", "#FFFFFF"
    keys = [("1", ""), ("2", "ABC"), ("3", "DEF"), ("4", "GHI"), ("5", "JKL"), ("6", "MNO"), ("7", "PQRS"), ("8", "TUV"), ("9", "WXYZ"), None, ("0", ""), "del"]
    ks = []
    for k in keys:
        if k is None:
            ks.append('<div></div>')
        elif k == "del":
            ks.append(f'<div style="display:flex;align-items:center;justify-content:center"><svg width="26" height="20" viewBox="0 0 26 20"><path d="M8 2h15a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 23 18H8L1.5 10z" fill="none" stroke="{ink}" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.5l7 7M19 6.5l-7 7" stroke="{ink}" stroke-width="1.6" stroke-linecap="round"/></svg></div>')
        else:
            n, lt = k
            ks.append(f'<div style="background:{key};border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1">'
                      f'<span style="font-family:-apple-system,system-ui,sans-serif;font-weight:400;font-size:25px;line-height:1;color:{ink}">{n}</span>'
                      + (f'<span style="font-family:-apple-system,system-ui,sans-serif;font-weight:600;font-size:10px;line-height:1;letter-spacing:2px;color:{sub};margin-top:2px">{lt}</span>' if lt else '') + '</div>')
    return x("ios", f'<div aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;height:{KB_H}px;background:{bg};padding:6px 6px 0">'
                    f'<div style="display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));grid-auto-rows:47px;gap:7px 6px">{"".join(ks)}</div>'
                    f'<div style="position:absolute;left:128px;bottom:8px;width:134px;height:5px;border-radius:3px;background:{home}"></div></div>')


def curly(h):
    return re.sub(r">([^<]*)<", lambda m: ">" + m.group(1).replace("'", "\u2019") + "<", h)


def root(T, body, extra=""):
    return (f'<div class="gk gk-{T["id"]}" style="flex-shrink: 0"><div style="width:390px;height:844px;position:relative;overflow:hidden;background:{T["void"]};'
            f'font-family:Inter,sans-serif;color:{T["ink"]}">{status_bar(T)}{curly(body)}{curly(extra)}</div></div>')


# ---------------------------------------------------------------- kit primitives
def nav(T, step):
    """Back chevron + WizardProgress pips (h-1 w-12 gap-2: 3.5 x 42 px, 7 px apart; signal-red done and current,
    hairline-strong upcoming, square, as wizard-progress.tsx draws them) with 4 segments + the 'N of 4' counter
    (mono micro caps, tracking-caps-xl, ink-3, as the code's 'Step N of M' line)."""
    use(T, "red", "void", "mark", "progress pip, done/current (brand chrome, decision 12)")
    use(T, "hairline_strong", "void", "decor", "progress pip, upcoming (the counter carries the step)")
    pips = "".join(f'<span style="width:42px;height:3.5px;background:{T["red"] if i < step else T["hairline_strong"]}"></span>' for i in range(4))
    return (f'<div style="height:48px;display:flex;align-items:center;padding:0 {GUTTER}px 0 6px;gap:10px">'
            f'<button aria-label="Back" style="width:44px;height:44px;border:0;background:transparent;display:flex;align-items:center;justify-content:center;padding:0">{ic(T, "chevron-left", "ink2", "void", 20, role="back chevron")}</button>'
            f'<div role="progressbar" aria-valuemin="1" aria-valuemax="4" aria-valuenow="{step}" aria-label="Signup progress" style="flex:1;display:flex;justify-content:center;gap:7px">{pips}</div>'
            + tx(T, f"{step} of 4", "mono", "micro", "ink3", "void", caps=True, track="caps-xl", extra="width:52px;text-align:right", role="step counter") + '</div>')


def title(T, t, mt=14):
    return tx(T, t, "heading", "headline-2xl", "ink", "void", tag="h1", w=700, extra=f"margin-top:{mt}px", role="screen title")


def lead(T, t, mt=7):
    return tx(T, t, "body", "subhead", "ink2", "void", tag="p", extra=f"margin-top:{mt}px", role="lead")


def label(T, t, mt=21, ground="void"):
    return tx(T, t, "mono", "micro", "ink3", ground, tag="p", w=700, caps=True, track="caps-l", extra=f"margin-top:{mt}px;margin-bottom:7px", role="section label")


def helper(T, t, mt=7, ground="void", center=False):
    c = ";text-align:center" if center else ""
    return tx(T, t, "body", "small", "ink3", ground, tag="p", extra=f"margin-top:{mt}px{c}", role="helper")


def button(T, lbl, variant="primary", icon="", disabled=False, ground="panel"):
    """elo-system Button: 56 tall, radius-button 3, DM Sans 700 callout caps tracking-caps; label in source case."""
    if variant == "primary":
        bg, bd, fg = T["red"], "0", "on_signal"
        if disabled:
            use(T, "on_signal", "red", "disabled", "disabled CTA label (opacity-disabled 0.5, exempt)")
        else:
            use(T, "red", ground, "mark", "primary CTA fill")
            use(T, "on_signal", "red", "text", "primary CTA label")
    elif variant == "secondary":
        bg, bd, fg = T["plate"], f"1px solid {T['hairline_strong']}", "ink"
        use(T, "ink", "plate", "text", "secondary button label")
    st = style_txt(T, "heading", "callout", fg, "red" if variant == "primary" else "plate", w=700, caps=True, track="caps", role="button label") if not disabled else \
        f"font-family:{FAM['heading']};font-weight:700;font-size:14px;line-height:18px;color:{T['on_signal']};letter-spacing:1.12px;text-transform:uppercase"
    dis = ' disabled aria-disabled="true"' if disabled else ""
    op = ";opacity:0.5" if disabled else ""
    return (f'<button{dis} style="width:100%;height:56px;border-radius:3px;border:{bd};background:{bg};display:flex;align-items:center;justify-content:center;gap:10px;padding:0 16px{op}">'
            f'{icon}<span style="{st}">{lbl}</span></button>')


def ghost(T, lbl, ground, color="ink", h=44):
    return (f'<button style="height:{h}px;border:0;background:transparent;padding:0 8px;display:inline-flex;align-items:center;justify-content:center">'
            + tx(T, lbl, "heading", "body", color, ground, w=700, caps=True, track="caps", role="ghost button") + '</button>')


def pinned(T, inner, bottom=0, safe=34, home=True):
    """Pinned CTA bar (new pattern): panel with a hairline top edge, gutter 16, space-4 top, safe-bottom 34."""
    use(T, "hairline", "void", "decor", "pinned bar top edge")
    return (f'<div style="position:absolute;left:0;right:0;bottom:{bottom}px;background:{T["panel"]};border-top:1px solid {T["hairline"]};'
            f'padding:14px {GUTTER}px {safe}px;display:flex;flex-direction:column;gap:10.5px">{inner}</div>' + (home_ind(T) if home else ""))


def google_button(T):
    return button(T, "Continue with Google", "secondary", icon=x("brand", GOOGLE_G))


def sign_in(T):
    return (f'<p style="margin:0;height:44px;display:flex;align-items:center;justify-content:center;{style_txt(T, "body", "body", "ink2", "panel", role="sign in line")}">Already have an account?&#160;'
            f'<a href="#signin" style="display:inline-block;padding:12px 6px;margin:0 -6px;font-family:Inter,sans-serif;font-weight:500;color:{T["ink"]};text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px">Sign in</a></p>') \
        + ("" if use(T, "ink", "panel", "text", "Sign in link") else "")


def wordmark(T):
    return tx(T, "ELO RATED", "display", "title-xl", "ink", "void", tag="p", track="mark", lh=22, role="wordmark")


def group(T, inner, mt=0, ground_fill="plate", border="hairline", extra=""):
    """Inset group (new pattern): plate, 1px hairline, radius-plate 4; rows split by hairline-faint."""
    use(T, border, "void", "decor", "group edge")
    fill = T[ground_fill] if ground_fill else "transparent"
    return f'<div style="margin-top:{mt}px;background:{fill};border:1px solid {T[border]};border-radius:4px;{extra}">{inner}</div>'


def divider(T, inset=0):
    return f'<div aria-hidden="true" style="height:1px;background:{T["hairline_faint"]};margin-left:{inset}px"></div>'


def checkbox(T, cid, on=False, invalid=False, ground="void"):
    """tos-step.tsx checkbox: h-5 w-5 (17.5 px), radius-tag, selectionSurface(on), SelectCheck 13 when ticked."""
    bg = T["plate_bright"] if on else T["plate"]
    edge = T["negative"] if invalid else T["hairline_strong"]
    if invalid:
        use(T, "negative", ground, "mark", "checkbox edge, error")
    else:
        use(T, "hairline_strong", ground, "mark", "checkbox edge (kit flag 5: below 3:1, as shipped)")
    # The check is positioned in the 17.5 px wrapper, whose box already includes the input's 1 px border (border-box),
    # so the centred offset is (17.5 - 13) / 2 = 2.25 from the outer edge (1.25 was centred on the 15.5 px content box
    # but measured from the outer edge, 1 px up and left of centre).
    off = (17.5 - 13) / 2
    chk = f'<span aria-hidden="true" style="position:absolute;left:{off:g}px;top:{off:g}px;display:flex;pointer-events:none">{ic(T, "check", "ink", "plate_bright", 13, 2.5, role="SelectCheck")}</span>' if on else ""
    extra = ' aria-invalid="true" aria-describedby="ag-msg"' if invalid else ""
    return (f'<span style="position:relative;flex:none;width:17.5px;height:17.5px;margin-top:1px">'
            f'<input type="checkbox" id="{cid}"{" checked" if on else ""}{extra} style="appearance:none;-webkit-appearance:none;position:absolute;left:0;top:0;margin:0;width:17.5px;height:17.5px;'
            f'border:1px solid {edge};border-radius:2px;background:{bg}">{chk}</span>')


def avatar_photo(T):
    """The Google photo preset as a square kit avatar (ProfileAvatar shape: radius-plate, 1px hairline), 112 px."""
    use(T, "hairline", "void", "decor", "avatar edge")
    return (f'<div style="width:112px;height:112px;border-radius:4px;overflow:hidden;border:1px solid {T["hairline"]}">'
            + x("photo", G.portrait(110, "#E3DDD5", "0")) + '</div>')


def avatar_initials(T):
    """InitialsBlock 112/36: plate-bright square, hairline-strong edge, DM Sans 700 36 ink; ProfileAvatar's camera mark."""
    use(T, "hairline_strong", "void", "decor", "avatar edge")
    cam = (f'<span aria-hidden="true" style="position:absolute;right:-7px;bottom:-7px;width:36px;height:36px;border-radius:2px;background:{T["panel"]};'
           f'border:1px solid {T["hairline_strong"]};display:flex;align-items:center;justify-content:center">{ic(T, "camera", "ink", "panel", 18, role="camera mark")}</span>')
    return (f'<button aria-label="Add photo" style="position:relative;width:112px;height:112px;padding:0;border:1px solid {T["hairline_strong"]};border-radius:4px;'
            f'background:{T["plate_bright"]};display:flex;align-items:center;justify-content:center">'
            + tx(T, "AM", "heading", "display-36", "ink", "plate_bright", w=700, role="initials") + cam + '</button>')


def selected_check(T, ground="plate_bright"):
    return ic(T, "check", "ink", ground, 14, 2.5, role="SelectCheck")


# ---------------------------------------------------------------- screens (one set, every theme)
PAD = f"padding:0 {GUTTER}px"


def welcome(T):
    def feat(icon, t, s):
        return (f'<li style="display:flex;gap:14px;align-items:flex-start">'
                f'<span style="flex:none;width:28px;display:flex;justify-content:center;padding-top:1px">{ic(T, icon, "ink", "void", 24, role="feature icon")}</span>'
                f'<span>{tx(T, t, "heading", "subhead", "ink", "void", tag="span", w=700, extra="display:block", role="feature title")}'
                f'{tx(T, s, "body", "callout", "ink2", "void", extra="display:block;margin-top:2px", role="feature line")}</span></li>')
    body = (f'<div style="padding:21px {GUTTER}px 0">' + wordmark(T)
            + title(T, "What's your number?", 28)
            + lead(T, "Every ranked match moves your rating. Sign up and get yours.", 10.5)
            + '<ul style="list-style:none;margin:28px 0 0;padding:0;display:flex;flex-direction:column;gap:17.5px">'
            + feat("trending-up", "A rating that's earned", "Every match is ranked. Win and climb.")
            + feat("video", "Every match on video", "Record it, then watch it back.")
            + feat("star", "Highlight reels", "Your wins, cut and ready to share.")
            + '</ul></div>')
    bar = pinned(T, apple_button(T) + google_button(T) + button(T, "Continue with email") + sign_in(T), safe=24)
    return body, bar


TERMS = None


def agreement(T, state=None):
    terms = ('I agree to the ' + link(T, "Terms of Service", "void", "#terms") + ' and ' + link(T, "Privacy Policy", "void", "#privacy"))
    waiver_lbl = "I accept the injury waiver and release (Section 5)"
    txt = lambda inner: tx(T, inner, "body", "callout", "ink", "void", role="consent label")
    row = lambda cid, inner, on=False, invalid=False, edge="": (
        f'<label for="{cid}" style="display:flex;gap:10.5px;align-items:flex-start;min-height:64px;padding:14px;{edge}">'
        f'{checkbox(T, cid, on, invalid)}{txt(inner)}</label>')
    if state == "error":
        use(T, "negative", "void", "mark", "missed row edge")
        grp = (row("ag1", terms, on=True) + divider(T, 42)
               + row("ag2", waiver_lbl, invalid=True, edge=f"margin:-1px;border:1px solid {T['negative']};border-radius:0 0 4px 4px"))
        msg = (f'<p id="ag-msg" role="alert" style="margin:10.5px 0 0;display:flex;align-items:center;gap:7px">'
               f'{ic(T, "circle-alert", "negative", "void", 16, role="error icon")}'
               + tx(T, "Tick both boxes to continue", "body", "callout", "negative", "void", w=500, role="error message") + '</p>')
    else:
        grp = row("ag1", terms) + divider(T, 42) + row("ag2", waiver_lbl)
        msg = ""
    waiver = (f'<div style="background:{T["plate"]};border:1px solid {T["hairline"]};border-radius:4px;padding:14px">'
              + tx(T, 'Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and <span style="white-space:nowrap">ELO RATED</span> '
                      'from claims, including for negligence. Read ' + link(T, "Section 5", "plate", "#terms-section-5") + '.', "body", "subhead", "ink", "plate", tag="p", role="waiver line")
              + '</div>')
    body = (nav(T, 1) + f'<div style="{PAD}">' + title(T, "One quick agreement")
            + lead(T, "Two checks. The full Terms are always one tap away.")
            + label(T, "Injury waiver", 24) + waiver
            + group(T, grp, 14, ground_fill=None) + msg + '</div>')
    bar = pinned(T, tx(T, "We save the version you accept and the time.", "body", "small", "ink3", "panel", tag="p", extra="text-align:center", role="saved line")
                 + button(T, "Agree and continue", disabled=True))
    return body, bar


def you(T, photo="google"):
    def r(lab, inner, top=True):
        return ((divider(T, 14) if top else "") + f'<label style="display:flex;align-items:center;min-height:52px;padding:0 14px">'
                + tx(T, lab, "body", "callout", "ink", "plate", extra="width:112px;flex:none", role="group row label") + inner + '</label>')
    inp = lambda v: (f'<input value="{v}" readonly style="border:0;outline:0;background:transparent;padding:0;width:100%;'
                     f'{style_txt(T, "body", "callout", "ink", "plate", role="group row value")}">')
    use(T, "hairline_strong", "plate", "decor", "date chip edge")
    dob = (f'<span style="flex:1"></span><button aria-label="Date of birth, Mar 14, 1996" style="height:44px;padding:0;border:0;background:transparent;display:flex;align-items:center">'
           f'<span style="display:block;height:36px;padding:0 10.5px;border-radius:2px;background:{T["plate_bright"]};border:1px solid {T["hairline_strong"]};'
           f'{style_txt(T, "mono", "callout", "ink", "plate_bright", role="date value")};line-height:34px">Mar 14, 1996</span></button>')
    if photo == "google":
        sep = f'<span aria-hidden="true" style="width:1px;height:16px;background:{T["hairline"]};align-self:center"></span>'
        block = (avatar_photo(T)
                 + f'<p style="margin:10.5px 0 0;display:flex;align-items:center;gap:6px;{style_txt(T, "body", "small", "ink3", "void", role="photo source")}">{x("brand", GOOGLE_G.replace('width="19" height="19"', 'width="14" height="14"'))}From your Google account</p>'
                 + f'<div style="display:flex;gap:7px;margin-top:3.5px">' + ghost(T, "Change photo", "void") + sep + ghost(T, "Remove", "void", "ink2") + '</div>')
    else:
        block = (avatar_initials(T)
                 + f'<div style="margin-top:10.5px">' + ghost(T, "Add photo", "void") + '</div>'
                 + helper(T, "Optional. Athletes see it in the Arena and on rankings.", 0, center=True).replace("margin:0;", "margin:0;max-width:300px;"))
    body = (nav(T, 2) + f'<div style="{PAD}">' + title(T, "About you")
            + f'<div style="display:flex;flex-direction:column;align-items:center;margin-top:21px">{block}</div>'
            + group(T, r("First name", inp("Alex"), False) + r("Last name", inp("Moreau")) + r("Date of birth", dob), 17.5)
            + helper(T, "You must be at least 18 to compete.") + '</div>')
    return body, pinned(T, button(T, "Continue"))


def your_game(T):
    def seg(t, sel):
        bg = T["plate_bright"] if sel else T["plate"]
        col = "ink" if sel else "ink2"
        g = "plate_bright" if sel else "plate"
        chk = selected_check(T) if sel else ""
        return (f'<button aria-pressed="{"true" if sel else "false"}" style="flex:1;height:44px;border-radius:2px;background:{bg};border:1px solid {T["hairline_strong"]};padding:0;display:flex;align-items:center;justify-content:center;gap:7px">'
                + chk + tx(T, t, "heading", "small", col, g, w=700, caps=True, track="caps", role="segment label") + '</button>')
    use(T, "ink2", "plate", "mark", "focused input edge (decision 19)")
    body = (nav(T, 3) + f'<div style="{PAD}">' + title(T, "Your game", 10.5)
            + label(T, "Gender", 17.5)
            + f'<div role="group" aria-label="Gender" style="display:flex;gap:7px">{seg("Male", True)}{seg("Female", False)}</div>'
            + helper(T, "Used for competition brackets.", 5.25)
            + label(T, "Weight", 17.5)
            + f'<label style="display:flex;align-items:center;gap:7px;height:52px;padding:0 14px;background:{T["plate"]};border:1px solid {T["ink2"]};border-radius:2px">'
            + f'<input value="165" readonly aria-label="Weight in pounds" style="border:0;outline:0;background:transparent;padding:0;width:2.1em;{style_txt(T, "mono", "headline-xl", "ink", "plate", w=700, role="weight value")}">'
            + f'<span aria-hidden="true" style="width:2px;height:28px;background:{T["ink"]};margin-left:-4px"></span>'
            + tx(T, "lbs", "body", "subhead", "ink3", "plate", role="unit") + '</label>'
            + helper(T, "Used for weight class matching.", 5.25)
            + label(T, 'Instagram <span style="text-transform:none;letter-spacing:0;font-family:Inter,sans-serif;font-weight:400">(optional)</span>', 17.5)
            + f'<label style="display:flex;align-items:center;height:41px;padding:0 14px;background:{T["plate"]};border:1px solid {T["hairline_strong"]};border-radius:2px">'
            + f'<input value="@alexmoreau" readonly aria-label="Instagram" style="border:0;outline:0;background:transparent;padding:0;width:100%;{style_txt(T, "body", "callout", "ink", "plate", role="input value")}"></label>'
            + '</div>')
    use(T, "hairline_strong", "plate", "decor", "input edge at rest")
    bar = pinned(T, button(T, "Continue"), bottom=KB_H, safe=10.5, home=False)
    return body, bar + numpad(T)


def gym(T):
    def row(inner, top=True, h=56, sel=False, first=False):
        if sel:
            use(T, "hairline_strong", "plate", "decor", "selected row edge")
            st = f"background:{T['plate_bright']};border:1px solid {T['hairline_strong']};margin:-1px;border-radius:{'4px 4px 0 0' if first else '0'}"
        else:
            st = ""
        return ((divider(T) if top and not sel else "") + f'<label style="position:relative;display:flex;align-items:center;gap:10.5px;min-height:{h}px;padding:7px 14px;{st}">{inner}</label>')
    city = (f'<button style="width:100%;height:52px;border:0;background:transparent;text-align:left;padding:0 14px;display:flex;align-items:center;gap:10.5px">'
            f'{ic(T, "navigation", "ink", "plate", 18, role="location icon")}' + tx(T, "Use my location", "body", "callout", "ink", "plate", w=500, role="row action") + '</button>'
            + divider(T, 14)
            + f'<label style="display:flex;align-items:center;gap:10.5px;min-height:52px;padding:0 14px">{ic(T, "check", "ink", "plate", 16, 2.5, role="filled check")}'
            + f'<input value="Toronto, ON" readonly aria-label="City" style="border:0;outline:0;background:transparent;padding:0;flex:1;min-width:0;{style_txt(T, "body", "callout", "ink", "plate", role="input value")}">'
            + tx(T, "From your location", "body", "small", "ink3", "plate", role="row meta") + '</label>')
    use(T, "hairline_strong", "void", "decor", "search field edge")
    search = (f'<label style="display:flex;align-items:center;gap:7px;height:44px;border-radius:2px;background:{T["plate"]};border:1px solid {T["hairline_strong"]};padding:0 14px;margin-bottom:10.5px">'
              f'{ic(T, "search", "ink3", "plate", 16, role="search icon")}'
              f'<input placeholder="Search gyms" aria-label="Search gyms" style="border:0;outline:0;background:transparent;padding:0;width:100%;{style_txt(T, "body", "callout", "ink", "plate", role="input value")}"></label>')
    use(T, "ink3", "plate", "text", "placeholder")
    radios = (row(f'<input type="radio" name="gym" checked style="position:absolute;opacity:0;pointer-events:none"><span style="flex:1;display:flex;flex-direction:column;gap:2px">'
                  + tx(T, "Toronto BJJ Academy", "heading", "callout", "ink", "plate_bright", w=700, role="gym name") + tx(T, "Toronto, ON", "body", "small", "ink3", "plate_bright", role="gym city")
                  + '</span>' + selected_check(T), False, 62, sel=True, first=True)
              + row('<input type="radio" name="gym" style="position:absolute;opacity:0;pointer-events:none">' + tx(T, "Free agent (no gym)", "body", "callout", "ink", "plate", extra="flex:1", role="option"))
              + divider(T)
              + f'<a href="#add-gym" style="display:flex;align-items:center;gap:10.5px;min-height:52px;padding:0 14px;text-decoration:none">{ic(T, "plus", "ink", "plate", 18, role="add icon")}'
              + tx(T, "Add a gym that isn't listed", "body", "callout", "ink", "plate", w=500, role="row action") + '</a>')
    body = (nav(T, 4) + f'<div style="{PAD}">' + title(T, "Where do you train?")
            + label(T, "City", 21) + group(T, city)
            + label(T, "Home gym", 21) + search
            + f'<div role="radiogroup" aria-label="Home gym">' + group(T, radios) + '</div></div>')
    return body, pinned(T, button(T, "Finish"))


def youre_in(T):
    use(T, "hairline", "void", "decor", "divider")
    card = (f'<div style="display:flex;gap:14px;align-items:flex-start;background:{T["plate"]};border:1px solid {T["hairline"]};border-radius:4px;padding:14px">'
            f'<span aria-hidden="true" style="width:44px;height:44px;flex:none;border-radius:2px;background:{T["plate_bright"]};border:1px solid {T["hairline_strong"]};display:flex;align-items:center;justify-content:center">{ic(T, "bell", "ink", "plate_bright", 22, role="bell")}</span>'
            f'<div>' + tx(T, "Get told when someone challenges you", "heading", "title", "ink", "plate", tag="h2", w=700, role="card title")
            + tx(T, "Turn on notifications and we'll tell you the moment a challenge comes in.", "body", "callout", "ink2", "plate", tag="p", extra="margin-top:5.25px", role="card body")
            + '</div></div>')
    body = (f'<div style="padding:49px {GUTTER}px 0">'
            + tx(T, "Your starting number", "mono", "micro", "ink3", "void", tag="p", w=700, caps=True, track="caps-l", role="meta label")
            + tx(T, "1500", "mono", "display-96", "ink", "void", tag="p", w=700, track=-3.84, extra="margin-top:3.5px", role="starting number")
            + title(T, "You're in, Alex.", 21)
            + lead(T, "Every new athlete starts at 1500. Win ranked matches and your number climbs.", 7)
            + f'<div style="height:1px;background:{T["hairline"]};margin:28px 0 21px"></div>' + card + '</div>')
    bar = pinned(T, button(T, "Turn on notifications") + f'<div style="display:flex;justify-content:center">{ghost(T, "Not now", "panel")}</div>', safe=24)
    return body, bar


def invite_welcome(T):
    banner = (f'<div role="note" style="margin-top:21px;background:{T["plate"]};border:1px solid {T["hairline"]};border-radius:4px;padding:14px;display:flex;gap:14px;align-items:flex-start">'
              f'<span aria-hidden="true" style="width:44px;height:44px;flex:none;border-radius:2px;background:{T["plate_bright"]};border:1px solid {T["hairline_strong"]};display:flex;align-items:center;justify-content:center">{ic(T, "swords", "ink", "plate_bright", 22, role="Arena icon")}</span>'
              + tx(T, '<b style="font-weight:500">Your training partner challenged you.</b> Create your account to accept.', "body", "subhead", "ink", "plate", tag="p", role="banner text")
              + '</div>')
    body = (f'<div style="padding:21px {GUTTER}px 0">' + wordmark(T) + banner
            + title(T, "What's your number?", 28)
            + lead(T, "Every ranked match moves your rating. Sign up and get yours.", 10.5) + '</div>')
    bar = pinned(T, apple_button(T) + google_button(T) + button(T, "Continue with email") + sign_in(T), safe=24)
    return body, bar


def invite_gym(T):
    use(T, "hairline_strong", "plate", "decor", "selected row edge")
    sel = (f'<label style="position:relative;display:flex;align-items:center;gap:10.5px;min-height:62px;padding:7px 14px;background:{T["plate_bright"]};border:1px solid {T["hairline_strong"]};margin:-1px;border-radius:4px 4px 0 0">'
           f'<input type="radio" name="gym" checked style="position:absolute;opacity:0;pointer-events:none"><span style="flex:1;display:flex;flex-direction:column;gap:2px">'
           + tx(T, "Join Sam at Toronto BJJ Academy", "heading", "callout", "ink", "plate_bright", w=700, role="gym name")
           + tx(T, "Toronto, ON", "body", "small", "ink3", "plate_bright", role="gym city") + '</span>' + selected_check(T) + '</label>')
    free = (divider(T) + f'<label style="position:relative;display:flex;align-items:center;gap:10.5px;min-height:56px;padding:7px 14px">'
            f'<input type="radio" name="gym" style="position:absolute;opacity:0;pointer-events:none">' + tx(T, "Free agent (no gym)", "body", "callout", "ink", "plate", extra="flex:1", role="option") + '</label>')
    other = (divider(T) + f'<a href="#other-gym" style="display:flex;align-items:center;gap:10.5px;min-height:52px;padding:0 14px;text-decoration:none">{ic(T, "search", "ink", "plate", 18, role="search icon")}'
             + tx(T, "Pick a different gym", "body", "callout", "ink", "plate", w=500, extra="flex:1", role="row action") + ic(T, "chevron-right", "ink3", "plate", 16, role="chevron") + '</a>')
    body = (nav(T, 4) + f'<div style="{PAD}">' + title(T, "Where do you train?")
            + lead(T, "If you pick a gym, your city comes from it.")
            + label(T, "Home gym", 21)
            + f'<div role="radiogroup" aria-label="Home gym">' + group(T, sel + free + other) + '</div></div>')
    return body, pinned(T, button(T, "Finish"))


def reset_password(T):
    use(T, "hairline_strong", "void", "decor", "input edge at rest")
    body = (f'<div style="height:48px;display:flex;align-items:center;padding:0 {GUTTER}px 0 6px">'
            f'<button aria-label="Back to sign in" style="width:44px;height:44px;border:0;background:transparent;display:flex;align-items:center;justify-content:center;padding:0">{ic(T, "chevron-left", "ink2", "void", 20, role="back chevron")}</button></div>'
            f'<div style="{PAD}">' + title(T, "Choose a new password")
            + lead(T, "For alex@example.com")
            + label(T, "New password", 24)
            + f'<label style="display:flex;align-items:center;height:44px;border-radius:2px;background:{T["plate"]};border:1px solid {T["hairline_strong"]};padding:0 0 0 14px">'
            + f'<input type="password" value="trainhard8" readonly aria-label="New password" style="border:0;outline:0;background:transparent;padding:0;flex:1;min-width:0;letter-spacing:2px;{style_txt(T, "body", "callout", "ink", "plate", role="input value")}">'
            + f'<span aria-label="Show password" style="display:flex">' + ghost(T, "Show", "plate").replace("padding:0 8px", "padding:0 14px") + '</span></label>'
            + helper(T, "At least 8 characters") + '</div>')
    return body, pinned(T, button(T, "Save password"))


# ---------------------------------------------------------------- self-checks
COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|(?<![\w-])(?:white|black)(?![\w-])")


def norm(c):
    c = c.lower().replace(" ", "")
    if c.startswith("#") and len(c) == 4:
        c = "#" + "".join(ch * 2 for ch in c[1:])
    return c


def stray_colours(T, phone):
    allowed = {norm(v) for k, v in T.items() if k not in ("id", "code", "name")}
    s = re.sub(r"<!--x:\w+-->.*?<!--/x-->", "", phone, flags=re.S)
    s = re.sub(r"<title>.*?</title>", "", s)
    # only attribute and style values, never copy text
    vals = re.findall(r'(?:style|fill|stroke|stop-color)="([^"]*)"', s)
    bad = set()
    for v in vals:
        for c in COLOR_RE.findall(v):
            if norm(c) not in allowed:
                bad.add(c)
    return bad


def parse_rgb(c):
    c = c.strip().lower().replace(" ", "")
    if c.startswith("#"):
        h = c[1:]
        return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)), 1.0
    m = re.match(r"rgba?\(([\d.]+),([\d.]+),([\d.]+)(?:,([\d.]+))?\)", c)
    return (float(m.group(1)), float(m.group(2)), float(m.group(3))), float(m.group(4) or 1)


def over(fg, bg):
    (f, a), (b, _) = parse_rgb(fg), parse_rgb(bg)
    return tuple(round(a * f[i] + (1 - a) * b[i]) for i in range(3))


def lum(rgb):
    c = [v / 255 for v in rgb]
    c = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def ratio(T, fg, ground):
    g = parse_rgb(T[ground])[0]
    f = over(T[fg], T[ground])
    a, b = sorted([lum(f), lum(g)], reverse=True)
    return (a + 0.05) / (b + 0.05)


FLOOR = {"text": 4.5, "large": 3.0, "mark": 3.0, "decor": None, "disabled": None}


def contrast_rows():
    """[(fg, ground, kind, roles, light ratio or None, dark ratio or None)] over the union of pairs used."""
    keys = sorted(set(PAIRS["light"]) | set(PAIRS["dark"]), key=lambda k: (list(FLOOR).index(k[2]), k[0], k[1]))
    out = []
    for k in keys:
        fg, gr, kind = k
        roles = sorted(PAIRS["light"].get(k, set()) | PAIRS["dark"].get(k, set()))
        out.append((fg, gr, kind, roles, ratio(LIGHT, fg, gr), ratio(DARK, fg, gr)))
    return out


def phone_strings(h):
    s = re.sub(r"<!--x:\w+-->", "", h).replace("<!--/x-->", "")
    s = re.sub(r'<input[^>]*value="([^"]*)"[^>]*>', r"<span>\1</span>", s)
    s = re.sub(r'<input[^>]*placeholder="([^"]*)"[^>]*>', r"<span>\1</span>", s)
    return [t.replace("\u2019", "'") for t in S.strings_of(s)]


# ---------------------------------------------------------------- boards
SCREENS = [
    # (num, file stem, G board, G screen fn, GK screen fn, short title, board title tail)
    ("01", "Welcome", "G-01", lambda: G.welcome(), lambda T: welcome(T), "Welcome",
     "Welcome: What's your number?, Apple, Google, Continue with email"),
    ("02", "Agreement", "G-02", lambda: G.agreement(), lambda T: agreement(T), "Agreement, consent layout 1",
     "One quick agreement, consent layout 1: waiver line, two unticked boxes, Agree and continue dimmed"),
    ("03", "Agreement-Error", "G-03", lambda: G.agreement("error"), lambda T: agreement(T, "error"), "Agreement, tapped without both ticks",
     "Agree and continue tapped without both ticks: negative edge on the waiver box, Tick both boxes to continue"),
    ("04", "You-Google", "G-04", lambda: G.you("google"), lambda T: you(T, "google"), "About you, Google signup",
     "About you, Google signup: the Google photo preset as a square avatar, Change photo, Remove"),
    ("05", "You-Add-Photo", "G-05", lambda: G.you("initials"), lambda T: you(T, "initials"), "About you, Apple or email signup",
     "About you, Apple or email signup: initials AM square, Add photo, optional, Continue enabled"),
    ("06", "Your-Game-Keyboard", "G-06", lambda: G.your_game(), lambda T: your_game(T), "Your game, number pad up",
     "Your game with the number pad up on weight, Continue rides above it"),
    ("07", "Where-You-Train", "G-07", lambda: G.gym(), lambda T: gym(T), "Where you train",
     "Where do you train?: Use my location, Toronto, ON, Toronto BJJ Academy picked, Free agent"),
    ("08", "Youre-In", "G-08", lambda: G.youre_in(), lambda T: youre_in(T), "You're in, push priming",
     "You're in, starting number 1500, push priming before the iOS prompt"),
    ("09", "Invite", "G-09", None, None, "Invite path: the same steps, the inviter's gym preselected",
     "Invite path: Your training partner challenged you, and Join Sam at Toronto BJJ Academy preselected"),
    ("10", "Reset-Password", "G-10", lambda: G.reset_password(), lambda T: reset_password(T), "Choose a new password",
     "Reset password: Choose a new password, Show, At least 8 characters, Save password"),
]

FIXES = {"01": (2, 3, 7), "02": (3, 5, 6), "03": (4,), "04": (1, 3, 8), "05": (1, 3, 8), "06": (3, 7, 8), "07": (3, 7, 9), "08": (11,), "09": (4, 6, 10), "10": (2,)}


def theme_line(T):
    return (f"Drawn in the {T['name']} ({T['id']}) theme with kit tokens only. Same screen, order, copy and sample data as G; "
            f"the {'dark' if T['id'] == 'light' else 'light'} twin is GK-{'D' if T['id'] == 'light' else 'L'}-NN, drawn by the same function.")


def notes_for(T, num):
    th = theme_line(T)
    n = {
        "01": [th, "Apple keeps Apple's own button (black here in light, white in dark, as AppleSignInButton follows the resolved scheme), now at the code's 4 px corner. Google is the kit secondary Button, as GoogleSignInButton ships, with G's Google mark kept. Continue with email is the one red fill.",
               "Kit changes: the title is DM Sans 700 at headline-2xl (30 px; G set 48 px Inter, which the kit scale has no text step for), button labels are DM Sans caps (source copy unchanged), the buttons ride in a pinned panel bar, the icons are lucide."],
        "02": [th, "Consent layout 1, as G: the plain-language waiver line on a plate, two unticked boxes (the shipped tos-step checkbox: 17.5 px, radius-tag, selection surface).",
               "Agree and continue is the kit Button's disabled state (opacity-disabled 0.5), not G's pink fill; it still answers a tap with GK-" + T["code"] + "-03.",
               "The step bar is WizardProgress as shipped: four square signal-red / hairline-strong pips (decision 12) plus G's N of 4 counter in mono caps."],
        "03": [th, "Kit change: the missed box and its row take the negative edge and the message is negative, because the kit's error colour is negative (FormField error); amber (attention) is reserved for draws and waiting states. G used amber.",
               "Drawn with the Terms box ticked (plate-bright, ink check, never red) and the waiver box missed. VoiceOver: the message is an alert, focus moves to the first unticked box, which reads as invalid."],
        "04": [th, "Kit change: the Google photo preset is a 112 px square at radius-plate (the kit Avatar rule, decision 6) instead of G's circle. The portrait is a neutral stand-in drawn with shapes.",
               "The name rows are an inset group on a plate; the date of birth is a plate-bright chip with the date in mono (every number is mono), 36 px tall inside a 44 px target. Change photo and Remove are ghost buttons."],
        "05": [th, "Kit change: the initials AM sit on a 112 px plate-bright square (InitialsBlock 112/36) with ProfileAvatar's square camera mark, instead of G's circle.",
               "Optional: Continue is enabled and never waits on the photo."],
        "06": [th, "Gender is a two-option segmented control built from the selection treatment (plate-bright, hairline-strong, ink check and label; never red). Weight is a FormField input in its focused state (ink-2 edge, decision 19) with the number in mono 700 at headline-xl.",
               "The " + ("light" if T["id"] == "light" else "dark") + " iOS number pad is up; Continue rides above it in the pinned bar."],
        "07": [th, "Use my location comes first; the filled city carries an ink check. Toronto BJJ Academy is selected with the kit selection surface and SelectCheck. Search gyms is the SearchSelect trigger shape."],
        "08": [th, "Kit change: 1500 is JetBrains Mono 700 at display-96 with numeral tracking (EloTile hero), not G's 112 px Inter. The push-priming block becomes a Plate with a square bell tile.",
               "Turn on notifications shows the iOS prompt; Not now (ghost) goes to Home."],
        "09": [th, "State 1: the challenge banner is a Plate with the kit Arena icon (lucide Swords at rest). State 2: Join Sam at Toronto BJJ Academy preselected with the selection surface; Pick a different gym opens the picker.",
               "Then the same Agreement, You and Your game steps as GK-" + T["code"] + "-02 to 06."],
        "10": [th, "The password field is the FormField / AuthFormField shape (plate, hairline-strong, radius-tag). Kit note: AuthFormField ships an eye icon; G's Show text toggle is kept as a ghost button.",
               "Success (not drawn): the toast Password updated, signed in, to Home. Needs elorated://reset-password routed here (bead jits-r75.12)."],
    }[num]
    return n


def phone(T, fn):
    body, extra = fn(T)
    return root(T, body, extra)


def build_phone_board(T, num, stem, gcode, gfn, kfn, short, tail):
    code_prefix = f"GK-{T['code']}-{num}"
    if num == "09":
        p1, p2 = root(T, *invite_welcome(T)), root(T, *invite_gym(T))
        w, inner = S.pair_board([("1 · Invite welcome", p1), ("2 · Gym step, invite", p2)],
                                f"{code_prefix} · FROM {gcode} · INVITE PATH", short, notes_for(T, num), FIXES[num])
        phones = [p1, p2]
    else:
        p = phone(T, kfn)
        step = {"02": " · 1 OF 4", "03": " · 1 OF 4 · ERROR", "04": " · 2 OF 4 · GOOGLE", "05": " · 2 OF 4 · APPLE OR EMAIL", "06": " · 3 OF 4 · KEYPAD",
                "07": " · 4 OF 4", "08": " · DONE", "10": " · RESET PASSWORD"}.get(num, " · WELCOME")
        w, inner = S.phone_board(p, f"{code_prefix} · FROM {gcode}{step}", short, notes_for(T, num), FIXES[num], nowrap_codes=True)
        phones = [p]
    row_name = "Row G·K Light" if T["id"] == "light" else "Row G·K Dark"
    btitle = f"{row_name} {int(num)}: {tail} (from {gcode}, {T['name']})"
    return {"id": f"P-SU-GK-{T['code']}-{num}-{stem}", "title": btitle, "w": w, "inner": inner, "phones": phones, "theme": T["id"], "g": gcode}


# ---------------------------------------------------------------- option cards (dark, like P-SU-G-00)
HC_W = 640


def short(v):
    return v.replace(" ", "").replace("0.", ".").replace(",", ",<wbr>")


def swatch(c):
    return f'<span style="display:inline-block;width:12px;height:12px;border-radius:2px;background:{c};border:1px solid {S.HLS};vertical-align:-1px;margin-right:6px"></span>'


MAPPING = [
    # (L4 / G value, role, kit token key or text, note)
    ("#FFFFFF", "Page", "void", ""),
    ("#F4F4F6", "Grouped fill, inputs, cards", "plate", ""),
    ("#E7E7EB / #EEEEF0", "Date chip, segment track, pressed", "plate_bright", "selected = plate-bright + hairline-strong + ink check"),
    ("#E3E3E8", "Group edge, dividers", "hairline", ""),
    ("#DADADF", "Row dividers inside a group", "hairline_faint", ""),
    ("#86868B / #D1D1D6", "Checkbox and control edges", "hairline_strong", "focused input edge: ink-2"),
    ("#0B0B0C", "Ink: titles, values, labels", "ink", ""),
    ("#55565D", "Lead and secondary copy", "ink2", ""),
    ("#6E6E73", "Helpers, counters, meta labels", "ink3", ""),
    ("#E63946", "The one CTA fill", "red", "unchanged"),
    ("#0B0B0C on red", "CTA label", "on_signal", ""),
    ("#F7CDD0 / #5E1A20", "Disabled CTA", None, "signal-red + on-signal at opacity-disabled 0.5"),
    ("#92400E (G-03)", "Missed-tick message and edge", "negative", "kit error colour; amber is for draws and waiting"),
    ("#0B0B0C / #E3E3E8 bar", "Step bar done / upcoming", None, "signal-red / hairline-strong pips (wizard-progress.tsx)"),
    ("none", "Pinned CTA bar", "panel", "with a 1px hairline top edge"),
]

TYPE_MAP = [
    ("Inter 700 34 large title", "DM Sans 700 headline-2xl 30/36"),
    ("Inter 700 48 Welcome title", "DM Sans 700 headline-2xl 30/36 (no larger text step)"),
    ("Inter 700 112 starting number", "JetBrains Mono 700 display-96, numeral tracking"),
    ("Inter 400 17 lead and body", "Inter 400 subhead 16/21 (lead, waiver), callout 14/18 (fields)"),
    ("Inter 600 13 caps section label", "JetBrains Mono 700 micro 10/13 caps, tracking-caps-l"),
    ("Inter 400 13 helper", "Inter 400 small 12/16"),
    ("Inter 600 17 button label", "DM Sans 700 callout 14 caps, tracking-caps"),
    ("Inter 500 13 N of 4", "JetBrains Mono micro caps, tracking-caps-xl"),
    ("Inter 600 38 weight", "JetBrains Mono 700 headline-xl 28"),
    ("Bebas wordmark 26", "Wordmark: Bebas title-xl 22, tracking-mark"),
]

SHAPE_MAP = [
    ("14 px inset groups and cards", "radius-plate 4"),
    ("12 px inputs and search", "radius-tag 2 (FormField)"),
    ("14 px buttons", "radius-button 3 (Apple button: 4, as AppleSignInButton)"),
    ("112 px circle avatar", "112 px square, radius-plate 4"),
    ("6 px checkbox", "17.5 px, radius-tag 2 (tos-step.tsx)"),
    ("24 px side padding", "gutter 16; gaps on the space scale (3.5 to 28)"),
]

NEW_PATTERNS = [
    ("Inset form group", "labelled rows on a plate with hairline-faint dividers (GK-04/05 names, GK-07 city and gym list). Closest kit parts: ListRow, FormField."),
    ("Segmented control, full width", "two 44 px options with the selection treatment and label-12 caps labels (GK-06 gender). Closest kit part: Chip (10 px label)."),
    ("Pinned bottom CTA bar", "panel, hairline top edge, gutter 16, safe-bottom 34; rides above the keyboard (every step)."),
    ("Consent block", "waiver line on a plate, then a two-row checkbox group with a group-level error line (GK-02/03)."),
    ("Group-level error line", "lucide circle-alert plus Inter 500 callout in negative under a group; FormField's error line is 12 px and per field."),
    ("Push-priming card", "Plate with a square plate-bright icon tile, a title-18 heading and a callout body (GK-08)."),
    ("Avatar 112 with photo source line", "square photo or InitialsBlock, the camera mark, Change photo / Remove / Add photo ghost buttons (GK-04/05)."),
    ("Step bar with counter", "WizardProgress pips (4) in one row with a back chevron and N of 4; the shipped WizardProgress stacks Step N of M above a label."),
]


def contrast_table(rows):
    def cell(r, kind):
        ok = r >= FLOOR[kind]
        return S.body(f"{r:.2f}" + ("" if ok else " FLAG"), 12, S.INK if ok else S.AMBER, w=500 if not ok else 400, lh=16)
    trs = []
    for fg, gr, kind, roles, lr, dr in rows:
        fl = FLOOR[kind]
        if fl is None:
            continue
        where = ", ".join(roles)
        where = where if len(where) <= 64 else where[:61].rsplit(",", 1)[0] + ", more"
        trs.append(f'<tr><td style="white-space:nowrap">{S.mono(TOKENS[fg][0], 10, S.INK, 700, 0, caps=False)} {S.body("on " + TOKENS[gr][0], 11, S.INK2, lh=15)}</td>'
                   f'<td>{S.body(where, 11, S.INK3, lh=14)}</td>'
                   f'<td class="n">{S.mono(f"{kind} {fl:g}", 10, S.INK3, 500, 0, caps=False)}</td><td class="n">{cell(lr, kind)}</td><td class="n">{cell(dr, kind)}</td></tr>')
    head = "".join(f"<th>{S.mono(h, 10, S.INK3, 700, 1.68)}</th>" for h in ("Pair", "Where", "Floor", "Paddock", "Void"))
    decor = [f"{TOKENS[fg][0]} on {TOKENS[gr][0]} {lr:.2f} / {dr:.2f}" for fg, gr, kind, roles, lr, dr in rows if FLOOR[kind] is None and kind == "decor"]
    note = S.body("Decorative only, no floor (a label, value or fill carries the meaning): " + "; ".join(decor)
                  + ". The disabled CTA label (on-signal on signal-red at opacity 0.5) is exempt as a disabled control.", 12, S.INK3, lh=16)
    return S.col(f'<table class="t c" style="width:100%"><thead><tr>{head}</tr></thead><tbody>{"".join(trs)}</tbody></table>' + note, 8)


def map_table():
    head = "".join(f"<th>{S.mono(h, 10, S.INK3, 700, 1.68)}</th>" for h in ("Role, G (L4) value", "Kit token", "Paddock", "Void"))
    trs = []
    for v, role, key, note in MAPPING:
        left = S.body(role, 12, S.INK, lh=16) + "<br>" + S.mono(v, 10, S.INK3, 400, 0, caps=False)
        if key:
            tok = S.mono(TOKENS[key][0], 11, S.INK, 700, 0, caps=False) + (("<br>" + S.body(note, 11, S.INK3, lh=14)) if note else "")
            lv, dv = TOKENS[key][1], TOKENS[key][2]
            lc = f'<span>{swatch(lv)}{S.mono(short(lv), 10, S.INK2, 400, 0, caps=False, raw=True)}</span>'
            dc = f'<span>{swatch(dv)}{S.mono(short(dv), 10, S.INK2, 400, 0, caps=False, raw=True)}</span>'
            trs.append(f"<tr><td>{left}</td><td>{tok}</td><td>{lc}</td><td>{dc}</td></tr>")
        else:
            trs.append(f'<tr><td>{left}</td><td colspan="3">{S.body(note, 12, S.INK, lh=16)}</td></tr>')
    cols = '<colgroup><col style="width:176px"><col style="width:136px"><col><col></colgroup>'
    return f'<table class="t c" style="width:100%;table-layout:fixed">{cols}<thead><tr>{head}</tr></thead><tbody>{"".join(trs)}</tbody></table>'


def two_col(rows, h1, h2):
    head = f"<th>{S.mono(h1, 10, S.INK3, 700, 1.68)}</th><th>{S.mono(h2, 10, S.INK3, 700, 1.68)}</th>"
    trs = "".join(f'<tr><td>{S.body(a, 12, S.INK2, lh=16)}</td><td>{S.body(b, 12, S.INK, lh=16)}</td></tr>' for a, b in rows)
    return f'<table class="t c" style="width:100%"><thead><tr>{head}</tr></thead><tbody>{trs}</tbody></table>'


def section(t, inner):
    return f'<div style="display:flex;flex-direction:column;gap:10px">{S.mono(t, 11, S.INK3, 700, 2.52)}{inner}</div>'


GK_CODE_RE = re.compile(r"\b(P-SU-GK-[A-Za-z0-9-]+|GK-[LD]-\d\d|GK-\d\d)\b")


def nwc(t):
    """Escape t and keep board codes (GK-L-00, GK-11, P-SU-GK-11-Reference) from breaking at a hyphen."""
    return GK_CODE_RE.sub(r'<span style="white-space: nowrap">\1</span>', S.q(t))


def bullets(items, size=14, codes=False):
    return S.col("".join(f'<p style="margin:0">{S.body(nwc(i) if codes else i, size, S.INK2, lh=round(size * 1.4), raw=codes)}</p>' for i in items), 7)


def screens_list(code):
    rows = [(f"GK-{code}-{n}", f'{S.q(short)} <span style="white-space: nowrap">(from {g})</span>') for n, _, g, _, _, short, _ in SCREENS]
    return S.col("".join(S.row(S.mono(c, 11, S.INK3, 700, 1.68, extra="min-width: 76px") + S.body(t, 14, S.INK, lh=19, raw=True), 10) for c, t in rows), 6)


REF_ID = "P-SU-GK-11-Reference"
REF_CODE = "GK-11"
REF_W = 1440
L00_MAX_H = 1853  # Row G's G-00 option card height: the light option card must not be taller


def checkbox_flag():
    """The one mark below its floor, the kit's own: (Paddock ratio, Void ratio, ink-3 Paddock, ink-3 Void)."""
    return (ratio(LIGHT, "hairline_strong", "void"), ratio(DARK, "hairline_strong", "void"),
            ratio(LIGHT, "ink3", "void"), ratio(DARK, "ink3", "void"))


def contrast_line(flags):
    if not flags:
        return "Every text and mark pair passes its floor in both themes. Full table: " + REF_CODE + "."
    lp, dp, ip, idk = checkbox_flag()
    return (f"Every text pair passes 4.5:1 (3:1 large) in both themes. One flag, the kit's own and drawn AS SHIPPED in tos-step.tsx "
            f"and selection.tsx: the unticked checkbox edge (hairline-strong on void) is {lp:.2f}:1 Paddock, {dp:.2f}:1 Void, below the 3:1 mark "
            f"floor. Moving it to an ink-3 edge ({ip:.2f} Paddock, {idk:.2f} Void) is a kit and code decision, not made here. Full table: {REF_CODE}.")


def kept_list():
    return bullets([
        "Screens, order, copy (verbatim, source case) and sample data; the 4-step flow with one N of 4 counter on every step.",
        "Pinned CTA, Continue above the number pad, consent layout 1 with two unticked boxes under the visible waiver line, the never-silent error, Google photo preset and Add photo, location first, push priming on You're in, the invite path, reset password.",
        "Red only on the one action per screen; Apple and Google keep their brand marks; light keyboard on Paddock, dark keyboard on Void."], 13)


def colour_list(strays):
    return bullets([
        "Every colour inside the phones is a kit token of that phone's theme (checked by the generator). Exceptions, by design: Apple's button and glyph (#000000 / #FFFFFF), the Google mark's four brand colours, the iOS keyboard (system UI) and the stand-in portrait for the athlete's Google photo (media)."
        + (" Strays found: " + ", ".join(sorted(strays)) if strays else " No strays."), "Not on-media: nothing here sits over camera, video or a photo."], 13)


def light_card(crow, flags, strays):
    """Short option card (capped at Row G's G-00 height). The full tables live on the reference board, GK-11."""
    inner = (f'<div style="box-sizing: border-box; width: {HC_W}px; padding: 48px; display: flex; flex-direction: column; gap: 26px">'
             f'{S.row(S.corner_tag("Proposed · Signup · Dec 18", "amber", 11, 26) + S.corner_tag("Option G · our kit · Paddock", "ink", 12, 28), 10, extra="flex-wrap: wrap")}'
             f'<div style="display: flex; flex-direction: column; gap: 6px">{S.mono("Row G·K Light", 14, S.INK3, 700, 2.52)}{S.heading("Option G on our kit", 52, S.INK, lh=58, tag="h1")}</div>'
             f'<p style="margin: 0">{S.body("Option G, the owner pick, redrawn with the ELO RATED design kit only, in the light theme (Paddock). Same ten screens, same order, same copy, same sample data and the same UX. Only the skin changes.", 20, S.INK, lh=28)}</p>'
             + bullets(["Both themes come from one generator (gen_row_g_kit.py): every screen is one function called with the light or the dark token set, so Row G·K Dark is the same structure with the same token names. Values come from apps/mobile/lib/tokens.ts (code wins over docs).",
                        "The signup no longer needs a light-only palette: it follows the app theme (dark by default, light when the athlete picks it)."], 15)
             + section("Changed by the kit, and why", bullets([
                 "Titles are DM Sans 700 at 30 px (the largest text step); G's 34 and 48 px Inter titles are not on the scale, and Inter 600/700 are not shipped faces.",
                 "Button labels are DM Sans caps (the Button's style); the copy is written in sentence case so VoiceOver reads words.",
                 "Corners are sharp (2, 3, 4 px): no 14 px iOS groups. Avatars are squares (decision 6), not circles.",
                 "The disabled CTA is the kit's one disabled style (opacity 0.5), not G's pink fill.",
                 "The step bar is red pips, as WizardProgress ships them (decision 12, open); G drew ink segments.",
                 "The missed-tick state is negative (the kit's error colour), not amber: the kit keeps amber for draws, pressure and waiting.",
                 "Every number is mono: 1500 in JetBrains Mono at display-96, the weight and the date of birth in mono.",
                 "Grouped content sits on plate, not near-white, so the page reads as surfaces stepping (light steps darker)."], 13))
             + section("New patterns, each needs a kit card", S.col("".join(S.row(S.corner_tag("New", "dim", 10, 20) + S.body(f"<b style=\"font-weight: 500; color: {S.INK}\">{a}</b>: {b}", 13, S.INK2, lh=18, raw=True), 8, "flex-start") for a, b in NEW_PATTERNS), 8))
             + section("Contrast, both themes", S.body(nwc(contrast_line(flags)), 13, S.INK2, lh=18, raw=True))
             + section("Full tables", S.body(nwc(f"L4 value to kit token mapping, type, shape and spacing, kept from G, the colour check and the full contrast table "
                                                 f"(both themes) are on the reference board {REF_CODE} at the end of this row ({REF_ID})."), 13, S.INK2, lh=18, raw=True))
             + '</div>')
    return HC_W, inner


def ref_board(crow, strays):
    """GK-11: the full tables moved off the light option card, laid out side by side at 1440."""
    pad = 48
    inner = (f'<div style="box-sizing: border-box; width: {REF_W}px; padding: {pad}px; display: flex; flex-direction: column; gap: 28px">'
             f'{S.row(S.corner_tag("Proposed · Signup · Dec 18", "amber", 11, 26) + S.corner_tag("Option G · our kit · Paddock and Void", "ink", 12, 28), 10, extra="flex-wrap: wrap")}'
             f'<div style="display: flex; flex-direction: column; gap: 6px">{S.mono("Row G·K reference · " + REF_CODE, 14, S.INK3, 700, 2.52)}'
             f'{S.heading("L4 to kit mapping, type, shapes and contrast", 40, S.INK, lh=46, tag="h1")}</div>'
             f'<p style="margin: 0; max-width: 1040px">{S.body(nwc("The full tables behind the Row G·K option cards (GK-L-00 Paddock, GK-D-00 Void). Every value comes from apps/mobile/lib/tokens.ts on origin/development; token names are the same in both themes, only values change. Contrast is WCAG 2, alpha composited over the ground."), 16, S.INK2, lh=23, raw=True)}</p>'
             f'<div style="display: flex; flex-direction: row; gap: 32px; align-items: flex-start">'
             f'<div style="flex: 0 0 620px; min-width: 0">{section("L4 value to kit token", map_table())}</div>'
             f'<div style="flex: 1; min-width: 0">{section("Contrast, both themes (WCAG 2, alpha composited)", contrast_table(crow))}</div></div>'
             f'<div style="display: flex; flex-direction: row; gap: 32px; align-items: flex-start">'
             f'<div style="flex: 0 0 540px; min-width: 0">{section("Type", two_col(TYPE_MAP, "G (L4)", "Kit"))}</div>'
             f'<div style="flex: 0 0 390px; min-width: 0">{section("Shape and spacing", two_col(SHAPE_MAP, "G (L4)", "Kit"))}</div>'
             f'<div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 24px">{section("Kept from G", kept_list())}{section("Colour check", colour_list(strays))}</div></div>'
             + '</div>')
    return REF_W, inner


def dark_card(flags):
    inner = (f'<div style="box-sizing: border-box; width: {HC_W}px; padding: 48px; display: flex; flex-direction: column; gap: 26px">'
             f'{S.row(S.corner_tag("Proposed · Signup · Dec 18", "amber", 11, 26) + S.corner_tag("Option G · our kit · Void", "ink", 12, 28), 10, extra="flex-wrap: wrap")}'
             f'<div style="display: flex; flex-direction: column; gap: 6px">{S.mono("Row G·K Dark", 14, S.INK3, 700, 2.52)}{S.heading("Option G on our kit, dark", 52, S.INK, lh=58, tag="h1")}</div>'
             f'<p style="margin: 0">{S.body("The same ten screens as Row G·K Light, drawn by the same functions with the dark token set (Void). This is how the signup looks for most athletes: the app opens dark.", 20, S.INK, lh=28)}</p>'
             + bullets([f"Changed items and new patterns: see the Row G·K Light card (GK-L-00). Mapping, type, shape, kept from G, the colour check and the full contrast table: see the reference board {REF_CODE} ({REF_ID}). Token names are identical; only values change.",
                        "Apple's button turns white with a black label (AppleSignInButton follows the resolved scheme). The iOS status bar and number pad are drawn dark.",
                        "Dark flags: " + ("; ".join(flags) if flags else "none beyond the kit's own hairline flag.")], 15, codes=True)
             + section("Screens, left to right", screens_list("D"))
             + '</div>')
    return HC_W, inner


# ---------------------------------------------------------------- write
GK_FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;700'
            '&family=Inter:wght@400;500&family=JetBrains+Mono:wght@400;500;700&display=swap">')


def gk_style():
    return (".gk,.gk *{box-sizing:border-box}.gk button,.gk input{font:inherit;color:inherit;margin:0}.gk button{cursor:pointer}"
            ".gk a:hover{opacity:.7}"
            f".gk-light input::placeholder{{color:{LIGHT['ink3']};opacity:1}}.gk-dark input::placeholder{{color:{DARK['ink3']};opacity:1}}")


CARD_STYLE = S.MAP_STYLE + (".t.c th,.t.c td{padding: 6px 10px; text-align: left}.t.c td{white-space: normal}"
                            ".t.c td.n{white-space: nowrap; text-align: right}")


def main():
    do_measure = "--no-measure" not in sys.argv
    shots = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
    if shots:
        os.makedirs(shots, exist_ok=True)
    failures = []

    boards = []
    for T in THEMES:
        for spec in SCREENS:
            boards.append(build_phone_board(T, *spec))

    # self-check: stray colours
    strays_all = set()
    for b in boards:
        T = LIGHT if b["theme"] == "light" else DARK
        for p in b["phones"]:
            bad = stray_colours(T, p)
            if bad:
                failures.append(f"stray colours in {b['id']}: {sorted(bad)}")
                strays_all |= bad
    # self-check: dark and light phones share structure (identical once colours are stripped)
    strip = lambda h: COLOR_RE.sub("C", re.sub(r"<!--x:\w+-->.*?<!--/x-->", "X", h, flags=re.S))
    for n in range(len(SCREENS)):
        lb, db = boards[n], boards[n + len(SCREENS)]
        for pl, pd in zip(lb["phones"], db["phones"]):
            if strip(pl).replace("gk-light", "gk-T") != strip(pd).replace("gk-dark", "gk-T"):
                failures.append(f"structure differs: {lb['id']} vs {db['id']}")
    # self-check: copy parity with Row G
    parity = []
    for (num, stem, gcode, gfn, kfn, short, tail), b in zip(SCREENS, boards[:len(SCREENS)]):
        if num == "09":
            g_ph = [G.root(*G.invite_welcome()), G.root(*G.invite_gym())]
        else:
            g_ph = [G.root(*gfn())]
        for gp, kp in zip(g_ph, b["phones"]):
            gs, ks = phone_strings(gp), phone_strings(kp)
            if re.sub(r"\s+", "", "".join(gs)) != re.sub(r"\s+", "", "".join(ks)):
                parity.append((b["id"], [s for s in gs if s not in ks], [s for s in ks if s not in gs]))

    crow = contrast_rows()
    flags = []
    for fg, gr, kind, roles, lr, dr in crow:
        fl = FLOOR[kind]
        if fl is None:
            continue
        for tname, r in (("Paddock", lr), ("Void", dr)):
            if r < fl:
                flags.append(f"{TOKENS[fg][0]} on {TOKENS[gr][0]} {r:.2f}:1 in {tname} ({', '.join(roles)})")
    text_fail = [f for f, (fg, gr, kind, roles, lr, dr) in zip(range(len(crow)), crow) if kind in ("text", "large") and min(lr, dr) < FLOOR[kind]]
    if text_fail:
        failures.append("text contrast below floor: " + "; ".join(f"{crow[i][0]} on {crow[i][1]}" for i in text_fail))
    dark_flags = [f for f in flags if "in Void" in f]

    cards = [
        {"id": "P-SU-GK-L-00-Option", "title": "Row G·K Light: Option G on our kit, Paddock theme", "theme": "light", "card": light_card(crow, flags, strays_all)},
        {"id": "P-SU-GK-D-00-Option", "title": "Row G·K Dark: Option G on our kit, Void theme", "theme": "dark", "card": dark_card(dark_flags)},
        {"id": REF_ID, "title": "Row G·K reference: L4 to kit mapping, type, shapes and contrast (Paddock and Void)", "theme": "ref",
         "card": ref_board(crow, strays_all)},
    ]
    for c in cards:
        c["w"], c["inner"] = c["card"]
        c["phones"] = []

    written = []
    # write order = canvas order: light row (L-00 to L-10), the reference board at the end of the light row, then the dark row
    for b in cards[:1] + boards[:len(SCREENS)] + cards[2:] + cards[1:2] + boards[len(SCREENS):]:
        is_card = b["id"].endswith("-00-Option") or b["id"] == REF_ID
        style = CARD_STYLE if is_card else gk_style()
        assert not any(d in b["inner"] + b["title"] for d in S.BAD_DASHES), f"dash in {b['id']}"
        path = os.path.join(OUT, b["id"] + ".dc.html")
        h = 2400 if is_card else 1400
        open(path, "w").write(S.page(b["title"], b["w"], h, b["inner"], style, GK_FONTS))
        if do_measure:
            mh = S.measure(path)
            if mh:
                h = mh
                open(path, "w").write(S.page(b["title"], b["w"], h, b["inner"], style, GK_FONTS))
        s = open(path).read()
        m = re.search(r'<div style="width: (\d+)px; height: (\d+)px;', s)
        pv = re.search(r'"\$preview":\{"width":(\d+),"height":(\d+)\}', s)
        if not (m and pv and m.groups() == pv.groups() == (str(b["w"]), str(h))):
            failures.append(f"root/preview size mismatch in {b['id']}")
        if '<script src="./support.js"></script>' not in s:
            failures.append(f"support.js line missing in {b['id']}")
        if shots:
            S.shot(path, b["w"], h, os.path.join(shots, b["id"] + ".png"))
        if b["id"] == "P-SU-GK-L-00-Option" and h > L00_MAX_H:
            failures.append(f"{b['id']} is {h} px tall, over the {L00_MAX_H} px cap (Row G's G-00)")
        written.append({"id": b["id"], "file": b["id"] + ".dc.html", "title": b["title"], "theme": b["theme"], "w": b["w"], "h": h})
        print(f"{b['id']}.dc.html {b['w']}x{h}")

    # canvas fragment: Row G's x positions, light row at 17300, dark row below the tallest light board + 560
    g_frag = json.load(open(os.path.join(HERE, "canvas-fragment.json")))
    gx = {k.split("-")[3]: v["x"] for k, v in g_frag["boards"].items() if k.startswith("P-SU-G-")}
    page = g_frag["page"]["id"]
    # The reference board sits at the end of the light row: Row G's last board ends at 5364 + 390 = 5754, so x 5834 (80 gap).
    gx["11"] = 5834
    light = [b for b in written if b["theme"] in ("light", "ref")]
    dark = [b for b in written if b["theme"] == "dark"]
    y_l = 17300
    y_d = y_l + max(b["h"] for b in light) + 560
    frag = {"boards": {}, "order": [], "notes": {}, "noteOrder": ["su-row-9", "su-row-10"]}
    for rowb, y, nid, text in ((light, y_l, "su-row-9", "Row G·K Light: Option G on our design kit (Paddock)"),
                               (dark, y_d, "su-row-10", "Row G·K Dark: Option G on our design kit (Void)")):
        right = 0
        for b in rowb:
            num = "11" if b["id"] == REF_ID else b["id"].split("-")[4]
            bx = gx[num]
            # live canvas entries carry exactly these keys (no is_interactive)
            frag["boards"][b["file"]] = {"h": b["h"], "page": page, "title": "Proposed (Dec 18): " + b["title"], "w": b["w"], "x": bx, "y": y}
            frag["order"].append(b["file"])
            right = max(right, bx + b["w"])
        frag["notes"][nid] = {"kind": "title1", "maxW": right, "page": page, "text": text, "w": 240, "x": 0, "y": y - 280}
    # overlap check within the fragment and against Row G (ends at y 16812)
    rects = [(v["x"], v["y"], v["x"] + v["w"], v["y"] + v["h"], k) for k, v in frag["boards"].items()]
    for k, v in frag["boards"].items():
        if sorted(v) != ["h", "page", "title", "w", "x", "y"]:
            failures.append(f"fragment entry {k} has keys {sorted(v)}")
    light_bottom = max(v["y"] + v["h"] for v in frag["boards"].values() if v["y"] == y_l)
    if frag["notes"]["su-row-10"]["y"] < light_bottom + 200:
        failures.append(f"su-row-10 note at {frag['notes']['su-row-10']['y']} is too close to the light row bottom {light_bottom}")
    if REF_ID + ".dc.html" not in frag["boards"] or frag["order"].index(REF_ID + ".dc.html") != len(light) - 1:
        failures.append("reference board missing or not last in the light row order")
    for i, a in enumerate(rects):
        if a[1] < 16812 + 280:
            failures.append(f"{a[4]} starts above the Row G bottom plus a note")
        for b2 in rects[i + 1:]:
            if a[0] < b2[2] and b2[0] < a[2] and a[1] < b2[3] and b2[1] < a[3]:
                failures.append(f"overlap {a[4]} {b2[4]}")
    json.dump(frag, open(os.path.join(HERE, "canvas-fragment-gk.json"), "w"), indent=1, ensure_ascii=False)

    print("\nContrast (fg on ground, kind, Paddock, Void):")
    for fg, gr, kind, roles, lr, dr in crow:
        fl = FLOOR[kind]
        mark = "" if fl is None or min(lr, dr) >= fl else "  <-- below floor"
        print(f"  {TOKENS[fg][0]:>16} on {TOKENS[gr][0]:<13} {kind:<8} {lr:5.2f} {dr:5.2f}{mark}   [{', '.join(roles)[:80]}]")
    print("\nCopy parity with Row G:", "identical" if not parity else "")
    for bid, only_g, only_k in parity:
        print(f"  {bid}: only in G {only_g}; only in GK {only_k}")
    print(f"\n{len(written)} boards. Light row y {y_l} (bottom {light_bottom}), dark row y {y_d}, su-row-10 note y {y_d - 280}.")
    if failures:
        print("\nSELF-CHECK FAILURES:")
        for f in failures:
            print("  " + f)
        sys.exit(1)
    print("Self-checks passed: colours, structure parity, sizes (L-00 cap), board format, dashes, text contrast, layout, fragment keys.")


if __name__ == "__main__":
    main()
