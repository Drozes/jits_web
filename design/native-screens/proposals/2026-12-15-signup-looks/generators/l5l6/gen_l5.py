"""L5 "Belt Up": signup progress as a BJJ belt that earns a stripe per step."""
from common import *

FONTS = ("https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900"
         "&family=DM+Sans:opsz,wght@9..40,400..700&family=Bebas+Neue&display=swap")
G, S, LINE, LINE2 = "#17181B", "#222327", "#393A40", "#2A2B30"
COT, BAR, TAPE = "#ECE8DF", "#0A0A0B", "#FFFFFF"
INK, INK2 = "#F3F1EC", "#ABA9A3"
DIS_BG, DIS_INK = "#66252B", "#EBC3C6"
CSS = ("a{color:#F3F1EC;text-decoration:underline;text-underline-offset:3px}a:hover{color:#ffffff}"
       "input::placeholder{color:#ABA9A3}")

DM = "font-family:'DM Sans',sans-serif;"
AR = "font-family:'Archivo',sans-serif;"
CAPS = f"{DM}font-weight:700;font-size:11px;line-height:1;letter-spacing:1.6px;text-transform:uppercase;color:{INK2};"
TITLE = f"{AR}font-weight:800;font-stretch:112%;font-size:28px;line-height:1.04;text-transform:uppercase;color:{INK};margin:0;"
STITCH = "background-image:repeating-linear-gradient(180deg,rgba(0,0,0,0) 0 3px,rgba(0,0,0,.09) 3px 4px);"
STITCH_D = "background-image:repeating-linear-gradient(180deg,rgba(255,255,255,0) 0 3px,rgba(255,255,255,.06) 3px 4px);"


def belt(top, earned, current, h=28, tip=366, bar_w=92, tip_len=22, left=-8, rot=0, sw=8):
    gap = (bar_w - 4 * sw) / 5
    slots = []
    for i in range(4):
        x = gap + i * (sw + gap)
        if i < earned:
            st = f"background:{TAPE};"
        elif i == current:
            st = "box-sizing:border-box;border:1.5px dashed #CFCBC2;"
        else:
            st = "box-sizing:border-box;border:1px solid #3A3A3E;"
        slots.append(f'<div style="position:absolute;left:{x:.1f}px;top:0;width:{sw}px;height:100%;{st}"></div>')
    tr = f"transform:rotate({rot}deg);transform-origin:50% 50%;" if rot else ""
    return (f'<div aria-hidden="true" style="position:absolute;left:{left}px;top:{top}px;width:{tip - left}px;height:{h}px;'
            f'background-color:{COT};{STITCH}border-radius:0 3px 3px 0;{tr}">'
            f'<div style="position:absolute;right:7px;top:0;height:100%;border-left:1px dashed rgba(0,0,0,.28);"></div>'
            f'<div style="position:absolute;right:{tip_len}px;top:0;width:{bar_w}px;height:100%;background-color:{BAR};{STITCH_D}">'
            + "".join(slots) + '</div></div>')


def nav(stripe):
    return (f'<div style="position:absolute;left:0;top:47px;width:390px;height:44px;display:flex;align-items:center;'
            f'justify-content:space-between;padding:0 20px 0 6px;box-sizing:border-box;">'
            f'<button type="button" aria-label="Back" style="width:44px;height:44px;border:0;background:transparent;'
            f'display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;">{icon("back", 24, INK, 2.2)}</button>'
            f'<span style="{CAPS}">Stripe <span style="color:{INK};">{stripe}</span> of 4</span></div>')


