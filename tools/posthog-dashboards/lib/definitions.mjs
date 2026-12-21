// The dashboards, as code. Each insight has a stable `id` (never reuse or rename one: it is
// how `apply` finds the insight it created before), a plain-language `name` and
// `description` written for Thomas, and a source `query` built with lib/query.mjs.
//
// Event names and properties come from packages/shared/src/analytics/events.ts
// (AnalyticsEventMap) and the SDK lifecycle events; tests/definitions.test.mjs checks every
// one. Read specs/posthog-analytics/spec.md section 8.1 before changing a match or video
// insight: several events can repeat, so counts use unique matches where it matters.

import { anyOf, ev, funnel, lifecycle, prop, retention, stickiness, trends, UNIQUE_HIGHLIGHTS, UNIQUE_MATCHES, UNIQUE_PEOPLE } from "./query.mjs";

const OPENED = "Application Opened";
const LAST_90 = "-90d";
const LAST_30 = "-30d";

const notTimekeeper = prop("role", "timekeeper", "is_not");
// MatchViewerRole (packages/shared/src/analytics/events.ts): the athlete who challenged is
// "challenger", the one challenged is "opponent" (apps/mobile/lib/match-flow/match-roles.ts).
const asChallenger = prop("role", "challenger");
const asOpponent = prop("role", "opponent");
const notVoided = prop("reason", "voided", "is_not");
const step = (s) => prop("step", s);

/** @typedef {{ id: string, name: string, description: string, query: object }} InsightDef */
/** @typedef {{ id: string, name: string, description: string, insights: InsightDef[] }} DashboardDef */

/** @type {DashboardDef} */
const pulse = {
  id: "pulse",
  name: "1. Company pulse",
  description:
    "The weekly exec view: how many athletes use ELO RATED, how often they come back, and whether the core loop (sign up, compete, watch the film) is growing. Review it every Monday.",
  insights: [
    {
      id: "pulse.active-users",
      name: "Active athletes: daily, weekly and monthly",
      description:
        "People who opened the app on a day (DAU), in the last 7 days (WAU) and in the last 30 days (MAU). The basic size of the community. Watch the weekly line: it should rise week over week.",
      query: trends({
        series: [
          ev(OPENED, { label: "Daily active", ...UNIQUE_PEOPLE }),
          ev(OPENED, { label: "Weekly active", math: "weekly_active" }),
          ev(OPENED, { label: "Monthly active", math: "monthly_active" }),
        ],
        interval: "day",
        dateFrom: LAST_90,
      }),
    },
    {
      id: "pulse.stickiness-ratio",
      name: "Stickiness: daily active ÷ monthly active",
      description:
        "Of the people who used the app this month, the share who use it on a given day. Consumer apps call 20% good and 50% exceptional. A gym app used on training days could sit lower and still be healthy.",
      query: trends({
        series: [ev(OPENED, { label: "Daily active", ...UNIQUE_PEOPLE }), ev(OPENED, { label: "Monthly active", math: "monthly_active" })],
        interval: "day",
        dateFrom: LAST_90,
        formula: "A / B",
        formulaLabel: "DAU ÷ MAU",
        percent: true,
      }),
    },
    {
      id: "pulse.stickiness-days",
      name: "How many days a month athletes open the app",
      description:
        "Each bar is the number of people who opened the app on exactly that many days in the last 30. A healthy app has a fat tail on the right: people who come back several times a week.",
      query: stickiness({ series: [ev(OPENED, { label: "Opened the app" })], dateFrom: LAST_30 }),
    },
    {
      id: "pulse.new-athletes",
      name: "New athletes activated per week",
      description:
        "People who finished signup and became an active athlete (their profile is complete and they can be challenged). This is the top of the growth engine.",
      query: trends({ series: [ev("athlete_activated", { label: "Activated", ...UNIQUE_PEOPLE })], display: "ActionsBar" }),
    },
    {
      id: "pulse.matches-completed",
      name: "Matches completed per week",
      description:
        "Ranked matches that reached the summary screen, each match counted once (both athletes and the timekeeper report it, so we count distinct matches). This is the product working.",
      query: trends({ series: [ev("match_completed", { label: "Matches completed", ...UNIQUE_MATCHES })], display: "ActionsBar" }),
    },
    {
      id: "pulse.highlight-views",
      name: "Highlight views per week",
      description: "Every time someone watches a highlight reel (their own or another athlete's). Film is the reason to come back between matches.",
      query: trends({ series: [ev("highlight_viewed", { label: "Highlight views" })], display: "ActionsBar" }),
    },
    {
      id: "pulse.north-star",
      name: "North star: athletes who competed this week",
      description:
        "Unique athletes who finished at least one ranked match in the week (timekeepers not counted). Our candidate north-star metric: it only grows when people sign up, find an opponent, actually roll and get rated, so it captures the whole loop in one number. Signups or app opens alone can grow without anyone competing.",
      query: trends({ series: [ev("match_completed", { label: "Athletes who competed", ...UNIQUE_PEOPLE, properties: [notTimekeeper] })], display: "ActionsBar" }),
    },
  ],
};

