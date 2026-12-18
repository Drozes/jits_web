"""L1 Fight Night: fight-poster signup."""
from common import *

BK, BONE, MUTE, PANEL, LINE = "#0B0B0B", "#F3EEE6", "#A8A29A", "#161514", "#3A3734"
FONTS = "family=Anton&family=Bebas+Neue&family=Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@600;700"
D = "Anton, Impact, sans-serif"
W = "'Bebas Neue', sans-serif"
C = "'Barlow Condensed', sans-serif"
B = "Barlow, sans-serif"
CSS = f"a{{color:{BONE}}}a:hover{{color:#FFFFFF}}"
# Disabled primary: a solid dimmed red, no opacity (label 9.6:1 on the fill).
DIM_BG, DIM_FG = "#4A1A1F", "#F3C9CC"
PORT = dict(ground="#2B2926", head="#9A938A", shoulders="#625D57")


def wordmark(size=24):
    return f'<span style="font-family: {W}; font-size: {size}px; line-height: 1; letter-spacing: 1px; color: {BONE}">ELO RATED</span>'


def tally(done, current=None):
    segs = ""
    for i in range(4):
        col = BONE if i < done else (RED if i == current else LINE)
        segs += f'<span style="width: 22px; height: 6px; background: {col}"></span>'
    label = f"Round {current+1} of 4" if current is not None else "All 4 rounds done"
    return f'<span role="img" aria-label="{label}" style="display: flex; gap: 4px">{segs}</span>'


def header(done, current, back=True):
    bk = (f'<button type="button" aria-label="Back" style="width: 44px; height: 44px; margin-left: -12px; padding: 0; border: 0; background: none; display: flex; align-items: center; justify-content: center">{ic("back", 24, BONE, 2.5)}</button>'
          if back else "")
    return (f'<div style="height: 44px; flex-shrink: 0; padding: 0 20px; display: flex; align-items: center; gap: 4px">{bk}{wordmark(24)}'
            f'<span style="flex: 1"></span>{tally(done, current)}</div>')


def kicker(t, color=RED):
    return f'<p style="margin: 0; font-family: {C}; font-weight: 700; font-size: 15px; line-height: 18px; letter-spacing: 3px; text-transform: uppercase; color: {color}">{t}</p>'


def headline(lines, size, accent=None):
    out = []
    for i, l in enumerate(lines):
        col = RED if accent == i else BONE
        out.append(f'<span style="display: block; color: {col}">{l}</span>')
    return f'<h1 style="margin: 0; font-family: {D}; font-weight: 400; font-size: {size}px; line-height: {round(size*0.94)}px; text-transform: uppercase">{"".join(out)}</h1>'


def rule(h=3, col=BONE, m="0"):
    return f'<div aria-hidden="true" style="height: {h}px; background: {col}; margin: {m}; flex-shrink: 0"></div>'


def cta(label, disabled=False):
    dis = ' disabled' if disabled else ''
    bg, fg = (DIM_BG, DIM_FG) if disabled else (RED, BK)
    return (f'<button type="button"{dis} style="width: 100%; height: 56px; border: 0; border-radius: 0; background: {bg}; color: {fg}; font-family: {D}; font-size: 22px; '
            f'line-height: 1; letter-spacing: 1.5px; text-transform: uppercase">{label}</button>')


def bar(inner, gap=8):
    return f'<div style="flex-shrink: 0; padding: 12px 20px 0; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'


def label(t, right=""):
    r = f'<span style="font-family: {B}; font-size: 13px; line-height: 16px; color: {MUTE}">{right}</span>' if right else ""
    return (f'<span style="display: flex; justify-content: space-between; align-items: baseline"><span style="font-family: {C}; font-weight: 700; font-size: 13px; line-height: 16px; '
            f'letter-spacing: 2px; text-transform: uppercase; color: {MUTE}">{t}</span>{r}</span>')


def field(lab, value, flex=True, icon="", h=50, size=20, right=""):
    fl = "flex: 1; min-width: 0; " if flex else ""
    ico = f'<span style="position: absolute; right: 12px; top: {(h-20)//2}px">{icon}</span>' if icon else ""
    return (f'<label style="{fl}display: flex; flex-direction: column; gap: 6px">{label(lab, right)}'
            f'<span style="position: relative; display: block"><input type="text" value="{value}" readonly style="width: 100%; height: {h}px; box-sizing: border-box; margin: 0; padding: 0 12px; '
            f'border: 0; border-bottom: 2px solid {BONE}; border-radius: 0; background: {PANEL}; font-family: {B}; font-weight: 600; font-size: {size}px; color: {BONE}">{ico}</span></label>')


