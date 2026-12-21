# The ELO RATED dashboards: a guide for Mattie and Thomas

This guide explains the five PostHog dashboards: what question each one answers, how a professional consumer-app business would use it, what good looks like, and what to watch out for when reading it. It is written for the founders, not for engineers. The dashboards themselves live in PostHog (US cloud) and are kept in code in `tools/posthog-dashboards/`, so every chart has the same title and description here, in the code and on screen.

## Before you read any chart

**When the data starts.** The app started sending analytics with the PostHog update on **2026-12-18** (UTC). Nothing before that date exists in PostHog, so every chart starts there, and totals such as "athletes activated" only count people who joined after it. The full historical numbers (every athlete, every match, every reel) are in our database, not in PostHog. The new signup (G·K) went live on **2026-12-21**; the new-signup charts are empty before that day and the old-signup charts should fade after it.

**Small numbers move a lot.** With a few dozen athletes, one gym night can double a weekly number and one quiet week can halve it. For the first couple of months, read the direction over several weeks, not single weeks, and compare percentages only when the group behind them is at least a few dozen people.

**Who is left out.** Every chart leaves out our own traffic: staff accounts (admins and founders, which includes the two of you), the review and test accounts flagged as bots, and every non-production build (simulators, dev bundles, preview and development builds). That way the numbers describe real athletes. If you want to check that your own test taps arrived, there is a separate set of the same dashboards "(including internal and test accounts)" that keeps everything.

**What a "person" is.** PostHog counts a person per signed-in athlete. Before someone signs in, they are an anonymous visitor on that phone; when they sign in, the two are joined. One athlete on two phones is one person once signed in on both.

**Matches are counted once.** Both athletes, and the timekeeper when there is one, report the same match. Every match count on these dashboards counts distinct matches, so a match with three phones in it still counts as one.

**Cadence for a team our size.** A professional consumer-app team typically looks at the company pulse weekly (Monday, 15 minutes, written down), at the funnel dashboards whenever they ship a change to that part of the app (before and after), and at retention monthly, because retention needs weeks to fill in. The habit matters more than the tooling: pick the three numbers you care about most, write them down every Monday, and ask "what changed, and why?" when they move.

---

## 1. Company pulse

**The question it answers:** Is ELO RATED growing, and are people using it for real?

**How a professional business uses it.** This is the dashboard you open first every week and the one you would show an investor or a gym partner. Consumer apps track the size of the active community (daily, weekly and monthly active users), how often those people come back (stickiness), and one north-star number that captures the core value of the product. The habit is to write down the north star and two or three supporting numbers every Monday and to explain every big move.

| Chart | What it shows | What good looks like |
| --- | --- | --- |
| Active athletes: daily, weekly and monthly | People who opened the app on a day, in the last 7 days and in the last 30 days. | The weekly line rising week over week. |
| Stickiness: daily active ÷ monthly active | Of this month's users, the share who use the app on a given day. | Consumer apps call 20% good and 50% exceptional. A training-day app can sit lower and still be healthy; watch the trend. |
| How many days a month athletes open the app | People grouped by how many days in the last 30 they opened the app. | A fat tail on the right: people who come back several times a week. |
| New athletes activated per week | People who finished signup and became an active athlete. | Steady growth; spikes should line up with things you did (a gym visit, a post). |
| Matches completed per week | Ranked matches that reached the summary, each counted once. | Rising with the number of active athletes. |
| Highlight views per week | Every highlight reel watch. | Rising faster than matches, which means people watch each other. |
| North star: athletes who competed this week | Unique athletes who finished at least one ranked match in the week. | Up and to the right. This is the number to write down first. |

**Decisions it drives.** Whether growth is coming from new people or from existing people using the app more; when to push acquisition (gym visits, invites) versus engagement (film, notifications); and whether a release helped or hurt overall use.

