"""Row G for "Proposed (Dec 13 signup)": look L4 "Clean Light" on the Dec 13 flow (BRIEF.md, Addendum 2026-12-15).

Not run on its own: gen_signup.py imports this module and calls register(<gen_signup module>), which adds the
G boards to its BOARDS list. Run `python3 gen_signup.py` (or `--shots DIR`) to write them. `python3 gen_row_g.py`
only runs check_l4_match(), which compares the reused phones with the L4 boards on disk.

The phone screens are drawn with the L4 generator's own components, copied verbatim (2026-12-15) from
../2026-12-15-signup-looks/generators/l3l4/l4.py and common.py, so the G phones match L4 exactly. Copying (not
importing) keeps this folder's output stable if the looks folder changes later. The only differences from L4:
  * screen() returns the phone's root div, wrapped in <div class="l4">, instead of a whole document; L4's page CSS
    is scoped under .l4 (L4_STYLE) so it cannot reach the dark caption under each phone;
  * you() draws the date of birth button 36 px tall inside a 44 px tap area (L4-03 drew a 36 px button), so every
    target on these phones is at least 44 px;
  * everything new (G-03, G-05, G-09, G-10) is built from the same components and tokens.
check_l4_match() proves the unchanged phones (G-01, G-02, G-06, G-07, G-08) are byte-identical to L4's root divs.

Each phone board is the 390 x 844 phone with gen_signup's dark caption block under it (board width 390,
height = phone + caption), like every other P-SU phone board. G-00 is gen_signup's header_card().
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
L4_PROJECT = os.path.normpath(os.path.join(HERE, "..", "2026-12-15-signup-looks", "project"))

# ---------------------------------------------------------------- copied from generators/l3l4/common.py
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
I_SEARCH = "M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.5 15.5 20 20"
I_CAM = "M4 8h3.5l1.8-2.5h5.4L16.5 8H20v11H4zM12 10.5a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6z"
# new for Row G, drawn in the same 24-unit stroke style
I_ALERT = "M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM12 8v5M12 16.2v.3"
I_CHEV_R = "M9 5l7 7-7 7"
I_SWORDS = "M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M14.5 6.5 18 3h3v3l-3.5 3.5M5 14l4 4M7 17l-3 3M3 19l2 2"


def portrait(size, bg="#D6C8B4", radius="0", shoulders="#55667A", neck="#A47C61", face="#B68A6C", hair="#3A2E27"):
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 120 120" style="display:block;border-radius:{radius}">'
            f'<rect width="120" height="120" fill="{bg}"/><path d="M12 120c4-25 23-37 48-37s44 12 48 37z" fill="{shoulders}"/>'
            f'<rect x="51" y="64" width="18" height="22" rx="8" fill="{neck}"/><ellipse cx="60" cy="51" rx="20" ry="23" fill="{face}"/>'
            f'<path d="M39 49c-2-18 9-28 21-28 13 0 24 9 22 27-4-8-11-12-22-12-10 0-17 5-21 13z" fill="{hair}"/></svg>')


def numpad(bg="#D1D4DA", key="#FFFFFF", ink="#000000", sub="#3C3C43", home="#0B0B0C"):
    rows = [("1", ""), ("2", "ABC"), ("3", "DEF"), ("4", "GHI"), ("5", "JKL"), ("6", "MNO"), ("7", "PQRS"), ("8", "TUV"), ("9", "WXYZ"), None, ("0", ""), "del"]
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


# ---------------------------------------------------------------- copied from generators/l3l4/l4.py
BG = "#FFFFFF"; INK = "#0B0B0C"; INK2 = "#55565D"; INK3 = "#6E6E73"; LINE = "#E3E3E8"; DIVF = "#DADADF"; FILL = "#F4F4F6"; CTRL = "#86868B"
RED = "#E63946"; ONRED = "#0B0B0C"; DIM = "#F7CDD0"; ONDIM = "#5E1A20"
# new for Row G: attention (not error) for the consent error state. The light theme's attention token, amber-800,
# 7.1:1 on white and 6.5:1 on FILL (Dec 13's dark amber is too light for text on white).
ATTN = "#92400E"

# L4's page CSS (l4.py CSS), scoped under .l4 so it styles only the phone, never the dark P-SU caption.
L4_STYLE = (f".l4,.l4 *{{box-sizing:border-box}}"
            f".l4 a{{color:{INK};text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}}.l4 a:hover{{color:#3A3A3F}}"
            f".l4 button,.l4 input{{font-family:Inter,sans-serif}}"
            f".l4 button{{cursor:pointer}}"
            f".l4 input::placeholder{{color:{INK3};opacity:1}}"
            f".l4 .lt{{font-weight:700;letter-spacing:-0.022em;font-optical-sizing:auto;text-wrap:balance}}")
# gen_signup's fonts plus L4's variable Inter (opsz 14..32, wght 400..800). Same link shape as FONTS in gen_signup.py.
G_FONTS = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;700'
           '&family=Inter:opsz,wght@14..32,400..800&family=JetBrains+Mono:wght@400;500;700&display=swap">')


def curly(html):
    return re.sub(r">([^<]*)<", lambda m: ">" + m.group(1).replace("'", "’") + "<", html)


def root(body, extra=""):
    """l4.screen() without the document: the phone's 390 x 844 root div."""
    return (f'<div style="width:390px;height:844px;position:relative;overflow:hidden;background:{BG};font-family:Inter,sans-serif;color:{INK}">'
            f'{status_bar(INK)}{curly(body)}{curly(extra)}</div>')


