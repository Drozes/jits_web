"""L2 Broadcast: live sports TV graphics signup. The athlete card assembles step by step."""
from common import *

G, P1, P2, LN, INK, GR, GR2, ICE = "#070B13", "#0F1522", "#172033", "#27324A", "#EEF2F8", "#9AA6BA", "#7D8AA0", "#BFD3FF"
FONTS = "family=Bebas+Neue&family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&family=Saira+Condensed:wght@600;700;800"
D = "'Saira Condensed', sans-serif"
M = "'IBM Plex Mono', monospace"
S = "'IBM Plex Sans', sans-serif"
W = "'Bebas Neue', sans-serif"
CSS = f"a{{color:{INK}}}a:hover{{color:#FFFFFF}}"
# Disabled primary: a solid dimmed red, no opacity (label 7.9:1 on the fill).
DIM_BG, DIM_FG = "#4A1A1F", "#D9B8B5"
WHITE = "#E8EDF6"
PORT = dict(ground="#1E2940", head="#8A97AE", shoulders="#55627A")
TAB = "polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%)"


def mono(t, size=11, col=GR, wt=500, ls=1.2, extra=""):
    return f'<span style="font-family: {M}; font-weight: {wt}; font-size: {size}px; line-height: {size+4}px; letter-spacing: {ls}px; text-transform: uppercase; color: {col}{"; " + extra if extra else ""}">{t}</span>'


def digits(s, size=30):
    out = "".join(f'<span style="color: {GR2 if c == "-" else ICE}">{c}</span>' for c in s)
    return f'<span role="img" aria-label="Rating {s.replace("-", " ").strip() or "not set"}" style="font-family: {M}; font-weight: 600; font-size: {size}px; line-height: {size+2}px; letter-spacing: 1px">{out}</span>'


def bug(step, back=True, label="Signup", live=False, counter=None):
    bk = (f'<button type="button" aria-label="Back" style="width: 44px; height: 44px; margin-left: -10px; padding: 0; border: 0; background: none; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic("back", 22, INK, 2.2)}</button>'
          if back else "")
    pips = "".join(f'<span style="width: 12px; height: 4px; background: {ICE if i < step else LN}"></span>' for i in range(4))
    dot = f'<span style="width: 7px; height: 7px; border-radius: 50%; background: {ICE}"></span>' if live else ""
    return (f'<div style="height: 44px; flex-shrink: 0; padding: 0 16px; display: flex; align-items: center; gap: 4px">{bk}'
            f'<div style="flex: 1; height: 34px; box-sizing: border-box; border: 1px solid {LN}; background: {P1}; display: flex; align-items: stretch">'
            f'<span style="padding: 0 20px 0 10px; background: {INK}; clip-path: {TAB}; display: flex; align-items: center; font-family: {W}; font-size: 21px; letter-spacing: 0.5px; color: {G}">ELO RATED</span>'
            f'<span style="padding-left: 6px; display: flex; align-items: center; gap: 6px">{dot}{mono(label, 11, GR)}</span><span style="flex: 1"></span>'
            f'<span role="img" aria-label="Step {step} of 4" style="display: flex; align-items: center; gap: 3px; padding-right: 8px">{pips}</span>'
            f'<span style="padding: 0 10px; background: {P2}; display: flex; align-items: center">{mono(counter or f"{step:02d}/04", 12, INK, 600)}</span></div></div>')


def avatar(size, photo):
    if photo:
        return f'<span style="border: 1px solid {GR2}; flex-shrink: 0">{portrait(size, size, **PORT)}</span>'
    return (f'<span aria-hidden="true" style="width: {size}px; height: {size}px; box-sizing: border-box; border: 1px dashed {GR2}; flex-shrink: 0; display: flex; align-items: center; justify-content: center">'
            f'{mono("Photo", 10, GR2)}</span>')