**Why "athletes who competed" is the north star.** It only grows when the whole loop works: someone signs up, finds an opponent, actually rolls and gets rated. Signups or app opens alone can grow without anyone competing. It is our working choice, not a law: if you find that watching film predicts who stays better than competing does, revisit it.

**Caveats.**
- "Opened the app" means the app came to the foreground. A quick glance at a notification counts.
- Timekeepers are counted as active users but not in the north star, because they did not compete.
- A match reopened later on a different phone session can report "completed" twice; counting distinct matches removes those repeats.

---

## 2. Signup and activation

**The question it answers:** Of the people who open the app for the first time, how many become active athletes, and where do the others give up?

**How a professional business uses it.** Activation is usually the cheapest place to grow: every person who downloads the app has already been won, so fixing a step where half of them leave is worth more than finding twice as many new downloads. Teams look at the funnel bar by bar, find the step with the biggest drop, change it, and compare the two weeks before with the two weeks after. Good consumer apps get 40% to 60% of first-time openers through signup; a step that loses more than about a quarter of the people who reach it is worth a look.

| Chart | What it shows |
| --- | --- |
| New signup funnel: Welcome to activated | Welcome, account created, the consent card, About you, Your game, Where you train, activated, within 7 days. The biggest drop is the step to fix first. |
| New vs old signup: share who become athletes | Everyone split by which signup the app gave them at launch (gk is the new one, legacy the old). Compare the final bar of each. |
| New vs old signup, from the first signup screen | The same comparison split by a tag every event will carry. Shows one "none" group until the app version that adds the tag is live; use the chart above until then. |
| Activations per day, by signup path | New athletes per day by the screen that finished their signup: onboarding (new), profile_setup (old wizard), invite_setup (old invite path). |
| New signup: people who reached each screen | Unique people who opened each screen of the new signup. |
| New signup: people who finished each screen | Unique people who completed each screen. Fills in once the app version that sends it is live. |
| New signup: errors by screen | Errors people hit on each screen, by kind. Fills in once the app version that sends it is live. |
| Old signup funnel (for comparison) | The old Sign up, setup wizard, activated path. Should fade to zero after 2026-12-21. |
| How people create their account | Email, Google or Apple. Make the most-used method the most prominent button. |
| Time from Welcome to activated | How long signup takes. Most should finish in minutes; a second bump hours or days later means people leave and come back. |
| Notifications: Turn on vs Not now on You're in | The choice on the notifications card at the end of signup. |
| Notifications: allowed in the phone's prompt | The share who allowed notifications when the phone asked. Consumer apps usually see 40% to 60%. |
| Signups that started from an invite | People starting signup with an invite from a training partner versus on their own. |

**Decisions it drives.** Which signup screen to simplify next; whether the new signup beats the old one (and when the old one can be removed); whether to move the notifications ask; and how much growth comes through invites.

**Caveats.**
- The new-signup charts start on 2026-12-21. Comparing old and new needs a couple of weeks of both.
- The "New vs old" comparison counts everyone who opened the app signed out, including people who only came back to sign in, so both conversion numbers read low. The gap between them is what matters.
- A returning athlete who signs in with Google or Apple on Welcome shows up as "account created" and under "How people create their account". It inflates the early steps slightly.
- The step-completion and step-error charts and the tagged comparison depend on a small app update that adds those events; until it ships they stay empty or show "none". That is expected, not a bug.
- An invite counts only if the person arrived through an invite link on that phone.

---

## 3. Arena and matches

**The question it answers:** When athletes want a match, do they get one, and does it finish cleanly?

**How a professional business uses it.** This is the core loop, the equivalent of "rides completed" for a ride-hailing app. Teams watch two things: the match rate (of people who ask for a match, how many get one) and the completion rate (of matches started, how many finish without a problem). A marketplace with two sides, here the challenger and the person challenged, watches each side separately, because they fail for different reasons.