def screen(body, extra=""):
    return f'<div class="l4" style="flex-shrink: 0">{root(body, extra)}</div>'


def nav(step):
    segs = "".join(f'<span style="flex:1;height:4px;border-radius:2px;background:{INK if i < step else LINE}"></span>' for i in range(4))
    return (f'<div style="height:48px;display:flex;align-items:center;padding:0 16px 0 6px;gap:10px">'
            f'<button aria-label="Back" style="width:44px;height:44px;border:0;background:transparent;display:flex;align-items:center;justify-content:center;padding:0">{icon(I_BACK, INK, 24, 2.2)}</button>'
            f'<div role="progressbar" aria-valuemin="1" aria-valuemax="4" aria-valuenow="{step}" aria-label="Signup progress" style="flex:1;display:flex;gap:5px;padding:0 6px">{segs}</div>'
            f'<span style="font:500 13px/1 Inter;color:{INK3};font-variant-numeric:tabular-nums;width:40px;text-align:right">{step} of 4</span></div>')


def title(t, size=34, mt=20):
    return f'<h1 class="lt" style="margin:{mt}px 0 0;font-size:{size}px;line-height:1.1;color:{INK}">{t}</h1>'


def sub(t, mt=10):
    return f'<p style="margin:{mt}px 0 0;font:400 17px/1.45 Inter;color:{INK2}">{t}</p>'


def sect(t, mt=28):
    return f'<p style="margin:{mt}px 0 8px;font:600 13px/1 Inter;letter-spacing:0.04em;text-transform:uppercase;color:{INK3}">{t}</p>'


def helper(t, mt=8):
    return f'<p style="margin:{mt}px 0 0;font:400 13px/1.35 Inter;color:{INK3}">{t}</p>'


def btn(label, kind="red"):
    st = {"red": f"background:{RED};color:{ONRED};border:0",
          "dim": f"background:{DIM};color:{ONDIM};border:0",
          "ink": f"background:{INK};color:#FFFFFF;border:0",
          "out": f"background:{BG};color:{INK};border:1px solid {CTRL}"}[kind]
    dis = ' disabled aria-disabled="true"' if kind == "dim" else ""
    return (f'<button{dis} style="width:100%;height:56px;border-radius:14px;{st};font:600 17px/1 Inter;letter-spacing:-0.01em;display:flex;align-items:center;justify-content:center;gap:9px">{label}</button>')


def bottom(inner, b=34):
    return f'<div style="position:absolute;left:20px;right:20px;bottom:{b}px;display:flex;flex-direction:column;gap:10px">{inner}</div>'


PAD = 'style="padding:0 24px"'

SIGN_IN = (f'<p style="margin:0;height:44px;display:flex;align-items:center;justify-content:center;font:400 15px/1 Inter;color:{INK3}">Already have an account?&#160;'
           f'<a href="#signin" style="display:inline-block;font-weight:600;line-height:20px;padding:12px 6px;margin:0 -6px">Sign in</a></p>')


# 01 Welcome (l4.welcome, verbatim)
def welcome():
    feat = lambda d, t, s: (f'<li style="display:flex;gap:16px;align-items:flex-start">'
                            f'<span style="flex:none;width:32px;display:flex;justify-content:center;padding-top:2px">{icon(d, INK, 28, 1.7)}</span>'
                            f'<span><span style="display:block;font:600 17px/1.3 Inter;color:{INK}">{t}</span><span style="display:block;margin-top:2px;font:400 15px/1.4 Inter;color:{INK3}">{s}</span></span></li>')
    body = (
        f'<div style="padding:20px 24px 0">'
        f'<p style="margin:0;font:400 26px/1 \'Bebas Neue\';letter-spacing:1.2px;color:{INK}">ELO RATED</p>'
        + title("What's your number?", 48, 28) +
        sub("Every ranked match moves your rating. Sign up and get yours.", 14) +
        f'<ul style="list-style:none;margin:32px 0 0;padding:0;display:flex;flex-direction:column;gap:18px">'
        + feat("M4 19.5h16M6.5 16l4-5 3 3 4.5-6.5M15 7.5h3v3", "A rating that's earned", "Every match is ranked. Win and climb.")
        + feat("M3.5 7h11.5v10H3.5zM15 10.5l5.5-3v9l-5.5-3", "Every match on video", "Record it, then watch it back.")
        + feat("M12 3.5l2.3 5.2 5.7.5-4.3 3.8 1.3 5.5L12 15.6l-5 2.9 1.3-5.5L4 9.2l5.7-.5z", "Highlight reels", "Your wins, cut and ready to share.")
        + '</ul></div>')
    b = bottom(
        btn(APPLE.format(c="#FFFFFF") + "Continue with Apple", "ink") +
        btn(GOOGLE + "Continue with Google", "out") +
        btn("Continue with email", "red") +
        f'<p style="margin:0;height:44px;display:flex;align-items:center;justify-content:center;font:400 15px/1 Inter;color:{INK3}">Already have an account?&#160;<a href="#signin" style="display:inline-block;font-weight:600;line-height:20px;padding:12px 6px;margin:0 -6px">Sign in</a></p>', 28)
    return body, b + home_ind(INK)