/** @type {DashboardDef} */
const signup = {
  id: "signup",
  name: "2. Signup and activation",
  description:
    "Where new people come from and where they drop out between the Welcome screen and becoming an active athlete. The new signup (G·K) went live on 2026-12-21; the old setup wizard numbers are kept for comparison.",
  insights: [
    {
      id: "signup.gk-funnel",
      name: "New signup funnel: Welcome to activated",
      description:
        "Each bar is the share of people who saw Welcome and got to that step within 7 days. The biggest drop between two bars is the step to fix first. 'Created an account' counts an email signup or a Google or Apple sign-in from Welcome.",
      query: funnel({
        steps: [
          ev("onboarding_step_viewed", { label: "Saw Welcome", properties: [step("welcome")] }),
          anyOf("Created an account", [ev("signup_submitted"), ev("signed_in", { properties: [prop("surface", "welcome")] })]),
          ev("signup_consent_accepted", { label: "Accepted the agreement" }),
          ev("onboarding_step_viewed", { label: "Reached About you", properties: [step("about")] }),
          ev("onboarding_step_viewed", { label: "Reached Your game", properties: [step("game")] }),
          ev("onboarding_step_viewed", { label: "Reached Where you train", properties: [step("train")] }),
          ev("athlete_activated", { label: "Activated", properties: [prop("source", "onboarding")] }),
        ],
        windowDays: 7,
        dateFrom: LAST_30,
      }),
    },
    {
      id: "signup.flow-comparison",
      name: "New vs old signup: share who become athletes",
      description:
        "People are split by which signup the app gave them at launch (gk is the new one, legacy the old). Compare the final conversion of the two bars. It counts everyone who opened the app signed out, including people who only came back to sign in, so both numbers read low; the gap between them is what matters.",
      query: funnel({
        steps: [ev("signup_flow_resolved", { label: "Signup shown" }), ev("athlete_activated", { label: "Activated" })],
        windowDays: 7,
        dateFrom: LAST_30,
        breakdown: "flow",
        breakdownAttributionStep: 0,
      }),
    },
    {
      id: "signup.flow-comparison-tagged",
      name: "New vs old signup, from the first signup screen",
      description:
        "The same comparison, starting at the first signup screen each flow shows (Welcome for the new one, Sign up for the old one) and split by the signup_flow tag every event carries. Until the app version that adds that tag is live this shows a single 'none' group; use the chart above until then.",
      query: funnel({
        steps: [
          anyOf("Started signup", [ev("onboarding_step_viewed", { properties: [step("welcome")] }), ev("signup_viewed")]),
          ev("athlete_activated", { label: "Activated" }),
        ],
        windowDays: 7,
        dateFrom: LAST_30,
        breakdown: "signup_flow",
        breakdownAttributionStep: 0,
      }),
    },
    {
      id: "signup.activations-by-source",
      name: "Activations per day, by signup path",
      description:
        "New athletes per day, split by the screen that finished their signup: onboarding (the new signup), profile_setup (the old wizard) and invite_setup (the old invite path). After the switch, onboarding should take over.",
      query: trends({ series: [ev("athlete_activated", { label: "Activated", ...UNIQUE_PEOPLE })], interval: "day", dateFrom: LAST_30, display: "ActionsBar", breakdown: "source" }),
    },
    {
      id: "signup.step-reach",
      name: "New signup: people who reached each screen",
      description: "Unique people who opened each screen of the new signup in the last 30 days. Read it left to right like a funnel without the time limit.",
      query: trends({ series: [ev("onboarding_step_viewed", { label: "Reached", ...UNIQUE_PEOPLE })], dateFrom: LAST_30, display: "ActionsBarValue", breakdown: "step" }),
    },
    {
      id: "signup.step-completion",
      name: "New signup: people who finished each screen",
      description:
        "Unique people who completed each screen (pressed Continue and it saved). Compared with the chart of people who reached each screen, the gap is the drop on that screen. Fills in once the app version that sends it is live.",
      query: trends({ series: [ev("onboarding_step_completed", { label: "Finished", ...UNIQUE_PEOPLE })], dateFrom: LAST_30, display: "ActionsBarValue", breakdown: "step" }),
    },
    {
      id: "signup.step-errors",
      name: "New signup: errors by screen",
      description:
        "Errors people hit on each screen (for example a missing field or a save that failed), by screen and kind of error. A screen with many errors and a big drop is a design problem to fix. Fills in once the app version that sends it is live.",
      query: trends({ series: [ev("onboarding_step_error", { label: "Errors" })], dateFrom: LAST_30, display: "ActionsBarValue", breakdown: ["step", "kind"] }),
    },
    {
      id: "signup.legacy-funnel",
      name: "Old signup funnel (for comparison)",
      description:
        "The old flow: Sign up screen, account created, the setup wizard's profile step, activated, within 7 days. Kept so we can compare the weeks before and after 2026-12-21; it should fade to zero as everyone moves to the new signup.",
      query: funnel({
        steps: [
          ev("signup_viewed", { label: "Saw Sign up" }),
          anyOf("Created an account", [ev("signup_submitted"), ev("signed_in", { properties: [prop("surface", "signup")] })]),
          ev("setup_step_viewed", { label: "Reached the profile step", properties: [step("identity")] }),
          ev("athlete_activated", { label: "Activated", properties: [prop("source", ["profile_setup", "invite_setup"])] }),
        ],
        windowDays: 7,
        dateFrom: LAST_90,
      }),
    },
    {
      id: "signup.sign-up-methods",
      name: "How people create their account",
      description:
        "Unique people creating an account with email, Google or Apple, from the signup screens. If one method dominates, make it the most prominent button. A returning athlete who signs in with Google or Apple on Welcome is counted here too.",
      query: trends({
        series: [
          ev("signed_in", { label: "Google or Apple", ...UNIQUE_PEOPLE, properties: [prop("surface", ["signup", "welcome"])] }),
          ev("signup_submitted", { label: "Email", ...UNIQUE_PEOPLE }),
        ],
        dateFrom: LAST_30,
        display: "ActionsBarValue",
        breakdown: "method",
      }),
    },
    {
      id: "signup.time-to-activate",
      name: "Time from Welcome to activated",
      description:
        "How long people take from the Welcome screen to becoming an active athlete. Most should finish in one sitting (a few minutes). A second bump hours or days later means people leave and come back, often at the gym step.",
      query: funnel({
        steps: [ev("onboarding_step_viewed", { label: "Saw Welcome", properties: [step("welcome")] }), ev("athlete_activated", { label: "Activated", properties: [prop("source", "onboarding")] })],
        windowDays: 7,
        dateFrom: LAST_30,
        vizType: "time_to_convert",
      }),
    },
    {
      id: "signup.push-priming",
      name: "Notifications: Turn on vs Not now on You're in",
      description:
        "What new athletes pick on the notifications card at the end of signup. Turn on opens the iPhone or Android prompt next. Push is how challenges reach people, so a high Not now share is worth a copy test.",
      query: trends({ series: [ev("push_priming_choice", { label: "Chose", ...UNIQUE_PEOPLE })], dateFrom: LAST_30, display: "ActionsPie", breakdown: "choice" }),
    },
    {
      id: "signup.push-permission",
      name: "Notifications: allowed in the phone's prompt",
      description:
        "When the phone's own permission prompt was shown, the share who allowed notifications (true) or not (false). Consumer apps usually see 40% to 60% allow; asking at a moment that makes sense (as You're in does) pushes it up.",
      query: trends({ series: [ev("push_permission_result", { label: "Answered", ...UNIQUE_PEOPLE })], dateFrom: LAST_30, display: "ActionsPie", breakdown: "granted" }),
    },
    {
      id: "signup.invite-signups",
      name: "Signups that started from an invite",
      description:
        "People starting signup each week, split by whether they arrived with an invite from a training partner (true) or on their own (false). Invite-driven growth is the cheapest growth there is.",
      query: trends({
        series: [
          ev("onboarding_step_viewed", { label: "New signup started", ...UNIQUE_PEOPLE, properties: [step("welcome")] }),
          ev("signup_viewed", { label: "Old signup started", ...UNIQUE_PEOPLE }),
        ],
        display: "ActionsBar",
        breakdown: "has_invite",
      }),
    },
  ],
};