def cta(label, disabled=False, hint=None, extra=""):
    if disabled:
        b = (f'<button type="button" disabled aria-disabled="true" style="width:100%;height:56px;border:0;border-radius:4px;'
             f'background:{DIS_BG};color:{DIS_INK};{DM}font-weight:700;font-size:15px;letter-spacing:1.5px;'
             f'text-transform:uppercase;">{label}</button>')
    else:
        b = (f'<button type="button" style="width:100%;height:56px;border:0;border-radius:4px;background:{RED};color:#0D0F14;'
             f'{DM}font-weight:700;font-size:15px;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;">{label}</button>')
    h = (f'<p style="margin:0 0 10px;text-align:center;{DM}font-size:13px;color:{INK2};">{hint}</p>' if hint else "")
    return (f'<div style="position:absolute;left:0;bottom:0;width:390px;box-sizing:border-box;padding:12px 20px 34px;'
            f'background:{G};border-top:1px solid {LINE2};">{h}{b}{extra}</div>')


def label(text, for_id, right=""):
    return (f'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">'
            f'<label for="{for_id}" style="{CAPS}">{text}</label>{right}</div>')


def field_style(focused=False):
    bd = f"2px solid {COT}" if focused else f"1px solid {LINE}"
    pad = "0 15px" if focused else "0 16px"
    return (f"box-sizing:border-box;width:100%;height:52px;padding:{pad};background:{S};border:{bd};border-radius:6px;"
            f"color:{INK};{DM}font-weight:500;font-size:17px;outline:none;")


def frame(title, inner, cover=False):
    root = (f'<div style="position:relative;width:390px;height:844px;overflow:hidden;background:{G};color:{INK};{DM}">'
            f'{statusbar(INK)}{inner}{home_indicator(INK)}</div>')
    return doc(title, FONTS, CSS, 390, 844, root)


def portrait(size):
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 96 96">'
            f'<rect width="96" height="96" fill="#4A5563"/>'
            f'<path d="M14 96c2-19 16-29 34-29s32 10 34 29z" fill="#2C3440"/>'
            f'<rect x="41" y="54" width="14" height="16" rx="5" fill="#B99C84"/>'
            f'<ellipse cx="48" cy="41" rx="15" ry="18" fill="#C7A88E"/>'
            f'<path d="M33 38c0-11 7-17 15-17s15 6 15 17c-3-6-8-8-15-8s-12 2-15 8z" fill="#2B2420"/></svg>')


# ---------- 01 Welcome ----------
def welcome():
    stripes = "".join(
        f'<li style="display:flex;align-items:center;gap:14px;{DM}font-size:16px;line-height:1.3;color:{INK};">'
        f'<span aria-hidden="true" style="flex:none;width:28px;height:14px;background:{BAR};border:1px solid #3F3F44;'
        f'display:flex;align-items:center;justify-content:flex-start;padding-left:5px;box-sizing:border-box;gap:3px;">'
        + "".join(f'<span style="width:3px;height:100%;background:{TAPE};"></span>' for _ in range(n)) +
        f'</span>{t}</li>' for n, t in [(1, "Ranked matches, recorded on video"),
                                        (2, "An Elo rating that moves with every result"),
                                        (3, "Highlight reels of your wins")])
    inner = (
        f'<div style="position:absolute;left:24px;top:56px;{"font-family:&#39;Bebas Neue&#39;,sans-serif;"}'
        f'font-size:30px;line-height:1;letter-spacing:1.5px;color:{INK};">ELO RATED</div>'
        + belt(118, 0, -1, h=42, tip=372, bar_w=120, tip_len=26, left=-40, rot=-4, sw=11)
        + f'<div style="position:absolute;left:24px;top:206px;width:342px;">'
        f'<p style="{CAPS}margin:0 0 14px;">Four steps. Four stripes.</p>'
        f'<h1 style="{AR}font-weight:800;font-stretch:112%;font-size:46px;line-height:.98;letter-spacing:-.5px;'
        f'text-transform:uppercase;color:{INK};margin:0;">What&#39;s your number?</h1>'
        f'<ul style="list-style:none;margin:28px 0 0;padding:0;display:flex;flex-direction:column;gap:16px;">{stripes}</ul></div>'
        + f'<div style="position:absolute;left:0;bottom:0;width:390px;box-sizing:border-box;padding:16px 20px 30px;'
        f'background:{G};display:flex;flex-direction:column;gap:10px;">'
        f'<button type="button" style="height:52px;border:0;border-radius:4px;background:#FFFFFF;color:#000000;display:flex;'
        f'align-items:center;justify-content:center;gap:10px;{DM}font-weight:600;font-size:17px;cursor:pointer;">'
        f'{apple_svg(20, "#000000")}Continue with Apple</button>'
        f'<button type="button" style="height:52px;border:1px solid {LINE};border-radius:4px;background:{S};color:{INK};'
        f'display:flex;align-items:center;justify-content:center;gap:10px;{DM}font-weight:600;font-size:17px;cursor:pointer;">'
        f'{google_svg(20)}Continue with Google</button>'
        f'<button type="button" style="height:56px;border:0;border-radius:4px;background:{RED};color:#0D0F14;'
        f'{DM}font-weight:700;font-size:15px;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;">Continue with email</button>'
        f'<p style="margin:2px 0 0;height:44px;display:flex;align-items:center;justify-content:center;gap:6px;'
        f'{DM}font-size:15px;color:{INK2};">Already have an account? <a href="#signin" style="display:inline-block;font-weight:700;line-height:20px;padding:12px 6px;margin:0 -6px;">Sign in</a></p></div>')
    return frame("L5 Welcome", inner)