# 02 Agreement (l4.agreement, verbatim when state is None). state="error" is G-03: the Terms box ticked, the
# waiver box unticked with an attention edge, and the message under the group.
CHECK_BOX = f'appearance:none;-webkit-appearance:none;width:22px;height:22px;margin:0 2px;flex:none;border:2px solid {CTRL};border-radius:6px;background:{BG}'


def agreement(state=None):
    box = CHECK_BOX
    row = lambda i, inner, top: (f'<label for="ag{i}" style="display:flex;gap:14px;align-items:center;min-height:64px;padding:10px 16px;{top}">'
                                 f'<input type="checkbox" id="ag{i}" style="{box}"><span style="font:400 16px/1.4 Inter;color:{INK}">{inner}</span></label>')
    terms = 'I agree to the <a href="#terms" style="font-weight:600">Terms of Service</a> and <a href="#privacy" style="font-weight:600">Privacy Policy</a>'
    waiver_lbl = "I accept the injury waiver and release (Section 5)"
    if state == "error":
        ticked = (f'<label for="ag1" style="display:flex;gap:14px;align-items:center;min-height:64px;padding:10px 16px">'
                  f'<span style="position:relative;flex:none;width:22px;height:22px;margin:0 2px">'
                  f'<input type="checkbox" id="ag1" checked style="{box.replace("margin:0 2px;", "margin:0;")};position:absolute;left:0;top:0;border-color:{INK};background:{INK}">'
                  f'<span aria-hidden="true" style="position:absolute;left:3px;top:3px;display:flex;pointer-events:none">{icon(I_CHECK, "#FFFFFF", 16, 2.8)}</span></span>'
                  f'<span style="font:400 16px/1.4 Inter;color:{INK}">{terms}</span></label>')
        missed = (f'<label for="ag2" style="display:flex;gap:14px;align-items:center;min-height:64px;padding:10px 16px;margin:-1px;border:2px solid {ATTN};border-radius:0 0 14px 14px">'
                  f'<input type="checkbox" id="ag2" aria-invalid="true" aria-describedby="ag-msg" style="{box.replace("border:2px solid " + CTRL, "border:2px solid " + ATTN)}"><span style="font:400 16px/1.4 Inter;color:{INK}">{waiver_lbl}</span></label>')
        group = ticked + f'<div aria-hidden="true" style="height:1px;background:{LINE};margin-left:56px"></div>' + missed
        msg = (f'<p id="ag-msg" role="alert" style="margin:10px 0 0;display:flex;align-items:center;gap:8px;font:600 15px/1.35 Inter;color:{ATTN}">'
               f'<span style="flex:none;display:flex">{icon(I_ALERT, ATTN, 20, 2)}</span>Tick both boxes to continue</p>')
    else:
        group = (row(1, terms, "")
                 + f'<div aria-hidden="true" style="height:1px;background:{LINE};margin-left:56px"></div>'
                 + row(2, waiver_lbl, ""))
        msg = ""
    body = (
        nav(1) +
        f'<div {PAD}>' + title("One quick agreement", 34, 14) +
        sub("Two checks. The full Terms are always one tap away.") +
        sect("Injury waiver", 28) +
        f'<div style="background:{FILL};border-radius:14px;padding:16px 18px">'
        f'<p style="margin:0;font:400 16px/1.5 Inter;color:{INK}">Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and <span style="white-space:nowrap">ELO RATED</span> from claims, including for negligence. Read <a href="#terms-section-5" style="font-weight:600">Section 5</a>.</p></div>'
        f'<div style="margin-top:16px;border:1px solid {LINE};border-radius:14px">'
        + group
        + '</div>' + msg + '</div>')
    b = bottom(
        f'<p style="margin:0 0 4px;text-align:center;font:400 13px/1.4 Inter;color:{INK3}">We save the version you accept and the time.</p>' +
        btn("Agree and continue", "dim"))
    return body, b + home_ind(INK)


