from common import *
import re

GROUND = "#F3ECE0"; BOARD = "#FFFCF5"; INK = "#221B14"; INK2 = "#5A4E42"; INK3 = "#6B5E51"
LINE = "#D9CCB7"; FIELD = "#94846D"; BLUE = "#1D4F91"; TAPE = "rgba(231,213,160,0.9)"; PENCIL = "#CDBFA8"
RED = "#E63946"; ONRED = "#140F0C"; DIM = "#F2C2BF"; ONDIM = "#5C1E23"

FONTS = "family=Bebas+Neue&amp;family=Caveat:wght@600;700&amp;family=Fraunces:opsz,wght,SOFT@9..144,300..800,0..100&amp;family=Inter:wght@400;500;600;700"
CSS = f"""body{{margin:0;background:{GROUND}}}
*{{box-sizing:border-box}}
a{{color:{BLUE};text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1.5px}}a:hover{{color:#123766}}
.fr{{text-wrap:balance;font-family:Fraunces,serif;font-variation-settings:"SOFT" 100;font-optical-sizing:auto;letter-spacing:-0.01em}}
.cv{{font-family:Caveat,cursive}}
button{{font-family:Inter,sans-serif;cursor:pointer}}
input{{font-family:Inter,sans-serif}}
input::placeholder{{color:{INK3};opacity:1}}"""

TAPE_CLIP = "clip-path:polygon(0 12%,4% 0,9% 10%,14% 0,100% 0,96% 14%,100% 30%,95% 50%,100% 70%,96% 86%,100% 100%,6% 100%,0 88%,4% 70%,0 50%,4% 30%)"

def tape(left, top, w=62, rot=-4):
    return f'<span aria-hidden="true" style="position:absolute;left:{left}px;top:{top}px;width:{w}px;height:20px;background:{TAPE};transform:rotate({rot}deg);{TAPE_CLIP}"></span>'

def curly(html):
    return re.sub(r">([^<]*)<", lambda m: ">" + m.group(1).replace("'", "’") + "<", html)

def screen(title, body, extra=""):
    body = curly(body); extra = curly(extra)
    root = (f'<div style="width:390px;height:844px;position:relative;overflow:hidden;background:{GROUND};font-family:Inter,sans-serif;color:{INK}">'
            f'{status_bar(INK)}{body}{extra}</div>')
    return doc(title, 390, 844, FONTS, CSS, root)

def tally(done, closed=False, scale=1.0, sw=3):
    w = int(46 * scale); h = int(26 * scale)
    xs = [6, 15, 24, 33]
    out = []
    for i, x in enumerate(xs):
        c = BLUE if i < done else PENCIL
        wob = (1.2, -1.0, 0.8, -1.4)[i]
        out.append(f'<path d="M{x} 3q{wob} 10 {wob/2:.1f} 20" stroke="{c}"/>')
    if closed:
        out.append(f'<path d="M1 20Q20 12 44 5" stroke="{BLUE}"/>')
    return (f'<svg aria-hidden="true" width="{w}" height="{h}" viewBox="0 0 46 26" fill="none" stroke-width="{sw}" stroke-linecap="round">'
            + "".join(out) + '</svg>')

def header(step, name):
    return (f'<div style="height:56px;display:flex;align-items:center;gap:12px;padding:0 16px">'
            f'<button aria-label="Back" style="width:44px;height:44px;border-radius:22px;border:1.5px solid {LINE};background:{BOARD};display:flex;align-items:center;justify-content:center;padding:0">{icon(I_BACK, INK, 20, 2.2)}</button>'
            f'<div style="display:flex;align-items:center;gap:10px">{tally(step)}'
            f'<span style="font:600 14px/1.2 Inter;color:{INK2}">Step {step} of 4 <span style="color:{INK3}">· {name}</span></span></div></div>')

def btn(label, kind="red", extra=""):
    st = {"red": f"background:{RED};color:{ONRED};border:0",
          "dim": f"background:{DIM};color:{ONDIM};border:0",
          "ink": f"background:{INK};color:{BOARD};border:0",
          "out": f"background:{BOARD};color:{INK};border:1.5px solid {INK3}"}[kind]
    dis = ' disabled aria-disabled="true"' if kind == "dim" else ""
    return (f'<button{dis} style="width:100%;height:54px;border-radius:12px;{st};font:600 17px/1 Inter;display:flex;align-items:center;justify-content:center;gap:10px{extra}">{label}</button>')