def checkbox(text):
    return (f'<label style="min-height: 56px; display: flex; gap: 14px; align-items: center; padding: 10px 0; box-sizing: border-box">'
            f'<input type="checkbox" style="appearance: none; -webkit-appearance: none; width: 26px; height: 26px; margin: 0; flex-shrink: 0; border: 2px solid {BONE}; border-radius: 0; background: transparent">'
            f'<span style="font-family: {B}; font-weight: 500; font-size: 16px; line-height: 22px; color: {BONE}">{text}</span></label>')


def body(main, bottom, keyboard=False):
    return status(BONE) + main + bottom + ("" if keyboard else home(BONE))


def link(t):
    return f'<a href="#" style="color: {BONE}; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 2px">{t}</a>'


def signin(t):
    """Sign in link with a 44 px tall hit area; the negative margins keep the text line at its own height."""
    return f'<a href="#" style="display: inline-block; padding: 12px 6px; margin: -12px -6px; line-height: 20px; color: {BONE}; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 2px">{t}</a>'


# ---------------------------------------------------------------- boards
def welcome():
    rows = [("01", "Start at 1500", "Every new athlete starts at 1500."),
            ("02", "Ranked matches", "Every ranked match moves your number."),
            ("03", "On video", "Matches are filmed and cut into highlight reels.")]
    bill = ""
    for i, (n, t, s) in enumerate(rows):
        bill += (f'<div style="display: flex; gap: 16px; align-items: center; padding: 10px 0; border-top: {"3px solid " + BONE if i == 0 else "1px solid " + LINE}">'
                 f'<span style="width: 44px; font-family: {D}; font-size: 30px; line-height: 32px; color: {MUTE}">{n}</span>'
                 f'<span style="display: flex; flex-direction: column; gap: 2px"><span style="font-family: {C}; font-weight: 700; font-size: 20px; line-height: 22px; letter-spacing: 1px; text-transform: uppercase; color: {BONE}">{t}</span>'
                 f'<span style="font-family: {B}; font-size: 14px; line-height: 18px; color: {MUTE}">{s}</span></span></div>')
    main = (f'<div style="height: 44px; flex-shrink: 0; padding: 0 20px; display: flex; align-items: center; justify-content: space-between">{wordmark(26)}'
            f'<span style="font-family: {C}; font-weight: 700; font-size: 13px; letter-spacing: 3px; color: {MUTE}">RANKED JIU-JITSU</span></div>'
            f'<div style="flex: 1; padding: 12px 20px 0; display: flex; flex-direction: column; gap: 8px">'
            f'{kicker("Tonight on the card: you")}{headline(["What&#39;s", "your", "number?"], 90, accent=2)}'
            f'<div style="margin-top: 7px">{bill}</div></div>')
    btn = f"width: 100%; height: 52px; box-sizing: border-box; border-radius: 0; display: flex; align-items: center; justify-content: center; gap: 10px; font-family: {B}; font-weight: 700; font-size: 17px"
    bottom = bar(
        f'<button type="button" style="{btn}; border: 0; background: {BONE}; color: {BK}">{apple(BK, 19)}Continue with Apple</button>'
        f'<button type="button" style="{btn}; border: 2px solid {BONE}; background: transparent; color: {BONE}">{gmark(BK, BONE, 20)}Continue with Google</button>'
        f'<button type="button" style="{btn}; height: 44px; border: 0; background: none; color: {BONE}">{ic("mail", 20, BONE)}Continue with email</button>'
        f'<p style="margin: 4px 0 12px; text-align: center; font-family: {B}; font-size: 15px; line-height: 20px; color: {MUTE}">Already have an account? {signin("Sign in")}</p>', 8)
    return body(main, bottom)