# 03 You (l4.you). photo="google" is L4-03 (G-04); photo="initials" is G-05 (Apple or email, no photo yet).
# Change from L4-03: the date button keeps its 36 px look inside a 44 px tap target.
def you(photo="google"):
    r = lambda lab, inner, top=True: (f'<label style="display:flex;align-items:center;min-height:52px;padding:0 16px;{"border-top:1px solid " + DIVF if top else ""}">'
                                      f'<span style="width:118px;flex:none;font:400 17px/1 Inter;color:{INK}">{lab}</span>{inner}</label>')
    inp = lambda v: f'<input value="{v}" readonly style="border:0;outline:0;background:transparent;font:400 17px/1 Inter;color:{INK};padding:0;width:100%">'
    dob = (f'<span style="flex:1"></span><button aria-label="Date of birth, Mar 14, 1996" style="height:44px;padding:0;border:0;background:transparent;display:flex;align-items:center">'
           f'<span style="display:block;height:36px;padding:0 12px;border-radius:8px;background:#E7E7EB;color:{INK};font:500 17px/36px Inter">Mar 14, 1996</span></button>')
    if photo == "google":
        block = (f'{portrait(112, "#E3DDD5", "56px")}'
                 f'<p style="margin:12px 0 0;display:flex;align-items:center;gap:6px;font:400 13px/1 Inter;color:{INK3}">{GOOGLE.replace("19", "14")}From your Google account</p>'
                 f'<div style="display:flex;gap:8px;margin-top:4px">'
                 f'<button style="height:44px;padding:0 14px;border:0;background:transparent;color:{INK};font:600 15px/1 Inter">Change photo</button>'
                 f'<span aria-hidden="true" style="width:1px;height:16px;background:{LINE};align-self:center"></span>'
                 f'<button style="height:44px;padding:0 14px;border:0;background:transparent;color:{INK2};font:500 15px/1 Inter">Remove</button></div>')
    else:
        block = (f'<button aria-label="Add photo" style="position:relative;width:112px;height:112px;padding:0;border:0;border-radius:56px;background:#E7E7EB;display:flex;align-items:center;justify-content:center">'
                 f'<span style="font:600 40px/1 Inter;letter-spacing:-0.02em;color:{INK}">AM</span>'
                 f'<span aria-hidden="true" style="position:absolute;right:-2px;bottom:-2px;width:36px;height:36px;border-radius:18px;background:{BG};border:1px solid {LINE};display:flex;align-items:center;justify-content:center">{icon(I_CAM, INK, 20, 1.8)}</span></button>'
                 f'<button style="margin-top:8px;height:44px;padding:0 14px;border:0;background:transparent;color:{INK};font:600 15px/1 Inter">Add photo</button>'
                 f'<p style="margin:0;max-width:300px;text-align:center;font:400 13px/1.35 Inter;color:{INK3}">Optional. Athletes see it in the Arena and on rankings.</p>')
    body = (
        nav(2) +
        f'<div {PAD}>' + title("About you", 34, 14) +
        f'<div style="display:flex;flex-direction:column;align-items:center;margin-top:24px">{block}</div>'
        f'<div style="margin-top:18px;background:{FILL};border-radius:14px">'
        + r("First name", inp("Alex"), False) + r("Last name", inp("Moreau")) +
        r("Date of birth", dob)
        + '</div>' + helper("You must be at least 18 to compete.", 8) + '</div>')
    return body, bottom(btn("Continue")) + home_ind(INK)


# 04 Your game, keyboard up (l4.your_game, verbatim)
def your_game():
    seg = lambda t, sel: (f'<button aria-pressed="{"true" if sel else "false"}" style="flex:1;height:44px;border-radius:9px;'
                          + (f'background:{BG};border:1px solid #D1D1D6;color:{INK};font:600 15px/1 Inter' if sel else f'background:transparent;border:0;color:{INK2};font:500 15px/1 Inter')
                          + f'">{t}</button>')
    body = (
        nav(3) +
        f'<div {PAD}>' + title("Your game", 34, 10) +
        sect("Gender", 18) +
        f'<div role="group" aria-label="Gender" style="display:flex;gap:2px;padding:2px;border-radius:11px;background:#EEEEF0">{seg("Male", True)}{seg("Female", False)}</div>'
        + helper("Used for competition brackets.", 6) +
        sect("Weight", 20) +
        f'<label style="display:flex;align-items:baseline;gap:8px;height:52px;border-bottom:2px solid {INK};padding-bottom:4px">'
        f'<input value="165" readonly aria-label="Weight in pounds" style="border:0;outline:0;background:transparent;font:600 38px/1 Inter;letter-spacing:-0.02em;color:{INK};padding:0;width:2.05em;font-variant-numeric:tabular-nums">'
        f'<span aria-hidden="true" style="width:2px;height:34px;background:{INK};align-self:center;margin-left:-6px"></span>'
        f'<span style="font:500 20px/1 Inter;color:{INK3}">lbs</span></label>'
        + helper("Used for weight class matching.", 6) +
        sect("Instagram <span style=\"text-transform:none;letter-spacing:0;font-weight:400\">(optional)</span>", 20) +
        f'<label style="display:flex;align-items:center;height:48px;border-radius:12px;background:{FILL};padding:0 14px">'
        f'<input value="@alexmoreau" readonly aria-label="Instagram" style="border:0;outline:0;background:transparent;font:400 17px/1 Inter;color:{INK};padding:0;width:100%"></label>'
        + '</div>')
    b = f'<div style="position:absolute;left:20px;right:20px;top:487px">{btn("Continue")}</div>'
    return body, b + numpad(home=INK)