def bottom(inner, b=34):
    return f'<div style="position:absolute;left:20px;right:20px;bottom:{b}px;display:flex;flex-direction:column;gap:10px">{inner}</div>'

def field(label, value, w="100%", focus=False, suffix="", icn="", lab_id=""):
    border = f"2px solid {BLUE}" if focus else f"1.5px solid {FIELD}"
    caret = f'<span aria-hidden="true" style="display:inline-block;width:2px;height:22px;background:{BLUE};margin-left:-7px;vertical-align:middle"></span>' if focus else ""
    return (f'<label style="display:flex;flex-direction:column;gap:6px;width:{w}"><span style="font:600 14px/1.2 Inter;color:{INK2}">{label}</span>'
            f'<span style="height:52px;border-radius:10px;border:{border};background:{BOARD};display:flex;align-items:center;padding:0 14px;gap:8px">'
            f'<input value="{value}" readonly style="border:0;outline:0;background:transparent;font:500 17px/1 Inter;color:{INK};padding:0;min-width:0;{f"width:{len(value)}ch;font-variant-numeric:tabular-nums" if focus else "width:100%"}">{caret}'
            f'<span style="flex:1"></span>{suffix}{icn}</span></label>')

# ---------------------------------------------------------------- 01 Welcome
def welcome():
    item = lambda t: (f'<li style="display:flex;align-items:center;gap:12px;font:500 16px/1.35 Inter;color:{INK}">'
                      f'<span aria-hidden="true" style="width:24px;height:24px;border:2px solid {BLUE};border-radius:5px;flex:none;display:flex;align-items:center;justify-content:center">{icon(I_CHECK, BLUE, 18, 2.6)}</span>{t}</li>')
    body = (
        f'<div style="padding:14px 24px 0">'
        f'<div style="display:inline-block;background:{TAPE};padding:7px 14px 4px;transform:rotate(-2deg);{TAPE_CLIP}"><span style="font:400 30px/1 \'Bebas Neue\';letter-spacing:1.5px;color:{INK}">ELO RATED</span></div>'
        f'<h1 class="fr" style="margin:22px 0 0;font-size:46px;line-height:1.02;font-weight:650;color:{INK}">What\'s your number?</h1>'
        f'<p style="margin:14px 0 0;font:400 17px/1.5 Inter;color:{INK2}">Every ranked match you roll moves your rating. Let\'s get you on the board.</p>'
        f'<div style="position:relative;margin-top:24px;background:{BOARD};border:3px solid #CBBFAD;border-radius:8px;padding:18px 18px 18px">'
        f'{tape(-14, -8, 58, -32)}{tape(298, -8, 58, 30)}'
        f'<p class="cv" style="margin:0 0 12px;font-size:26px;font-weight:700;color:{BLUE};line-height:1">What you get:</p>'
        f'<ul style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px">'
        f'{item("A rating from every ranked match")}{item("Your matches on video")}{item("Highlight reels when you win")}</ul></div>'
        f'<div aria-hidden="true" style="margin:0 28px;height:8px;background:#CBBFAD;border-radius:0 0 4px 4px"></div>'
        f'</div>')
    b = bottom(
        btn(APPLE.format(c=BOARD) + "Continue with Apple", "ink") +
        btn(GOOGLE + "Continue with Google", "out") +
        btn(icon(I_MAIL, ONRED, 20, 2) + "Continue with email", "red") +
        f'<p style="margin:0;height:44px;display:flex;align-items:center;justify-content:center;font:400 15px/1 Inter;color:{INK2}">Already have an account?&#160;<a href="#signin" style="display:inline-block;font-weight:600;line-height:20px;padding:12px 6px;margin:0 -6px">Sign in</a></p>', 28)
    return screen("L3 Welcome", body, b + home_ind(INK))