def card(name, lines, rating, photo, tab_right, big=False):
    named = name is not None
    nm = (f'<span style="font-family: {D}; font-weight: 700; font-size: {30 if big else 26}px; line-height: {30 if big else 26}px; text-transform: uppercase; color: {INK if named else GR}">{name or "New athlete"}</span>')
    ln = "".join(mono(l, 11, GR) for l in lines)
    return (f'<div style="flex-shrink: 0; display: flex; flex-direction: column">'
            f'<div style="display: flex; justify-content: space-between; align-items: flex-end">'
            f'<span style="padding: 3px 16px 3px 8px; background: {ICE}; clip-path: {TAB}">{mono("Athlete card", 10, G, 600)}</span>{mono(tab_right, 10, GR)}</div>'
            f'<div style="display: flex; align-items: stretch; background: {P1}; border: 1px solid {LN}">'
            f'<div style="flex: 1; min-width: 0; padding: 10px; display: flex; gap: 12px; align-items: center">{avatar(64, photo)}'
            f'<div style="min-width: 0; display: flex; flex-direction: column; gap: 4px">{nm}{ln}</div></div>'
            f'<div style="width: 92px; flex-shrink: 0; background: {P2}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px">'
            f'{mono("Rating", 10, GR)}{digits(rating, 28)}{start_cap()}</div></div></div>')


def start_cap():
    """Says what the building readout is: the starting rating, not points earned by the profile."""
    return f'<span style="margin-top: 2px; padding: 0 6px; text-align: center; font-family: {S}; font-size: 10px; line-height: 12px; color: {GR}">Your starting rating</span>'


def mini_card(rating):
    return (f'<div style="flex-shrink: 0; height: 60px; display: flex; align-items: stretch; background: {P1}; border: 1px solid {LN}">'
            f'<div style="flex: 1; padding: 0 10px; display: flex; gap: 10px; align-items: center">{avatar(34, True)}'
            f'<span style="font-family: {D}; font-weight: 700; font-size: 21px; line-height: 22px; white-space: nowrap; text-transform: uppercase; color: {INK}">Alex Moreau</span>'
            f'<span style="flex: 1"></span>{mono("165 lbs", 12, ICE, 600)}</div>'
            f'<div style="width: 92px; background: {P2}; display: flex; flex-direction: column; align-items: center; justify-content: center">{digits(rating, 22)}{start_cap()}</div></div>')


def title(k, t, size=36):
    return (f'<div style="display: flex; flex-direction: column; gap: 4px">{mono(k, 12, ICE, 600, 1.5)}'
            f'<h1 style="margin: 0; font-family: {D}; font-weight: 800; font-size: {size}px; line-height: {size}px; text-transform: uppercase; color: {INK}">{t}</h1></div>')


def cta(label, disabled=False):
    dis = ' disabled' if disabled else ''
    bg, fg = (DIM_BG, DIM_FG) if disabled else (RED, G)
    return (f'<button type="button"{dis} style="width: 100%; height: 56px; border: 0; border-radius: 2px; background: {bg}; color: {fg}; font-family: {D}; font-weight: 800; font-size: 20px; '
            f'line-height: 1; letter-spacing: 1.5px; text-transform: uppercase">{label}</button>')


def bar(inner, gap=8, pad_b=8):
    return f'<div style="flex-shrink: 0; padding: 12px 16px {pad_b}px; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'


def label(t, right=""):
    r = f'<span style="font-family: {S}; font-size: 13px; line-height: 16px; color: {GR}">{right}</span>' if right else ""
    return f'<span style="display: flex; justify-content: space-between; align-items: baseline">{mono(t, 11, GR)}{r}</span>'


def field(lab, value, flex=True, icon="", h=48, right="", focus=False):
    fl = "flex: 1; min-width: 0; " if flex else ""
    ico = f'<span style="position: absolute; right: 12px; top: {(h-20)//2}px">{icon}</span>' if icon else ""
    bd = f"1.5px solid {ICE}" if focus else f"1px solid {LN}"
    return (f'<label style="{fl}display: flex; flex-direction: column; gap: 6px">{label(lab, right)}'
            f'<span style="position: relative; display: block"><input type="text" value="{value}" readonly style="width: 100%; height: {h}px; box-sizing: border-box; margin: 0; padding: 0 12px; '
            f'border: {bd}; border-radius: 2px; background: {P1}; font-family: {S}; font-weight: 500; font-size: 17px; color: {INK}">{ico}</span></label>')