# 05 Gym (l4.gym, verbatim)
def gym():
    row = lambda inner, top=True, h=56: (f'<label style="position:relative;display:flex;align-items:center;gap:12px;min-height:{h}px;padding:8px 16px;{"border-top:1px solid " + LINE if top else ""}">{inner}</label>')
    body = (
        nav(4) +
        f'<div {PAD}>' + title("Where do you train?", 34, 14) +
        sect("City", 24) +
        f'<div style="background:{FILL};border-radius:14px">'
        f'<button style="width:100%;height:52px;border:0;background:transparent;color:{INK};font:600 16px/1 Inter;text-align:left;padding:0 16px;display:flex;align-items:center;gap:12px"><span style="flex:none;display:flex">{icon(I_LOC, INK, 20, 1.9)}</span>Use my location</button>'
        + row(f'<span style="flex:none;display:flex">{icon(I_CHECK, INK, 20, 2.2)}</span><input value="Toronto, ON" readonly aria-label="City" style="border:0;outline:0;background:transparent;font:400 17px/1 Inter;color:{INK};padding:0;flex:1;min-width:0">'
              f'<span style="font:400 13px/1 Inter;color:{INK3}">From your location</span>', True, 52).replace("border-top:1px solid " + LINE, "border-top:1px solid " + DIVF) + '</div>'
        + sect("Home gym", 24) +
        f'<label style="display:flex;align-items:center;gap:8px;height:44px;border-radius:12px;background:{FILL};padding:0 12px;margin-bottom:10px">{icon(I_SEARCH, INK3, 18, 2)}'
        f'<input placeholder="Search gyms" aria-label="Search gyms" style="border:0;outline:0;background:transparent;font:400 17px/1 Inter;color:{INK};padding:0;width:100%"></label>'
        f'<div role="radiogroup" aria-label="Home gym" style="border:1px solid {LINE};border-radius:14px">'
        + row(f'<input type="radio" name="gym" checked style="position:absolute;opacity:0;pointer-events:none"><span style="flex:1;display:flex;flex-direction:column;gap:3px"><span style="font:600 17px/1.2 Inter;color:{INK}">Toronto BJJ Academy</span><span style="font:400 13px/1.2 Inter;color:{INK3}">Toronto, ON</span></span>{icon(I_CHECK, INK, 22, 2.4)}', False, 62)
        + row(f'<input type="radio" name="gym" style="position:absolute;opacity:0;pointer-events:none"><span style="flex:1;font:400 17px/1.2 Inter;color:{INK}">Free agent (no gym)</span>')
        + f'<a href="#add-gym" style="display:flex;align-items:center;gap:10px;min-height:52px;padding:0 16px;border-top:1px solid {LINE};text-decoration:none;font:600 16px/1 Inter">{icon(I_PLUS, INK, 20, 2)}Add a gym that isn\'t listed</a>'
        + '</div></div>')
    return body, bottom(btn("Finish")) + home_ind(INK)


# 06 You're in (l4.youre_in, verbatim)
def youre_in():
    body = (
        f'<div style="padding:52px 24px 0">'
        f'<p style="margin:0;font:600 13px/1 Inter;letter-spacing:0.04em;text-transform:uppercase;color:{INK3}">Your starting number</p>'
        f'<p class="lt" style="margin:8px 0 0;font-size:112px;line-height:.9;font-weight:700;letter-spacing:-0.045em;font-variant-numeric:tabular-nums;color:{INK}">1500</p>'
        + title("You're in, Alex.", 34, 28) +
        sub("Every new athlete starts at 1500. Win ranked matches and your number climbs.", 10) +
        f'<div style="height:1px;background:{LINE};margin:32px 0 28px"></div>'
        f'<div style="display:flex;gap:16px;align-items:flex-start">'
        f'<span aria-hidden="true" style="width:52px;height:52px;flex:none;border-radius:14px;background:{FILL};display:flex;align-items:center;justify-content:center">{icon(I_BELL, INK, 26, 1.8)}</span>'
        f'<div><h2 style="margin:2px 0 0;font:600 20px/1.25 Inter;letter-spacing:-0.01em;color:{INK}">Get told when someone challenges you</h2>'
        f'<p style="margin:6px 0 0;font:400 15px/1.45 Inter;color:{INK3}">Turn on notifications and we\'ll tell you the moment a challenge comes in.</p></div></div>'
        f'</div>')
    b = bottom(btn("Turn on notifications") +
               f'<button style="height:44px;border:0;background:transparent;color:{INK2};font:600 16px/1 Inter">Not now</button>', 24)
    return body, b + home_ind(INK)


# ---------------------------------------------------------------- new screens in L4's language
def invite_welcome():
    """G-09 state 1: the invite Welcome / account screen, with the challenge banner in place of L4-01's feature list."""
    body = (
        f'<div style="padding:20px 24px 0">'
        f'<p style="margin:0;font:400 26px/1 \'Bebas Neue\';letter-spacing:1.2px;color:{INK}">ELO RATED</p>'
        f'<div role="note" style="margin-top:24px;background:{FILL};border-radius:14px;padding:16px;display:flex;gap:14px;align-items:flex-start">'
        f'<span aria-hidden="true" style="width:44px;height:44px;flex:none;border-radius:12px;background:{BG};display:flex;align-items:center;justify-content:center">{icon(I_SWORDS, INK, 24, 1.8)}</span>'
        f'<p style="margin:0;font:400 16px/1.45 Inter;color:{INK}"><b style="font-weight:600">Your training partner challenged you.</b> Create your account to accept.</p></div>'
        + title("What's your number?", 48, 28) +
        sub("Every ranked match moves your rating. Sign up and get yours.", 14) +
        '</div>')
    b = bottom(
        btn(APPLE.format(c="#FFFFFF") + "Continue with Apple", "ink") +
        btn(GOOGLE + "Continue with Google", "out") +
        btn("Continue with email", "red") + SIGN_IN, 28)
    return body, b + home_ind(INK)