# ---------- 02 Agreement ----------
def checkbox_row(cid, text, last=False):
    bb = "" if last else f"border-bottom:1px solid {LINE2};"
    return (f'<label for="{cid}" style="display:flex;align-items:flex-start;gap:14px;min-height:48px;padding:14px 0;{bb}'
            f'{DM}font-size:16px;line-height:1.4;color:{INK};cursor:pointer;">'
            f'<input id="{cid}" type="checkbox" style="appearance:none;-webkit-appearance:none;flex:none;margin:0;width:24px;'
            f'height:24px;border:2px solid #A19F99;border-radius:4px;background:transparent;"><span>{text}</span></label>')


def agreement():
    inner = (
        nav(1) + belt(100, 0, 0)
        + f'<div style="position:absolute;left:24px;top:150px;width:342px;">'
        f'<h1 style="{TITLE}">Tie on the rules</h1>'
        f'<div style="margin-top:24px;background:{S};border-left:4px solid {COT};border-radius:0 6px 6px 0;padding:16px 18px 18px;">'
        f'<p style="{CAPS}margin:0 0 10px;">The injury waiver</p>'
        f'<p style="margin:0;{DM}font-size:17px;line-height:1.45;color:{INK};">Jiu-jitsu is a contact sport and you can get hurt. '
        f'You accept that risk and release other athletes and ELO RATED from claims, including for negligence. '
        f'Read <a href="#section-5" style="font-weight:700;">Section 5</a>.</p></div>'
        f'<div style="margin-top:12px;">'
        + checkbox_row("l5-terms", 'I agree to the <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>')
        + checkbox_row("l5-waiver", "I accept the injury waiver and release (Section 5)", last=True)
        + f'</div><p style="margin:14px 0 0;display:flex;align-items:center;gap:8px;{DM}font-size:13px;color:{INK2};">'
        f'{icon("clock", 16, INK2, 1.8)}We save the version you accept and the time.</p></div>'
        + cta("Agree and continue", disabled=True, hint="Tick both boxes to earn your first stripe."))
    return frame("L5 Agreement", inner)


