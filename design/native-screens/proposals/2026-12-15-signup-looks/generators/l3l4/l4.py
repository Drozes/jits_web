from common import *
import re

BG = "#FFFFFF"; INK = "#0B0B0C"; INK2 = "#55565D"; INK3 = "#6E6E73"; LINE = "#E3E3E8"; DIVF = "#DADADF"; FILL = "#F4F4F6"; CTRL = "#86868B"
RED = "#E63946"; ONRED = "#0B0B0C"; DIM = "#F7CDD0"; ONDIM = "#5E1A20"

FONTS = "family=Bebas+Neue&amp;family=Inter:opsz,wght@14..32,400..800"
CSS = f"""body{{margin:0;background:{BG}}}
*{{box-sizing:border-box}}
a{{color:{INK};text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}}a:hover{{color:#3A3A3F}}
button,input{{font-family:Inter,sans-serif}}
button{{cursor:pointer}}
input::placeholder{{color:{INK3};opacity:1}}
.lt{{font-weight:700;letter-spacing:-0.022em;font-optical-sizing:auto;text-wrap:balance}}"""

def curly(html):
    return re.sub(r">([^<]*)<", lambda m: ">" + m.group(1).replace("'", "’") + "<", html)

def screen(title, body, extra=""):
    root = (f'<div style="width:390px;height:844px;position:relative;overflow:hidden;background:{BG};font-family:Inter,sans-serif;color:{INK}">'
            f'{status_bar(INK)}{curly(body)}{curly(extra)}</div>')
    return doc(title, 390, 844, FONTS, CSS, root)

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

# ---------------------------------------------------------------- 01 Welcome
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
    return screen("L4 Welcome", body, b + home_ind(INK))

# ---------------------------------------------------------------- 02 Agreement
def agreement():
    box = f'appearance:none;-webkit-appearance:none;width:22px;height:22px;margin:0 2px;flex:none;border:2px solid {CTRL};border-radius:6px;background:{BG}'
    row = lambda i, inner, top: (f'<label for="ag{i}" style="display:flex;gap:14px;align-items:center;min-height:64px;padding:10px 16px;{top}">'
                                 f'<input type="checkbox" id="ag{i}" style="{box}"><span style="font:400 16px/1.4 Inter;color:{INK}">{inner}</span></label>')
    body = (
        nav(1) +
        f'<div {PAD}>' + title("One quick agreement", 34, 14) +
        sub("Two checks. The full Terms are always one tap away.") +
        sect("Injury waiver", 28) +
        f'<div style="background:{FILL};border-radius:14px;padding:16px 18px">'
        f'<p style="margin:0;font:400 16px/1.5 Inter;color:{INK}">Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and <span style="white-space:nowrap">ELO RATED</span> from claims, including for negligence. Read <a href="#terms-section-5" style="font-weight:600">Section 5</a>.</p></div>'
        f'<div style="margin-top:16px;border:1px solid {LINE};border-radius:14px">'
        + row(1, 'I agree to the <a href="#terms" style="font-weight:600">Terms of Service</a> and <a href="#privacy" style="font-weight:600">Privacy Policy</a>', "")
        + f'<div aria-hidden="true" style="height:1px;background:{LINE};margin-left:56px"></div>'
        + row(2, "I accept the injury waiver and release (Section 5)", "")
        + '</div></div>')
    b = bottom(
        f'<p style="margin:0 0 4px;text-align:center;font:400 13px/1.4 Inter;color:{INK3}">We save the version you accept and the time.</p>' +
        btn("Agree and continue", "dim"))
    return screen("L4 Agreement", body, b + home_ind(INK))

# ---------------------------------------------------------------- 03 You
def you():
    r = lambda lab, inner, top=True: (f'<label style="display:flex;align-items:center;min-height:52px;padding:0 16px;{"border-top:1px solid " + DIVF if top else ""}">'
                                      f'<span style="width:118px;flex:none;font:400 17px/1 Inter;color:{INK}">{lab}</span>{inner}</label>')
    inp = lambda v: f'<input value="{v}" readonly style="border:0;outline:0;background:transparent;font:400 17px/1 Inter;color:{INK};padding:0;width:100%">'
    body = (
        nav(2) +
        f'<div {PAD}>' + title("About you", 34, 14) +
        f'<div style="display:flex;flex-direction:column;align-items:center;margin-top:24px">'
        f'{portrait(112, "#E3DDD5", "56px")}'
        f'<p style="margin:12px 0 0;display:flex;align-items:center;gap:6px;font:400 13px/1 Inter;color:{INK3}">{GOOGLE.replace("19", "14")}From your Google account</p>'
        f'<div style="display:flex;gap:8px;margin-top:4px">'
        f'<button style="height:44px;padding:0 14px;border:0;background:transparent;color:{INK};font:600 15px/1 Inter">Change photo</button>'
        f'<span aria-hidden="true" style="width:1px;height:16px;background:{LINE};align-self:center"></span>'
        f'<button style="height:44px;padding:0 14px;border:0;background:transparent;color:{INK2};font:500 15px/1 Inter">Remove</button></div></div>'
        f'<div style="margin-top:18px;background:{FILL};border-radius:14px">'
        + r("First name", inp("Alex"), False) + r("Last name", inp("Moreau")) +
        r("Date of birth", f'<span style="flex:1"></span><button style="height:36px;padding:0 12px;border:0;border-radius:8px;background:#E7E7EB;color:{INK};font:500 17px/1 Inter">Mar 14, 1996</button>')
        + '</div>' + helper("You must be at least 18 to compete.", 8) + '</div>')
    return screen("L4 You", body, bottom(btn("Continue")) + home_ind(INK))