def invite_gym():
    """G-09 state 2: the Gym step on the invite path, the inviter's gym preselected."""
    row = lambda inner, top=True, h=56: (f'<label style="position:relative;display:flex;align-items:center;gap:12px;min-height:{h}px;padding:8px 16px;{"border-top:1px solid " + LINE if top else ""}">{inner}</label>')
    body = (
        nav(4) +
        f'<div {PAD}>' + title("Where do you train?", 34, 14) +
        sub("If you pick a gym, your city comes from it.") +
        sect("Home gym", 24) +
        f'<div role="radiogroup" aria-label="Home gym" style="border:1px solid {LINE};border-radius:14px">'
        + row(f'<input type="radio" name="gym" checked style="position:absolute;opacity:0;pointer-events:none"><span style="flex:1;display:flex;flex-direction:column;gap:3px"><span style="font:600 17px/1.25 Inter;color:{INK}">Join Sam at Toronto BJJ Academy</span><span style="font:400 13px/1.2 Inter;color:{INK3}">Toronto, ON</span></span>{icon(I_CHECK, INK, 22, 2.4)}', False, 62)
        + row(f'<input type="radio" name="gym" style="position:absolute;opacity:0;pointer-events:none"><span style="flex:1;font:400 17px/1.2 Inter;color:{INK}">Free agent (no gym)</span>')
        + f'<a href="#other-gym" style="display:flex;align-items:center;gap:10px;min-height:52px;padding:0 16px;border-top:1px solid {LINE};text-decoration:none;font:600 16px/1 Inter">{icon(I_SEARCH, INK, 20, 2)}<span style="flex:1">Pick a different gym</span>{icon(I_CHEV_R, INK3, 18, 2)}</a>'
        + '</div></div>')
    return body, bottom(btn("Finish")) + home_ind(INK)


def reset_password():
    """G-10: the screen the reset link opens."""
    body = (
        f'<div style="height:48px;display:flex;align-items:center;padding:0 16px 0 6px">'
        f'<button aria-label="Back to sign in" style="width:44px;height:44px;border:0;background:transparent;display:flex;align-items:center;justify-content:center;padding:0">{icon(I_BACK, INK, 24, 2.2)}</button></div>'
        f'<div {PAD}>' + title("Choose a new password", 34, 14) +
        sub("For alex@example.com") +
        sect("New password", 28) +
        f'<label style="display:flex;align-items:center;height:52px;border-radius:12px;background:{FILL};padding:0 4px 0 14px">'
        f'<input type="password" value="trainhard8" readonly aria-label="New password" style="border:0;outline:0;background:transparent;font:400 17px/1 Inter;color:{INK};padding:0;flex:1;min-width:0;letter-spacing:2px">'
        f'<button aria-label="Show password" style="height:44px;min-width:56px;padding:0 10px;border:0;background:transparent;color:{INK};font:600 15px/1 Inter">Show</button></label>'
        + helper("At least 8 characters", 8) + '</div>')
    return body, bottom(btn("Save password")) + home_ind(INK)


# ---------------------------------------------------------------- check against the L4 boards on disk
def l4_root_on_disk(name):
    s = open(os.path.join(L4_PROJECT, name + ".dc.html")).read()
    return s.split("</helmet>\n", 1)[1].split("\n</x-dc>", 1)[0]


def check_l4_match():
    """Returns {G board: (L4 board, identical?)} for the phones reused unchanged."""
    pairs = {"G-01": ("L4-01-Welcome", welcome), "G-02": ("L4-02-Agreement", agreement), "G-06": ("L4-04-Your-Game", your_game),
             "G-07": ("L4-05-Gym", gym), "G-08": ("L4-06-Youre-In", youre_in), "G-04": ("L4-03-You", you)}
    out = {}
    for g, (n, fn) in pairs.items():
        out[g] = (n, root(*fn()) == l4_root_on_disk(n))
    return out


