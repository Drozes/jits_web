"""L6 "Corner Coach": signup as a conversation with the ELO RATED corner."""
from common import *

FONTS = "https://fonts.googleapis.com/css2?family=Inter:wght@400..800&family=Bebas+Neue&display=swap"
G, BUB, CARD, CARD2, FIELD = "#0D0F14", "#1A1D24", "#1E222B", "#262A34", "#141720"
LINE, TRAY = "#2E333D", "#12151B"
CHALK, INK, INK2, GREEN = "#E8EDF2", "#E8EDF2", "#9CA3AF", "#3DDC97"
DIS_BG, DIS_INK = "#641F24", "#EDBFC3"
CSS = ("a{color:#E8EDF2;text-decoration:underline;text-underline-offset:3px}a:hover{color:#ffffff}"
       "input::placeholder{color:#9CA3AF}")
IN = "font-family:'Inter',sans-serif;"
BB = "font-family:'Bebas Neue',sans-serif;"
CAPS = f"{IN}font-weight:600;font-size:11px;line-height:1;letter-spacing:1.2px;text-transform:uppercase;color:{INK2};"


def badge(size, earned, current):
    c = size / 2
    r = c - 2
    segs = []
    for i in range(4):
        col = CHALK if i < earned else ("#7D8593" if i == current else "#363B46")
        dash = ' stroke-dasharray="2.5 3"' if i == current else ""
        segs.append(f'<path d="{arc(c, c, r, -90 + i * 90 + 8, -90 + (i + 1) * 90 - 8)}" stroke="{col}" stroke-width="2.5" '
                    f'fill="none" stroke-linecap="round"{dash}/>')
    inner = size - 12
    return (f'<div style="position:relative;flex:none;width:{size}px;height:{size}px;">'
            f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 {size} {size}" style="position:absolute;left:0;top:0;">'
            + "".join(segs) + '</svg>'
            f'<div style="position:absolute;left:6px;top:6px;width:{inner}px;height:{inner}px;border-radius:50%;background:{CARD};'
            f'display:flex;align-items:center;justify-content:center;{BB}font-size:{inner * 0.55:.0f}px;line-height:1;'
            f'letter-spacing:.5px;color:{INK};padding-top:2px;box-sizing:border-box;">ER</div></div>')


def mini_avatar():
    return (f'<div aria-hidden="true" style="flex:none;width:28px;height:28px;border-radius:50%;background:{CARD};'
            f'border:1px solid {LINE};box-sizing:border-box;display:flex;align-items:center;justify-content:center;'
            f'{BB}font-size:14px;line-height:1;color:{INK};padding-top:2px;">ER</div>')


def header(sub, earned, current, back=True):
    b = (f'<button type="button" aria-label="Back" style="width:44px;height:44px;border:0;background:transparent;padding:0;'
         f'display:flex;align-items:center;justify-content:center;cursor:pointer;">{icon("back", 24, INK, 2.2)}</button>'
         if back else '<div style="width:12px;"></div>')
    return (f'<div style="position:absolute;left:0;top:47px;width:390px;height:60px;box-sizing:border-box;padding:0 16px 0 4px;'
            f'display:flex;align-items:center;gap:8px;border-bottom:1px solid {LINE};background:{G};">{b}{badge(44, earned, current)}'
            f'<div style="display:flex;flex-direction:column;gap:3px;margin-left:4px;">'
            f'<span style="{IN}font-weight:700;font-size:16px;line-height:1.1;color:{INK};">Your corner</span>'
            f'<span style="{IN}font-size:12px;line-height:1.1;color:{INK2};">{sub}</span></div></div>')


def bubble(html, last=False):
    rad = "18px 18px 18px 6px" if last else "18px 18px 18px 6px"
    return (f'<p style="margin:0;align-self:flex-start;max-width:280px;box-sizing:border-box;background:{BUB};color:{INK};'
            f'border-radius:{rad};padding:10px 14px;{IN}font-size:15px;line-height:1.45;">{html}</p>')