# ---------------------------------------------------------------- 02 Agreement
def agreement():
    box = f'appearance:none;-webkit-appearance:none;width:26px;height:26px;margin:1px 0 0;flex:none;border:2px solid {INK2};border-radius:6px;background:{BOARD}'
    row = lambda i, inner, top: (f'<label for="ag{i}" style="display:flex;gap:14px;align-items:flex-start;padding:14px 4px;{top}">'
                                 f'<input type="checkbox" id="ag{i}" style="{box}"><span style="font:500 16px/1.45 Inter;color:{INK}">{inner}</span></label>')
    body = (
        header(1, "The paperwork") +
        f'<div style="padding:10px 24px 0">'
        f'<h1 class="fr" style="margin:0;font-size:36px;line-height:1.05;font-weight:650">Before you step on the mat</h1>'
        f'<p style="margin:12px 0 0;font:400 16px/1.5 Inter;color:{INK2}">Two ticks and you\'re through. The full Terms are one tap away whenever you want them.</p>'
        f'<div style="position:relative;margin-top:22px;background:{BOARD};border:1.5px solid {LINE};border-radius:8px;padding:18px 18px 16px">'
        f'{tape(126, -10, 70, -2)}'
        f'<p class="cv" style="margin:0 0 6px;font-size:23px;font-weight:700;color:{BLUE};line-height:1">The short version</p>'
        f'<p style="margin:0;font:500 17px/1.5 Inter;color:{INK}">Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and <span style="white-space:nowrap">ELO RATED</span> from claims, including for negligence. Read <a href="#terms-section-5">Section 5</a>.</p></div>'
        f'<div style="margin-top:12px">'
        + row(1, 'I agree to the <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>', "")
        + row(2, "I accept the injury waiver and release (Section 5)", f"border-top:1.5px dashed {PENCIL}")
        + '</div></div>')
    b = bottom(
        f'<p style="margin:0 0 2px;text-align:center;font:400 13px/1.4 Inter;color:{INK3}">We save the version you accept and the time.</p>' +
        btn("Agree and continue", "dim"))
    return screen("L3 Agreement", body, b + home_ind(INK))

# ---------------------------------------------------------------- 03 You
def you():
    body = (
        header(2, "About you") +
        f'<div style="padding:10px 24px 0">'
        f'<h1 class="fr" style="margin:0;font-size:36px;line-height:1.05;font-weight:650">Let\'s put a face to the name</h1>'
        f'<div style="display:flex;gap:22px;align-items:center;margin-top:26px">'
        f'<div style="position:relative;flex:none;background:{BOARD};border:1.5px solid {LINE};padding:8px 8px 10px;transform:rotate(-3deg)">'
        f'{tape(34, -12, 58, 3)}{portrait(118, shoulders="#8A7B6B", neck="#A3927D", face="#B8A894", hair="#6B5E51")}'
        f'<p class="cv" style="margin:6px 0 0;text-align:center;font-size:20px;font-weight:700;color:{BLUE};line-height:1">Alex</p></div>'
        f'<div style="display:flex;flex-direction:column;gap:4px;min-width:0">'
        f'<p style="margin:0 0 6px;display:flex;align-items:center;gap:7px;font:500 14px/1.3 Inter;color:{INK3}">{GOOGLE.replace("19", "15")}From your Google account</p>'
        f'<button style="height:44px;padding:0 16px;border-radius:10px;border:1.5px solid {INK3};background:{BOARD};color:{INK};font:600 15px/1 Inter;display:flex;align-items:center;gap:8px;align-self:flex-start">{icon(I_CAM, INK, 18, 1.8)}Change photo</button>'
        f'<button style="height:44px;padding:0 4px;border:0;background:transparent;color:{INK2};font:600 15px/1 Inter;text-decoration:underline;text-underline-offset:3px;align-self:flex-start">Remove</button></div></div>'
        f'<div style="display:flex;gap:12px;margin-top:28px">{field("First name", "Alex", "50%")}{field("Last name", "Moreau", "50%")}</div>'
        f'<div style="margin-top:16px">{field("Date of birth", "Mar 14, 1996", icn=icon(I_CAL, INK2, 22, 1.8))}</div>'
        f'<p style="margin:10px 0 0;display:flex;gap:8px;align-items:flex-start;font:500 14px/1.4 Inter;color:{INK2}"><span class="cv" style="font-size:20px;line-height:.9;color:{BLUE};font-weight:700">18+</span>You must be at least 18 to compete.</p>'
        f'</div>')
    return screen("L3 You", body, bottom(btn("Continue")) + home_ind(INK))

