# Copy deck: Proposed (Dec 13 signup)

Every string drawn on each board, in reading order, extracted from the generated boards by `gen_signup.py`
(phone copy first, then the caption under the phone). Mono and caps labels are listed in source case; the board sets them in capitals with CSS. Regenerate with `python3 gen_signup.py`; do not edit by hand.

## P-SU-00-Map

_Signup map: problems by option, recommendation, open questions (Dec 13)_

- Proposed · Signup · Dec 13
- BRIEF.md · draws origin/development · sample: Alex Moreau, Sam at Toronto BJJ Academy
- Signup flow options
- Signup does not feel great on a phone: the space is badly used and the whole Terms step is heavier than the common pattern. One row per option below, each starting with a header card. Age is 18 everywhere.
- Which option fixes which problem
- Problem (today, ranked)
- Row A
- Row B
- Row C
- Row D
- Row E
- 1
- Age 16 vs 18 on consecutive screens
- Fix now
- 2
- Reset and email confirm dead-end in the app
- Fix now
- 3
- Primary CTA below the fold, no pinned bar
- 4
- Invite: Get Started enabled, silently does nothing
- Fix now
- 5
- Nested scroll box for the Terms key points
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 7
- Asks a lot before any value
- 8
- Autofocus raises the keyboard over a long form
- 9
- Data in memory; Back and Sign out below the CTA
- 10
- The two paths look and order things differently
- 11
- Push prompt fires on Home with no priming
- Fix now
- Fix regardless of the option chosen.
- Recommendation
- Row B's structure with Row C's polish where it is cheap
- Consent on the account screen, then You, Your game and Where you train (4 steps, one counter on both paths). The invite path follows the same steps as the chosen option: Row D shows the pattern on Row A's structure, and under B its consent moves onto the account screen. Take from Row C: pinned CTAs on every screen and the push priming screen before the iOS prompt.
- Consent: layout 1 (two boxes) or layout 2 (one box under a visible waiver line), pending a look from an Ontario lawyer at the final screen and the Section 5 wording.
- Fix problems 1, 2 and 4 now, whichever option is chosen: the age check moves to 18 everywhere (PR #144), every option signs the user straight in after Continue and needs a reset password screen (jits-r75.12, drawn in G-10), and no button is ever silently dead.
- Rows on this page
- Row 0
- Today, drawn from code, fold and pins
- Row A
- Tidy: same steps, pinned CTAs, consent screen
- Row B
- Consent on the account screen (recommended base)
- Row C
- One thing per screen, push priming
- Row D
- Invite path on the same 4 steps
- Row E
- Consent layouts 1 to 5 side by side
- Row F
- Profile photo in signup: Google preset, one tap for everyone else
- Row G
- Clean Light look (L4) on the Dec 13 flow
- Open questions
- 1
- Consent: two checkboxes (safest) or one checkbox with a visible waiver line?
- 2
- Can anything athlete-to-athlete happen before the consent step? This decides whether layout 3 is possible.
- 3
- Keep city required at signup, or make it optional (jits-r75.6)?
- 4
- Add kg, and a prefer-not-to-say or skip for gender, or keep brackets strict?
- 5
- Answered: prod has mailer_autoconfirm on, so email signup needs no confirmation. Today the screen says Account created and sends the user back to Sign in; every option signs the user straight in after Continue.
- 6
- SSO photo: the owner approved storing the Google picture's URL on Dec 9 (jr_be-y19i). Revisit: copy it into our athlete-photos bucket instead (stable if Google's URL changes)? Apple has no photo, so Apple users always get the Add photo path.
- The consent decision (research, not legal advice)
- An unchecked box with linked Terms is clickwrap, the strongest form of assent. The negligence waiver in Section 5 is the exception: Ontario asks for reasonable notice of onerous terms, so a waiver that sits only behind a link is the weak point. The safe lighter design shows a short plain-language waiver line on the consent screen, ideally with its own box, the full Terms one tap away, an Agree and continue button right under it, and the accepted version and time recorded (jits-rog5.2).
- Draft waiver line on every option: "Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read Section 5."

## P-SU-R0-01-Signup

_Today 1: Signup, Step 1 of 2 / Account (from app/(auth)/signup.tsx)_

- 9:41
- Create Account
- ELO RATED
- Step 1 of 2 / Account
- 6
- Continue with Apple
- Continue with Google
- Or sign up with email
- Email
- you@example.com
- Password
- At least 8 characters
- Confirm Password
- Re-enter password
- Continue
- 3
- Already have an account?
- Sign in
- Got a challenge code?
- FOLD · 844
- R0-01 · SIGNUP
- Signup: Account
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 3
- Primary CTA below the fold, no pinned bar
- Apple and Google sit in a plate first, then three email fields. Continue sits near the fold at rest and under the keyboard once typing (the screen does not pin it).
- The counter says 1 of 2, then the wizard restarts at 1 of 3.

## P-SU-R0-02-Account-Created

_Today 2: Account created, back to Sign in (mailer_autoconfirm is on in prod)_

- 9:41
- Create Account
- ELO RATED
- Account Created
- Your account for alex@example.com is ready. Sign in to set up your profile.
- Sign In
- 2
- R0-02 · ACCOUNT CREATED
- Account created: sent back to Sign in
- 2
- Reset and email confirm dead-end in the app
- Prod has mailer_autoconfirm on, so the account is already live, yet the user is sent to Sign in to type the password again (open question 5, answered).
- With confirmation on, the link lands on Login and does not sign in; there is no reset password screen either (jits-r75.12).

## P-SU-R0-03-Terms

_Today 3: Setup Step 1 of 3, Terms of Service (full height, I Acknowledge below the fold)_

- 9:41
- Setup
- ELO RATED
- What's your number?
- Step 1 of 3
- Terms of Service
- 6
- Key points (please read)
- This summary is here to help you, but it is not a substitute for the full Terms. If anything in this summary conflicts with the full Terms below, the full Terms apply.
- •
- THESE TERMS INCLUDE AN ASSUMPTION OF RISK, WAIVER AND RELEASE OF LIABILITY (
- SECTION 5
- ). Grappling is a full-contact sport that can cause serious injury, paralysis or death. By using ELO RATED you voluntarily accept those risks and you
- give up legal rights, including the right to sue us for injuries or losses, even if they are caused by our negligence, to the fullest extent the law allows. Please read
- Section 5 carefully before you accept.
- •
- ELO RATED is only a software platform. We do not organize, host, supervise, referee, insure or promote matches, and we do not own or run gyms. We do not screen, vet or verify users.
- •
- You must be 18 or older (and of age where you live) to use ELO RATED. There are no exceptions and no parental consent option.
- 5
- Read the full Terms of Service
- Read the Privacy Policy
- I agree to the Terms of Service, including the Assumption of Risk, Waiver and Release of Liability in Section 5, and I have read the Privacy Policy.
- I Acknowledge
- 3
- Exit
- 9
- FOLD · 844
- R0-03 · TERMS (STEP 1 OF 3)
- Terms of Service: 328 px scroll box
- 5
- Nested scroll box for the Terms key points
- 3
- Primary CTA below the fold, no pinned bar
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 9
- Data in memory; Back and Sign out below the CTA
- The first screen a new user sees is a nested scroll box of the Terms' key points inside a scrolling page.
- The 4-line checkbox label names the waiver; I Acknowledge (disabled until ticked) and Exit sit below the fold.

## P-SU-R0-04-Who-Are-You

_Today 4: Setup Step 2 of 3, Who Are You (full height, autofocus, Continue near y 1020)_

- 9:41
- Setup
- ELO RATED
- What's your number?
- Step 2 of 3
- Who Are You
- 6
- First Name
- First name
- Your name as it will appear to other athletes.
- 8
- Last Name
- Last name
- Gender
- Male
- Female
- Used for competition brackets.
- 7
- Date of Birth
- Select your date of birth
- You must be at least 16 to compete.
- 1
- Weight (lbs)
- e.g. 155
- Used for weight class matching.
- 7
- Instagram
- @yourhandle
- Optional.
- 7
- Continue
- 3
- Back
- Sign Out
- 9
- FOLD · 844
- R0-04 · WHO ARE YOU (STEP 2 OF 3)
- Who Are You: one long form
- 8
- Autofocus raises the keyboard over a long form
- 7
- Asks a lot before any value
- 1
- Age 16 vs 18 on consecutive screens
- 3
- Primary CTA below the fold, no pinned bar
- 9
- Data in memory; Back and Sign out below the CTA
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- First name autofocuses, so the keyboard covers most of a long form on arrival.
- Gender is binary with no skip, weight is lbs only, and Instagram sits on the core identity form.
- Back and Sign Out sit below Continue; the values live in memory until the last step.