def agreement():
    waiver = ("Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, "
              f"including for negligence. Read {link('Section 5')}.")
    main = (header(0, 0) +
            f'<div style="flex: 1; padding: 10px 20px 0; display: flex; flex-direction: column; gap: 8px">'
            f'{kicker("Round 1 of 4")}{headline(["Before", "you step", "on the mat"], 64, accent=2)}'
            f'<div style="margin-top: 14px; border: 3px solid {BONE}; padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 8px">'
            f'<span style="font-family: {C}; font-weight: 700; font-size: 13px; line-height: 16px; letter-spacing: 2px; color: {MUTE}">THE WAIVER</span>'
            f'<p style="margin: 0; font-family: {B}; font-weight: 500; font-size: 17px; line-height: 24px; color: {BONE}">{waiver}</p></div>'
            f'<div style="margin-top: 6px">{checkbox("I agree to the " + link("Terms of Service") + " and " + link("Privacy Policy"))}'
            f'{rule(1, LINE)}{checkbox("I accept the injury waiver and release (Section 5)")}</div>'
            f'<p style="margin: 0; font-family: {B}; font-size: 14px; line-height: 18px; color: {MUTE}">We save the version you accept and the time.</p></div>')
    return body(main, bar(cta("Agree and continue", disabled=True) + '<span style="height: 8px"></span>', 0))


def you():
    photo = (f'<div style="display: flex; gap: 18px; align-items: stretch">'
             f'<div style="border: 3px solid {BONE}; flex-shrink: 0">{portrait(118, 146, **PORT)}</div>'
             f'<div style="flex: 1; display: flex; flex-direction: column; justify-content: flex-end; gap: 6px">'
             f'{label("Fighter photo")}'
             f'<span style="display: flex; gap: 8px; align-items: center; font-family: {B}; font-weight: 500; font-size: 15px; line-height: 20px; color: {BONE}">{gmark(BK, BONE, 18)}From your Google account</span>'
             f'<button type="button" style="margin-top: 6px; height: 44px; border: 2px solid {BONE}; border-radius: 0; background: transparent; color: {BONE}; font-family: {C}; font-weight: 700; font-size: 16px; letter-spacing: 1.5px">CHANGE PHOTO</button>'
             f'<button type="button" style="height: 44px; border: 0; background: none; color: {MUTE}; font-family: {C}; font-weight: 700; font-size: 16px; letter-spacing: 1.5px">REMOVE</button></div></div>')
    main = (header(1, 1) +
            f'<div style="flex: 1; padding: 10px 20px 0; display: flex; flex-direction: column; gap: 8px">'
            f'{kicker("Round 2 of 4")}{headline(["Tale of", "the tape"], 76, accent=1)}'
            f'<div style="margin-top: 18px; display: flex; flex-direction: column; gap: 20px">{photo}'
            f'<div style="display: flex; gap: 12px">{field("First name", "Alex")}{field("Last name", "Moreau")}</div>'
            f'<div style="display: flex; flex-direction: column; gap: 8px">{field("Date of birth", "Mar 14, 1996", icon=ic("cal", 20, MUTE))}'
            f'<span style="font-family: {B}; font-size: 14px; line-height: 18px; color: {MUTE}">You must be at least 18 to compete.</span></div></div></div>')
    return body(main, bar(cta("Next round") + '<span style="height: 8px"></span>', 0))


def game():
    seg = f"flex: 1; height: 48px; border-radius: 0; font-family: {C}; font-weight: 700; font-size: 18px; letter-spacing: 2px"
    gender = (f'<div style="display: flex; flex-direction: column; gap: 6px">{label("Gender", "Used for competition brackets.")}'
              f'<div style="display: flex; gap: 8px"><button type="button" aria-pressed="true" style="{seg}; border: 2px solid {BONE}; background: {BONE}; color: {BK}">MALE</button>'
              f'<button type="button" aria-pressed="false" style="{seg}; border: 2px solid {LINE}; background: transparent; color: {BONE}">FEMALE</button></div></div>')
    weight = (f'<label style="display: flex; flex-direction: column; gap: 6px">{label("Weight", "Used for weight class matching.")}'
              f'<span style="height: 72px; box-sizing: border-box; padding: 0 14px; background: {PANEL}; border: 3px solid {BONE}; display: flex; align-items: center; gap: 2px">'
              f'<input type="text" inputmode="numeric" value="165" readonly style="width: 72px; height: 60px; padding: 0; margin: 0; border: 0; background: transparent; text-align: right; font-family: {D}; font-size: 52px; color: {BONE}">'
              f'<span aria-hidden="true" style="width: 3px; height: 46px; background: {RED}"></span>'
              f'<span style="margin-left: 10px; font-family: {C}; font-weight: 700; font-size: 20px; letter-spacing: 2px; color: {MUTE}">LBS</span></span></label>')
    main = (header(2, 2) +
            f'<div style="flex: 1; padding: 6px 20px 0; display: flex; flex-direction: column; gap: 14px">'
            f'<div style="display: flex; flex-direction: column; gap: 6px">{kicker("Round 3 of 4")}{headline(["Weigh-in"], 52)}</div>'
            f'{gender}{weight}{field("Instagram", "@alexmoreau", h=44, size=17, right="Optional")}</div>')
    return status(BONE) + main + bar(cta("Next round") + '<span style="height: 4px"></span>', 0) + keypad()