/** @type {DashboardDef} */
const arena = {
  id: "arena",
  name: "3. Arena and matches",
  description:
    "The core product loop: going live, challenging, rolling and getting a confirmed result. Use it to see whether people who want a match actually get one, and why matches fall apart.",
  insights: [
    {
      id: "arena.challenger-loop",
      name: "Challenger side: challenge sent to match completed",
      description:
        "Of athletes who sent a challenge, the share whose match started and then finished, within a day. Only matches they were in as the challenger count, so a match they were challenged into or timekept does not. Kept separate from the accepter side because each side sends different events. A big drop at 'Match started' means challenges are ignored or declined.",
      query: funnel({
        steps: [
          ev("challenge_sent", { label: "Sent a challenge" }),
          ev("match_started", { label: "Match started", properties: [asChallenger] }),
          ev("match_completed", { label: "Match completed", properties: [asChallenger] }),
        ],
        windowDays: 1,
      }),
    },
    {
      id: "arena.accepter-loop",
      name: "Accepter side: challenge shown to match completed",
      description:
        "Of athletes who were shown a challenge, the share who accepted, started and finished the match, within a day. Only matches they were in as the one challenged count. Some accepts land on a challenge that had just expired, so a small drop from accepted to started is expected.",
      query: funnel({
        steps: [
          ev("challenge_prompt_shown", { label: "Was challenged" }),
          ev("challenge_accepted", { label: "Accepted" }),
          ev("match_started", { label: "Match started", properties: [asOpponent] }),
          ev("match_completed", { label: "Match completed", properties: [asOpponent] }),
        ],
        windowDays: 1,
      }),
    },
    {
      id: "arena.match-health",
      name: "Match health: completed vs ended early",
      description:
        "Matches per week that finished versus ended early, split by mode (self_run: the two athletes run it; timekeeper: a third person runs the clock). Voided matches are left out of 'ended early'; a match voided after it finished still shows as completed here. See the voided chart. Aim for a high completed share.",
      query: trends({
        series: [ev("match_completed", { label: "Completed", ...UNIQUE_MATCHES }), ev("match_abandoned", { label: "Ended early", ...UNIQUE_MATCHES, properties: [notVoided] })],
        display: "ActionsBar",
        breakdown: "mode",
      }),
    },
    {
      id: "arena.abandon-reasons",
      name: "Why matches end early",
      description:
        "Matches that ended early in the last 90 days, by when (before_start, live, after_live) and why (for example self_left, faceoff_timeout, weight_dispute). In self-run matches an opponent leaving shows as cancelled. The biggest bar is the next thing to fix.",
      query: trends({
        series: [ev("match_abandoned", { label: "Ended early", ...UNIQUE_MATCHES, properties: [notVoided] })],
        display: "ActionsBarValue",
        breakdown: ["stage", "reason"],
      }),
    },
    {
      id: "arena.voided",
      name: "Voided matches per week",
      description: "Matches voided after the fact (usually by an admin). Reported on their own because a void can follow a match that was already completed.",
      query: trends({ series: [ev("match_abandoned", { label: "Voided", ...UNIQUE_MATCHES, properties: [prop("reason", "voided")] })], display: "ActionsBar" }),
    },
    {
      id: "arena.dispute-rate",
      name: "Disputed results, as a share of completed matches",
      description: "Matches where an athlete disputed the result, divided by matches completed, per week. A trust signal for the ratings: it should stay low (a few percent).",
      query: trends({
        series: [ev("match_disputed", { label: "Disputed", ...UNIQUE_MATCHES }), ev("match_completed", { label: "Completed", ...UNIQUE_MATCHES })],
        formula: "A / B",
        formulaLabel: "Dispute rate",
        percent: true,
      }),
    },
    {
      id: "arena.timekeeper-share",
      name: "Matches started, with and without a timekeeper",
      description: "Matches started per week by mode. Shows how much the gym uses timekeepers (a third person running the clock) versus self-run matches.",
      query: trends({ series: [ev("match_started", { label: "Matches started", ...UNIQUE_MATCHES })], display: "ActionsBar", breakdown: "mode" }),
    },
    {
      id: "arena.timekeeper-answers",
      name: "Timekeeper requests: yes vs no",
      description: "When athletes ask someone to keep time, how often that person says yes (true) or no (false). A lot of no means people are asked at bad moments.",
      query: trends({ series: [ev("timekeeper_request_answered", { label: "Answered" })], display: "ActionsPie", breakdown: "accepted" }),
    },
    {
      id: "arena.live-and-challenging",
      name: "Athletes going live and sending challenges",
      description:
        "Unique athletes per week who tapped Go live, and who sent a challenge. The app also restores live by itself on launch, which is not counted here, so read this as intent, not as the size of the lobby.",
      query: trends({
        series: [ev("went_live", { label: "Tapped Go live", ...UNIQUE_PEOPLE }), ev("challenge_sent", { label: "Sent a challenge", ...UNIQUE_PEOPLE })],
      }),
    },
  ],
};