def coach(*parts):
    """parts: strings become bubbles, ('raw', html) blocks are placed as-is in the column."""
    items = []
    for p in parts:
        items.append(p[1] if isinstance(p, tuple) else bubble(p))
    return (f'<div style="display:flex;align-items:flex-end;gap:8px;padding:0 16px 0 12px;">{mini_avatar()}'
            f'<div style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1;">{"".join(items)}</div></div>')


def user(html, sub=None):
    s = (f'<span style="{IN}font-size:12px;color:{INK2};padding-right:4px;">{sub}</span>' if sub else "")
    return (f'<div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;padding:0 16px;">'
            f'<p style="margin:0;max-width:260px;background:{CHALK};color:#0D0F14;border-radius:18px 18px 6px 18px;'
            f'padding:10px 14px;display:flex;align-items:center;gap:8px;{IN}font-weight:500;font-size:15px;line-height:1.4;">{html}</p>{s}</div>')


def saved(text):
    return (f'<div style="display:flex;justify-content:center;"><span style="display:inline-flex;align-items:center;gap:6px;'
            f'height:28px;padding:0 12px;border-radius:14px;border:1px solid {LINE};{IN}font-size:12px;color:{INK2};">'
            f'{icon("check", 14, CHALK, 2.6)}{text}</span></div>')


def thread(inner, top=108, bottom=None, end=False):
    pos = f"bottom:{bottom}px;" if bottom is not None else ""
    jc = "justify-content:flex-end;" if end else ""
    return (f'<div style="position:absolute;left:0;top:{top}px;{pos}width:390px;box-sizing:border-box;padding:14px 0;'
            f'display:flex;flex-direction:column;gap:12px;{jc}">{inner}</div>')


def btn_red(label, disabled=False, h=56):
    if disabled:
        return (f'<button type="button" disabled aria-disabled="true" style="width:100%;height:{h}px;border:0;border-radius:28px;'
                f'background:{DIS_BG};color:{DIS_INK};{IN}font-weight:700;font-size:16px;">{label}</button>')
    return (f'<button type="button" style="width:100%;height:{h}px;border:0;border-radius:28px;background:{RED};color:#0D0F14;'
            f'{IN}font-weight:700;font-size:16px;cursor:pointer;">{label}</button>')


def tray(inner, pad="12px 16px 34px"):
    return (f'<div style="position:absolute;left:0;bottom:0;width:390px;box-sizing:border-box;padding:{pad};background:{TRAY};'
            f'border-top:1px solid {LINE};display:flex;flex-direction:column;gap:10px;">{inner}</div>')


def field(fid, value, lbl, extra_style="", trailing=""):
    return (f'<div style="display:flex;flex-direction:column;gap:6px;min-width:0;"><label for="{fid}" style="{CAPS}">{lbl}</label>'
            f'<div style="position:relative;"><input id="{fid}" value="{value}" style="box-sizing:border-box;width:100%;height:48px;'
            f'padding:0 14px;background:{FIELD};border:1px solid {LINE};border-radius:12px;color:{INK};{IN}font-weight:500;'
            f'font-size:16px;outline:none;{extra_style}">{trailing}</div></div>')


def frame(title, inner):
    root = (f'<div style="position:relative;width:390px;height:844px;overflow:hidden;background:{G};color:{INK};{IN}">'
            f'{inner}{statusbar(INK)}{home_indicator(INK)}</div>')
    return doc(title, FONTS, CSS, 390, 844, root)


def portrait(size):
    return (f'<svg aria-hidden="true" width="{size}" height="{size}" viewBox="0 0 96 96">'
            f'<rect width="96" height="96" fill="#46505E"/>'
            f'<path d="M14 96c2-19 16-29 34-29s32 10 34 29z" fill="#29313C"/>'
            f'<rect x="41" y="54" width="14" height="16" rx="5" fill="#B99C84"/>'
            f'<ellipse cx="48" cy="41" rx="15" ry="18" fill="#C7A88E"/>'
            f'<path d="M33 38c0-11 7-17 15-17s15 6 15 17c-3-6-8-8-15-8s-12 2-15 8z" fill="#2B2420"/></svg>')