def gym():
    sel = (f'<button type="button" aria-pressed="true" style="width: 100%; min-height: 64px; box-sizing: border-box; padding: 0 16px; border: 3px solid {BONE}; border-radius: 0; background: {PANEL}; display: flex; align-items: center; gap: 12px; text-align: left">'
           f'<span style="flex: 1; display: flex; flex-direction: column; gap: 2px"><span style="font-family: {B}; font-weight: 700; font-size: 18px; line-height: 22px; color: {BONE}">Toronto BJJ Academy</span>'
           f'<span style="font-family: {B}; font-size: 14px; line-height: 18px; color: {MUTE}">Toronto, ON</span></span>'
           f'<span style="width: 28px; height: 28px; background: {BONE}; display: flex; align-items: center; justify-content: center">{ic("check", 18, BK, 3)}</span></button>')
    free = (f'<button type="button" aria-pressed="false" style="width: 100%; min-height: 54px; box-sizing: border-box; padding: 0 16px; border: 2px solid {LINE}; border-radius: 0; background: transparent; '
            f'text-align: left; font-family: {B}; font-weight: 600; font-size: 17px; color: {BONE}">Free agent (no gym)</button>')
    add = (f'<button type="button" style="height: 44px; padding: 0; border: 0; background: none; display: flex; align-items: center; gap: 8px; font-family: {B}; font-weight: 600; font-size: 16px; color: {BONE}">'
           f'{ic("plus", 20, BONE, 2.5)}Gym not listed? Add it</button>')
    loc = (f'<button type="button" style="height: 48px; border: 2px solid {BONE}; border-radius: 0; background: transparent; display: flex; align-items: center; justify-content: center; gap: 10px; '
           f'color: {BONE}; font-family: {C}; font-weight: 700; font-size: 17px; letter-spacing: 2px">{ic("nav", 18, BONE, 2.2)}USE MY LOCATION</button>')
    city = (f'<div style="display: flex; flex-direction: column; gap: 6px">{field("City", "Toronto, ON", icon=ic("check", 20, BONE, 2.5))}'
            f'<span style="font-family: {B}; font-size: 14px; line-height: 18px; color: {MUTE}">Filled from your location.</span></div>')
    main = (header(3, 3) +
            f'<div style="flex: 1; padding: 10px 20px 0; display: flex; flex-direction: column; gap: 8px">'
            f'{kicker("Round 4 of 4")}{headline(["Your", "corner"], 64, accent=1)}'
            f'<p style="margin: 0; font-family: {B}; font-size: 16px; line-height: 22px; color: {MUTE}">Where do you train?</p>'
            f'<div style="margin-top: 10px; display: flex; flex-direction: column; gap: 14px">{loc}{city}'
            f'<div style="display: flex; flex-direction: column; gap: 8px">{label("Home gym")}{sel}{free}{add}</div></div></div>')
    return body(main, bar(cta("Finish") + '<span style="height: 8px"></span>', 0))