## P-SU-R0-05-Where-You-Train

_Today 5: Setup Step 3 of 3, Where You Train (location card, city first, Get Started)_

- 9:41
- Setup
- ELO RATED
- What's your number?
- Step 3 of 3
- Where You Train
- 6
- Find your city and gyms near you
- We use your location once to fill in your city. You can change it.
- Use my location
- Type my city
- City
- Select your city
- Required to activate your profile. The city you train in.
- 7
- Home Gym
- Select your gym
- Pick your city first.
- Get Started
- 3
- 11
- Back
- Sign Out
- 9
- FOLD · 844
- R0-05 · WHERE YOU TRAIN (STEP 3 OF 3)
- Where You Train: first arrival
- 7
- Asks a lot before any value
- 3
- Primary CTA below the fold, no pinned bar
- 11
- Push prompt fires on Home with no priming
- 9
- Data in memory; Back and Sign out below the CTA
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- City is required before Home Gym. While the location card shows, Use my location is the red button and Get Started is drawn neutral.
- Get Started lands on Home, where the iOS push prompt fires at once with no explanation.

## P-SU-R0-06-Invite-Your-Profile

_Today 6: Invite path, one long Your Profile page (waiver unchecked, Get Started still enabled)_

- 9:41
- Your Profile
- Finish your profile to accept the challenge.
- 10
- 6
- Key points (please read)
- This summary is here to help you, but it is not a substitute for the full Terms. If anything in this summary conflicts with the full Terms below, the full Terms apply.
- •
- THESE TERMS INCLUDE AN ASSUMPTION OF RISK, WAIVER AND RELEASE OF LIABILITY (
- SECTION 5
- ). Grappling is a full-contact sport that can cause serious injury, paralysis or death. By using ELO RATED you voluntarily accept those risks and you
- give up legal rights, including the right to sue us for injuries or losses, even if they are caused by our negligence, to the fullest extent the law allows. Please read
- Section 5 carefully before you accept.
- •
- ELO RATED is only a software platform. We do not organize, host, supervise, referee, insure or promote matches, and we do not own or run gyms. We do not screen, vet or verify users.
- •
- You must be 18 or older (and of age where you live) to use ELO RATED. There are no exceptions and no parental consent option.
- 5
- Read the full Terms of Service
- Read the Privacy Policy
- I agree to the Terms of Service, including the Assumption of Risk, Waiver and Release of Liability in Section 5, and I have read the Privacy Policy.
- Accept the waiver to continue.
- First Name
- Alex
- Your name as it will appear to other athletes.
- Last Name
- Moreau
- Gender
- Male
- Female
- Used for competition brackets.
- Date of Birth
- March 14, 1996
- 1
- Weight (lbs)
- 165
- Used for weight class matching.
- Instagram
- @yourhandle
- Optional.
- Home Gym
- Join Sam at Toronto BJJ Academy
- Toronto, ON
- Free agent (no gym)
- 7
- Get Started
- 4
- 3
- Sign out
- FOLD · 844
- R0-06 · INVITE: YOUR PROFILE
- Invite setup: one long page
- 10
- The two paths look and order things differently
- 5
- Nested scroll box for the Terms key points
- 1
- Age 16 vs 18 on consecutive screens
- 7
- Asks a lot before any value
- 4
- Invite: Get Started enabled, silently does nothing
- 3
- Primary CTA below the fold, no pinned bar
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- Waiver first in a 280 px scroll box, then the whole identity form and the inviter gym choice, with no step counter.
- Get Started is enabled with the waiver unchecked and does nothing when tapped; the only hint is a small grey line far above it.
- Under 18 is not blocked here: the code checks 16. City is never asked on this path.

## P-SU-R0-00-Today

_Row 0. Today (reference): the shipped signup drawn from origin/development, fold at 844, problem pins_

- Proposed · Signup · Dec 13
- Row 0
- Today (reference)
- The shipped normal path and the invite page, drawn from code at 390 x 844, full height, with the fold marked and the problems pinned.
- Red pins are numbered to the problem list on the map. The amber dashed line is the bottom of a 390 x 844 screen; everything below it needs a scroll.
- Problems fixed
- None: this row is the reference.
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- Good
- One box whose label names the waiver; the key points show in a scroll box.
- Effort
- n/a
- Reference only.
- Ships
- n/a
- Problems 2 and 11 happen off these screens: see the captions of R0-02 and R0-05.
- Screens, left to right
- R0-01
- Signup, Step 1 of 2 / Account
- R0-02
- Account created, back to Sign in
- R0-03
- Terms of Service, Step 1 of 3
- R0-04
- Who Are You, Step 2 of 3
- R0-05
- Where You Train, Step 3 of 3
- R0-06
- Invite: Your Profile, one page

## P-SU-A-01-Account

_Row A 1: Account, SSO first, pinned Continue, Step 1 of 4_

- 9:41
- Step 1 of 4
- Account
- Sign in
- Create your account
- Continue with Apple
- Continue with Google
- Or with email
- Email
- you@example.com
- Password
- At least 8 characters
- Confirm password
- Re-enter password
- Continue
- A-01 · STEP 1 OF 4
- Account
- Same fields as today, without the plates. Continue is pinned above the home indicator and rides the keyboard.
- Sign in moves to the header. After Continue the user is signed straight in (no Account created screen, problem 2).
- Fixes
- 3
- 6

## P-SU-A-02-Agreement

_Row A 2: Agreement, plain-language waiver card, two checkboxes, Agree and continue_