# ---------- 01 Welcome ----------
def welcome():
    card = (f'<div style="align-self:flex-start;width:280px;box-sizing:border-box;background:{CARD};border:1px solid {LINE};'
            f'border-radius:18px 18px 18px 6px;padding:16px 16px 14px;">'
            f'<p style="{CAPS}margin:0;">What&#39;s your number?</p>'
            f'<p style="margin:8px 0 0;display:flex;align-items:baseline;gap:10px;"><span style="{IN}font-weight:800;font-size:46px;'
            f'line-height:1;letter-spacing:-1.5px;color:{INK};">1500</span><span style="{IN}font-size:13px;color:{INK2};">to start</span></p>'
            f'<p style="margin:8px 0 0;{IN}font-size:13px;line-height:1.45;color:{INK2};">Every new athlete starts here. '
            f'Each ranked result moves it.</p></div>')
    inner = (
        header("ELO RATED · Signup", 0, -1, back=False)
        + thread(
            f'<div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:6px 0 4px;">'
            f'<span style="{BB}font-size:40px;line-height:1;letter-spacing:2px;color:{INK};">ELO RATED</span>'
            f'<span style="{IN}font-size:13px;color:{INK2};">Ranked jiu-jitsu, on video</span></div>'
            + coach("Hey, I&#39;m your corner.",
                    "Roll ranked matches, get every one on video, and earn an Elo rating that moves with each result.",
                    ("raw", card), "How do you want to sign up?"))
        + tray(
            f'<button type="button" style="height:52px;border:0;border-radius:26px;background:#FFFFFF;color:#000000;display:flex;'
            f'align-items:center;justify-content:center;gap:10px;{IN}font-weight:600;font-size:16px;cursor:pointer;">'
            f'{apple_svg(19, "#000000")}Continue with Apple</button>'
            f'<button type="button" style="height:52px;border:1px solid #3A404C;border-radius:26px;background:transparent;color:{INK};'
            f'display:flex;align-items:center;justify-content:center;gap:10px;{IN}font-weight:600;font-size:16px;cursor:pointer;">'
            f'{google_svg(19)}Continue with Google</button>'
            + btn_red("Continue with email")
            + f'<p style="margin:0;height:44px;display:flex;align-items:center;justify-content:center;gap:6px;{IN}font-size:14px;'
            f'color:{INK2};">Already have an account? <a href="#signin" style="display:inline-block;font-weight:700;line-height:20px;padding:12px 6px;margin:0 -6px;">Sign in</a></p>',
            pad="14px 16px 26px"))
    return frame("L6 Welcome", inner)


# ---------- 02 Agreement ----------
def cb(cid, text, last=False):
    bb = "" if last else f"border-bottom:1px solid {LINE};"
    return (f'<label for="{cid}" style="display:flex;align-items:flex-start;gap:12px;min-height:48px;padding:13px 0;{bb}'
            f'{IN}font-size:15px;line-height:1.45;color:{INK};cursor:pointer;">'
            f'<input id="{cid}" type="checkbox" style="appearance:none;-webkit-appearance:none;flex:none;margin:0;width:24px;'
            f'height:24px;border:2px solid #8B93A1;border-radius:7px;background:transparent;"><span>{text}</span></label>')