/** @type {DashboardDef} */
const film = {
  id: "film",
  name: "4. Film and highlights",
  description:
    "Whether matches get filmed, whether the film uploads, and whether people watch the highlight reels. Looking good on film is a core reason athletes use ELO RATED.",
  insights: [
    {
      id: "film.funnel",
      name: "Film funnel: recording to watching your highlight",
      description:
        "Athletes who started recording, stopped it with a video, had it upload, then watched their own highlight, within 7 days. The biggest drop is the step to fix. Practice matches are never recorded and are not in here.",
      query: funnel({
        steps: [
          ev("recording_started", { label: "Started recording" }),
          ev("recording_stopped", { label: "Recording saved" }),
          ev("video_upload_finished", { label: "Video uploaded", properties: [prop("outcome", "uploaded")] }),
          ev("highlight_viewed", { label: "Watched own highlight", properties: [prop("own", ["true"])] }),
        ],
        windowDays: 7,
      }),
    },
    {
      id: "film.upload-success",
      name: "Upload success rate",
      description:
        "Of the matches that tried to upload video in the week, the share where it uploaded. A failed upload can be retried and succeed later, so a match counts as a success if it uploaded at all. Aim for 95% or better.",
      query: trends({
        series: [
          ev("video_upload_finished", { label: "Matches uploaded", ...UNIQUE_MATCHES, properties: [prop("outcome", "uploaded")] }),
          ev("video_upload_finished", { label: "Matches that tried", ...UNIQUE_MATCHES }),
        ],
        formula: "A / B",
        formulaLabel: "Upload success",
        percent: true,
      }),
    },
    {
      id: "film.upload-problems",
      name: "Upload problems by cause",
      description: "Matches whose upload failed or was given up in the last 90 days, by outcome and cause (for example a network error or an expired file). Engineering's list of what to fix.",
      query: trends({
        series: [ev("video_upload_finished", { label: "Matches with a problem", ...UNIQUE_MATCHES, properties: [prop("outcome", ["failed", "abandoned"])] })],
        display: "ActionsBarValue",
        breakdown: ["outcome", "error_class"],
      }),
    },
    {
      id: "film.filmed-share",
      name: "Share of completed matches that were filmed",
      description: "Matches with a saved recording, divided by matches completed, per week. Low means people skip the camera; the reels can only be as good as this number.",
      query: trends({
        series: [ev("recording_stopped", { label: "Filmed", ...UNIQUE_MATCHES }), ev("match_completed", { label: "Completed", ...UNIQUE_MATCHES })],
        formula: "A / B",
        formulaLabel: "Filmed share",
        percent: true,
      }),
    },
    {
      id: "film.highlight-views",
      name: "Highlight views: own reels vs other athletes'",
      description: "Highlight views per week, split by whether people watched their own reel (true) or someone else's (false). Watching others is the community effect we want to grow.",
      query: trends({ series: [ev("highlight_viewed", { label: "Highlight views" })], display: "ActionsBar", breakdown: "own" }),
    },
    {
      id: "film.highlight-sources",
      name: "Where highlight views come from",
      description: "Highlight views in the last 30 days by the place they started (for example home, matches, push, public). Shows which surfaces drive watching.",
      query: trends({ series: [ev("highlight_viewed", { label: "Highlight views" })], dateFrom: LAST_30, display: "ActionsBarValue", breakdown: "source" }),
    },
    {
      id: "film.reels-per-match",
      name: "Different reels watched per completed match",
      description:
        "Distinct highlight reels watched in the week divided by matches completed in the week. A rough measure of how much film each match produces and gets seen. The exact number of reels made lives in the database, not here.",
      query: trends({
        series: [ev("highlight_viewed", { label: "Reels watched", ...UNIQUE_HIGHLIGHTS }), ev("match_completed", { label: "Matches completed", ...UNIQUE_MATCHES })],
        formula: "A / B",
        formulaLabel: "Reels watched per match",
      }),
    },
  ],
};