# ---------------------------------------------------------------- 04 Your game (keyboard)
def your_game():
    chip = lambda t, sel: (f'<button aria-pressed="{"true" if sel else "false"}" style="flex:1;height:48px;border-radius:10px;'
                           + (f'border:2px solid {INK};background:{BOARD};' if sel else f'border:1.5px solid {FIELD};background:transparent;')
                           + f'color:{INK};font:{"600" if sel else "500"} 16px/1 Inter;display:flex;align-items:center;justify-content:center;gap:8px">'
                           + (icon(I_CHECK, INK, 18, 2.6) if sel else "") + f'{t}</button>')
    helper = lambda t: f'<p style="margin:6px 0 0;font:400 13px/1.3 Inter;color:{INK3}">{t}</p>'
    body = (
        header(3, "Your game") +
        f'<div style="padding:14px 24px 0">'
        f'<h1 class="fr" style="margin:0;font-size:30px;line-height:1.05;font-weight:650">How do you compete?</h1>'
        f'<p style="margin:14px 0 6px;font:600 14px/1.2 Inter;color:{INK2}">Gender</p>'
        f'<div role="group" aria-label="Gender" style="display:flex;gap:10px">{chip("Male", True)}{chip("Female", False)}</div>'
        f'{helper("Used for competition brackets.")}'
        f'<div style="margin-top:12px">{field("Weight", "165", focus=True, suffix=f"<span style=\'font:600 15px/1 Inter;color:{INK3}\'>lbs</span>")}</div>'
        f'{helper("Used for weight class matching.")}'
        f'<div style="margin-top:12px">{field("Instagram <span style=\'font-weight:400;color:" + INK3 + "\'>(optional)</span>", "@alexmoreau")}</div>'
        f'</div>')
    b = f'<div style="position:absolute;left:20px;right:20px;top:487px">{btn("Continue")}</div>'
    return screen("L3 Your game", body, b + numpad(home=INK))

# ---------------------------------------------------------------- 05 Gym
def gym():
    radio = lambda sel: (f'<span aria-hidden="true" style="width:24px;height:24px;border-radius:12px;flex:none;border:2px solid {INK if sel else INK2};display:flex;align-items:center;justify-content:center">'
                         + (f'<span style="width:12px;height:12px;border-radius:6px;background:{INK}"></span>' if sel else "") + '</span>')
    body = (
        header(4, "Your gym") +
        f'<div style="padding:10px 24px 0">'
        f'<h1 class="fr" style="margin:0;font-size:36px;line-height:1.05;font-weight:650">Where do you train?</h1>'
        f'<button style="margin-top:22px;width:100%;height:48px;border-radius:10px;border:1.5px solid {INK3};background:{BOARD};color:{INK};font:600 16px/1 Inter;display:flex;align-items:center;justify-content:center;gap:9px">{icon(I_LOC, INK, 19, 2)}Use my location</button>'
        f'<div style="margin-top:14px;position:relative">{field("City", "Toronto, ON", icn=icon(I_CHECK, BLUE, 20, 2.6))}'
        f'<span class="cv" style="position:absolute;right:2px;top:-6px;font-size:20px;font-weight:700;color:{BLUE};transform:rotate(-3deg)">found you</span></div>'
        f'<p style="margin:20px 0 8px;font:600 14px/1.2 Inter;color:{INK2}">Home gym</p>'
        f'<label style="display:flex;align-items:center;gap:10px;height:48px;border-radius:10px;border:1.5px solid {FIELD};background:{BOARD};padding:0 14px;margin-bottom:8px">{icon(I_SEARCH, INK2, 20, 2)}'
        f'<input placeholder="Search gyms near Toronto" aria-label="Search gyms" style="border:0;outline:0;background:transparent;font:400 16px/1 Inter;color:{INK};width:100%;padding:0"></label>'
        f'<div role="radiogroup" aria-label="Home gym" style="display:flex;flex-direction:column;gap:8px">'
        f'<label style="position:relative;display:flex;align-items:center;gap:14px;min-height:64px;padding:10px 14px;border-radius:10px;border:2px solid {INK};background:{BOARD}">'
        f'{radio(True)}<input type="radio" name="gym" checked style="position:absolute;opacity:0;pointer-events:none">'
        f'<span style="display:flex;flex-direction:column;gap:3px"><span style="font:600 16px/1.2 Inter;color:{INK}">Toronto BJJ Academy</span><span style="font:400 13px/1.2 Inter;color:{INK3}">Toronto, ON</span></span></label>'
        f'<label style="position:relative;display:flex;align-items:center;gap:14px;min-height:52px;padding:0 14px;border-radius:10px;border:1.5px solid {FIELD}">'
        f'{radio(False)}<input type="radio" name="gym" style="position:absolute;opacity:0;pointer-events:none"><span style="font:500 16px/1.2 Inter;color:{INK}">Free agent (no gym)</span></label></div>'
        f'<a href="#add-gym" style="margin-top:8px;min-height:44px;display:flex;align-items:center;gap:8px;font:600 15px/1.3 Inter">{icon(I_PLUS, BLUE, 18, 2.2)}Can\'t find your gym? Add it</a>'
        f'</div>')
    return screen("L3 Gym", body, bottom(btn("Finish setup")) + home_ind(INK))