# ---------------------------------------------------------------- boards
def register(m):
    """Adds Row G to gen_signup's BOARDS. m is the gen_signup module."""
    kw = {"fonts": G_FONTS, "style": L4_STYLE}

    def gboard(screen_html, code, ttl, notes=(), fixes=()):
        return m.phone_board(screen_html, code, ttl, notes, fixes, nowrap_codes=True)

    def gpair(states, code, ttl, notes=(), fixes=()):
        return m.pair_board(states, code, ttl, notes, fixes)

    PROPOSED_LOOK = "Proposed look: L4 Clean Light (light mode on the signup screens only)."
    consent_note = m.CONSENT_CTA_NOTE.format(cta="Agree and continue", n="both boxes are", err="G-03")

    @m.board("P-SU-G-01-Welcome", "Row G 1: Welcome in Clean Light: What's your number?, Apple, Google, Continue with email (from L4-01)", "G", **kw)
    def g1():
        return gboard(screen(*welcome()), "G-01 · FROM L4-01 · WELCOME", "Welcome",
                      ["From L4-01 Welcome, unchanged. " + PROPOSED_LOOK,
                       "Apple and Google keep their brand buttons (black, outlined), so the one red button is Continue with email.",
                       "Proposed copy: the title, lead and the three feature rows. Apple, Google and email sign the user straight in (no Account created stop)."],
                      fixes=(2, 3, 7))

    @m.board("P-SU-G-02-Agreement", "Row G 2: One quick agreement, consent layout 1: waiver line, two unticked boxes, Agree and continue (from L4-02)", "G", **kw)
    def g2():
        return gboard(screen(*agreement()), "G-02 · FROM L4-02 · 1 OF 4", "Agreement, consent layout 1",
                      ["From L4-02 Agreement, unchanged. The plain-language waiver line is always visible, with Section 5 a link that opens the Terms at Section 5 in the legal sheet.",
                       "Two unticked boxes: Terms of Service and Privacy Policy (both links), and the injury waiver and release (Section 5).",
                       consent_note,
                       "The accepted version and time are saved (jits-rog5.2). Proposed copy: One quick agreement and its lead line."],
                      fixes=(3, 5, 6))

    @m.board("P-SU-G-03-Agreement-Error", "Row G 3: Agree and continue tapped without both ticks: attention edge on the waiver box, Tick both boxes to continue (new)", "G", **kw)
    def g3():
        return gboard(screen(*agreement("error")), "G-03 · NEW · 1 OF 4 · ERROR", "Agreement, tapped without both ticks",
                      ["New, in L4's language: the Dec 13 never-silent rule (B-02, D-02). The dimmed button answers the tap: the unticked box gets an attention edge and the message Tick both boxes to continue appears under the boxes.",
                       "Drawn with the Terms box ticked (ink fill and a white check, never red) and the waiver box missed.",
                       "Attention, not error: the light theme's attention token (" + ATTN + ", amber-800, 7.1:1 on white), as Dec 13's dark amber is too light on white. No shake.",
                       "VoiceOver: the message is announced as an alert and focus moves to the first unticked box, which reads as invalid.",
                       "Fixes problem 4 by design: no button is ever silently dead."],
                      fixes=(4,))

    @m.board("P-SU-G-04-You-Google", "Row G 4: About you, Google signup: the Google photo preset, Change photo, Remove (from L4-03)", "G", **kw)
    def g4():
        return gboard(screen(*you("google")), "G-04 · FROM L4-03 · 2 OF 4 · GOOGLE", "About you, Google signup",
                      ["From L4-03 You, with one change: the date button keeps its 36 px look inside a 44 px tap target.",
                       "Existing behaviour: at a Google signup the server already saves the Google picture's URL as the profile photo (jr_be handle_new_user reads avatar_url, else picture; jr_be-y19i). Proposed: show it here, so the athlete sees what others will see and can change it first.",
                       "Remove is final: the server does not restore the Google photo.",
                       "Names prefill from Google as today. Google gives no birthday, so the athlete picks it here (drawn picked). Age check: 18.",
                       "Shape: L4 draws a 112 px circle. Today's ProfileAvatar, and the Dec 13 decision for Row F, is a square plate with a 4 px radius: owner call.",
                       "The portrait is a neutral placeholder drawn with shapes, standing in for the athlete's photo."],
                      fixes=(1, 3, 8))

    @m.board("P-SU-G-05-You-Add-Photo", "Row G 5: About you, Apple or email signup: initials AM, Add photo, optional, Continue enabled (new)", "G", **kw)
    def g5():
        return gboard(screen(*you("initials")), "G-05 · NEW · 2 OF 4 · APPLE OR EMAIL", "About you, Apple or email signup",
                      ["New, built from L4-03: Apple returns no photo and email has none, so the avatar shows the initials AM with a camera mark.",
                       "Tapping the avatar or Add photo opens today's library picker (square crop). Optional: Continue is enabled and never waits on the photo.",
                       "Existing copy: Add photo. Proposed copy: Optional. Athletes see it in the Arena and on rankings.",
                       "Proposed: initials that follow the typed name (today's avatar reads the saved display name). Same shape question as G-04."],
                      fixes=(1, 3, 8))

    @m.board("P-SU-G-06-Your-Game-Keyboard", "Row G 6: Your game with the number pad up on weight, Continue rides above it (from L4-04)", "G", **kw)
    def g6():
        return gboard(screen(*your_game()), "G-06 · FROM L4-04 · 3 OF 4 · KEYPAD", "Your game, number pad up",
                      ["From L4-04 Your game, unchanged. The number pad is up on weight and Continue rides above it.",
                       "Gender is a segmented control (selected is white with an ink label, never red). Weight in lbs, as today. Instagram is optional and moved here from the identity step.",
                       "Proposed copy: the two helper lines. No field autofocuses: the pad is up because weight was tapped."],
                      fixes=(3, 7, 8))

    @m.board("P-SU-G-07-Where-You-Train", "Row G 7: Where do you train?: Use my location, Toronto, ON, Toronto BJJ Academy picked, Free agent (from L4-05)", "G", **kw)
    def g7():
        return gboard(screen(*gym()), "G-07 · FROM L4-05 · 4 OF 4", "Where you train",
                      ["From L4-05 Gym, unchanged. Use my location comes first; the filled city carries an ink check and From your location.",
                       "Toronto BJJ Academy is picked (ink check, never red). Free agent (no gym) and Add a gym that isn't listed sit in the same group.",
                       "Today's code also shows a Gym Instagram field to members of an existing gym (B-06 draws it); L4-05 leaves it out, and the build keeps it.",
                       "Proposed copy: Finish, Search gyms, From your location."],
                      fixes=(3, 7, 9))

    @m.board("P-SU-G-08-Youre-In", "Row G 8: You're in, starting number 1500, push priming before the iOS prompt (from L4-06)", "G", **kw)
    def g8():
        return gboard(screen(*youre_in()), "G-08 · FROM L4-06 · DONE", "You're in, push priming",
                      ["From L4-06 You're in, unchanged. Every new athlete starts at 1500; no other number is shown.",
                       "Turn on notifications shows the iOS prompt; Not now goes to Home. Proposed behaviour: the app asks again at the first challenge.",
                       "Uses expo-notifications, already in the binary, so this ships by OTA."],
                      fixes=(11,))

    @m.board("P-SU-G-09-Invite", "Row G 9: Invite path: the Welcome with Your training partner challenged you, and Join Sam at Toronto BJJ Academy preselected (new)", "G", **kw)
    def g9():
        return gpair([("1 · Invite welcome", screen(*invite_welcome())), ("2 · Gym step, invite", screen(*invite_gym()))],
                     "G-09 · NEW · INVITE PATH", "Invite path: the same steps, the inviter's gym preselected",
                     ["New, in L4's language. State 1 is L4-01 with the challenge banner in place of the feature rows. The banner keeps today's wording, Your training partner, because the name is unknown before sign-in.",
                      "Then the same Agreement (G-02, G-03), You (G-04, G-05) and Your game (G-06) steps, with the same 1 of 4 to 4 of 4 bar.",
                      "State 2: Join Sam at Toronto BJJ Academy is preselected, Free agent (no gym) is one tap away, and Pick a different gym opens the picker. For gym members the city comes from the gym; a free agent still has no city (open question 3).",
                      "Proposed behaviour: the invite is kept through signup, so the claim (the match or the Arena) runs after G-08. Nothing persists the invite through signup today.",
                      "Proposed copy: the banner's second sentence, Pick a different gym and the lead line."],
                     fixes=(4, 6, 10))

    @m.board("P-SU-G-10-Reset-Password", "Row G 10: Reset password: Choose a new password, show toggle, At least 8 characters, Save password (new)", "G", **kw)
    def g10():
        return gboard(screen(*reset_password()), "G-10 · NEW · RESET PASSWORD", "Choose a new password",
                      ["New, in L4's language: the screen the reset link opens. Today Forgot password sends the link, but the app has no reset screen: +native-intent rewrites reset-password to the Sign in screen, a dead end.",
                       "Needs the deep link elorated://reset-password to route here and the recovery token to be consumed (bead jits-r75.12). The elorated scheme is already in app.json, so the screen ships by OTA.",
                       "At least 8 characters is today's signup rule. Show switches the dots to text.",
                       "Success state (not drawn): the toast Password updated, and the athlete is signed in and goes to Home.",
                       "Drawn after typing, keyboard down. Proposed copy: Choose a new password, For alex@example.com, Save password, Show."],
                      fixes=(2,))

    @m.board("P-SU-G-00-Option", "Row G. Clean Light look (L4) on the Dec 13 flow: consent layout 1, error state, photo, invite path, reset password", "G", "card")
    def g_card():
        return m.header_card("Row G", "Clean Light", "Look L4 from the Dec 15 exploration on the Dec 13 flow: white, Inter, large titles, a 4-segment N of 4 bar and red only on the one action.",
                             [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], ("High", "Consent layout 1: two unticked boxes under the visible plain-language waiver line."), "ink",
                             "L", "A light palette for the signup screens, new inset groups, a segmented control and list rows, plus the reset password route.",
                             "OTA", "JS only: the elorated scheme is already in app.json, and expo-notifications and expo-image-picker are in the binary. Plus the jr_be consent record (jits-rog5.2).",
                             [("G-01", "Welcome (L4-01)"), ("G-02", "Agreement, 1 of 4 (L4-02)"), ("G-03", "Agreement, tapped without both ticks (new)"),
                              ("G-04", "About you, Google photo preset (L4-03)"), ("G-05", "About you, Apple or email: Add photo (new)"),
                              ("G-06", "Your game, number pad up (L4-04)"), ("G-07", "Where you train (L4-05)"), ("G-08", "You're in, push priming (L4-06)"),
                              ("G-09", "Invite path: welcome banner and Join Sam (new)"), ("G-10", "Reset password (new)")],
                             badge="Look L4 · Clean Light", nowrap_codes=True,
                             extra=["The phones reuse the L4 generator's components, so they match the look exactly; each caption names its L4 board or says New. Steps follow Row C's order with Row B's split of You and Your game.",
                                    "Open question: light mode on these screens only, while the rest of the app stays dark. Signup ends on a white You're in and lands on a dark Home; the owner should confirm that switch, or the look moves to dark.",
                                    "Same sample data and rules as the rest of the page: Alex Moreau (born Mar 14, 1996), the 18+ age check, the verbatim waiver line, boxes unticked by default."])


if __name__ == "__main__":
    for g, (n, ok) in check_l4_match().items():
        print(g, n, "identical" if ok else "differs")