def agreement():
    consent = (
        f'<section aria-labelledby="l6-agree-h" style="margin:2px 16px 0;background:{CARD};border:1px solid {LINE};border-radius:18px;'
        f'padding:18px 18px 14px;">'
        f'<div style="display:flex;align-items:center;gap:10px;">{icon("shield", 20, INK, 2)}'
        f'<h2 id="l6-agree-h" style="margin:0;{IN}font-weight:700;font-size:18px;color:{INK};">The agreement</h2></div>'
        f'<p style="{CAPS}margin:16px 0 8px;">Injury waiver</p>'
        f'<p style="margin:0;{IN}font-size:16px;line-height:1.5;color:{INK};">Jiu-jitsu is a contact sport and you can get hurt. '
        f'You accept that risk and release other athletes and ELO RATED from claims, including for negligence. '
        f'Read <a href="#section-5" style="font-weight:700;">Section 5</a>.</p>'
        f'<div style="margin-top:10px;border-top:1px solid {LINE};">'
        + cb("l6-terms", 'I agree to the <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>')
        + cb("l6-waiver", "I accept the injury waiver and release (Section 5)", last=True)
        + f'</div><p style="margin:6px 0 0;display:flex;align-items:center;gap:7px;{IN}font-size:12px;color:{INK2};">'
        f'{icon("clock", 15, INK2, 1.8)}We save the version you accept and the time.</p></section>')
    inner = (
        header("ELO RATED · Step 1 of 4", 0, 0)
        + thread(user(f'{google_svg(16)}Continue with Google', "alex@example.com")
                 + coach("You&#39;re signed in. Before we roll, read this.")
                 + consent)
        + tray(f'<p style="margin:0;text-align:center;{IN}font-size:13px;color:{INK2};">Tick both boxes to continue.</p>'
               + btn_red("Agree and continue", disabled=True)))
    return frame("L6 Agreement", inner)


# ---------- 03 You ----------
def you():
    pill = (f"height:44px;padding:0 12px;white-space:nowrap;border:1px solid #3A404C;border-radius:22px;background:transparent;color:{INK};"
            f"{IN}font-weight:600;font-size:13px;cursor:pointer;")
    card = (
        f'<div style="margin:0 16px 0 44px;background:{CARD};border:1px solid {LINE};border-radius:18px 18px 6px 18px;padding:16px;">'
        f'<div style="display:flex;align-items:center;gap:14px;">'
        f'<div style="flex:none;width:64px;height:64px;border-radius:50%;overflow:hidden;">{portrait(64)}</div>'
        f'<div style="display:flex;flex-direction:column;gap:8px;min-width:0;">'
        f'<p style="margin:0;display:flex;align-items:center;gap:6px;{IN}font-size:12px;color:{INK2};">{google_svg(13)}From your Google account</p>'
        f'<div style="display:flex;gap:6px;"><button type="button" style="{pill}">Change photo</button>'
        f'<button type="button" style="{pill}">Remove</button></div></div></div>'
        f'<div style="margin-top:14px;display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:10px;">'
        + field("l6-first", "Alex", "First name") + field("l6-last", "Moreau", "Last name") + '</div></div>')
    dob = (
        f'<div style="margin:0 16px 0 48px;background:{CARD};border:1px solid {LINE};border-radius:18px 18px 6px 18px;padding:14px 16px;">'
        + field("l6-dob", "Mar 14, 1996", "Date of birth", "padding-right:44px;",
                f'<span style="position:absolute;right:14px;top:14px;">{icon("cal", 20, INK2, 1.8)}</span>')
        + f'<p style="margin:8px 0 0;{IN}font-size:13px;color:{INK2};">You must be at least 18 to compete.</p></div>')
    inner = (
        header("ELO RATED · Step 2 of 4", 1, 1)
        + thread(saved("Agreement saved")
                 + coach("Got your photo and name from Google. Look right?") + card
                 + coach("And your date of birth?") + dob)
        + tray(btn_red("Continue")))
    return frame("L6 You", inner)