# ---------------------------------------------------------------- 04 Your game (keyboard)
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
    return screen("L4 Your game", body, b + numpad(home=INK))

# ---------------------------------------------------------------- 05 Gym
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
    return screen("L4 Gym", body, bottom(btn("Finish")) + home_ind(INK))

# ---------------------------------------------------------------- 06 You're in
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
    return screen("L4 You're in", body, b + home_ind(INK))

# ---------------------------------------------------------------- 00 Cover
def cover(H):
    sw = lambda c, n, h, b="": (f'<div style="display:flex;flex-direction:column;gap:6px"><span style="height:54px;border-radius:10px;background:{c};{b}"></span>'
                                f'<span style="font:600 13px/1.2 Inter;color:{INK}">{n}</span><span style="font:500 12px/1 Inter;color:{INK3};font-variant-numeric:tabular-nums">{h}</span></div>')
    ln = lambda w, c=INK, h=5, m=4: f'<span style="display:block;width:{w}px;height:{h}px;border-radius:2px;background:{c};margin-bottom:{m}px"></span>'
    blk = lambda h, m=6: f'<span style="display:block;height:{h}px;background:{FILL};border-radius:4px;margin:{m}px 0"></span>'
    prog = lambda n: '<span style="display:flex;gap:2px;margin-bottom:8px">' + "".join(f'<span style="flex:1;height:2px;background:{INK if i < n else LINE}"></span>' for i in range(4)) + '</span>'
    mini = lambda n, lab, inner, cta=RED, cb=12: (f'<div style="display:flex;flex-direction:column;gap:6px;align-items:center">'
            f'<div aria-hidden="true" style="width:80px;height:156px;border-radius:14px;border:1px solid #C7C7CC;background:{BG};position:relative;overflow:hidden;padding:14px 8px 0">{inner}'
            f'<span style="position:absolute;left:8px;right:8px;bottom:{cb}px;height:12px;border-radius:4px;background:{cta}"></span></div>'
            f'<span style="font:600 12px/1.2 Inter;color:{INK}">{n}</span><span style="font:400 12px/1.2 Inter;color:{INK3};margin-top:-4px">{lab}</span></div>')
    pr = lambda n, t, d: (f'<li style="display:flex;gap:14px;padding:12px 0;border-top:1px solid {LINE}"><span style="flex:none;width:20px;font:600 15px/1.45 Inter;color:{INK3};font-variant-numeric:tabular-nums">{n}</span>'
                          f'<span style="font:400 15px/1.45 Inter;color:{INK2}"><b style="font-weight:600;color:{INK}">{t}</b> {d}</span></li>')
    spec = lambda sample, st, name: (f'<div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:12px 0;border-top:1px solid {LINE}">'
                                     f'<span style="{st}">{sample}</span><span style="flex:none;font:500 13px/1 Inter;color:{INK3}">{name}</span></div>')
    H2 = lambda t, mt=36: f'<h2 style="margin:{mt}px 0 12px;font:600 13px/1 Inter;letter-spacing:0.04em;text-transform:uppercase;color:{INK3}">{t}</h2>'
    body = (
        f'<div style="width:640px;height:{H}px;background:{BG};font-family:Inter,sans-serif;color:{INK};padding:44px 48px;position:relative;overflow:hidden">'
        f'<div style="display:flex;justify-content:space-between;align-items:center"><span style="font:400 24px/1 \'Bebas Neue\';letter-spacing:1.2px">ELO RATED</span>'
        f'<span style="font:500 13px/1 Inter;color:{INK3}">Look 4 of 6 · Signup</span></div>'
        f'<h1 class="lt" style="margin:56px 0 0;font-size:76px;line-height:.95;letter-spacing:-0.04em">Clean Light</h1>'
        f'<p style="margin:16px 0 0;font:500 22px/1.35 Inter;letter-spacing:-0.01em;color:{INK}">Apple-grade minimal: white, near-black ink and one clear question per screen. The signup that feels most like it shipped with iOS.</p>'
        f'<p style="margin:16px 0 0;font:400 16px/1.55 Inter;color:{INK2}"><b style="color:{INK};font-weight:600">Why it fits ELO RATED.</b> The number is the product. Stripping everything else away makes 1500 the loudest thing in the flow, signals trust on the legal step, and keeps signup fast for athletes who just want to get on the mat. Red appears once per screen, only where you act.</p>'
        + H2("Palette") +
        f'<div style="display:grid;grid-template-columns:repeat(5, minmax(0, 1fr));gap:12px">'
        f'{sw(BG, "Paper", BG, "border:1px solid " + LINE)}{sw(FILL, "Fill", FILL)}{sw(LINE, "Hairline", LINE)}{sw(INK, "Ink", INK)}{sw(RED, "Signal Red", RED)}'
        f'{sw(INK2, "Ink 2", INK2)}{sw(INK3, "Ink 3", INK3)}{sw(CTRL, "Control edge", CTRL)}{sw("#EEEEF0", "Segment track", "#EEEEF0")}{sw(DIM, "Red, dimmed", DIM)}</div>'
        f'<p style="margin:10px 0 0;font:400 13px/1.45 Inter;color:{INK3}">Red label is Ink #0B0B0C (4.7:1), never white (4.2:1). Ink 3 on Fill 4.6:1. Control edge 3.6:1 for checkboxes.</p>'
        + H2("Type") +
        spec("What's your number?", "font-family:Inter;font-weight:700;font-size:34px;letter-spacing:-0.022em", "Inter 700, display optical size") +
        spec("Every ranked match moves your rating.", f"font:400 17px/1.2 Inter;color:{INK2}", "Inter 400, body 17") +
        spec("1500", "font-family:Inter;font-weight:700;font-size:44px;letter-spacing:-0.045em;line-height:1;font-variant-numeric:tabular-nums", "Inter 700, tabular figures") +
        spec("ELO RATED", "font:400 28px/1 'Bebas Neue';letter-spacing:1.2px", "Bebas Neue, wordmark only") +
        H2("Principles") +
        f'<ul style="list-style:none;margin:0;padding:0">'
        f'{pr(1, "One question per screen.", "A large title asks it; the fields answer it. Nothing else competes.")}'
        f'{pr(2, "Air over ornament.", "White space, hairlines and grouped fills do the structure. No shadows, no gradients. Icons only where they label something.")}'
        f'{pr(3, "Native first.", "iOS patterns people already know: segmented control, inset groups, compact date button, system keyboard.")}'
        f'{pr(4, "Red only where you act.", "Selection is ink and a check. Links are ink and underlined.")}</ul>'
        + H2("The flow", 32) +
        f'<div style="display:flex;justify-content:space-between">'
        f'{mini("01", "Welcome", ln(30, INK, 5, 12) + ln(56, INK, 7) + ln(40, INK, 7, 12) + ln(50, LINE, 4) + ln(46, LINE, 4) + ln(52, LINE, 4) + "<span style=\'position:absolute;left:8px;right:8px;bottom:44px;height:12px;border-radius:4px;background:" + INK + "\'></span><span style=\'position:absolute;left:8px;right:8px;bottom:28px;height:12px;border-radius:4px;border:1px solid " + CTRL + "\'></span>")}'
        f'{mini("02", "Agreement", prog(1) + ln(56, INK, 7) + ln(36, INK, 7, 8) + blk(30) + blk(26), DIM)}'
        f'{mini("03", "You", prog(2) + ln(40, INK, 7, 8) + "<span style=\'display:block;width:30px;height:30px;border-radius:15px;background:#55667A;margin:0 auto\'></span>" + blk(34, 8))}'
        f'{mini("04", "Your game", prog(3) + ln(40, INK, 7, 8) + blk(10) + ln(30, INK, 9, 2) + ln(62, INK, 1), RED, 50) + ""}'
        f'{mini("05", "Gym", prog(4) + ln(56, INK, 7, 8) + blk(18) + blk(30))}'
        f'{mini("06", "You\'re in", "<span style=\'display:block;font:700 22px/1 Inter;letter-spacing:-0.04em;margin-top:6px\'>1500</span>" + ln(48, INK, 6, 4) + ln(56, LINE, 4))}'
        f'</div></div>')
    body = body.replace('<span style="position:absolute;left:8px;right:8px;bottom:50px;height:12px;border-radius:4px;background:' + RED + '"></span></div>',
                        '<span style="position:absolute;left:8px;right:8px;bottom:50px;height:12px;border-radius:4px;background:' + RED + '"></span><span style="position:absolute;left:0;right:0;bottom:0;height:42px;background:#D1D4DA"></span></div>')
    return doc("L4 Clean Light cover", 640, H, FONTS, CSS, curly(body))

COVER_H = 1650
if __name__ == "__main__":
    for n, f in [("L4-00-Cover", lambda: cover(COVER_H)), ("L4-01-Welcome", welcome), ("L4-02-Agreement", agreement), ("L4-03-You", you),
                 ("L4-04-Your-Game", your_game), ("L4-05-Gym", gym), ("L4-06-Youre-In", youre_in)]:
        p = write(n + ".dc.html", f())
        print(n, len(open(p).read()))