def youre_in():
    card = (f'<div style="display: flex; gap: 14px; align-items: center; padding: 10px 0; border-top: 3px solid {BONE}; border-bottom: 1px solid {LINE}">'
            f'{portrait(64, 76, **PORT)}<div style="display: flex; flex-direction: column; gap: 4px">'
            f'<span style="font-family: {D}; font-size: 28px; line-height: 30px; text-transform: uppercase; color: {BONE}">Alex Moreau</span>'
            f'<span style="font-family: {C}; font-weight: 700; font-size: 15px; line-height: 18px; letter-spacing: 1.5px; color: {MUTE}">TORONTO BJJ ACADEMY</span>'
            f'<span style="font-family: {C}; font-weight: 700; font-size: 15px; line-height: 18px; letter-spacing: 1.5px; color: {MUTE}">165 LBS, TORONTO, ON</span></div></div>')
    num = (f'<div style="display: flex; flex-direction: column">{label("You start at")}'
           f'<span style="font-family: {D}; font-size: 148px; line-height: 150px; letter-spacing: -1px; color: {BONE}">1500</span>'
           f'<span style="font-family: {B}; font-size: 15px; line-height: 20px; color: {MUTE}">Every athlete starts here. Ranked matches move it.</span></div>')
    push = (f'<div style="display: flex; gap: 14px; align-items: flex-start; padding-top: 16px; border-top: 3px solid {BONE}">'
            f'<span style="width: 44px; height: 44px; background: {BONE}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic("bell", 24, BK, 2.2)}</span>'
            f'<div style="display: flex; flex-direction: column; gap: 4px"><span style="font-family: {C}; font-weight: 700; font-size: 22px; line-height: 25px; text-transform: uppercase; color: {BONE}">Get told when someone challenges you</span>'
            f'<span style="font-family: {B}; font-size: 15px; line-height: 20px; color: {MUTE}">iOS asks next. You can change it in Settings.</span></div></div>')
    main = (header(4, None, back=False) +
            f'<div style="flex: 1; padding: 10px 20px 0; display: flex; flex-direction: column; gap: 8px">'
            f'{kicker("Main event")}{headline(["You&#39;re in."], 64)}'
            f'<div style="margin-top: 8px; display: flex; flex-direction: column; gap: 14px">{card}{num}{push}</div></div>')
    nn = (f'<button type="button" style="height: 44px; border: 0; background: none; color: {BONE}; font-family: {C}; font-weight: 700; font-size: 17px; letter-spacing: 2px">NOT NOW</button>')
    return body(main, bar(cta("Turn on notifications") + nn, 4))