# ---------------------------------------------------------------- 06 You're in
def youre_in():
    body = (
        f'<div style="padding:18px 24px 0">'
        f'<div style="display:flex;align-items:center;gap:12px">{tally(4, True, 1.35, 3.2)}'
        f'<span class="cv" style="font-size:24px;font-weight:700;color:{BLUE};line-height:1">Warm-up done.</span></div>'
        f'<h1 class="fr" style="margin:16px 0 0;font-size:40px;line-height:1.02;font-weight:650">You\'re on the board, Alex.</h1>'
        f'<div style="position:relative;margin-top:22px;background:{BOARD};border:3px solid #CBBFAD;border-radius:8px;padding:16px 20px 18px">'
        f'{tape(-12, -8, 56, -30)}{tape(292, -8, 56, 28)}'
        f'<p style="margin:0;font:600 14px/1.2 Inter;color:{INK3}">Your starting number</p>'
        f'<p class="fr" style="margin:2px 0 0;font-size:84px;line-height:1;font-weight:700;font-variant-numeric:tabular-nums;color:{INK}">1500</p>'
        f'<svg aria-hidden="true" width="190" height="12" viewBox="0 0 190 12" style="display:block;margin-top:2px"><path d="M3 8Q60 2 120 6T187 4" fill="none" stroke="{BLUE}" stroke-width="3.2" stroke-linecap="round"/></svg>'
        f'<p style="margin:10px 0 0;font:400 15px/1.45 Inter;color:{INK2}">Every new athlete starts here. Win ranked matches and watch it climb.</p></div>'
        f'<div style="display:flex;gap:14px;margin-top:26px;align-items:flex-start">'
        f'<span aria-hidden="true" style="width:48px;height:48px;flex:none;border-radius:24px;background:{BOARD};border:1.5px solid {LINE};display:flex;align-items:center;justify-content:center">{icon(I_BELL, INK, 24, 1.9)}</span>'
        f'<div><h2 class="fr" style="margin:2px 0 0;font-size:22px;line-height:1.15;font-weight:650">Get told when someone challenges you</h2>'
        f'<p style="margin:6px 0 0;font:400 15px/1.45 Inter;color:{INK2}">Turn on notifications and we\'ll tell you the moment a challenge comes in.</p></div></div>'
        f'</div>')
    b = bottom(btn(icon(I_BELL, ONRED, 20, 2) + "Turn on notifications") +
               f'<button style="height:44px;border:0;background:transparent;color:{INK2};font:600 16px/1 Inter">Not now</button>', 24)
    return screen("L3 You're in", body, b + home_ind(INK))