def checkbox(text):
    return (f'<label style="min-height: 56px; display: flex; gap: 12px; align-items: center; padding: 10px 14px; box-sizing: border-box">'
            f'<input type="checkbox" style="appearance: none; -webkit-appearance: none; width: 24px; height: 24px; margin: 0; flex-shrink: 0; border: 1.5px solid {GR}; border-radius: 2px; background: {G}">'
            f'<span style="font-family: {S}; font-size: 15px; line-height: 21px; color: {INK}">{text}</span></label>')


def link(t):
    return f'<a href="#" style="color: {INK}; font-weight: 600; text-decoration: underline; text-underline-offset: 3px">{t}</a>'


def signin(t):
    """Sign in link with a 44 px tall hit area; the negative margins keep the text line at its own height."""
    return f'<a href="#" style="display: inline-block; padding: 12px 6px; margin: -12px -6px; line-height: 20px; color: {INK}; font-weight: 600; text-decoration: underline; text-underline-offset: 3px">{t}</a>'


def body(main, bottom, keyboard=False):
    return status(INK) + main + bottom + ("" if keyboard else home(INK))


def col(inner, pad="16px 16px 0", gap=18):
    return f'<div style="flex: 1; padding: {pad}; display: flex; flex-direction: column; gap: {gap}px">{inner}</div>'


# ---------------------------------------------------------------- boards
def welcome():
    hero = (f'<div style="display: flex; flex-direction: column">'
            f'<div style="display: flex; justify-content: space-between; align-items: flex-end"><span style="padding: 3px 16px 3px 8px; background: {ICE}; clip-path: {TAB}">{mono("Athlete card", 10, G, 600)}</span>{mono("Waiting for you", 10, GR)}</div>'
            f'<div style="display: flex; background: {P1}; border: 1px solid {LN}">'
            f'<div style="flex: 1; padding: 12px; display: flex; gap: 12px; align-items: center">{avatar(64, False)}'
            f'<div style="display: flex; flex-direction: column; gap: 4px"><span style="font-family: {D}; font-weight: 700; font-size: 26px; line-height: 26px; color: {GR}">YOUR NAME</span>{mono("Gym --- / Wt ---", 11, GR)}</div></div>'
            f'<div style="width: 104px; background: {P2}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px">{mono("Rating", 10, GR)}{digits("----", 34)}</div></div>'
            f'<div style="padding: 8px 10px; background: {P2}; border: 1px solid {LN}; border-top: 0"><span style="font-family: {S}; font-size: 13px; line-height: 18px; color: {INK}">New athletes start at 1500. Ranked matches move it.</span></div></div>')
    cells = [("Ranked", "Every match moves your number."), ("Filmed", "Matches are recorded on video."), ("Reels", "Highlights cut from your matches.")]
    grid = "".join(f'<div style="padding: 10px; background: {P1}; border: 1px solid {LN}; display: flex; flex-direction: column; gap: 4px">'
                   f'<span style="font-family: {D}; font-weight: 700; font-size: 22px; line-height: 22px; text-transform: uppercase; color: {INK}">{a}</span>'
                   f'<span style="font-family: {S}; font-size: 12px; line-height: 16px; color: {GR}">{b}</span></div>' for a, b in cells)
    main = (bug(0, back=False, label="On air", live=True) +
            col(f'<div style="display: flex; flex-direction: column; gap: 6px">{mono("Tonight&#39;s question", 12, ICE, 600, 1.5)}'
                f'<h1 style="margin: 0; font-family: {D}; font-weight: 800; font-size: 64px; line-height: 58px; text-transform: uppercase; color: {INK}">What&#39;s your<br>number?</h1></div>'
                f'{hero}<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px">{grid}</div>'
                f'<div style="height: 30px; display: flex; align-items: stretch; border: 1px solid {LN}; background: {P1}"><span style="padding: 0 10px; background: {P2}; display: flex; align-items: center">{mono("Up next", 10, ICE, 600)}</span>'
                f'<span style="flex: 1; padding: 0 10px; display: flex; align-items: center; justify-content: space-between">{mono("01 Agree", 10, GR)}{mono("02 Profile", 10, GR)}{mono("03 Game", 10, GR)}{mono("04 Gym", 10, GR)}</span></div>', gap=16))
    btn = f"width: 100%; height: 52px; box-sizing: border-box; border-radius: 2px; display: flex; align-items: center; justify-content: center; gap: 10px; font-family: {S}; font-weight: 600; font-size: 17px"
    bottom = bar(
        f'<button type="button" style="{btn}; border: 0; background: {INK}; color: {G}">{apple(G, 19)}Continue with Apple</button>'
        f'<button type="button" style="{btn}; border: 1px solid {LN}; background: {P2}; color: {INK}">{gmark(G, INK, 20)}Continue with Google</button>'
        f'<button type="button" style="{btn}; height: 44px; border: 0; background: none; color: {INK}">{ic("mail", 20, INK)}Continue with email</button>'
        f'<p style="margin: 4px 0 6px; text-align: center; font-family: {S}; font-size: 15px; line-height: 20px; color: {GR}">Already have an account? {signin("Sign in")}</p>', 8, 6)
    return body(main, bottom)