# ---------- 04 Your game (keyboard up) ----------
def game():
    chip_on = (f"height:44px;padding:0 18px;border:0;border-radius:22px;background:{CHALK};color:#0D0F14;display:flex;"
               f"align-items:center;gap:6px;{IN}font-weight:600;font-size:15px;")
    chip_off = (f"height:44px;padding:0 18px;border:1px solid #3A404C;border-radius:22px;background:transparent;color:{INK};"
                f"{IN}font-weight:600;font-size:15px;")
    chips = (f'<div role="radiogroup" aria-label="Gender" style="display:flex;justify-content:flex-end;gap:8px;padding:0 16px;">'
             f'<button type="button" role="radio" aria-checked="true" style="{chip_on}">{icon("check", 16, "#0D0F14", 2.6)}Male</button>'
             f'<button type="button" role="radio" aria-checked="false" style="{chip_off}">Female</button></div>')
    composer = (
        f'<div style="position:absolute;left:0;top:518px;width:390px;height:76px;box-sizing:border-box;padding:10px 12px;'
        f'background:{TRAY};border-top:1px solid {LINE};display:flex;gap:10px;align-items:center;">'
        f'<label for="l6-weight" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);">Weight in lbs</label>'
        f'<div style="flex:1;height:56px;box-sizing:border-box;border:2px solid {CHALK};border-radius:28px;background:{FIELD};'
        f'display:flex;align-items:center;padding:0 18px;">'
        f'<input id="l6-weight" value="165" inputmode="numeric" style="width:36px;border:0;padding:0;margin:0;background:transparent;'
        f'color:{INK};{IN}font-weight:600;font-size:19px;outline:none;">'
        f'<span aria-hidden="true" style="width:2px;height:24px;background:{CHALK};"></span>'
        f'<span style="margin-left:auto;{IN}font-weight:600;font-size:15px;color:{INK2};">lbs</span></div>'
        f'<button type="button" style="flex:none;width:104px;height:56px;border:0;border-radius:28px;background:{RED};color:#0D0F14;'
        f'{IN}font-weight:700;font-size:16px;cursor:pointer;">Next</button></div>')
    inner = (
        header("ELO RATED · Step 3 of 4", 2, 2)
        + thread(saved("Photo, name and birthday saved")
                 + coach("Male or female? Used for competition brackets.") + chips
                 + coach("Got an Instagram? It&#39;s optional.") + user("@alexmoreau")
                 + coach("Last one here: your weight in lbs. Used for weight class matching."),
                 bottom=844 - 518, end=True)
        + composer + numpad("#202227", "#4B4E56", "#FFFFFF"))
    return frame("L6 Your Game", inner)


# ---------- 05 Gym ----------
def gym():
    row = f"display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;border:0;text-align:left;{IN}cursor:pointer;"
    gyms = (
        f'<div role="radiogroup" aria-label="Home gym" style="margin:0 16px 0 48px;background:{CARD};border:1px solid {LINE};'
        f'border-radius:18px;overflow:hidden;">'
        f'<button type="button" role="radio" aria-checked="true" style="{row}min-height:64px;padding:0 16px;background:{CARD2};color:{INK};">'
        f'<span style="flex:1;display:flex;flex-direction:column;gap:3px;"><span style="font-weight:600;font-size:16px;">Toronto BJJ Academy</span>'
        f'<span style="font-size:13px;color:{INK2};">Toronto, ON</span></span>'
        f'<span style="width:26px;height:26px;border-radius:50%;background:{CHALK};display:flex;align-items:center;justify-content:center;">'
        f'{icon("check", 16, "#0D0F14", 2.8)}</span></button>'
        f'<button type="button" role="radio" aria-checked="false" style="{row}min-height:56px;padding:0 16px;background:transparent;'
        f'color:{INK};border-top:1px solid {LINE};"><span style="flex:1;font-weight:600;font-size:16px;">Free agent (no gym)</span>'
        f'<span aria-hidden="true" style="width:24px;height:24px;border-radius:50%;border:2px solid #6B7280;box-sizing:border-box;"></span></button>'
        f'<button type="button" style="{row}min-height:52px;padding:0 16px;background:transparent;color:{INK};border-top:1px solid {LINE};">'
        f'{icon("plus", 18, INK, 2.2)}<span style="font-size:15px;"><span style="color:{INK2};">Gym not listed?</span> '
        f'<span style="font-weight:700;text-decoration:underline;text-underline-offset:3px;">Add it</span></span></button></div>')
    inner = (
        header("ELO RATED · Step 4 of 4", 3, 3)
        + thread(saved("Brackets and weight saved")
                 + coach("Where do you train? I can use your location to fill in your city.")
                 + user(f'{icon("pin", 17, "#0D0F14", 2.2)}Use my location')
                 + coach("Found you: <span style=\"font-weight:700;\">Toronto, ON</span>. Which gym is home?") + gyms)
        + tray(btn_red("Continue")))
    return frame("L6 Gym", inner)