# ---------- 03 You ----------
def you():
    ghost = (f"height:44px;padding:0 14px;border:1px solid {LINE};border-radius:4px;background:transparent;color:{INK};"
             f"{DM}font-weight:600;font-size:14px;cursor:pointer;")
    inner = (
        nav(2) + belt(100, 1, 1)
        + f'<div style="position:absolute;left:24px;top:150px;width:342px;">'
        f'<h1 style="{TITLE}">Put your name<br>on it</h1>'
        f'<div style="margin-top:24px;display:flex;align-items:center;gap:18px;">'
        f'<div style="flex:none;width:96px;height:96px;border-radius:50%;padding:4px;border:1.5px dashed {COT};box-sizing:border-box;">'
        f'<div style="width:100%;height:100%;border-radius:50%;overflow:hidden;">{portrait(85)}</div></div>'
        f'<div style="display:flex;flex-direction:column;gap:10px;">'
        f'<p style="margin:0;display:flex;align-items:center;gap:8px;{DM}font-size:13px;color:{INK2};">{google_svg(14)}From your Google account</p>'
        f'<div style="display:flex;gap:8px;"><button type="button" style="{ghost}">Change photo</button>'
        f'<button type="button" style="{ghost}">Remove</button></div></div></div>'
        f'<div style="margin-top:26px;display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:12px;">'
        f'<div>{label("First name", "l5-first")}<input id="l5-first" value="Alex" style="{field_style()}"></div>'
        f'<div>{label("Last name", "l5-last")}<input id="l5-last" value="Moreau" style="{field_style()}"></div></div>'
        f'<div style="margin-top:20px;">{label("Date of birth", "l5-dob")}'
        f'<div style="position:relative;"><input id="l5-dob" value="Mar 14, 1996" readonly style="{field_style()}">'
        f'<span style="position:absolute;right:16px;top:16px;">{icon("cal", 20, INK2, 1.8)}</span></div>'
        f'<p style="margin:10px 0 0;{DM}font-size:13px;color:{INK2};">You must be at least 18 to compete.</p></div></div>'
        + cta("Continue"))
    return frame("L5 You", inner)


# ---------- 04 Your game (keyboard up) ----------
def game():
    chip_on = (f"height:52px;border:0;border-radius:6px;background:{COT};color:#121214;display:flex;align-items:center;"
               f"justify-content:center;gap:8px;{DM}font-weight:700;font-size:16px;")
    chip_off = (f"height:52px;border:1px solid {LINE};border-radius:6px;background:transparent;color:{INK};"
                f"{DM}font-weight:600;font-size:16px;")
    helper = f"margin:8px 0 0;{DM}font-size:13px;color:{INK2};"
    inner = (
        nav(3) + belt(98, 2, 2, h=24)
        + f'<div style="position:absolute;left:24px;top:138px;width:342px;">'
        f'<h1 style="{TITLE}">Your game</h1>'
        f'<div role="radiogroup" aria-label="Gender" style="margin-top:18px;">'
        f'<p style="{CAPS}margin:0 0 8px;">Gender</p>'
        f'<div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:10px;">'
        f'<button type="button" role="radio" aria-checked="true" style="{chip_on}">{icon("check", 18, "#121214", 2.6)}Male</button>'
        f'<button type="button" role="radio" aria-checked="false" style="{chip_off}">Female</button></div>'
        f'<p style="{helper}">Used for competition brackets.</p></div>'
        f'<div style="margin-top:16px;">{label("Weight", "l5-weight")}'
        f'<div style="{field_style(True)}display:flex;align-items:center;gap:0;">'
        f'<input id="l5-weight" value="165" inputmode="numeric" style="width:34px;border:0;padding:0;margin:0;background:transparent;'
        f'color:{INK};{DM}font-weight:600;font-size:19px;outline:none;">'
        f'<span aria-hidden="true" style="width:2px;height:24px;background:{COT};margin-left:1px;"></span>'
        f'<span style="margin-left:auto;{DM}font-weight:600;font-size:15px;color:{INK2};">lbs</span></div>'
        f'<p style="{helper}">Used for weight class matching.</p></div>'
        f'<div style="margin-top:16px;">{label("Instagram", "l5-ig", '<span style="' + CAPS + '">Optional</span>')}'
        f'<input id="l5-ig" value="@alexmoreau" style="{field_style()}"></div></div>'
        + f'<div style="position:absolute;left:0;top:518px;width:390px;height:76px;box-sizing:border-box;padding:10px 20px;'
        f'background:{G};border-top:1px solid {LINE2};">'
        f'<button type="button" style="width:100%;height:56px;border:0;border-radius:4px;background:{RED};color:#0D0F14;'
        f'{DM}font-weight:700;font-size:15px;letter-spacing:1.5px;text-transform:uppercase;cursor:pointer;">Continue</button></div>'
        + numpad("#2B2B2E", "#57575C", "#FFFFFF"))
    return frame("L5 Your Game", inner)