def agreement():
    waiver = ("Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, "
              f"including for negligence. Read {link('Section 5')}.")
    wp = (f'<div style="border: 1px solid {LN}; background: {P1}"><div style="padding: 6px 12px; background: {P2}; display: flex; justify-content: space-between">'
          f'{mono("Injury waiver", 11, INK, 600)}{mono("Plain language", 10, GR)}</div>'
          f'<p style="margin: 0; padding: 12px 14px 14px; font-family: {S}; font-size: 16px; line-height: 23px; color: {INK}">{waiver}</p></div>')
    boxes = (f'<div style="border: 1px solid {LN}; background: {P1}">{checkbox("I agree to the " + link("Terms of Service") + " and " + link("Privacy Policy"))}'
             f'<div style="height: 1px; background: {LN}"></div>{checkbox("I accept the injury waiver and release (Section 5)")}</div>')
    main = (bug(1) + col(card(None, ["alex@example.com", "Profile 0/4"], "----", False, "Signed in") +
                         title("Step 01 of 04", "Before you compete") + wp +
                         f'<div style="display: flex; flex-direction: column; gap: 10px">{boxes}<span style="font-family: {S}; font-size: 13px; line-height: 18px; color: {GR}">We save the version you accept and the time.</span></div>', gap=16))
    return body(main, bar(cta("Agree and continue", disabled=True)))


def you():
    frame = (f'<span style="position: relative; display: block; padding: 5px; flex-shrink: 0">{portrait(92, 92, **PORT)}'
             + "".join(f'<span aria-hidden="true" style="position: absolute; {v}: 0; {hh}: 0; width: 14px; height: 14px; border-{v}: 2px solid {ICE}; border-{hh}: 2px solid {ICE}"></span>'
                       for v in ("top", "bottom") for hh in ("left", "right")) + '</span>')
    photo = (f'<div style="display: flex; gap: 14px; align-items: center">{frame}'
             f'<div style="flex: 1; display: flex; flex-direction: column; gap: 8px">'
             f'<span style="display: flex; gap: 8px; align-items: center; font-family: {S}; font-size: 14px; line-height: 18px; color: {GR}">{gmark(G, GR, 16)}From your Google account</span>'
             f'<div style="display: flex; gap: 8px"><button type="button" style="flex: 1; height: 44px; border: 1px solid {GR2}; border-radius: 2px; background: {P2}; color: {INK}; font-family: {S}; font-weight: 600; font-size: 15px">Change photo</button>'
             f'<button type="button" style="height: 44px; padding: 0 12px; border: 0; background: none; color: {GR}; font-family: {S}; font-weight: 600; font-size: 15px">Remove</button></div></div></div>')
    main = (bug(2) + col(card("Alex Moreau", ["Mar 14 1996", "Weight --- / Gym ---"], "1---", True, "Live preview") +
                         title("Step 02 of 04", "Athlete profile") + photo +
                         f'<div style="display: flex; gap: 10px">{field("First name", "Alex")}{field("Last name", "Moreau")}</div>'
                         f'<div style="display: flex; flex-direction: column; gap: 8px">{field("Date of birth", "Mar 14, 1996", icon=ic("cal", 20, GR))}'
                         f'<span style="font-family: {S}; font-size: 14px; line-height: 18px; color: {GR}">You must be at least 18 to compete.</span></div>', gap=16))
    return body(main, bar(cta("Continue")))