# ---------- 06 You're in ----------
def done():
    rating = (
        f'<div style="align-self:flex-start;width:100%;box-sizing:border-box;background:{CARD};border:1px solid {LINE};'
        f'border-radius:18px 18px 18px 6px;padding:18px 18px 16px;">'
        f'<p style="{CAPS}margin:0;">Your starting number</p>'
        f'<p style="margin:6px 0 0;{IN}font-weight:800;font-size:76px;line-height:1;letter-spacing:-3px;color:{INK};">1500</p>'
        f'<p style="margin:8px 0 0;{IN}font-size:14px;line-height:1.45;color:{INK2};">Every new athlete starts at 1500. '
        f'Win ranked matches and it climbs.</p></div>')
    notif = (
        f'<div style="align-self:flex-start;width:100%;box-sizing:border-box;background:{CARD};border:1px solid {LINE};'
        f'border-radius:18px 18px 18px 6px;padding:16px;display:flex;gap:12px;align-items:flex-start;">'
        f'<span style="flex:none;width:40px;height:40px;border-radius:50%;background:{CARD2};display:flex;align-items:center;'
        f'justify-content:center;">{icon("bell", 20, INK, 1.9)}</span><div>'
        f'<p style="margin:0;{IN}font-weight:700;font-size:16px;line-height:1.3;color:{INK};">Get told when someone challenges you</p>'
        f'<p style="margin:4px 0 0;{IN}font-size:13px;line-height:1.45;color:{INK2};">iOS asks for permission next. '
        f'You can change it in Settings any time.</p></div></div>')
    inner = (
        header("ELO RATED · All four done", 4, -1, back=False)
        + thread(saved("Home gym saved")
                 + coach("That&#39;s everything, Alex. You&#39;re in.", ("raw", rating))
                 + coach("Want me to tell you when someone challenges you?", ("raw", notif)))
        + tray(btn_red("Turn on notifications")
               + f'<button type="button" style="height:44px;border:0;background:transparent;color:{INK};{IN}font-weight:600;'
               f'font-size:15px;cursor:pointer;">Not now</button>', pad="12px 16px 24px"))
    return frame("L6 You're In", inner)