| Chart | What it shows | What good looks like |
| --- | --- | --- |
| Challenger side: challenge sent to match completed | Of athletes who sent a challenge, the share whose match (as the challenger) started and finished within a day. | Most challenges turn into matches. A big drop at "Match started" means challenges are ignored or declined. |
| Accepter side: challenge shown to match completed | Of athletes shown a challenge, the share who accepted, started and finished that match as the one challenged. | A high accept rate. A small drop from accepted to started is expected (see caveats). |
| Match health: completed vs ended early | Matches per week that finished versus ended early, by mode (self-run or with a timekeeper). | A high completed share. |
| Why matches end early | Matches that ended early, by when and why. | The biggest bar shrinking over time; it is the next thing to fix. |
| Voided matches per week | Matches voided after the fact, usually by an admin. | Rare. |
| Disputed results, as a share of completed matches | Matches with a disputed result divided by completed matches. | A few percent at most. It is a trust signal for the ratings. |
| Matches started, with and without a timekeeper | Matches started per week by mode. | Shows how much gyms use timekeepers. |
| Timekeeper requests: yes vs no | When athletes ask someone to keep time, how often they say yes. | Mostly yes. A lot of no means people are asked at bad moments. |
| Athletes going live and sending challenges | Unique athletes per week who tapped Go live and who sent a challenge. | Rising together with matches. |

**Decisions it drives.** Whether the Arena needs more people live at the same time (a gym-night push) or a smoother handshake; which early-exit reason to fix next; whether timekeeper mode is being adopted; and whether disputes are threatening trust in the ratings.

**Caveats.**
- Voided matches are left out of "ended early" on match health and shown on their own. A match voided after it finished still shows as completed there, because a void can come after a match was already completed.
- In a self-run match, an opponent leaving shows as "cancelled", not as a separate reason.
- An accept can land on a challenge that had just been cancelled or had expired; the app only finds out when it tries to start the match. Some drop from "accepted" to "started" is therefore not real abandonment.
- A no contest from a weight dispute shows as ended early before the start, with no start or completion.
- "Going live" counts explicit taps on Go live only. The app also restores live on its own at launch, which is not counted, so read it as intent, not as the size of the lobby.
- If an athlete opens a match that had already been cancelled or voided, nothing is recorded for that visit.
- Practice matches are not ranked matches and do not appear on this dashboard.

---

## 4. Film and highlights

**The question it answers:** Do matches get filmed, does the film upload, and do people watch the reels?

**How a professional business uses it.** For a content-driven product, the content supply chain is a funnel like any other: capture, upload, processing, viewing. Teams watch the reliability of each step (an upload success rate under about 95% is an engineering priority) and the demand side (are people watching, and where do views come from). Looking good on film is one of the main reasons athletes use ELO RATED, so this dashboard is about both quality and engagement.

| Chart | What it shows | What good looks like |
| --- | --- | --- |
| Film funnel: recording to watching your highlight | Started recording, stopped with a video, uploaded, watched their own highlight, within 7 days. | The biggest drop shrinking over time. |
| Upload success rate | Of matches that tried to upload video, the share that uploaded. | 95% or better. |
| Upload problems by cause | Failed or abandoned uploads by outcome and cause. | Engineering's fix list; it should get shorter. |
| Share of completed matches that were filmed | Matches with a saved recording divided by matches completed. | High. The reels can only be as good as this number. |
| Highlight views: own reels vs other athletes' | Views of your own reel versus someone else's. | Views of others growing: that is the community effect. |
| Where highlight views come from | Views by the place they started (home, Film tab, a notification, a public link). | Shows which surfaces drive watching. |
| Different reels watched per completed match | Distinct reels watched in the week divided by matches completed. | A rough measure of how much film each match produces and gets seen. |

**Decisions it drives.** Whether upload reliability needs engineering time now; whether athletes are skipping the camera (and why); which surfaces to invest in for viewing; and whether highlights are becoming a reason to come back between matches.