def game():
    def seg(t, on, first):
        lamp = ICE if on else LN
        edge = "border-left: 0; " if first else f"border-left: 1px solid {LN}; "
        return (f'<button type="button" aria-pressed="{"true" if on else "false"}" style="flex: 1; height: 46px; margin: 0; padding: 0 14px; {edge}border-top: 3px solid {lamp}; border-right: 0; border-bottom: 0; border-radius: 0; '
                f'background: {P2 if on else P1}; display: flex; align-items: center; justify-content: space-between">'
                f'<span style="font-family: {D}; font-weight: 700; font-size: 20px; letter-spacing: 1px; color: {INK if on else GR}">{t}</span>'
                f'<span aria-hidden="true" style="width: 8px; height: 8px; background: {lamp}"></span></button>')
    # Gender as a two-segment scoreboard: one bar, a divider, the picked side lit (lamp and top edge in ice, never red).
    gender = (f'<div role="group" aria-label="Gender" style="display: flex; flex-direction: column; gap: 6px">{label("Gender", "Used for competition brackets.")}'
              f'<div style="display: flex; border: 1px solid {LN}; border-radius: 2px; overflow: hidden">{seg("MALE", True, True)}{seg("FEMALE", False, False)}</div></div>')
    # Weight as a lower third: an ice name tab, the focused value bar, then a sub-strip with the helper.
    weight = (f'<label style="display: flex; flex-direction: column">'
              f'<span style="display: flex; height: 56px; box-sizing: border-box; border: 1.5px solid {ICE}; border-radius: 2px; background: {P2}">'
              f'<span style="padding: 0 24px 0 12px; background: {ICE}; clip-path: {TAB}; display: flex; align-items: center">{mono("Weigh-in", 13, G, 600, 1.5)}</span>'
              f'<span style="flex: 1; padding: 0 12px 0 4px; display: flex; align-items: center; gap: 2px">'
              f'<input type="text" inputmode="numeric" value="165" readonly style="width: 72px; height: 46px; padding: 0; margin: 0; border: 0; background: transparent; text-align: right; font-family: {M}; font-weight: 600; font-size: 38px; color: {INK}">'
              f'<span aria-hidden="true" style="width: 2px; height: 34px; background: {ICE}"></span>'
              f'<span style="margin-left: 10px">{mono("lbs", 16, ICE, 600, 1.5)}</span></span></span>'
              f'<span style="padding: 4px 10px; background: {P1}; border: 1px solid {LN}; border-top: 0; display: flex; justify-content: space-between; align-items: center">'
              f'<span style="font-family: {S}; font-size: 13px; line-height: 16px; color: {GR}">Used for weight class matching.</span></span></label>')
    main = (bug(3) + col(mini_card("15--") + title("Step 03 of 04", "Your game", 32) + gender + weight +
                         field("Instagram", "@alexmoreau", h=44, right="Optional"), pad="10px 16px 0", gap=12))
    return status(INK) + main + bar(cta("Continue"), pad_b=4) + keypad()