# ---------- 00 Cover ----------
def cover():
    H = 1612
    sw = [("Ground", G, "Page"), ("Coach bubble", BUB, "Coach messages"), ("Card", CARD, "Answer cards, inputs"),
          ("Selected", CARD2, "Chosen row"), ("Chalk", CHALK, "Your answers, type"), ("Ink 2", INK2, "Secondary type"),
          ("Line", LINE, "Hairlines, card edges"), ("Signal Red", RED, "The one action")]
    swatches = "".join(
        f'<div style="display:flex;flex-direction:column;gap:6px;"><div style="height:56px;border-radius:10px;background:{c};'
        f'border:1px solid #343A46;"></div><span style="{IN}font-weight:700;font-size:12px;color:{INK};">{n}</span>'
        f'<span style="{IN}font-size:11px;color:{INK2};">{c} · {u}</span></div>' for n, c, u in sw)
    principles = [("One question per message", "The corner asks one thing, in plain words, and says why it asks."),
                  ("Answers live in the thread", "Chips, inputs and cards slide in under the question, and earlier answers stay readable above."),
                  ("Consent is a card, not a footnote", "Full width, the waiver line in full, two unticked boxes, and a dimmed Agree and continue until both are ticked."),
                  ("One red action", "Signal Red is only the button in the bottom tray, or the send button riding on the keyboard."),
                  ("A monogram, not a mascot", "The coach is the ER badge. Its ring fills one quarter per step. No face, no character.")]
    pr = "".join(f'<li style="display:flex;gap:14px;"><span style="flex:none;width:24px;height:24px;border-radius:50%;background:{BUB};'
                 f'display:flex;align-items:center;justify-content:center;{IN}font-weight:700;font-size:12px;color:{INK};">{i + 1}</span>'
                 f'<span style="{IN}font-size:14px;line-height:1.5;color:{INK2};"><span style="font-weight:700;color:{INK};">{t}.</span> {d}</span></li>'
                 for i, (t, d) in enumerate(principles))

    def mini(kind, e, c):
        L = lambda t, w, h=10: f'<div style="position:absolute;left:8px;top:{t}px;width:{w}px;height:{h}px;border-radius:5px;background:{BUB};"></div>'
        R = lambda t, w, h=10: f'<div style="position:absolute;right:8px;top:{t}px;width:{w}px;height:{h}px;border-radius:5px;background:{CHALK};"></div>'
        C = lambda t, h: f'<div style="position:absolute;left:8px;right:8px;top:{t}px;height:{h}px;border-radius:7px;background:{CARD};border:1px solid #3A404C;"></div>'
        red = lambda col=RED: f'<div style="position:absolute;left:8px;right:8px;bottom:10px;height:11px;border-radius:6px;background:{col};"></div>'
        body = {
            "welcome": L(34, 50) + L(48, 60) + C(62, 28) + f'<div style="position:absolute;left:8px;right:8px;bottom:40px;height:9px;border-radius:5px;background:#FFFFFF;"></div>'
                       + f'<div style="position:absolute;left:8px;right:8px;bottom:26px;height:9px;border-radius:5px;border:1px solid #3A404C;box-sizing:border-box;"></div>' + red(),
            "agree": R(34, 44) + L(50, 54) + C(66, 58) + red(DIS_BG),
            "you": L(34, 54) + C(50, 40) + L(98, 40) + C(114, 18) + red(),
            "game": L(34, 52) + R(50, 34) + L(66, 44) + R(82, 36) + f'<div style="position:absolute;left:0;right:0;bottom:0;height:44px;background:#202227;"></div>'
                    + f'<div style="position:absolute;left:8px;right:8px;bottom:50px;height:11px;border-radius:6px;background:{RED};"></div>',
            "gym": L(34, 56) + R(50, 40) + L(66, 50) + C(82, 40) + red(),
            "done": L(34, 46) + f'<div style="position:absolute;left:8px;top:50px;{IN}font-weight:800;font-size:20px;letter-spacing:-.5px;color:{INK};">1500</div>' + C(84, 30) + red(),
        }[kind]
        return (f'<div aria-hidden="true" style="position:relative;height:160px;border:1px solid #343A46;border-radius:10px;background:{G};overflow:hidden;">'
                f'<div style="position:absolute;left:6px;top:6px;transform:scale(.5);transform-origin:0 0;">{badge(40, e, c)}</div>{body}</div>')
    flow_items = [("Welcome", "welcome", 0, -1), ("Agreement", "agree", 0, 0), ("You", "you", 1, 1),
                  ("Your game", "game", 2, 2), ("Gym", "gym", 3, 3), ("You&#39;re in", "done", 4, -1)]
    flow = "".join(f'<div style="display:flex;flex-direction:column;gap:8px;">{mini(k, e, c)}'
                   f'<span style="{IN}font-size:12px;font-weight:600;color:{INK};">{n}</span></div>' for n, k, e, c in flow_items)
    sample = (
        f'<div style="display:flex;flex-direction:column;gap:6px;width:250px;">'
        f'<p style="margin:0;align-self:flex-start;background:{BUB};border-radius:16px 16px 16px 5px;padding:9px 13px;{IN}font-size:14px;color:{INK};">Male or female?</p>'
        f'<p style="margin:0;align-self:flex-end;background:{CHALK};color:#0D0F14;border-radius:16px 16px 5px 16px;padding:9px 13px;{IN}font-weight:500;font-size:14px;">Male</p></div>')
    body = (
        f'<div style="position:relative;width:640px;height:{H}px;overflow:hidden;background:{G};color:{INK};{IN}">'
        f'<div style="position:absolute;left:48px;top:48px;width:544px;">'
        f'<div style="display:flex;align-items:center;justify-content:space-between;">{badge(72, 4, -1)}'
        f'<p style="{CAPS}margin:0;">Look 6 of 6 · ELO RATED signup</p></div>'
        f'<h1 style="margin:22px 0 0;{IN}font-weight:800;font-size:60px;line-height:1;letter-spacing:-2.4px;color:{INK};">Corner Coach</h1>'
        f'<p style="margin:16px 0 0;{IN}font-size:20px;line-height:1.4;color:{INK};">Signup as a conversation with your corner: one '
        f'question at a time, answered with chips, inputs and cards that slide into the thread.</p>'
        f'<p style="margin:14px 0 0;{IN}font-size:15px;line-height:1.55;color:{INK2};">Why it fits: between rounds, your corner is the '
        f'voice you trust. A chat keeps every screen short, explains why each question is asked, and leaves a readable record of '
        f'what you agreed to and what you told us.</p>'
        f'<p style="margin:16px 0 0;padding:12px 14px;border:1px solid #343A46;border-radius:12px;{IN}font-size:14px;line-height:1.5;color:{INK};">'
        f'<span style="font-weight:700;">The coach is a badge.</span> The ER monogram speaks for ELO RATED. It is never a person, a face '
        f'or a character, and its ring doubles as the step counter.</p>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Palette</h2>'
        f'<div style="display:grid;grid-template-columns:repeat(4, minmax(0, 1fr));gap:14px 12px;">{swatches}</div>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Type</h2>'
        f'<div style="display:flex;flex-direction:column;gap:14px;border-top:1px solid #262B35;padding-top:14px;">'
        f'<div style="display:flex;align-items:baseline;justify-content:space-between;gap:12px;"><span style="{IN}font-weight:800;'
        f'font-size:30px;letter-spacing:-1px;">One thing at a time.</span><span style="{IN}font-size:12px;color:{INK2};">Inter 800, headings and numbers</span></div>'
        f'<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">{sample}'
        f'<span style="{IN}font-size:12px;color:{INK2};">Inter 400 to 600, messages and inputs</span></div>'
        f'<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;"><span style="display:flex;align-items:center;gap:14px;">'
        f'{badge(44, 2, 2)}<span style="{BB}font-size:30px;letter-spacing:1.5px;line-height:1;">ELO RATED</span></span>'
        f'<span style="{IN}font-size:12px;color:{INK2};">Bebas Neue, monogram and wordmark</span></div></div>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Principles</h2>'
        f'<ul style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px;">{pr}</ul>'
        f'<h2 style="{CAPS}margin:30px 0 12px;">Flow</h2>'
        f'<div style="display:grid;grid-template-columns:repeat(6, minmax(0, 1fr));gap:10px;">{flow}</div></div></div>')
    return doc("L6 Cover", FONTS, CSS, 640, H, body), H


if __name__ == "__main__":
    c, H = cover()
    print("L6-00-Cover", write("L6-00-Cover", c), 640, H)
    for name, fn in [("L6-01-Welcome", welcome), ("L6-02-Agreement", agreement), ("L6-03-You", you),
                     ("L6-04-Your-Game", game), ("L6-05-Gym", gym), ("L6-06-Youre-In", done)]:
        print(name, write(name, fn()), 390, 844)