# ---------- 05 Gym ----------
def gym():
    row = (f"display:flex;align-items:center;gap:14px;min-height:60px;padding:0 16px;border-radius:6px;box-sizing:border-box;"
           f"width:100%;text-align:left;{DM}cursor:pointer;")
    inner = (
        nav(4) + belt(100, 3, 3)
        + f'<div style="position:absolute;left:24px;top:150px;width:342px;">'
        f'<h1 style="{TITLE}">Where you train</h1>'
        f'<div style="margin-top:24px;">'
        + label("City", "l5-city",
                f'<button type="button" style="height:44px;margin:-14px -8px -14px 0;padding:0 8px;border:0;background:transparent;'
                f'display:flex;align-items:center;gap:6px;color:{INK};{DM}font-weight:700;font-size:14px;cursor:pointer;">'
                f'{icon("pin", 16, INK, 2)}Use my location</button>')
        + f'<input id="l5-city" value="Toronto, ON" style="{field_style()}">'
        f'<p style="margin:8px 0 0;{DM}font-size:13px;color:{INK2};">Filled from your location.</p></div>'
        f'<div style="margin-top:22px;">{label("Home gym", "l5-gym")}'
        f'<div style="position:relative;"><span style="position:absolute;left:14px;top:16px;">{icon("search", 20, INK2, 1.8)}</span>'
        f'<input id="l5-gym" placeholder="Search gyms in Toronto" style="{field_style()}padding-left:44px;"></div>'
        f'<div role="radiogroup" aria-label="Home gym" style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">'
        f'<button type="button" role="radio" aria-checked="true" style="{row}border:0;background:{COT};color:#121214;">'
        f'<span style="flex:1;display:flex;flex-direction:column;gap:3px;"><span style="font-weight:700;font-size:16px;">Toronto BJJ Academy</span>'
        f'<span style="font-size:13px;color:#4A4944;">Toronto, ON</span></span>{icon("check", 22, "#121214", 2.6)}</button>'
        f'<button type="button" role="radio" aria-checked="false" style="{row}border:1px solid {LINE};background:transparent;color:{INK};">'
        f'<span style="flex:1;font-weight:600;font-size:16px;">Free agent (no gym)</span>'
        f'<span aria-hidden="true" style="width:20px;height:20px;border-radius:50%;border:2px solid #A19F99;box-sizing:border-box;"></span></button>'
        f'<button type="button" style="{row}min-height:48px;border:0;background:transparent;color:{INK};padding:0 4px;">'
        f'{icon("plus", 18, INK, 2.2)}<span style="font-size:15px;"><span style="color:{INK2};">Not listed?</span> '
        f'<span style="font-weight:700;text-decoration:underline;text-underline-offset:3px;">Add your gym</span></span></button>'
        f'</div></div></div>'
        + cta("Continue"))
    return frame("L5 Gym", inner)