def gym():
    def row(name, sub, on):
        tag = (f'<span style="padding: 3px 7px; background: {ICE}; flex-shrink: 0">{mono("Selected", 10, G, 600)}</span>' if on else "")
        subline = mono(sub, 11, GR) if sub else ""
        return (f'<button type="button" aria-pressed="{"true" if on else "false"}" style="width: 100%; min-height: {60 if sub else 52}px; box-sizing: border-box; margin: 0; padding: 0 14px 0 0; border: 0; border-radius: 0; '
                f'background: {P2 if on else P1}; display: flex; align-items: stretch; gap: 12px; text-align: left">'
                f'<span aria-hidden="true" style="width: 4px; flex-shrink: 0; background: {ICE if on else LN}"></span>'
                f'<span style="flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 2px"><span style="font-family: {S}; font-weight: {600 if on else 500}; font-size: {17 if on else 16}px; line-height: 22px; color: {INK}">{name}</span>{subline}</span>'
                f'<span style="display: flex; align-items: center">{tag}</span></button>')
    # Home gym options as scoreboard rows: a header strip, an ice edge and a mono SELECTED tag on the picked row (never red).
    board = (f'<div role="group" aria-label="Home gym" style="border: 1px solid {LN}; border-radius: 2px; overflow: hidden">'
             f'<div style="height: 28px; padding: 0 10px 0 18px; background: {P2}; border-bottom: 1px solid {LN}; display: flex; align-items: center">{mono("Home gym", 11, ICE, 600)}</div>'
             f'{row("Toronto BJJ Academy", "Toronto, ON", True)}<div style="height: 1px; background: {LN}"></div>{row("Free agent (no gym)", "", False)}</div>')
    add = (f'<button type="button" style="height: 44px; padding: 0; border: 0; background: none; display: flex; align-items: center; gap: 8px; font-family: {S}; font-weight: 600; font-size: 15px; color: {INK}">'
           f'{ic("plus", 18, INK, 2.2)}Gym not listed? Add it</button>')
    city = (f'<div style="display: flex; gap: 8px; align-items: flex-end">{field("City", "Toronto, ON", icon=ic("check", 18, ICE, 2.5))}'
            f'<button type="button" style="height: 48px; padding: 0 12px; border: 1px solid {GR2}; border-radius: 2px; background: {P2}; display: flex; align-items: center; gap: 8px; color: {INK}; font-family: {S}; font-weight: 600; font-size: 15px; flex-shrink: 0">'
            f'{ic("nav", 16, INK, 2.2)}Use my location</button></div>')
    main = (bug(4) + col(card("Alex Moreau", ["165 lbs / Male", "Toronto BJJ Academy"], "150-", True, "Live preview") +
                         title("Step 04 of 04", "Where you train") +
                         f'<div style="display: flex; flex-direction: column; gap: 6px">{city}{mono("Found from your location", 10, GR)}</div>'
                         f'<div style="display: flex; flex-direction: column; gap: 4px">{board}{add}</div>', gap=16))
    return body(main, bar(cta("Finish")))


def youre_in():
    cells = [("DOB", "Mar 14 1996"), ("Weight", "165 lbs"), ("Bracket", "Male")]
    grid = "".join(f'<div style="padding: 8px 10px; border-right: {"1px solid " + LN if i < 2 else "0"}; display: flex; flex-direction: column; gap: 2px">{mono(a, 10, GR)}{mono(b, 13, INK, 600, 0.5)}</div>'
                   for i, (a, b) in enumerate(cells))
    big = (f'<div style="display: flex; flex-direction: column">'
           f'<div style="display: flex; justify-content: space-between; align-items: flex-end"><span style="padding: 3px 16px 3px 8px; background: {ICE}; clip-path: {TAB}">{mono("Athlete card", 10, G, 600)}</span>{mono("Complete 4/4", 10, GR)}</div>'
           f'<div style="background: {P1}; border: 1px solid {LN}">'
           f'<div style="padding: 14px; display: flex; gap: 16px; align-items: center">{avatar(96, True)}<div style="display: flex; flex-direction: column; gap: 4px">'
           f'<span style="font-family: {D}; font-weight: 800; font-size: 36px; line-height: 36px; text-transform: uppercase; color: {INK}">Alex Moreau</span>'
           f'{mono("Toronto BJJ Academy", 11, GR)}{mono("Toronto, ON", 11, GR)}</div></div>'
           f'<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-top: 1px solid {LN}">{grid}</div>'
           f'<div style="padding: 14px; background: {P2}; display: flex; align-items: center; justify-content: space-between">'
           f'<div style="display: flex; flex-direction: column; gap: 4px">{mono("Starting rating", 11, GR)}'
           f'<span style="align-self: flex-start; padding: 2px 6px; background: {INK}">{mono("Live", 10, G, 600)}</span></div>{digits("1500", 76)}</div></div></div>')
    push = (f'<div style="padding: 14px; border: 1px solid {LN}; background: {P1}; display: flex; gap: 12px; align-items: flex-start">'
            f'<span style="width: 40px; height: 40px; border-radius: 2px; background: {P2}; display: flex; align-items: center; justify-content: center; flex-shrink: 0">{ic("bell", 22, ICE, 2)}</span>'
            f'<div style="display: flex; flex-direction: column; gap: 4px"><span style="font-family: {D}; font-weight: 700; font-size: 23px; line-height: 25px; text-transform: uppercase; color: {INK}">Get told when someone challenges you</span>'
            f'<span style="font-family: {S}; font-size: 14px; line-height: 19px; color: {GR}">iOS asks next. You can change it in Settings.</span></div></div>')
    main = (bug(4, back=False, label="Final", live=True, counter="Done") + col(title("Signup complete", "You&#39;re in at 1500", 44) + big + '<span style="flex: 1"></span>' + push, gap=16))
    nn = f'<button type="button" style="height: 44px; border: 0; background: none; color: {INK}; font-family: {S}; font-weight: 600; font-size: 16px">Not now</button>'
    return body(main, bar(cta("Turn on notifications") + nn, 4, 0))