/** @type {DashboardDef} */
const growth = {
  id: "growth",
  name: "5. Retention and growth",
  description:
    "Whether new athletes stick, how the community grows week to week, and which levers (notifications, invites) bring people back. Retention is the number investors ask about first.",
  insights: [
    {
      id: "growth.retention-matches",
      name: "Retention: new athletes who come back to compete",
      description:
        "Each row is the athletes who activated in one week; each column is the share who completed a match in that particular week after activating (week 1, week 2...), so someone who competed in week 2 but not week 3 counts in the first and not the second. Read down a column to see whether newer groups retain better. For a sports app, 20% or more completing a match in week 4 itself is strong.",
      query: retention({ start: "athlete_activated", returning: "match_completed" }),
    },
    {
      id: "growth.retention-opens",
      name: "Retention: new athletes who come back to the app",
      description:
        "The same cohort grid, counting an app open in that particular week as coming back. Always higher than the match retention; the gap is people who look but do not compete.",
      query: retention({ start: "athlete_activated", returning: OPENED }),
    },
    // Deliberate stand-in (README, "Deliberate stand-ins"): no "first-ever occurrence" step
    // option. Activation happens once and comes before any match, so "a match within 14 days"
    // already is "the first match within 14 days"; the first-ever option would also drop a
    // beta tester whose first match was on a non-production build.
    {
      id: "growth.aha",
      name: "Aha moment: activated to first match within 14 days",
      description:
        "Of new athletes, the share who completed a ranked match within 14 days. Our working assumption is that a first rated match is the moment ELO RATED clicks. If this is low, help new athletes find their first opponent.",
      query: funnel({ steps: [ev("athlete_activated", { label: "Activated" }), ev("match_completed", { label: "Completed a first match" })], windowDays: 14 }),
    },
    {
      id: "growth.lifecycle",
      name: "Growth accounting: new, returning, resurrecting, dormant",
      description:
        "Each week's active people split into new, returning (also active last week), resurrecting (back after a break) and dormant (active last week, not this week, shown below zero). Growth is healthy when new plus resurrecting outweighs dormant.",
      query: lifecycle({ event: OPENED }),
    },
    {
      id: "growth.total-athletes",
      name: "Athletes activated since tracking started",
      description: "Running total of new athletes since analytics started (2026-12-18). Athletes who joined before then are not in this count; the database has the full number.",
      query: trends({ series: [ev("athlete_activated", { label: "Athletes activated", ...UNIQUE_PEOPLE })], interval: "day", display: "ActionsLineGraphCumulative" }),
    },
    {
      id: "growth.push-opens",
      name: "Notification taps by type",
      description: "Taps on our push notifications per week, by type (for example a challenge or a highlight). Shows which notifications people actually act on.",
      query: trends({ series: [ev("notification_opened", { label: "Notification taps" })], display: "ActionsBar", breakdown: "type" }),
    },
    // Deliberate stand-in (README): a 30-minute conversion window in place of "in the same
    // session". PostHog funnels limit conversion by a time window, not by session; 30 minutes
    // is PostHog's default session idle timeout.
    {
      id: "growth.push-to-match",
      name: "Notification tap to match started (30 minutes)",
      description: "Of people who tapped a notification, the share who started a match within 30 minutes, by notification type. Shows which pushes bring people onto the mat.",
      query: funnel({
        steps: [ev("notification_opened", { label: "Tapped a notification" }), ev("match_started", { label: "Started a match" })],
        windowMinutes: 30,
        breakdown: "type",
        breakdownAttributionStep: 0,
      }),
    },
    {
      id: "growth.push-to-highlight",
      name: "Notification tap to highlight watched (30 minutes)",
      description: "Of people who tapped a notification, the share who watched a highlight within 30 minutes, by notification type.",
      query: funnel({
        steps: [ev("notification_opened", { label: "Tapped a notification" }), ev("highlight_viewed", { label: "Watched a highlight" })],
        windowMinutes: 30,
        breakdown: "type",
        breakdownAttributionStep: 0,
      }),
    },
    {
      id: "growth.invites-shared",
      name: "Invites shared per week",
      description:
        "Invites athletes actually sent from the share sheet per week, by kind (join: come join the app; challenge: a challenge link). Compare with 'Signups that started from an invite' on the signup dashboard to see how well invites convert.",
      query: trends({ series: [ev("invite_shared", { label: "Invites shared", properties: [prop("completed", ["true"])] })], display: "ActionsBar", breakdown: "invite_kind" }),
    },
  ],
};

/** @type {readonly DashboardDef[]} */
export const DASHBOARDS = Object.freeze([pulse, signup, arena, film, growth]);