# ---------- 06 You're in ----------
def tied_belt(w=300):
    tail = lambda ang, bar: (
        f'<g transform="translate(150 58) rotate({ang})">'
        f'<rect x="0" y="-14" width="128" height="28" fill="{COT}"/>'
        f'<path d="M0 -7H128M0 0H128M0 7H128" stroke="#D2CDC2" stroke-width="1"/>'
        + (f'<rect x="64" y="-14" width="52" height="28" fill="{BAR}"/>'
           + "".join(f'<rect x="{71 + i * 9}" y="-14" width="4" height="28" fill="{TAPE}"/>' for i in range(4)) if bar else "")
        + f'<path d="M121 -14V14" stroke="rgba(0,0,0,.3)" stroke-dasharray="2 2"/></g>')
    return (f'<svg aria-hidden="true" width="{w}" height="{w * 0.62:.0f}" viewBox="0 0 300 186">'
            f'<rect x="0" y="30" width="300" height="30" fill="{COT}"/>'
            f'<path d="M0 38H300M0 45H300M0 52H300" stroke="#D2CDC2" stroke-width="1"/>'
            + tail(118, False) + tail(62, True)
            + f'<g transform="rotate(-6 150 46)"><rect x="124" y="22" width="52" height="50" rx="3" fill="{COT}" stroke="{G}" stroke-width="2"/>'
            f'<path d="M124 34L176 60" stroke="#C9C3B6" stroke-width="2"/><path d="M128 47H172" stroke="#D2CDC2"/></g></svg>')


def done():
    inner = (
        f'<div style="position:absolute;left:0;top:58px;width:390px;text-align:center;font-family:&#39;Bebas Neue&#39;,sans-serif;'
        f'font-size:22px;letter-spacing:1.5px;color:{INK};">ELO RATED</div>'
        f'<div style="position:absolute;left:45px;top:100px;">{tied_belt(300)}</div>'
        f'<div style="position:absolute;left:24px;top:300px;width:342px;text-align:center;">'
        f'<p style="{CAPS}margin:0 0 10px;">Four stripes. Belt tied.</p>'
        f'<h1 style="{TITLE}font-size:30px;">You&#39;re in, Alex</h1>'
        f'<p style="{CAPS}margin:18px 0 0;">Your starting number</p>'
        f'<p style="margin:4px 0 0;{AR}font-weight:900;font-stretch:125%;font-size:92px;line-height:1;letter-spacing:-2px;color:{INK};">1500</p>'
        f'<p style="margin:8px auto 0;max-width:300px;{DM}font-size:15px;line-height:1.45;color:{INK2};">Every new athlete starts at 1500. '
        f'Win ranked matches and your number climbs.</p></div>'
        f'<div style="position:absolute;left:24px;top:572px;width:342px;box-sizing:border-box;background:{S};border-radius:6px;'
        f'padding:16px;display:flex;gap:14px;align-items:flex-start;">'
        f'<span style="flex:none;width:40px;height:40px;border-radius:50%;background:{BAR};display:flex;align-items:center;justify-content:center;">'
        f'{icon("bell", 20, INK, 1.9)}</span><div><p style="margin:0;{DM}font-weight:700;font-size:16px;line-height:1.3;color:{INK};">'
        f'Get told when someone challenges you</p><p style="margin:4px 0 0;{DM}font-size:13px;line-height:1.4;color:{INK2};">'
        f'iOS asks for permission next. You can change it in Settings any time.</p></div></div>'
        + cta("Turn on notifications", extra=(
            f'<button type="button" style="margin-top:6px;width:100%;height:44px;border:0;background:transparent;color:{INK};'
            f'{DM}font-weight:600;font-size:15px;cursor:pointer;">Not now</button>')).replace("padding:12px 20px 34px", "padding:12px 20px 26px"))
    return frame("L5 You're In", inner)