- 9:41
- Step 2 of 4
- Agreement
- Exit
- Before you step on the mat
- Read the short version. The full Terms and Privacy Policy are one tap away.
- The short version
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy
- I accept the injury waiver and release (
- Section 5)
- We save the version you accept and the time.
- Agree and continue
- A-02 · STEP 2 OF 4
- Agreement (consent layout 1)
- Replaces the 328 px scroll box: the waiver in plain words, then two boxes that always start unticked.
- Agree and continue is dimmed (the Button's disabled look) until both boxes are ticked, but it still answers a tap with the message from D-02, so it is never silently dead. Exit (sign out) is a small header link.
- The invite path uses this same screen (Row D).
- Fixes
- 5
- 3
- 10

## P-SU-A-03-You

_Row A 3: You, the same fields, no autofocus, pinned Continue, 18+_

- 9:41
- Step 3 of 4
- You
- Exit
- Who are you?
- First name
- Alex
- Last name
- Moreau
- Gender
- Male
- Female
- Used for competition brackets.
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Weight (lbs)
- 165
- Used for weight class matching.
- Instagram
- Optional
- @yourhandle
- Continue
- A-03 · STEP 3 OF 4
- You (filled, at rest)
- Same fields as today with no autofocus: the keyboard rises only when a field is tapped. The date of birth helper says 18.
- Back is the header chevron and Exit the header link, so nothing sits below Continue. Drafts are saved as you go.
- Fixes
- 1
- 3
- 8
- 9

## P-SU-A-04-You-Keyboard

_Row A 4: You with the keyboard up, Continue rides above it_

- 9:41
- Step 3 of 4
- You
- Exit
- Who are you?
- First name
- Alex
- Last name
- Gender
- Male
- Female
- Continue
- Alex
- Alexander
- Alexa
- q
- w
- e
- r
- t
- y
- u
- i
- o
- p
- a
- s
- d
- f
- g
- h
- j
- k
- l
- z
- x
- c
- v
- b
- n
- m
- 123
- space
- return
- A-04 · STEP 3 OF 4 · KEYBOARD
- You, typing
- The pinned bar sits on the keyboard, so Continue is always one tap away. The form scrolls behind it.
- Continue checks the whole step and scrolls to the first empty field with its message if anything is missing.
- Fixes
- 3

## P-SU-A-05-Gym

_Row A 5: Where you train, location used, Get Started pinned_

- 9:41
- Step 4 of 4
- Gym
- Exit
- Where do you train?
- City filled from your location. You can change it.
- City
- Toronto, ON
- From your location
- Home gym
- Toronto BJJ Academy (Toronto, ON)
- Required to activate your profile and appear to other athletes.
- Gym Instagram
- Optional
- @gymhandle
- Get started
- A-05 · STEP 4 OF 4
- Gym (after Use my location)
- Same fields and order as today (the location card still comes first; drawn after it filled the city).
- Get Started is the one red button once the card has done its job. Home then shows the push prompt as today (Row C primes it).
- Fixes
- 3
- 6
- 9

## P-SU-A-00-Option

_Row A. Tidy (lowest change): same steps and order, pinned CTAs, a real consent screen, one counter_

- Proposed · Signup · Dec 13
- Row A
- Tidy
- Keep today's steps and order. Pin every CTA, swap the Terms scroll box for a short consent screen, and count 4 steps the same way on both paths.
- Does not fix 7 (asks the same things) or 11 (push).
- Problems fixed
- 1
- Age 16 vs 18 on consecutive screens
- 3
- Primary CTA below the fold, no pinned bar
- 5
- Nested scroll box for the Terms key points
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 8
- Autofocus raises the keyboard over a long form
- 9
- Data in memory; Back and Sign out below the CTA
- 10
- The two paths look and order things differently
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- High
- Consent layout 1: two boxes and a visible plain-language waiver.
- Effort
- S
- One new consent screen, a pinned bar wrapper, one counter, no autofocus.
- Ships
- OTA
- JS only. Recording both consents with version and time is jr_be work (jits-rog5.2).
- Screens, left to right
- A-01
- Account (Step 1 of 4)
- A-02
- Agreement (Step 2 of 4)
- A-03
- You (Step 3 of 4)
- A-04
- You, keyboard up
- A-05
- Gym (Step 4 of 4)

## P-SU-B-01-Account

_Row B 1: Account with consent above the pinned Continue (one box, visible waiver line)_

- 9:41
- Step 1 of 4
- Account
- Sign in
- Create your account
- Continue with Apple
- Continue with Google
- Or with email
- Email
- you@example.com
- Password
- At least 8 characters
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy, including the injury waiver and release in
- Section 5.
- Continue
- B-01 · STEP 1 OF 4
- Account carries the consent
- The Terms step disappears. The waiver line is always visible above one unticked box whose label names the waiver, right over the pinned Continue (consent layout 2).
- Continue is dimmed (the Button's disabled look) until the box is ticked, but it still answers a tap with the message from B-02, so it is never silently dead.
- The box must cover every sign-in button, not only Continue: Apple and Google look enabled, but tapping either before the tick shows the B-02 message and does not open the sheet, so no way in skips the agreement.
- Confirm password goes (as on the invite path today); the eye shows the password.
- Fixes
- 3
- 5
- 6
- 10

## P-SU-B-02-Account-Error

_Row B 2: Continue tapped without the tick: the box row shakes, turns attention, says Tick the box to continue_

- 9:41
- Step 1 of 4
- Account
- Sign in
- Create your account
- Continue with Apple
- Continue with Google
- Or with email
- Email
- alex@example.com
- Password
- ••••••••••
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy, including the injury waiver and release in
- Section 5.
- Tick the box to continue
- Continue
- B-02 · STEP 1 OF 4 · ERROR
- Tapped Continue without the tick
- Motion: one Reactive shake of the consent block (3 swings, 6 px, 240 ms, one warning haptic); Reduce Motion shows the amber edge and message with no shake.
- Attention amber, not red: nothing is wrong yet, it is waiting on you. VoiceOver reads the message and moves focus to the box.
- The same never-silent rule fixes problem 4 on the invite path (D-02).

## P-SU-B-03-Account-Keyboard

_Row B 3: Account with the keyboard up (scrolled), Continue rides the keyboard_

- 9:41
- Step 1 of 4
- Account
- Sign in
- Email
- alex@example.com
- Password
- ••••••••••
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy, including the injury waiver and release in
- Section 5.
- Continue
- trainhard8
- q
- w
- e
- r
- t
- y
- u
- i
- o
- p
- a
- s
- d
- f
- g
- h
- j
- k
- l
- z
- x
- c
- v
- b
- n
- m
- 123
- space
- return
- B-03 · STEP 1 OF 4 · KEYBOARD
- Typing the password
- Scrolled: the title and SSO buttons are above, the consent block (still unticked) sits right under the fields, and Continue rides the keyboard, dimmed until the box is ticked.
- Continue signs the user straight in and records the consent version and time on the first signed-in write (jits-rog5.2).
- Fixes
- 3
- 8

## P-SU-B-04-You

_Row B 4: You (first name, last name, date of birth only), 18+_

- 9:41
- Step 2 of 4
- You
- Exit
- About you
- Your name as other athletes will see it.
- First name
- Alex
- Last name
- Moreau
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Continue
- B-04 · STEP 2 OF 4
- You
- Three fields, so the whole step fits with room to spare. Apple and Google prefill the name.
- Under 18 shows the age line in red under the field and Continue explains it; nothing else is asked first.
- Fixes
- 1
- 7
- 8

## P-SU-B-05-Your-Game

_Row B 5: Your game (gender, weight with lbs/kg, optional Instagram)_

- 9:41
- Step 3 of 4
- Your game
- Exit
- Your game
- For brackets and weight classes.
- Gender
- Male
- Female
- Used for competition brackets.
- Weight
- LBS
- KG
- 165
- LBS
- Used for weight class matching.
- Instagram
- Optional
- @yourhandle
- Shown on your profile and your highlight reels.
- Continue
- B-05 · STEP 3 OF 4
- Your game
- Gender and weight move off the identity step. Weight gets an lbs/kg toggle; the value is still stored in lbs (open question 4). kg display needs a brand-rule change (today: lbs only).
- Instagram is optional and lives here, next to the reels it shows up on. A prefer-not-to-say option is open question 4.
- Fixes
- 7

## P-SU-B-06-Where-You-Train

_Row B 6: Where you train, location card first, then Get Started_

- 9:41
- Step 4 of 4
- Where you train
- Exit
- Where you train
- Pick your gym, or train as a free agent.
- City filled from your location. You can change it.
- City
- Toronto, ON
- From your location
- Home gym
- Toronto BJJ Academy (Toronto, ON)
- Required to activate your profile and appear to other athletes.
- Gym Instagram
- Optional
- @gymhandle
- Get started
- B-06 · STEP 4 OF 4
- Where you train
- Same as today's step after Use my location (Option E private gyms unchanged), drawn like A-05.
- Gym Instagram shows, as today, for any member of an existing gym: editable while the gym's handle is blank, read-only with "Already set for your gym. Only a gym manager can change it." once it is set. Free agents do not see it.
- Get Started goes to Home. The recommendation adds the push priming screen from Row C (C-09) here.
- Fixes
- 3
- 6

## P-SU-B-00-Option

_Row B. Consent on the account screen (fewest screens): Account carries consent, then You, Your game, Where you train_

- Proposed · Signup · Dec 13
- Recommended base
- Row B
- Consent on the account screen
- The Terms step disappears: the waiver line and one box sit right above the pinned Continue on the account screen. Then three short steps.
- Recommended structure, with Row C's push priming (C-09) after Get Started.
- Problems fixed
- 1
- Age 16 vs 18 on consecutive screens
- 3
- Primary CTA below the fold, no pinned bar
- 5
- Nested scroll box for the Terms key points
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 7
- Asks a lot before any value
- 8
- Autofocus raises the keyboard over a long form
- 9
- Data in memory; Back and Sign out below the CTA
- 10
- The two paths look and order things differently
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- Good
- Layout 2 (one box, visible waiver line). Two boxes here makes it High.
- Effort
- M
- Consent is ticked before the account exists, so it is written on the first signed-in moment; the identity step splits in two.
- Ships
- OTA
- JS only, plus the jr_be consent record (jits-rog5.2).
- Screens, left to right
- B-01
- Account with consent (Step 1 of 4)
- B-02
- Continue without the tick: error
- B-03
- Account, keyboard up
- B-04
- You (Step 2 of 4)
- B-05
- Your game (Step 3 of 4)
- B-06
- Where you train (Step 4 of 4)

## P-SU-C-01-Welcome

_Row C 1: Welcome, What's your number?, Apple, Google or email_

- 9:41
- ELO RATED
- WHAT'S YOUR NUMBER?
- Every match is ranked. Win, and your rating climbs. Your number shows where you stand against everyone you roll with.
- Continue with Apple
- Continue with Google
- Continue with email
- Already have an account?
- Sign in
- C-01 · SEGMENT 1 OF 6
- Welcome
- The value first, in big type, then the three ways in. Apple and Google sign in at once; email opens C-02.
- No red button here: Apple's white button and Google's neutral one are the actions.
- Fixes
- 3

## P-SU-C-02-Email

_Row C 2: Email and password with the keyboard up_

- 9:41
- Your email and a password
- Email
- alex@example.com
- Password
- ••••••••••
- At least 8 characters.
- Continue
- trainhard8
- q
- w
- e
- r
- t
- y
- u
- i
- o
- p
- a
- s
- d
- f
- g
- h
- j
- k
- l
- z
- x
- c
- v
- b
- n
- m
- 123
- space
- return
- C-02 · SEGMENT 1 OF 6 · KEYBOARD
- Email
- Two fields, one job. Continue rides the keyboard and signs straight in (problem 2).
- Fixes
- 3
- 8

## P-SU-C-03-Agreement

_Row C 3: Agreement (consent layout 1, two boxes), big type_

- 9:41
- Exit
- Before you step on the mat
- The short version
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy
- I accept the injury waiver and release (
- Section 5)
- We save the version you accept and the time.
- Agree and continue
- C-03 · SEGMENT 2 OF 6
- Agreement
- Same consent as Row A, larger. Both boxes start unticked. SSO users meet it right after the Apple or Google sheet.
- Agree and continue is dimmed (the Button's disabled look) until both boxes are ticked, but it still answers a tap with the message from D-02, so it is never silently dead.
- Fixes
- 5

## P-SU-C-04-Name

_Row C 4: Name with the keyboard up_

- 9:41
- What's your name?
- This is how other athletes see you.
- First name
- Alex
- Last name
- Mor
- Continue
- Moreau
- More
- Morgan
- q
- w
- e
- r
- t
- y
- u
- i
- o
- p
- a
- s
- d
- f
- g
- h
- j
- k
- l
- z
- x
- c
- v
- b
- n
- m
- 123
- space
- return
- C-04 · SEGMENT 3 OF 6 · KEYBOARD
- Name
- Prefilled from Apple or Google when they share it, then this screen is one tap.
- Fixes
- 7
- 8

## P-SU-C-05-Birthday

_Row C 5: Birthday, inline wheel, 18+_

- 9:41
- When's your birthday?
- You must be at least 18 to compete.
- January
- February
- March
- April
- May
- 12
- 13
- 14
- 15
- 16
- 1994
- 1995
- 1996
- 1997
- 1998
- We use it to check you are 18 or older.
- Continue
- C-05 · SEGMENT 4 OF 6
- Birthday
- The wheel sits on the screen (no sheet, no Done). The 18+ rule is the lead line, before any date is picked.
- Under 18 shows the age line in red under the wheel and Continue explains it.
- Fixes
- 1

## P-SU-C-06-Division

_Row C 6: Gender and weight (lbs/kg)_

- 9:41
- Your division
- For brackets and weight class matching.
- Gender
- Male
- Female
- Weight
- 165
- LBS
- KG
- Continue
- C-06 · SEGMENT 5 OF 6
- Gender and weight
- Two questions on one short screen. Weight is a big mono number with an lbs/kg toggle (stored in lbs). kg display needs a brand-rule change (today: lbs only).
- Prefer not to say, or a skip, is open question 4.
- Fixes
- 7

## P-SU-C-07-Location

_Row C 7: Where you train, location ask first_

- 9:41
- Where do you train?
- We use your location once to fill in your city and show gyms near you. You can change it.
- Use my location
- Type my city
- C-07 · SEGMENT 6 OF 6
- Location ask
- The location card becomes the screen. One tap answers it, so it auto-advances to C-08 with the city filled.
- Type my city opens the city search; a no from iOS lands on the same search with a neutral note.
- Fixes
- 7

## P-SU-C-08-Gym

_Row C 8: Pick your gym from gyms near Toronto, ON_

- 9:41
- Your gym
- Gyms near Toronto, ON
- Change city
- Toronto BJJ Academy
- Toronto, ON
- Northside Grappling
- Toronto, ON
- Free agent (no gym)
- You can add a gym later
- Search or add your gym
- Get started
- C-08 · SEGMENT 6 OF 6
- Gym
- Gyms near the city, the selected one drawn plate-bright with an ink check. Search finds the rest or adds a private gym (Option E).
- Northside Grappling is a placeholder name for a second nearby gym.
- Fixes
- 7
- 3

## P-SU-C-09-Youre-In

_Row C 9: You're in, push priming before the iOS prompt (Turn on / Not now)_

- 9:41
- You're in, Alex.
- Get told when someone challenges you.
- When someone challenges you
- When your match video and highlight are ready
- When a result needs your confirmation
- Turn on notifications
- Not now
- C-09 · DONE
- Push priming
- Turn on shows the iOS prompt; Not now goes to Home. Proposed behaviour: the app asks again at the first challenge.
- Uses expo-notifications, already in the binary, so this ships by OTA.
- Fixes
- 11

## P-SU-C-00-Option

_Row C. One thing per screen (most polished): big type, segmented bar, push priming_

- Proposed · Signup · Dec 13
- Row C
- One thing per screen
- Very short screens with one question each, big type, a pinned CTA and a thin segmented bar. Ends with a You're in screen that primes push before the iOS prompt.
- Most taps of any option (about 9 screens), each one quick.
- Problems fixed
- 1
- Age 16 vs 18 on consecutive screens
- 3
- Primary CTA below the fold, no pinned bar
- 5
- Nested scroll box for the Terms key points
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 7
- Asks a lot before any value
- 8
- Autofocus raises the keyboard over a long form
- 9
- Data in memory; Back and Sign out below the CTA
- 11
- Push prompt fires on Home with no priming
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- High
- Consent layout 1 (two boxes) on its own screen.
- Effort
- L
- Nine screens, new navigation between them, saved drafts per screen.
- Ships
- OTA
- expo-notifications is already in the build, so priming ships by OTA too.
- Screens, left to right
- C-01
- Welcome: What's your number?
- C-02
- Email, keyboard up
- C-03
- Agreement
- C-04
- Name, keyboard up
- C-05
- Birthday, 18+
- C-06
- Gender and weight
- C-07
- Location ask
- C-08
- Gym
- C-09
- You're in: push priming

## P-SU-D-01-Signup

_Row D 1: Invite signup, banner names the challenge, Step 1 of 4_

- 9:41
- Step 1 of 4
- Account
- Sign in
- Sam challenged you
- Create your account to accept. It's a ranked match at Toronto BJJ Academy.
- Create your account
- Continue with Apple
- Continue with Google
- Or with email
- Email
- you@example.com
- Password
- At least 8 characters
- Continue
- D-01 · STEP 1 OF 4
- Invite signup
- The banner says who and what. Today the inviter's name is unknown before sign-in (it reads Your training partner); naming Sam needs a public lookup by code (jr_be).
- Same counter as the normal path: Account, Agreement, You, Gym.
- Fixes
- 6
- 10

## P-SU-D-02-Agreement-Error

_Row D 2: Same consent screen, Agree tapped with the waiver box empty_

- 9:41
- Step 2 of 4
- Agreement
- Exit
- Sam's challenge is saved
- Before you step on the mat
- Read the short version. The full Terms and Privacy Policy are one tap away.
- The short version
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy
- I accept the injury waiver and release (
- Section 5)
- Tick both boxes to continue
- Agree and continue
- D-02 · STEP 2 OF 4 · ERROR
- Agreement, waiver box missed
- The button is never silently dead: it stays dimmed until both boxes are ticked, but a tap says what is missing, with the empty box edged in attention amber.
- Proposed behaviour: the strip saying "Sam's challenge is saved" assumes the invite is kept through signup. Nothing persists the invite through signup today.
- Same screen as A-02, so both paths agree to the same thing in the same order.
- Fixes
- 4
- 5
- 10

## P-SU-D-03-You-Keyboard

_Row D 3: A short You screen with the number pad up on weight_

- 9:41
- Step 3 of 4
- You
- Exit
- About you
- First name
- Alex
- Last name
- Moreau
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Gender
- Male
- Female
- Weight (lbs)
- 165
- Continue
- 1
- 2
- ABC
- 3
- DEF
- 4
- GHI
- 5
- JKL
- 6
- MNO
- 7
- PQRS
- 8
- TUV
- 9
- WXYZ
- .
- 0
- D-03 · STEP 3 OF 4 · KEYPAD
- You (invite)
- Name, birthday, gender and weight only: Instagram waits for the profile. The age check is 18, as on the normal path.
- The number pad is up on weight and Continue rides above it. Back and Exit sit in the header, so nothing is below the CTA.
- Fixes
- 1
- 7
- 8
- 9

## P-SU-D-04-Gym

_Row D 4: Join Sam at Toronto BJJ Academy, preselected_

- 9:41
- Step 4 of 4
- Gym
- Exit
- Where do you train?
- If you pick a gym, your city comes from it.
- Join Sam at Toronto BJJ Academy
- Toronto, ON
- Another gym
- Search by name or city
- Free agent (no gym)
- Get started
- D-04 · STEP 4 OF 4
- Gym (invite)
- The inviter's gym is preselected, so the default path is one tap. Another gym opens today's picker.
- For gym members the city comes from the gym, so the invite path stores city like the normal path. A free agent still has no city (open question 3).
- Back and Exit sit in the header, so nothing is below the CTA.
- Fixes
- 7
- 9
- 10

## P-SU-D-05-Challenge

_Row D 5: You're in, Sam's challenge next, push priming in context_

- 9:41
- Done
- You're in, Alex.
- Get told when someone challenges you.
- Up next
- Sam's challenge
- Ranked match at Toronto BJJ Academy
- When someone challenges you
- When your match video and highlight are ready
- When a result needs your confirmation
- Turn on notifications
- Not now, open the challenge
- D-05 · DONE
- Then the claim
- The same priming as C-09, with the challenge on top. Either button then runs today's claim (the match or the Arena).
- Proposed behaviour: after Not now, the app asks again at the first challenge.
- The header says Done with the bar full and no step counter or Back, as on C-09: the steps are finished.
- Fixes
- 11

## P-SU-D-00-Option

_Row D. Invite path redesign: the same 4 steps and consent screen as the normal path_

- Proposed · Signup · Dec 13
- Row D
- Invite path redesign
- The invitee walks the same 4 steps as everyone else: a banner that names the challenge, the same consent screen, a short You, the inviter's gym preselected, then the claim.
- Fixes the silent Get Started by design: the button always answers.
- Drawn on Row A's structure (a separate Agreement step). Under Row B, the invite path's consent moves onto the account screen.
- Problems fixed
- 1
- Age 16 vs 18 on consecutive screens
- 3
- Primary CTA below the fold, no pinned bar
- 4
- Invite: Get Started enabled, silently does nothing
- 5
- Nested scroll box for the Terms key points
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 7
- Asks a lot before any value
- 8
- Autofocus raises the keyboard over a long form
- 9
- Data in memory; Back and Sign out below the CTA
- 10
- The two paths look and order things differently
- 11
- Push prompt fires on Home with no priming
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- High
- The same consent screen as Rows A and C.
- Effort
- M
- Replaces the one-page invite setup with the shared steps.
- Ships
- OTA + jr_be
- JS only, plus a new public jr_be lookup by invite code so the D-01 banner can name the inviter; without it the banner keeps Your training partner.
- Screens, left to right
- D-01
- Invite signup (Step 1 of 4)
- D-02
- Agreement, waiver box missed
- D-03
- You, number pad up
- D-04
- Join Sam at Toronto BJJ Academy
- D-05
- You're in, then the claim

## P-SU-E-01-Layout1-Two-Boxes

_Row E 1: Consent layout 1, two unchecked boxes (High)_

- 9:41
- Step 2 of 4
- Agreement
- Exit
- Before you step on the mat
- Read the short version. The full Terms and Privacy Policy are one tap away.
- The short version
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy
- I accept the injury waiver and release (
- Section 5)
- We save the version you accept and the time.
- Agree and continue
- E-01 · LAYOUT 1
- Two boxes: Terms + Privacy, and the waiver
- Legal: High
- 2 ticks · about 6 lines
- Strongest: the waiver has its own visible words and its own tick (the onerous-term notice Ontario courts look for).
- Used in Rows A, C and D.

## P-SU-E-02-Layout2-One-Box-Waiver

_Row E 2: Consent layout 2, one box under an always-visible waiver line (Good)_

- 9:41
- Step 2 of 4
- Agreement
- Exit
- Before you step on the mat
- Injury waiver
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy, including the injury waiver and release in
- Section 5.
- We save the version you accept and the time.
- Agree and continue
- E-02 · LAYOUT 2
- One box, waiver line always visible
- Legal: Good
- 1 tick · about 5 lines
- The waiver is still shown in plain words before the tick, and the label names it. Row B puts this block on the account screen.

## P-SU-E-03-Layout3-Account-Line

_Row E 3: Consent layout 3, moment 1: a by-continuing line on the account screen (Depends)_

- 9:41
- Step 1 of 4
- Account
- Sign in
- Create your account
- By continuing you agree to the
- Terms of Service and
- Privacy Policy.
- Continue with Apple
- Continue with Google
- Or with email
- Email
- you@example.com
- Password
- At least 8 characters
- Continue
- E-03 · LAYOUT 3, MOMENT 1
- Signup: a line, no box
- Legal: Depends
- 0 ticks at signup
- The line must cover every sign-in button, so it sits directly above the whole group: a tap on Apple, Google or the email Continue all pass it. Under Continue alone, an Apple or Google tap would skip it.
- Only safe if nothing athlete-to-athlete can happen before moment 2 (open question 2): going live, challenges, invites and timekeeping all count.
- Moment 2 is E-04.

## P-SU-E-04-Layout3-Match-Sheet

_Row E 4: Consent layout 3, moment 2: the waiver sheet before the first match_

- 9:41
- ELO RATED
- 1,500
- Arena
- Before your first match
- Injury waiver
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and ELO RATED from claims, including for negligence. Read
- Section 5.
- I accept the injury waiver and release (
- Section 5)
- Accept and go live
- Not now
- E-04 · LAYOUT 3, MOMENT 2
- Arena: the waiver before going live
- Legal: Depends
- 1 tick at the first match
- Lightest signup, but the sheet must gate every athlete-to-athlete entry (Go live, accept a challenge, an invite claim, timekeeping), not just one.
- The rating and Arena behind the sheet are a dimmed sketch, not real data.

## P-SU-E-05-Layout4-Links-Only

_Row E 5: Consent layout 4, one box with links only (Weak for the waiver)_

- 9:41
- Step 2 of 4
- Agreement
- Exit
- Before you step on the mat
- I agree to the
- Terms of Service and
- Privacy Policy.
- Agree and continue
- E-05 · LAYOUT 4
- One box, links only
- Legal: Weak
- 1 tick · 1 line
- The owner's first idea. Fine for the Terms as a contract, weak for the negligence waiver, which sits only behind a link.
- Lightest screen; the empty space shows how little it says.

## P-SU-E-06-Layout5-No-Box

_Row E 6: Consent layout 5, no box at all (Not recommended)_

- 9:41
- Step 1 of 4
- Account
- Sign in
- Create your account
- Continue with Apple
- Continue with Google
- Or with email
- Email
- you@example.com
- Password
- At least 8 characters
- Continue
- By using ELO RATED you accept our
- Terms.
- E-06 · LAYOUT 5
- No box, a small line
- Legal: Not recommended
- 0 ticks
- Browsewrap-like: no act of agreement and no waiver notice. Drawn only to show what not to ship.

## P-SU-E-00-Option

_Row E. Consent variants side by side: five layouts with legal safety and friction_

- Proposed · Signup · Dec 13
- Row E
- Consent variants
- The five consent layouts, safest first, on the same screen so the trade is visible: what the athlete reads and ticks against how well the waiver holds.
- Research, not legal advice. An Ontario lawyer should review the final consent screen and the Section 5 wording.
- Problems fixed
- 5
- Nested scroll box for the Terms key points
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- High to none
- 1 High · 2 Good · 3 Depends · 4 Weak · 5 Not recommended.
- Effort
- S to M
- 1, 2, 4, 5 are copy and layout. 3 needs a waiver gate before every first athlete-to-athlete action.
- Ships
- OTA
- All five are JS only.
- Screens, left to right
- E-01
- 1. Two boxes
- E-02
- 2. One box, visible waiver line
- E-03
- 3a. Account line, no box
- E-04
- 3b. Waiver sheet before the first match
- E-05
- 4. One box, links only
- E-06
- 5. No box

## P-SU-F-01-Google-You

_Row F 1: Google signup, You step (Step 2 of 4): the Google photo preset, Change photo and Remove_

- 9:41
- Step 2 of 4
- You
- Exit
- About you
- From your Google account
- Change photo
- Remove
- First name
- Alex
- Last name
- Moreau
- Date of birth
- Select your date of birth
- You must be at least 18 to compete.
- Continue
- F-01 · STEP 2 OF 4 · GOOGLE
- You, with the Google photo
- Existing behaviour: at a Google signup the server already saves the Google picture's URL as the profile photo (jr_be handle_new_user reads avatar_url, else picture). Proposed: show it here, so the athlete sees what others will see and can change it first.
- Remove is final: the server does not restore the Google photo.
- Names prefill from Google as today. Google gives no birthday, so it is the one field left. Continue never waits on the photo.
- Existing copy: Change photo, Remove (Edit Profile). Proposed copy: "From your Google account".
- Square plate with a 4 px radius, the same as today's ProfileAvatar and DESIGN.md. Proposed: a 96 px plate (70 pt today).
- The portrait is a neutral placeholder drawn with shapes, standing in for the athlete's photo.

## P-SU-F-02-Add-Photo

_Row F 2: Apple or email signup, same step: initials with the camera mark, Add photo, optional_

- 9:41
- Step 2 of 4
- You
- Exit
- About you
- AM
- Add photo
- Optional. Athletes see it in the Arena and on rankings.
- First name
- Alex
- Last name
- Moreau
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Continue
- F-02 · STEP 2 OF 4 · APPLE OR EMAIL
- You, no photo yet
- Apple returns no photo and email has none, so the avatar shows initials with the camera mark, as Edit Profile does today. Add photo, or a tap on the avatar, opens the photo library straight away.
- Continue stays enabled: the photo is optional and can be added later from Profile.
- Existing copy: Add photo. Proposed copy: the helper line "Optional. Athletes see it in the Arena and on rankings." Proposed: the initials follow the typed name (today's avatar reads the saved display name).

## P-SU-F-03-Photo-Sheet

_Row F 3: The photo sheet: Profile photo, Choose from library, Take a photo (proposed), Remove photo_

- 9:41
- Step 2 of 4
- You
- Exit
- About you
- From your Google account
- Change photo
- Remove
- First name
- Alex
- Last name
- Moreau
- Date of birth
- Select your date of birth
- You must be at least 18 to compete.
- Continue
- Profile photo
- Choose from library
- Take a photo
- Proposed
- Remove photo
- Cancel
- F-03 · STEP 2 OF 4 · PHOTO SHEET
- The photo sheet
- Existing: the sheet is the iOS alert titled Profile photo, with Choose from library, Remove photo (only when a photo is set) and Cancel (today this sheet opens from the Profile tab avatar; Edit Profile goes straight to the library). With no photo, a tap goes straight to the library. Drawn over F-01, so Remove photo shows.
- Proposed: Take a photo. Today the picker is library only. The camera permission is already in the build, but its line says it is for recording matches, so a new athlete would see that wording here; a photo-specific line needs a build.
- System colours: iOS draws this alert, with its blue and destructive red.

## P-SU-F-04-Uploading-Done

_Row F 4: Uploading (spinner over the photo, Uploading...), then the toast Photo updated_

- 1 · Uploading
- 9:41
- Step 2 of 4
- You
- Exit
- About you
- Uploading...
- First name
- Alex
- Last name
- Moreau
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Continue
- 2 · Done
- 9:41
- Step 2 of 4
- You
- Exit
- About you
- Change photo
- Remove
- First name
- Alex
- Last name
- Moreau
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Continue
- Photo updated
- F-04 · STEP 2 OF 4 · UPLOAD
- Uploading, then done
- Existing: while the photo uploads, the avatar shows a spinner over a scrim, the camera mark stays and the button reads Uploading...; on success the toast says Photo updated. There is no byte progress, so the spinner turns rather than counting.
- The upload goes to athlete-photos/{athleteId}/profile.{jpg, png or webp} (extension from the file type). The server creates the pending athlete row when the account is made (handle_new_user), so the id exists at this step.
- Proposed behaviour: Continue does not wait for the upload; a failure shows "Couldn't update your photo. Try again." on whichever screen is open.
- Drawn after an Apple or email athlete picked a photo (F-02). The portrait is a neutral placeholder drawn with shapes, standing in for the athlete's photo.

## P-SU-F-05-Errors

_Row F 5: Errors: the 5 MB message under the avatar, and the Allow photo access system alert_

- 1 · Over 5 MB
- 9:41
- Step 2 of 4
- You
- Exit
- About you
- AM
- Add photo
- That photo is over 5 MB. Choose a smaller one.
- First name
- Alex
- Last name
- Moreau
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Continue
- 2 · Photo access off
- 9:41
- Step 2 of 4
- You
- Exit
- About you
- AM
- Add photo
- Optional. Athletes see it in the Arena and on rankings.
- First name
- Alex
- Last name
- Moreau
- Date of birth
- March 14, 1996
- You must be at least 18 to compete.
- Continue
- Allow photo access
- Turn on photo access for ELO RATED in Settings to choose a profile photo.
- Not now
- Open Settings
- F-05 · STEP 2 OF 4 · ERRORS
- Errors
- Existing copy in both. Today the 5 MB message is an error toast; proposed: show it under the avatar, next to the photo it is about, until the next pick.
- The library picker needs no photo permission on iOS, so the alert shows only on older Android or a restricted iPhone. Open Settings opens the app's settings; Not now closes it.
- Red here is error text only (text-negative); the alert is iOS's own.

## P-SU-F-06-RowC-Add-Your-Photo

_Row F 6: Row C variant, one screen: Add your photo (Choose photo, Skip for now); Google preset (Looks good, Change photo)_

- 1 · Apple or email
- 9:41
- Add your photo
- Optional. Athletes see it in the Arena and on rankings.
- AM
- Choose photo
- Skip for now
- 2 · Google preset
- 9:41
- Your photo
- From your Google account. Athletes see it in the Arena and on rankings.
- Looks good
- Change photo
- F-06 · ROW C VARIANT · SEGMENT 4 OF 7
- Add your photo, one screen
- Row C's bar gains a seventh segment: the photo comes right after Name. Choose photo opens today's library picker; Skip for now goes on with initials.
- For Google, the saved Google photo is shown, Looks good keeps it and Change photo opens the picker.
- Proposed copy: Add your photo, Your photo, Choose photo, Skip for now, Looks good and both lead lines. Existing copy: Change photo.
- Square plate with a 4 px radius, the same as today's ProfileAvatar and DESIGN.md. Proposed: a 96 px plate (70 pt today).

## P-SU-F-07-Invite-You

_Row F 7: Invite path, Row D's You step with the photo on top (Google preset)_

- 9:41
- Step 3 of 4
- You
- Exit
- About you
- From your Google account
- Change photo
- Remove
- First name
- Alex
- Last name
- Moreau
- Date of birth
- Select your date of birth
- You must be at least 18 to compete.
- Gender
- Male
- Female
- Weight (lbs)
- e.g. 155
- Continue
- F-07 · STEP 3 OF 4 · INVITE
- You (invite), with the photo
- D-03's fields at rest, with the photo on top. The invitee signs up through the same Apple, Google and email buttons, so the Google preset and the Add photo path work as on F-01 and F-02.
- Today's one-page invite setup has no photo either.
- Proposed copy: "From your Google account". The portrait is a neutral placeholder drawn with shapes, standing in for the athlete's photo.

## P-SU-F-00-Option

_Row F. Profile photo in signup: the Google photo preset, one tap for everyone else (on Row B's steps)_

- Proposed · Signup · Dec 13
- On Row B's steps
- Row F
- Profile photo
- Your face on the mat: preset from Google, one tap for everyone else. Optional, and it never blocks Continue.
- Today a photo can be added from the Profile tab avatar or in Edit Profile; signup never asks. For a Google signup the server already saves the Google picture's URL as the profile photo (jr_be handle_new_user reads avatar_url, else picture), so those athletes have a photo they never saw.
- Apple returns no photo, so Apple and email athletes get the Add photo path.
- Take a photo (F-03) is proposed: today the picker is library only.
- Problems fixed
- None on the list: this is a new ask from the owner.
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- Unchanged
- Consent is not touched. The photo is optional; other athletes see it.
- Effort
- S/M
- One photo block on Row B's You step, reusing the Edit Profile upload hook. The Row C variant adds one screen.
- Ships
- OTA
- expo-image-picker is already in the binary. Plus a decision on SSO photo storage (open question 6). Take a photo can ride OTA, but its permission prompt says 'record your matches'; a photo-specific line needs a TestFlight build.
- Screens, left to right
- F-01
- Google signup, You step: Google photo preset
- F-02
- Apple or email, You step: Add photo
- F-03
- The photo sheet
- F-04
- Uploading, then Photo updated
- F-05
- Errors: over 5 MB, photo access
- F-06
- Row C variant: Add your photo
- F-07
- Invite path, You step with the photo

## P-SU-G-01-Welcome

_Row G 1: Welcome in Clean Light: What's your number?, Apple, Google, Continue with email (from L4-01)_

> Note (2026-12-21): the shipped Welcome uses layout W10 "One line" (P-SU-GKWS-W10-L/-D), which keeps the three feature titles below and drops their three sub-lines ("Every match is ranked. Win and climb.", "Record it, then watch it back.", "Your wins, cut and ready to share.").

- 9:41
- ELO RATED
- What’s your number?
- Every ranked match moves your rating. Sign up and get yours.
- A rating that’s earned
- Every match is ranked. Win and climb.
- Every match on video
- Record it, then watch it back.
- Highlight reels
- Your wins, cut and ready to share.
- Continue with Apple Continue with GoogleContinue with email
- Already have an account?
- Sign in
- G-01 · FROM L4-01 · WELCOME
- Welcome
- From L4-01 Welcome, unchanged. Proposed look: L4 Clean Light (light mode on the signup screens only).
- Apple and Google keep their brand buttons (black, outlined), so the one red button is Continue with email.
- Proposed copy: the title, lead and the three feature rows. Apple, Google and email sign the user straight in (no Account created stop).
- Fixes
- 2
- 3
- 7

## P-SU-G-02-Agreement

_Row G 2: One quick agreement, consent layout 1: waiver line, two unticked boxes, Agree and continue (from L4-02)_

- 9:41
- 1 of 4
- One quick agreement
- Two checks. The full Terms are always one tap away.
- Injury waiver
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and
- ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy
- I accept the injury waiver and release (Section 5)
- We save the version you accept and the time.Agree and continue
- G-02 · FROM L4-02 · 1 OF 4
- Agreement, consent layout 1
- From L4-02 Agreement, unchanged. The plain-language waiver line is always visible, with Section 5 a link that opens the Terms at Section 5 in the legal sheet.
- Two unticked boxes: Terms of Service and Privacy Policy (both links), and the injury waiver and release (Section 5).
- Agree and continue is dimmed (the Button's disabled look) until both boxes are ticked, but it still answers a tap with the message from G-03, so it is never silently dead.
- The accepted version and time are saved (jits-rog5.2). Proposed copy: One quick agreement and its lead line.
- Fixes
- 3
- 5
- 6

## P-SU-G-03-Agreement-Error

_Row G 3: Agree and continue tapped without both ticks: attention edge on the waiver box, Tick both boxes to continue (new)_

- 9:41
- 1 of 4
- One quick agreement
- Two checks. The full Terms are always one tap away.
- Injury waiver
- Jiu-jitsu is a contact sport and you can get hurt. You accept that risk and release other athletes and
- ELO RATED from claims, including for negligence. Read
- Section 5.
- I agree to the
- Terms of Service and
- Privacy Policy
- I accept the injury waiver and release (Section 5)
- Tick both boxes to continue
- We save the version you accept and the time.Agree and continue
- G-03 · NEW · 1 OF 4 · ERROR
- Agreement, tapped without both ticks
- New, in L4's language: the Dec 13 never-silent rule (B-02, D-02). The dimmed button answers the tap: the unticked box gets an attention edge and the message Tick both boxes to continue appears under the boxes.
- Drawn with the Terms box ticked (ink fill and a white check, never red) and the waiver box missed.
- Attention, not error: the light theme's attention token (#92400E, amber-800, 7.1:1 on white), as Dec 13's dark amber is too light on white. No shake.
- VoiceOver: the message is announced as an alert and focus moves to the first unticked box, which reads as invalid.
- Fixes problem 4 by design: no button is ever silently dead.
- Fixes
- 4

## P-SU-G-04-You-Google

_Row G 4: About you, Google signup: the Google photo preset, Change photo, Remove (from L4-03)_

- 9:41
- 2 of 4
- About you
- From your Google account
- Change photo
- Remove
- First name
- Last name
- Date of birth
- Mar 14, 1996
- You must be at least 18 to compete.
- Continue
- G-04 · FROM L4-03 · 2 OF 4 · GOOGLE
- About you, Google signup
- From L4-03 You, with one change: the date button keeps its 36 px look inside a 44 px tap target.
- Existing behaviour: at a Google signup the server already saves the Google picture's URL as the profile photo (jr_be handle_new_user reads avatar_url, else picture; jr_be-y19i). Proposed: show it here, so the athlete sees what others will see and can change it first.
- Remove is final: the server does not restore the Google photo.
- Names prefill from Google as today. Google gives no birthday, so the athlete picks it here (drawn picked). Age check: 18.
- Shape: L4 draws a 112 px circle. Today's ProfileAvatar, and the Dec 13 decision for Row F, is a square plate with a 4 px radius: owner call.
- The portrait is a neutral placeholder drawn with shapes, standing in for the athlete's photo.
- Fixes
- 1
- 3
- 8

## P-SU-G-05-You-Add-Photo

_Row G 5: About you, Apple or email signup: initials AM, Add photo, optional, Continue enabled (new)_

- 9:41
- 2 of 4
- About you
- AM
- Add photo
- Optional. Athletes see it in the Arena and on rankings.
- First name
- Last name
- Date of birth
- Mar 14, 1996
- You must be at least 18 to compete.
- Continue
- G-05 · NEW · 2 OF 4 · APPLE OR EMAIL
- About you, Apple or email signup
- New, built from L4-03: Apple returns no photo and email has none, so the avatar shows the initials AM with a camera mark.
- Tapping the avatar or Add photo opens today's library picker (square crop). Optional: Continue is enabled and never waits on the photo.
- Existing copy: Add photo. Proposed copy: Optional. Athletes see it in the Arena and on rankings.
- Proposed: initials that follow the typed name (today's avatar reads the saved display name). Same shape question as G-04.
- Fixes
- 1
- 3
- 8

## P-SU-G-06-Your-Game-Keyboard

_Row G 6: Your game with the number pad up on weight, Continue rides above it (from L4-04)_

- 9:41
- 3 of 4
- Your game
- Gender
- MaleFemale
- Used for competition brackets.
- Weight
- lbs
- Used for weight class matching.
- Instagram
- (optional)
- Continue
- 1
- 2
- ABC
- 3
- DEF
- 4
- GHI
- 5
- JKL
- 6
- MNO
- 7
- PQRS
- 8
- TUV
- 9
- WXYZ
- 0
- G-06 · FROM L4-04 · 3 OF 4 · KEYPAD
- Your game, number pad up
- From L4-04 Your game, unchanged. The number pad is up on weight and Continue rides above it.
- Gender is a segmented control (selected is white with an ink label, never red). Weight in lbs, as today. Instagram is optional and moved here from the identity step.
- Proposed copy: the two helper lines. No field autofocuses: the pad is up because weight was tapped.
- Fixes
- 3
- 7
- 8

## P-SU-G-07-Where-You-Train

_Row G 7: Where do you train?: Use my location, Toronto, ON, Toronto BJJ Academy picked, Free agent (from L4-05)_

- 9:41
- 4 of 4
- Where do you train?
- City
- Use my location
- From your location
- Home gym
- Toronto BJJ Academy
- Toronto, ON
- Free agent (no gym)
- Add a gym that isn’t listed
- Finish
- G-07 · FROM L4-05 · 4 OF 4
- Where you train
- From L4-05 Gym, unchanged. Use my location comes first; the filled city carries an ink check and From your location.
- Toronto BJJ Academy is picked (ink check, never red). Free agent (no gym) and Add a gym that isn't listed sit in the same group.
- Today's code also shows a Gym Instagram field to members of an existing gym (B-06 draws it); L4-05 leaves it out, and the build keeps it.
- Proposed copy: Finish, Search gyms, From your location.
- Fixes
- 3
- 7
- 9

## P-SU-G-08-Youre-In

_Row G 8: You're in, starting number 1500, push priming before the iOS prompt (from L4-06)_

- 9:41
- Your starting number
- 1500
- You’re in, Alex.
- Every new athlete starts at 1500. Win ranked matches and your number climbs.
- Get told when someone challenges you
- Turn on notifications and we’ll tell you the moment a challenge comes in.
- Turn on notificationsNot now
- G-08 · FROM L4-06 · DONE
- You're in, push priming
- From L4-06 You're in, unchanged. Every new athlete starts at 1500; no other number is shown.
- Turn on notifications shows the iOS prompt; Not now goes to Home. Proposed behaviour: the app asks again at the first challenge.
- Uses expo-notifications, already in the binary, so this ships by OTA.
- Fixes
- 11

## P-SU-G-09-Invite

_Row G 9: Invite path: the Welcome with Your training partner challenged you, and Join Sam at Toronto BJJ Academy preselected (new)_

- 1 · Invite welcome
- 9:41
- ELO RATED
- Your training partner challenged you. Create your account to accept.
- What’s your number?
- Every ranked match moves your rating. Sign up and get yours.
- Continue with Apple Continue with GoogleContinue with email
- Already have an account?
- Sign in
- 2 · Gym step, invite
- 9:41
- 4 of 4
- Where do you train?
- If you pick a gym, your city comes from it.
- Home gym
- Join Sam at Toronto BJJ Academy
- Toronto, ON
- Free agent (no gym)
- Pick a different gym
- Finish
- G-09 · NEW · INVITE PATH
- Invite path: the same steps, the inviter's gym preselected
- New, in L4's language. State 1 is L4-01 with the challenge banner in place of the feature rows. The banner keeps today's wording, Your training partner, because the name is unknown before sign-in.
- Then the same Agreement (G-02, G-03), You (G-04, G-05) and Your game (G-06) steps, with the same 1 of 4 to 4 of 4 bar.
- State 2: Join Sam at Toronto BJJ Academy is preselected, Free agent (no gym) is one tap away, and Pick a different gym opens the picker. For gym members the city comes from the gym; a free agent still has no city (open question 3).
- Proposed behaviour: the invite is kept through signup, so the claim (the match or the Arena) runs after G-08. Nothing persists the invite through signup today.
- Proposed copy: the banner's second sentence, Pick a different gym and the lead line.
- Fixes
- 4
- 6
- 10

## P-SU-G-10-Reset-Password

_Row G 10: Reset password: Choose a new password, show toggle, At least 8 characters, Save password (new)_

- 9:41
- Choose a new password
- For alex@example.com
- New password
- Show
- At least 8 characters
- Save password
- G-10 · NEW · RESET PASSWORD
- Choose a new password
- New, in L4's language: the screen the reset link opens. Today Forgot password sends the link, but the app has no reset screen: +native-intent rewrites reset-password to the Sign in screen, a dead end.
- Needs the deep link elorated://reset-password to route here and the recovery token to be consumed (bead jits-r75.12). The elorated scheme is already in app.json, so the screen ships by OTA.
- At least 8 characters is today's signup rule. Show switches the dots to text.
- Success state (not drawn): the toast Password updated, and the athlete is signed in and goes to Home.
- Drawn after typing, keyboard down. Proposed copy: Choose a new password, For alex@example.com, Save password, Show.
- Fixes
- 2

## P-SU-G-00-Option

_Row G. Clean Light look (L4) on the Dec 13 flow: consent layout 1, error state, photo, invite path, reset password_

- Proposed · Signup · Dec 13
- Look L4 · Clean Light
- Row G
- Clean Light
- Look L4 from the Dec 15 exploration on the Dec 13 flow: white, Inter, large titles, a 4-segment N of 4 bar and red only on the one action.
- The phones reuse the L4 generator's components, so they match the look exactly; each caption names its L4 board or says New. Steps follow Row C's order with Row B's split of You and Your game.
- Open question: light mode on these screens only, while the rest of the app stays dark. Signup ends on a white You're in and lands on a dark Home; the owner should confirm that switch, or the look moves to dark.
- Same sample data and rules as the rest of the page: Alex Moreau (born Mar 14, 1996), the 18+ age check, the verbatim waiver line, boxes unticked by default.
- Problems fixed
- 1
- Age 16 vs 18 on consecutive screens
- 2
- Reset and email confirm dead-end in the app
- 3
- Primary CTA below the fold, no pinned bar
- 4
- Invite: Get Started enabled, silently does nothing
- 5
- Nested scroll box for the Terms key points
- 6
- Step counters disagree (1 of 2, 1 of 3, none)
- 7
- Asks a lot before any value
- 8
- Autofocus raises the keyboard over a long form
- 9
- Data in memory; Back and Sign out below the CTA
- 10
- The two paths look and order things differently
- 11
- Push prompt fires on Home with no priming
- Also fix 1, 2 and 4 regardless
- Age 18 on every screen; Continue signs the user straight in, plus a reset password screen; no button is ever silently dead.
- Legal safety
- High
- Consent layout 1: two unticked boxes under the visible plain-language waiver line.
- Effort
- L
- A light palette for the signup screens, new inset groups, a segmented control and list rows, plus the reset password route.
- Ships
- OTA
- JS only: the elorated scheme is already in app.json, and expo-notifications and expo-image-picker are in the binary. Plus the jr_be consent record (jits-rog5.2).
- Screens, left to right
- G-01
- Welcome (L4-01)
- G-02
- Agreement, 1 of 4 (L4-02)
- G-03
- Agreement, tapped without both ticks (new)
- G-04
- About you, Google photo preset (L4-03)
- G-05
- About you, Apple or email: Add photo (new)
- G-06
- Your game, number pad up (L4-04)
- G-07
- Where you train (L4-05)
- G-08
- You're in, push priming (L4-06)
- G-09
- Invite path: welcome banner and Join Sam (new)
- G-10
- Reset password (new)

## Addendum (2026-12-18): G-10 / GK-10 reset password, shipped strings not on the board

_Added with slice S8 (jits-643p.7), after its independent review. These strings ship in `apps/mobile/app/reset-password.tsx` and `apps/mobile/lib/auth/use-password-reset.ts` but are not drawn on G-10 or GK-10. Board strings above are unchanged._

- This link has expired or was already used.
  - Inline negative error (an alert for screen readers) when the link is expired, used, missing, or its session is gone at save time. Replaces the password field.
- Send a new link
  - The primary button in the expired state. Signs out first if the link (or another account) left a session, then returns to Forgot password.
- Checking your link
  - Accessibility label of the spinner while the link is turned into a session. Not visible text.
- Back to sign in
  - Accessibility label of the back chevron while signed out: it goes back (or to Sign in).
- Back to Home
  - Accessibility label of the back chevron once someone is signed in (the link, or already): it goes Home (saving is optional: the link proves the email).
- Choose a password you haven't used before.
  - Inline error when the new password equals the old one (Supabase `same_password`).
- That password is too easy to guess. Try a longer one.
  - Inline error for a password the server rejects as weak (Supabase `weak_password`).
- Couldn't save your password. Try again.
  - Inline error when the save request fails (network).

## Addendum: S5 shipped strings (jits-643p.4, Dec 18)

_Hand-written addendum, not produced by `gen_signup.py`: carry it over by hand if the deck is regenerated. Strings the S5 build (Welcome, Email, Agreement) shows that no board draws yet. Typographic apostrophes, as in the code._

- Email (row E), inline negative alert when the address is already registered, followed by the Sign in instead link:
- There’s already an account with this email.
- Agreement (G-02), inline error in the pinned bar when the acceptance could not be saved for a reason the server did not explain (offline, timeout, an unexpected reply, or a backend without the consent RPC). A `no_athlete` refusal (the server could not create the missing profile row) shows its own terminal copy instead (below), with the StepBar’s quiet Sign out link still there:
- We couldn’t save your agreement. Check your connection and try again.
- Agreement (G-02), inline error in the pinned bar on a `no_athlete` refusal (terminal; the way out is Sign out):
- We couldn’t set up your profile. Sign out and sign in again.
- Welcome (G-01), toast when a sign-in or Continue with email throws instead of answering (the app's existing generic string):
- Something went wrong. Try again.
- Source: `apps/mobile/lib/onboarding/use-email-signup.ts` (`EMAIL_SIGNUP_COPY.alreadyRegistered`), `apps/mobile/lib/onboarding/use-agreement-accept.ts` (`AGREEMENT_NETWORK_ERROR`), `packages/shared/src/api/onboarding.ts` (`ONBOARDING_HINTS.no_athlete`), `apps/mobile/lib/onboarding/use-welcome-sso.ts` (`WELCOME_GENERIC_ERROR`).