def cover():
    sw = [("Black", BK, BONE, "Ground"), ("Bone", BONE, BK, "Type, rules"), ("Signal Red", RED, BK, "Action, round"), ("Ash", MUTE, BK, "Secondary text"), ("Panel", PANEL, BONE, "Inputs")]
    swatches = "".join(
        f'<div style="flex: 1; display: flex; flex-direction: column; gap: 6px"><span style="height: 64px; background: {c}; border: 1px solid {LINE}"></span>'
        f'<span style="font-family: {C}; font-weight: 700; font-size: 14px; line-height: 16px; letter-spacing: 1px; text-transform: uppercase; color: {BONE}">{n}</span>'
        f'<span style="font-family: {B}; font-size: 13px; line-height: 16px; color: {MUTE}">{c}<br>{r}</span></div>' for n, c, t, r in sw)
    spec = [(D, 34, "TALE OF THE TAPE", "Anton: headlines, numbers", "400"),
            (W, 34, "ELO RATED", "Bebas Neue: the wordmark", "400"),
            (C, 22, "ROUND 2 OF 4", "Barlow Condensed 700: kickers, labels, buttons", "700"),
            (B, 18, "You must be at least 18 to compete.", "Barlow 400 to 700: body and inputs", "500")]
    specimen = "".join(
        f'<div style="display: flex; flex-direction: column; gap: 2px; padding: 10px 0; border-top: 1px solid {LINE}">'
        f'<span style="font-family: {f}; font-weight: {wt}; font-size: {s}px; line-height: 1.15; letter-spacing: {"2px" if f == C else "0"}; color: {BONE}">{t}</span>'
        f'<span style="font-family: {B}; font-size: 13px; line-height: 16px; color: {MUTE}">{n}</span></div>' for f, s, t, n, wt in spec)
    pr = [("Headlines are posters.", "Stacked Anton, two or three words a line, one word in red."),
          ("Every step is a round.", "Round 1 of 4 and a four-bar tally. Welcome is the bill, You&#39;re in is the main event."),
          ("Hard rules, flat panels.", "Structure comes from 3 px bone lines, never shadows, gradients or rounded cards."),
          ("Red throws one punch.", "One red button per screen. Red type marks the round and one headline word only.")]
    principles = "".join(
        f'<div style="display: flex; gap: 14px; padding: 10px 0; border-top: 1px solid {LINE}"><span style="width: 30px; font-family: {D}; font-size: 24px; line-height: 26px; color: {RED}">{i+1}</span>'
        f'<span style="flex: 1; font-family: {B}; font-size: 15px; line-height: 21px; color: {MUTE}"><b style="font-weight: 700; color: {BONE}">{a}</b> {b}</span></div>' for i, (a, b) in enumerate(pr))
    steps = [("Welcome", "WHAT&#39;S YOUR NUMBER?", 2), ("Round 1", "BEFORE YOU STEP ON THE MAT", 2), ("Round 2", "TALE OF THE TAPE", 1),
             ("Round 3", "WEIGH-IN", 0), ("Round 4", "YOUR CORNER", 1), ("Main event", "YOU&#39;RE IN.", 0)]
    strip = ""
    for i, (k, t, _) in enumerate(steps):
        tick = "".join(f'<span style="flex: 1; height: 3px; background: {BONE if j < min(i, 4) else (RED if j == i - 1 else LINE)}"></span>' for j in range(4))
        strip += (f'<div style="flex: 1; height: 132px; box-sizing: border-box; border: 2px solid {BONE}; padding: 8px 7px 7px; display: flex; flex-direction: column; gap: 6px; background: {BK}">'
                  f'<span style="display: flex; gap: 2px">{tick}</span>'
                  f'<span style="font-family: {C}; font-weight: 700; font-size: 10px; line-height: 12px; letter-spacing: 1px; text-transform: uppercase; color: {RED}">{k}</span>'
                  f'<span style="flex: 1; font-family: {D}; font-size: 15px; line-height: 15px; color: {BONE}">{t}</span>'
                  f'<span style="height: 12px; background: {BONE if i == 0 else RED}"></span></div>')
    sec = lambda t: f'<h2 style="margin: 0 0 8px; font-family: {C}; font-weight: 700; font-size: 14px; line-height: 16px; letter-spacing: 3px; text-transform: uppercase; color: {RED}">{t}</h2>'
    inner = (f'<div style="padding: 36px 40px 40px; display: flex; flex-direction: column; gap: 28px">'
             f'<div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 3px solid {BONE}">'
             f'<span style="font-family: {C}; font-weight: 700; font-size: 15px; letter-spacing: 3px; color: {RED}">LOOK 1 OF 6</span>{wordmark(26)}</div>'
             f'<div style="display: flex; flex-direction: column; gap: 14px"><h1 style="margin: 0; font-family: {D}; font-weight: 400; font-size: 168px; line-height: 152px; text-transform: uppercase; color: {BONE}">Fight<br><span style="color: {RED}">night</span></h1>'
             f'<p style="margin: 0; font-family: {B}; font-weight: 600; font-size: 22px; line-height: 29px; color: {BONE}">Signup as a fight bill: every step is a round, every headline a poster.</p>'
             f'<p style="margin: 0; font-family: {B}; font-size: 16px; line-height: 24px; color: {MUTE}">ELO RATED is about ranked matches and a number you earn. The fight poster is the language athletes already know from competition day: big names, hard lines, the round count. Joining should feel like getting your name on the card, and the loud type makes the one red action impossible to miss.</p></div>'
             f'<div>{sec("Palette")}<div style="display: flex; gap: 10px">{swatches}</div></div>'
             f'<div>{sec("Type")}{specimen}</div>'
             f'<div>{sec("Principles")}{principles}</div>'
             f'<div>{sec("The flow")}<div style="display: flex; gap: 8px">{strip}</div>'
             f'<p style="margin: 10px 0 0; font-family: {B}; font-size: 14px; line-height: 20px; color: {MUTE}">Welcome has no red button: Apple leads, Google and email follow.</p></div></div>')
    return inner


def build(sizes):
    lens = {}
    boards = [("L1-01-Welcome", "L1 Fight Night: Welcome", welcome), ("L1-02-Agreement", "L1 Fight Night: Agreement", agreement),
              ("L1-03-You", "L1 Fight Night: You", you), ("L1-04-Your-Game", "L1 Fight Night: Your game", game),
              ("L1-05-Gym", "L1 Fight Night: Gym", gym), ("L1-06-Youre-In", "L1 Fight Night: You're in", youre_in)]
    for name, title, fn in boards:
        lens[name] = write(name, page(title, 390, 844, FONTS, fn(), BK, CSS), sizes, 390, 844)
    ch = COVER_H
    lens["L1-00-Cover"] = write("L1-00-Cover", page("L1 Fight Night: Cover", 640, ch, FONTS, cover(), BK, CSS), sizes, 640, ch)
    return lens


COVER_H = 1660