**Caveats.**
- A failed upload is not final: it can be retried and succeed later. A match counts as uploaded if it uploaded at all, and failure rates are counted per match, not per attempt.
- "Recording started" fires every time the recorder starts, including restarts, so recordings are counted per match and compared with recordings that stopped with a video.
- Practice matches are never recorded and are not in the film funnel.
- The exact number of reels made per match lives in the database, not in PostHog; "reels watched per match" is a proxy.
- Some failure paths send nothing (for example an upload dropped because its match was deleted), so the success rate can read slightly high.

---

## 5. Retention and growth

**The question it answers:** Do new athletes stay, is the community growing in a healthy way, and which levers bring people back?

**How a professional business uses it.** Retention is the number investors ask about first, because growth without retention is a leaky bucket. Teams read the cohort grid (each row is the people who joined in one week; each column is the share active in that particular week, so a column can sit lower than the next one) and look for two things: the curve flattening instead of falling to zero, and newer rows sitting higher than older ones, which means the product is improving. Growth accounting splits each week's active users into new, returning, resurrecting and dormant, to show whether growth comes from new people or from keeping the ones you have.

| Chart | What it shows | What good looks like |
| --- | --- | --- |
| Retention: new athletes who come back to compete | Of each week's new athletes, the share who completed a match in that particular week (week 1, week 2...), not "that week or later": someone who competed in week 2 but not week 3 counts in the week 2 column and not the week 3 one. Read down a column to see whether newer groups retain better. | For a sports app, 20% or more completing a match in week 4 itself is strong. |
| Retention: new athletes who come back to the app | The same grid counting an app open in that particular week. | Always higher; the gap is people who look but do not compete. |
| Aha moment: activated to first match within 14 days | Of new athletes, the share who completed a ranked match within 14 days. | High. If low, help new athletes find their first opponent. |
| Growth accounting: new, returning, resurrecting, dormant | Each week's active people split by where they came from; dormant is shown below zero. | New plus resurrecting outweighing dormant. |
| Athletes activated since tracking started | Running total since 2026-12-18. | Steady climb. |
| Notification taps by type | Taps on push notifications per week, by type. | Shows which notifications people act on. |
| Notification tap to match started (30 minutes) | Of people who tapped a notification, the share who started a match within 30 minutes. | Shows which pushes bring people onto the mat. |
| Notification tap to highlight watched (30 minutes) | The same for watching a highlight. | Shows which pushes drive watching. |
| Invites shared per week | Invites actually sent from the share sheet, by kind. | Compare with signups from invites to see how well invites convert. |

**Decisions it drives.** Whether to spend the next month on getting new athletes or on keeping existing ones; which notifications to keep, change or drop; whether the first-match experience needs help; and whether invites are worth promoting harder.

**Caveats.**
- Retention needs time: a cohort's week-4 number only exists four weeks after it joined, so this dashboard is thin until about the end of January 2027.
- The "Aha moment" is our working assumption that a first rated match is when ELO RATED clicks. Check it: if athletes who watch film in week one retain better than those who compete, the aha moment is film.
- The running total only counts athletes who activated after 2026-12-18. The database has the full number.
- Growth accounting is based on app opens, so a quick glance counts as active.
- The two "notification tap to ..." charts use a 30-minute window to stand in for "in the same visit": PostHog funnels limit by time, not by session, and 30 minutes is PostHog's own idle timeout for a session.
- The "Aha moment" counts any completed match within 14 days. Because activation comes before every match, that is the same as the first match within 14 days.
- A notification tap is counted only when the athlete actually taps it; a notification read on the lock screen and ignored does not count.

---

## Glossary

- **Activated:** finished signup with a complete profile, so others can challenge them.
- **Active user:** opened the app in the period.
- **Cohort:** a group of people who started in the same week.
- **Funnel:** a sequence of steps; each bar is the share of people from the first step who reached that step in the time limit.
- **Self-run match:** the two athletes run the clock themselves. **Timekeeper match:** a third person runs it.
- **Voided:** a match cancelled after the fact, usually by an admin.