def cover():
    sw = [("Night", G, "Ground"), ("Panel", P1, "Cards, inputs"), ("Bar", P2, "Readouts, tabs"), ("Ice", ICE, "Live data"),
          ("Steel", GR, "Secondary text"), ("Signal Red", RED, "The action only")]
    swatches = "".join(
        f'<div style="display: flex; flex-direction: column; gap: 6px"><span style="height: 56px; background: {c}; border: 1px solid {LN}"></span>'
        f'{mono(n, 12, INK, 600)}{mono(c, 11, GR)}<span style="font-family: {S}; font-size: 12px; line-height: 15px; color: {GR}">{r}</span></div>' for n, c, r in sw)
    spec = [(D, 800, 34, "WHERE YOU TRAIN", "Saira Condensed 700 and 800: titles, names, buttons"),
            (M, 600, 26, "RATING 15-- 03/04", "IBM Plex Mono 400 to 600: data, labels, the rating readout"),
            (S, 500, 18, "You must be at least 18 to compete.", "IBM Plex Sans 400 to 600: body and inputs"),
            (W, 400, 30, "ELO RATED", "Bebas Neue: the wordmark tab")]
    specimen = "".join(
        f'<div style="display: flex; flex-direction: column; gap: 2px; padding: 10px 0; border-top: 1px solid {LN}">'
        f'<span style="font-family: {f}; font-weight: {wt}; font-size: {s}px; line-height: 1.15; color: {INK}">{t}</span>'
        f'<span style="font-family: {S}; font-size: 13px; line-height: 16px; color: {GR}">{n}</span></div>' for f, wt, s, t, n in spec)
    pr = [("The card builds on air.", "A live athlete card sits on top of every step and fills in as you answer: name, photo, weight, gym."),
          ("The number ticks in.", f"The rating readout gains a digit per finished step: <span style=\"font-family: {M}; white-space: nowrap; color: {INK}\">---- 1--- 15-- 150-</span>, then <span style=\"font-family: {M}; color: {INK}\">1500</span> on the last screen."),
          ("Data in mono, voice in condensed.", "Plex Mono for every label and value, Saira Condensed for titles, Plex Sans for reading."),
          ("Red means go.", "Cool greys and ice for the broadcast, Signal Red only on the one action per screen.")]
    principles = "".join(
        f'<div style="display: flex; gap: 14px; padding: 10px 0; border-top: 1px solid {LN}">{mono(f"{i+1:02d}", 14, ICE, 600)}'
        f'<span style="flex: 1; font-family: {S}; font-size: 15px; line-height: 21px; color: {GR}"><b style="font-weight: 600; color: {INK}">{a}</b> {b}</span></div>' for i, (a, b) in enumerate(pr))
    steps = [("00", "Welcome", "----"), ("01", "Agreement", "----"), ("02", "Profile", "1---"), ("03", "Your game", "15--"), ("04", "Gym", "150-"), ("Final", "You&#39;re in", "1500")]
    strip = "".join(
        f'<div style="flex: 1; height: 120px; box-sizing: border-box; border: 1px solid {LN}; background: {P1}; display: flex; flex-direction: column">'
        f'<span style="padding: 6px 7px; background: {P2}; display: flex; justify-content: space-between">{mono(n, 10, ICE, 600, 0.5)}</span>'
        f'<span style="flex: 1; padding: 6px 7px; font-family: {D}; font-weight: 700; font-size: 15px; line-height: 16px; text-transform: uppercase; color: {INK}">{t}</span>'
        f'<span style="padding: 0 7px 6px">{digits(r, 17)}</span><span style="height: 10px; margin: 0 7px 7px; background: {WHITE if n == "00" else RED}"></span></div>' for n, t, r in steps)
    sec = lambda t: f'<h2 style="margin: 0 0 8px; font-family: {M}; font-weight: 600; font-size: 12px; line-height: 16px; letter-spacing: 2px; text-transform: uppercase; color: {ICE}">{t}</h2>'
    return (f'<div style="padding: 32px 40px 40px; display: flex; flex-direction: column; gap: 28px">'
            f'<div style="height: 36px; display: flex; border: 1px solid {LN}; background: {P1}">'
            f'<span style="padding: 0 22px 0 12px; background: {INK}; clip-path: {TAB}; display: flex; align-items: center; font-family: {W}; font-size: 23px; color: {G}">ELO RATED</span>'
            f'<span style="padding-left: 8px; display: flex; align-items: center; gap: 6px"><span style="width: 7px; height: 7px; border-radius: 50%; background: {ICE}"></span>{mono("Signup looks", 11, GR)}</span>'
            f'<span style="flex: 1"></span><span style="padding: 0 12px; background: {P2}; display: flex; align-items: center">{mono("Look 2 of 6", 12, INK, 600)}</span></div>'
            f'<div style="display: flex; flex-direction: column; gap: 14px"><h1 style="margin: 0; font-family: {D}; font-weight: 800; font-size: 120px; line-height: 112px; text-transform: uppercase; color: {INK}">Broadcast</h1>'
            f'<p style="margin: 0; font-family: {S}; font-weight: 600; font-size: 22px; line-height: 29px; color: {INK}">Signup as a live sports broadcast: your athlete card builds on screen while your number ticks in.</p>'
            f'<p style="margin: 0; font-family: {S}; font-size: 16px; line-height: 24px; color: {GR}">ELO RATED turns matches into data: a rating, filmed bouts, reels. Sports TV graphics are how athletes already read that kind of data. Seeing the card assemble at the top of every step shows what the form is for, and the rating readout makes 1500 feel earned by the end.</p></div>'
            f'<div>{sec("Palette")}<div style="display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px">{swatches}</div></div>'
            f'<div>{sec("Type")}{specimen}</div>'
            f'<div>{sec("Principles")}{principles}</div>'
            f'<div>{sec("The flow")}<div style="display: flex; gap: 6px">{strip}</div>'
            f'<p style="margin: 10px 0 0; font-family: {S}; font-size: 14px; line-height: 20px; color: {GR}">Welcome has no red button: Apple leads, Google and email follow.</p></div></div>')


COVER_H = 1450


def build(sizes):
    lens = {}
    boards = [("L2-01-Welcome", "L2 Broadcast: Welcome", welcome), ("L2-02-Agreement", "L2 Broadcast: Agreement", agreement),
              ("L2-03-You", "L2 Broadcast: You", you), ("L2-04-Your-Game", "L2 Broadcast: Your game", game),
              ("L2-05-Gym", "L2 Broadcast: Gym", gym), ("L2-06-Youre-In", "L2 Broadcast: You're in", youre_in)]
    for name, t, fn in boards:
        lens[name] = write(name, page(t, 390, 844, FONTS, fn(), G, CSS), sizes, 390, 844)
    lens["L2-00-Cover"] = write("L2-00-Cover", page("L2 Broadcast: Cover", 640, COVER_H, FONTS, cover(), G, CSS), sizes, 640, COVER_H)
    return lens