# ---------- 00 Cover (640 wide) ----------
def cover():
    H = 1484
    sw = [("Charcoal", G, "Ground", INK), ("Mat", S, "Surfaces, inputs", INK), ("Cotton", COT, "Belt, selected", "#121214"),
          ("Bar black", BAR, "Rank bar", INK), ("Tape", TAPE, "Earned stripe", "#121214"), ("Ink", INK, "Type", "#121214"),
          ("Ink 2", INK2, "Secondary type", "#121214"), ("Signal Red", RED, "The one action", "#0D0F14")]
    swatches = "".join(
        f'<div style="display:flex;flex-direction:column;gap:6px;"><div style="height:56px;border-radius:4px;background:{c};'
        f'border:1px solid #3A3B41;"></div><span style="{DM}font-weight:700;font-size:12px;color:{INK};">{n}</span>'
        f'<span style="{DM}font-size:11px;color:{INK2};">{c} · {u}</span></div>' for n, c, u, _ in sw)
    principles = [("One stripe per step", "Four steps, four stripes. The belt is the progress bar, so nothing else counts steps."),
                  ("Cotton means chosen", "Selected chips and rows turn belt-white with black type. Red is never a selection."),
                  ("One red action", "Signal Red is only the pinned button at the bottom of each screen."),
                  ("Tie it off", "The last screen ties the belt and hands over the number: 1500 to start."),
                  ("Plain words, visible terms", "The waiver line sits on screen in full, with two unticked boxes.")]
    pr = "".join(f'<li style="display:flex;gap:14px;"><span style="flex:none;{AR}font-weight:800;font-stretch:112%;font-size:14px;'
                 f'color:{INK2};width:22px;">0{i + 1}</span><span><span style="{DM}font-weight:700;font-size:15px;color:{INK};">{t}.</span> '
                 f'<span style="{DM}font-size:14px;line-height:1.45;color:{INK2};">{d}</span></span></li>'
                 for i, (t, d) in enumerate(principles))

    def mini(e, c, kind):
        cells = "".join(
            f'<span style="width:4px;height:100%;{("background:" + TAPE) if i < e else ("border:1px dashed #CFCBC2;box-sizing:border-box" if i == c else "border:1px solid #3A3A3E;box-sizing:border-box")};"></span>'
            for i in range(4))
        top = 46 if kind == "welcome" else (54 if kind == "done" else 16)
        bt = (f'<div style="position:absolute;left:0;right:8px;top:{top}px;height:12px;background:{COT};display:flex;justify-content:flex-end;padding-right:5px;">'
              f'<div style="width:36px;height:100%;background:{BAR};display:flex;justify-content:space-evenly;">{cells}</div></div>')
        blk = lambda t, w, h, c: f'<div style="position:absolute;left:8px;top:{t}px;width:{w};height:{h}px;background:{c};border-radius:2px;"></div>'
        if kind == "welcome":
            rest = (blk(16, "40%", 7, INK) + blk(68, "70%", 9, INK) + blk(80, "50%", 9, INK)
                    + blk(112, "calc(100% - 16px)", 9, "#FFFFFF") + blk(124, "calc(100% - 16px)", 9, "#393A40") + blk(136, "calc(100% - 16px)", 10, RED))
        elif kind == "done":
            rest = (blk(16, "30%", 5, INK2) + f'<div style="position:absolute;left:0;right:0;top:78px;text-align:center;{AR}font-weight:900;'
                    f'font-stretch:125%;font-size:20px;line-height:1;color:{INK};">1500</div>' + blk(136, "calc(100% - 16px)", 10, RED))
        else:
            ctac = DIS_BG if kind == "agree" else RED
            body_c = "#393A40"
            rest = (blk(38, "75%", 7, INK) + blk(56, "calc(100% - 16px)", 30 if kind == "agree" else 12, body_c)
                    + blk(94 if kind == "agree" else 74, "calc(100% - 16px)", 12, body_c) + blk(136, "calc(100% - 16px)", 10, ctac))
            if kind == "game":
                rest = (blk(38, "50%", 7, INK) + blk(54, "calc(50% - 10px)", 10, COT) + blk(70, "calc(100% - 16px)", 10, body_c)
                        + f'<div style="position:absolute;left:8px;right:8px;top:88px;height:10px;background:{RED};border-radius:2px;"></div>'
                        + '<div style="position:absolute;left:0;right:0;bottom:0;height:56px;background:#2B2B2E;"></div>')
        return (f'<div aria-hidden="true" style="position:relative;height:156px;border:1px solid #3A3B41;border-radius:10px;'
                f'background:{G};overflow:hidden;">{bt}{rest}</div>')
    flow_items = [("Welcome", 0, -1, "welcome"), ("Agreement", 0, 0, "agree"), ("You", 1, 1, "form"),
                  ("Your game", 2, 2, "game"), ("Gym", 3, 3, "form"), ("You&#39;re in", 4, -1, "done")]
    flow = "".join(
        f'<div style="display:flex;flex-direction:column;gap:8px;">{mini(e, c, k)}'
        f'<span style="{DM}font-size:12px;font-weight:600;color:{INK};">{n}</span></div>' for n, e, c, k in flow_items)
    body = (
        f'<div style="position:relative;width:640px;height:{H}px;overflow:hidden;background:{G};color:{INK};{DM}">'
        + belt(0, 2, 2, h=34, tip=600, bar_w=120, tip_len=28, left=-10, sw=10)
        + f'<div style="position:absolute;left:48px;top:76px;width:544px;">'
        f'<p style="{CAPS}margin:0;">Look 5 of 6 · ELO RATED signup</p>'
        f'<h1 style="margin:12px 0 0;{AR}font-weight:900;font-stretch:125%;font-size:64px;line-height:.95;letter-spacing:-1px;'
        f'text-transform:uppercase;color:{INK};">Belt Up</h1>'
        f'<p style="margin:18px 0 0;{DM}font-size:20px;line-height:1.4;color:{INK};">Signup is your first belt: four steps earn four '
        f'stripes, and the last screen ties it on.</p>'
        f'<p style="margin:14px 0 0;{DM}font-size:15px;line-height:1.5;color:{INK2};">Why it fits: every jiu-jitsu athlete already reads '
        f'stripes as progress, so the progress bar needs no explaining, and it turns a form into the sport&#39;s own ritual on day one.</p>'
        f'<p style="margin:16px 0 0;padding:12px 14px;border:1px solid #3A3B41;border-radius:6px;{DM}font-size:14px;line-height:1.45;color:{INK};">'
        f'<span style="font-weight:700;">Progress, not rank.</span> The belt only counts signup steps. Everyone ties on the same '
        f'white belt here, whatever they wear on the mat. It never claims or shows anyone&#39;s real rank.</p>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Palette</h2>'
        f'<div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:14px 12px;">{swatches}</div>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Type</h2>'
        f'<div style="display:flex;flex-direction:column;gap:12px;border-top:1px solid #2F3036;padding-top:14px;">'
        f'<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;"><span style="{AR}font-weight:800;'
        f'font-stretch:112%;font-size:28px;text-transform:uppercase;">Put your name on it</span><span style="{DM}font-size:12px;color:{INK2};">Archivo 800, width 112</span></div>'
        f'<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;"><span style="{DM}font-size:17px;">'
        f'Body, inputs and buttons in DM Sans</span><span style="{DM}font-size:12px;color:{INK2};">DM Sans 400 to 700</span></div>'
        f'<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;"><span style="font-family:&#39;Bebas Neue&#39;,'
        f'sans-serif;font-size:30px;letter-spacing:1.5px;line-height:1;">ELO RATED</span><span style="{DM}font-size:12px;color:{INK2};">Bebas Neue, wordmark only</span></div></div>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Principles</h2>'
        f'<ul style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px;">{pr}</ul>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Flow</h2>'
        f'<div style="display:grid;grid-template-columns:repeat(6, minmax(0, 1fr));gap:10px;">{flow}</div></div></div>')
    return doc("L5 Cover", FONTS, CSS, 640, H, body), H


if __name__ == "__main__":
    sizes = {}
    c, H = cover()
    sizes["L5-00-Cover"] = (write("L5-00-Cover", c), 640, H)
    for name, fn in [("L5-01-Welcome", welcome), ("L5-02-Agreement", agreement), ("L5-03-You", you),
                     ("L5-04-Your-Game", game), ("L5-05-Gym", gym), ("L5-06-Youre-In", done)]:
        sizes[name] = (write(name, fn()), 390, 844)
    for k, v in sizes.items():
        print(k, v)