# ---------------------------------------------------------------- 00 Cover
def cover(H):
    sw = lambda c, n, h, b="": (f'<div style="display:flex;flex-direction:column;gap:6px"><span style="height:54px;border-radius:6px;background:{c};{b}"></span>'
                                f'<span style="font:600 13px/1.2 Inter;color:{INK}">{n}</span><span style="font:500 12px/1 Inter;color:{INK3};font-variant-numeric:tabular-nums">{h}</span></div>')
    mini = lambda n, lab, inner, cta=RED: (f'<div style="display:flex;flex-direction:column;gap:6px;align-items:center">'
            f'<div aria-hidden="true" style="width:80px;height:156px;border-radius:12px;border:1.5px solid {INK};background:{GROUND};position:relative;overflow:hidden;padding:14px 8px 0">{inner}'
            f'<span style="position:absolute;left:8px;right:8px;bottom:12px;height:12px;border-radius:3px;background:{cta}"></span></div>'
            f'<span style="font:600 12px/1.2 Inter;color:{INK}">{n}</span><span style="font:400 12px/1.2 Inter;color:{INK3};margin-top:-4px">{lab}</span></div>')
    ln = lambda w, c=INK, h=5, m=4: f'<span style="display:block;width:{w}px;height:{h}px;border-radius:2px;background:{c};margin-bottom:{m}px"></span>'
    card = lambda h: f'<span style="display:block;height:{h}px;border:1px solid {LINE};background:{BOARD};border-radius:3px;margin:6px 0"></span>'
    pr = lambda n, t, d: (f'<li style="display:flex;gap:12px"><span class="cv" style="font-size:24px;font-weight:700;color:{BLUE};width:22px;flex:none;line-height:1">{n}</span>'
                          f'<span style="font:400 15px/1.45 Inter;color:{INK2}"><b style="font-weight:600;color:{INK}">{t}</b> {d}</span></li>')
    body = (
        f'<div style="width:640px;height:{H}px;background:{GROUND};font-family:Inter,sans-serif;color:{INK};padding:40px 44px;position:relative;overflow:hidden">'
        f'<div style="display:flex;justify-content:space-between;align-items:center"><span style="display:inline-block;background:{TAPE};padding:6px 12px 3px;transform:rotate(-2deg);{TAPE_CLIP};font:400 24px/1 \'Bebas Neue\';letter-spacing:1.5px">ELO RATED</span>'
        f'<span style="font:600 13px/1 Inter;color:{INK3}">Look 3 of 6 · Signup</span></div>'
        f'<h1 class="fr" style="margin:26px 0 0;font-size:72px;line-height:.95;font-weight:700">Mat Room</h1>'
        f'<p class="fr" style="margin:12px 0 0;font-size:24px;line-height:1.25;font-weight:450;color:{INK}">A warm, tactile signup that feels like the whiteboard at your gym: tape, marker and a coach who talks like a person.</p>'
        f'<p style="margin:16px 0 0;font:400 16px/1.55 Inter;color:{INK2}"><b style="color:{INK};font-weight:600">Why it fits ELO RATED.</b> Ranked jiu-jitsu can feel intimidating. Mat Room is the calm option: it borrows the real room people train in (paper, tape, the class tally on the board) so the first minutes feel like walking into a friendly gym, while Signal Red still marks the one thing to do next.</p>'
        f'<h2 style="margin:28px 0 12px;font:600 13px/1 Inter;letter-spacing:1.5px;text-transform:uppercase;color:{INK3}">Palette</h2>'
        f'<div style="display:grid;grid-template-columns:repeat(5, minmax(0, 1fr));gap:12px">'
        f'{sw(GROUND, "Canvas", GROUND, "border:1px solid " + LINE)}{sw(BOARD, "Whiteboard", BOARD, "border:1px solid " + LINE)}{sw(INK, "Ink", INK)}{sw(BLUE, "Marker blue", BLUE)}{sw(RED, "Signal Red", RED)}'
        f'{sw(INK2, "Ink 2", INK2)}{sw(INK3, "Ink 3", INK3)}{sw("#E7D5A0", "Tape", "#E7D5A0")}{sw(PENCIL, "Pencil", PENCIL)}{sw(DIM, "Red, dimmed", DIM)}</div>'
        f'<p style="margin:10px 0 0;font:400 13px/1.45 Inter;color:{INK3}">Red label is #140F0C (4.6:1). Ink 3 on Canvas 5.3:1, Marker blue on Canvas 6.9:1. Tape and Pencil are decoration only.</p>'
        f'<h2 style="margin:26px 0 12px;font:600 13px/1 Inter;letter-spacing:1.5px;text-transform:uppercase;color:{INK3}">Type</h2>'
        f'<div style="display:flex;flex-direction:column;gap:10px;border-top:1.5px dashed {PENCIL};padding-top:12px">'
        f'<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="fr" style="font-size:34px;font-weight:650">What\'s your number?</span><span style="font:500 13px/1 Inter;color:{INK3}">Fraunces 650, SOFT 100</span></div>'
        f'<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font:400 17px/1 Inter;color:{INK2}">Every ranked match moves your rating.</span><span style="font:500 13px/1 Inter;color:{INK3}">Inter 400 to 600</span></div>'
        f'<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="cv" style="font-size:26px;font-weight:700;color:{BLUE}">found you</span><span style="font:500 13px/1 Inter;color:{INK3}">Caveat 700, coach notes only</span></div>'
        f'<div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font:400 28px/1 \'Bebas Neue\';letter-spacing:1.5px">ELO RATED</span><span style="font:500 13px/1 Inter;color:{INK3}">Bebas Neue, wordmark on tape</span></div></div>'
        f'<h2 style="margin:26px 0 12px;font:600 13px/1 Inter;letter-spacing:1.5px;text-transform:uppercase;color:{INK3}">Principles</h2>'
        f'<ul style="list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px">'
        f'{pr(1, "Talk like a coach.", "Short, warm sentences. Say why we ask, never bark orders.")}'
        f'{pr(2, "Paper, tape, marker.", "Flat warm grounds, whiteboard cards, tape to hold things up. No shadows, no gradients.")}'
        f'{pr(3, "Progress is a tally.", "Four strokes for four steps; the fifth, diagonal stroke closes the bundle on You\'re in.")}'
        f'{pr(4, "Red means go.", "Only the pinned primary is Signal Red. Selected things get ink and a check.")}</ul>'
        f'<h2 style="margin:28px 0 12px;font:600 13px/1 Inter;letter-spacing:1.5px;text-transform:uppercase;color:{INK3}">The flow</h2>'
        f'<div style="display:flex;justify-content:space-between">'
        f'{mini("01", "Welcome", ln(40, "#E7D5A0", 7, 8) + ln(58, INK, 7) + ln(42, INK, 7, 8) + card(34) + ln(64, INK, 9, 3) + ln(64, "#E7D5A0", 9))}'
        f'{mini("02", "Agreement", ln(30, PENCIL) + ln(60, INK, 7) + ln(44, INK, 7, 6) + card(36) + ln(60, INK2, 4) + ln(60, INK2, 4), DIM)}'
        f'{mini("03", "You", ln(30, PENCIL) + ln(56, INK, 7, 8) + "<span style=\'display:block;width:30px;height:32px;background:#8A7B6B;border:3px solid " + BOARD + ";transform:rotate(-3deg)\'></span>" + card(14) + card(14))}'
        f'{mini("04", "Your game", ln(30, PENCIL) + ln(50, INK, 6, 6) + card(12) + card(12) + "<span style=\'position:absolute;left:8px;right:8px;bottom:52px;height:12px;border-radius:3px;background:" + RED + "\'></span><span style=\'position:absolute;left:0;right:0;bottom:0;height:44px;background:#D1D4DA\'></span>", "transparent")}'
        f'{mini("05", "Gym", ln(30, PENCIL) + ln(56, INK, 7, 8) + card(10) + card(12) + "<span style=\'display:block;height:16px;border:1.5px solid " + INK + ";border-radius:3px\'></span>")}'
        f'{mini("06", "You\'re in", tally(4, True, .8, 3.4) + ln(56, INK, 7) + "<span class=\'fr\' style=\'display:block;font-size:22px;font-weight:700;margin-top:4px\'>1500</span>")}'
        f'</div></div>')
    return doc("L3 Mat Room cover", 640, H, FONTS, CSS, curly(body))

COVER_H = 1440
if __name__ == "__main__":
    for n, f in [("L3-00-Cover", lambda: cover(COVER_H)), ("L3-01-Welcome", welcome), ("L3-02-Agreement", agreement), ("L3-03-You", you),
                 ("L3-04-Your-Game", your_game), ("L3-05-Gym", gym), ("L3-06-Youre-In", youre_in)]:
        p = write(n + ".dc.html", f())
        print(n, len(open(p).read()))
