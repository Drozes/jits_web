import * as Sentry from "@sentry/react-native";
import Constants from "expo-constants";
import { darkTokens as t } from "../tokens";

const processEnv: Record<string, string | undefined> =
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env ?? {};

// Prefer the value baked into the manifest by app.config.js (reliable in
// release/TestFlight bundles), then fall back to the EXPO_PUBLIC_* env (local
// dev). Mirrors lib/env.ts: relying on EXPO_PUBLIC_* inlining alone silently
// dropped the value from release builds before.
const extra = Constants.expoConfig?.extra ?? {};
const dsn =
  (extra.SENTRY_DSN as string | undefined) ?? processEnv.EXPO_PUBLIC_SENTRY_DSN;
const appEnv =
  (extra.APP_ENV as string | undefined) ??
  processEnv.EXPO_PUBLIC_APP_ENV ??
  "development";

let initialized = false;

/** Tag prefixes that mark a funnel telemetry event (playback, upload, timekeeper mode: `lib/match-flow/timekeeper-telemetry.ts`, the stories viewer: `components/highlight-viewer/transition/viewer-closed-telemetry.ts`). */
const TELEMETRY_TAG_PREFIXES = ["video.playback.", "video.upload.", "tk.", "reels."];

/** The stories viewer's guarded-callback errors (`lib/highlight/reel-guard.ts`); the key is repeated here to keep this module free of feature imports. */
const REELS_GUARD_TAG = "reels.guard";

/** Whether an event is a stories viewer guarded-callback error (jits-19w7.3 C4). */
export function isReelsGuardEvent(event: { tags?: Record<string, unknown> }): boolean {
  return !!event.tags && REELS_GUARD_TAG in event.tags;
}

/** False while a screen that must not be captured is focused (Connect Claude, jr_be spec 027). */
let screenCaptureAllowed = true;
/** The feedback form's own option, held while it is turned off, to put back exactly. */
let takeScreenshotBefore: { options: FeedbackFormOptions; value: boolean | undefined } | null = null;
/** The client that already has the attachment stripping listener. */
let strippingClient: unknown = null;

/** `MOBILE_FEEDBACK_INTEGRATION_NAME` of @sentry/react-native, which does not export it. */
const FEEDBACK_INTEGRATION = "MobileFeedback";

interface FeedbackFormOptions {
  enableTakeScreenshot?: boolean;
}

/** Touch and rage tap breadcrumbs carry accessibility labels, which can name a person's computer. */
const TOUCH_CATEGORIES = ["touch", "ui.multiClick"];

/**
 * The floating "Take Screenshot" button (left open by the feedback form on
 * another screen) is hidden while capture is off and shown again after. It
 * pictures the screen whatever the options say. The SDK does not export these
 * from its index, so they come from the file that does, inside a try.
 */
let screenshotButtonHidden = false;

function setScreenshotButtonHidden(hidden: boolean): void {
  try {
    const sdk =
      require("@sentry/react-native/dist/js/feedback/FeedbackFormManager") as typeof import("@sentry/react-native/dist/js/feedback/FeedbackFormManager");
    if (hidden) {
      // Only a showing button: hiding one that was never set up logs a warning.
      if (!sdk.ScreenshotButtonManager.isFormVisible()) return;
      sdk.hideScreenshotButton();
      screenshotButtonHidden = true;
    } else if (screenshotButtonHidden) {
      screenshotButtonHidden = false;
      sdk.showScreenshotButton();
    }
  } catch {
    // Reporting must never break the screen that asked.
  }
}

function withoutPrivateLabels<B extends { category?: string; message?: string; data?: unknown }>(crumb: B): B {
  if (screenCaptureAllowed || !TOUCH_CATEGORIES.includes(crumb.category ?? "")) return crumb;
  return { ...crumb, message: "Touch on a private screen", data: undefined };
}

/**
 * Keep error reporting from picturing the focused screen: call with false when
 * it gains focus and true when it loses it. While false, errors carry no
 * screenshot, the feedback form offers no "Capture this screen", its floating
 * screenshot button is put away, feedback is sent without attachments and
 * touch breadcrumbs carry no labels. Errors and feedback text are still sent.
 * Never throws.
 */
export function setScreenCaptureAllowed(allowed: boolean): void {
  // The flag first: it needs no client, and `beforeScreenshot` reads it.
  screenCaptureAllowed = allowed;
  setScreenshotButtonHidden(!allowed);
  try {
    if (allowed) {
      if (takeScreenshotBefore) takeScreenshotBefore.options.enableTakeScreenshot = takeScreenshotBefore.value;
      takeScreenshotBefore = null;
      return;
    }
    const client = Sentry.getClient();
    if (!client) return;
    // The form reads this object each time it renders.
    const integration = client.getIntegrationByName(FEEDBACK_INTEGRATION) as
      | { options?: FeedbackFormOptions }
      | undefined;
    const options = integration?.options;
    if (options && !takeScreenshotBefore) {
      takeScreenshotBefore = { options, value: options.enableTakeScreenshot };
      options.enableTakeScreenshot = false;
    }
    // A screenshot already in the form (or taken with its floating button) is
    // dropped when sent. Added once per client and inert while allowed.
    if (strippingClient !== client) {
      client.on("beforeSendFeedback", (_feedback, hint) => {
        if (!screenCaptureAllowed && hint) delete (hint as { attachments?: unknown }).attachments;
      });
      strippingClient = client;
    }
  } catch {
    // Reporting must never break the screen that asked.
  }
}

interface ScrubbableEvent {
  exception?: unknown;
  tags?: Record<string, unknown>;
  user?: { id?: string | number } & Record<string, unknown>;
}

/**
 * Funnel telemetry (playback jits-n2im.21, upload jits-n2im.7) is product
 * analytics riding on Sentry, so it carries only the athlete id, never the
 * email, username or name the global scope holds for bug reports (and no IP).
 * Identified by its tags and by having no exception; error events, including
 * the upload abandon exception, are left exactly as they were.
 */
export function scrubTelemetryUser<E extends ScrubbableEvent>(event: E): E {
  // The viewer's guarded-callback errors are scrubbed like telemetry: they
  // are reported automatically, not by the athlete, so they carry the id only.
  if (event.exception && !isReelsGuardEvent(event)) return event;
  const tags = event.tags ?? {};
  const isTelemetry = Object.keys(tags).some((k) => TELEMETRY_TAG_PREFIXES.some((p) => k.startsWith(p)));
  if (!isTelemetry || !event.user) return event;
  const id = event.user.id;
  // `ip_address: null` tells Sentry not to infer it from the connection.
  event.user = (id != null ? { id, ip_address: null } : { ip_address: null }) as E["user"];
  return event;
}

/**
 * On-brand styling for the Sentry feedback form. The app is dark-first (opens
 * dark, defaults to it), so the form is themed dark: Signal Red submit, sharp
 * 4px corners, no shadows.
 */
const FEEDBACK_STYLES = {
  container: { backgroundColor: t.bgPrimary },
  title: { color: t.textPrimary },
  label: { color: t.textTertiary },
  input: {
    backgroundColor: t.bgElevated,
    color: t.textPrimary,
    borderColor: t.borderHairline,
    borderRadius: 4,
  },
  textArea: {
    backgroundColor: t.bgElevated,
    color: t.textPrimary,
    borderColor: t.borderHairline,
    borderRadius: 4,
    minHeight: 120,
  },
  submitButton: { backgroundColor: t.accentCta, borderRadius: 4 },
  submitText: { color: t.textOnAccent },
  cancelButton: { borderColor: t.borderHairlineStrong, borderRadius: 4 },
  cancelText: { color: t.textPrimary },
  screenshotButton: { borderColor: t.borderHairlineStrong, borderRadius: 4 },
  takeScreenshotButton: {
    borderColor: t.borderHairlineStrong,
    borderRadius: 4,
  },
};

/**
 * Initialize Sentry error tracking and the in-app feedback flow. No-ops
 * gracefully when `EXPO_PUBLIC_SENTRY_DSN` is not set, so the app works fine
 * in local development without a DSN.
 *
 * Call once at the top of the root layout, before any component renders. The
 * root layout must also be wrapped in `Sentry.wrap()` for the feedback form
 * (and shake-to-report) to render; `Sentry.wrap` mounts the form provider.
 */
export function initSentry(): void {
  if (initialized) return;
  if (!dsn || dsn === "your-sentry-dsn-here") return;

  Sentry.init({
    dsn,
    environment: appEnv,
    enabled: !__DEV__,
    tracesSampleRate: 0.1,
    beforeSend: (event) => scrubTelemetryUser(event),
    // Attach a screenshot of the screen at the moment an error is captured,
    // except the stories viewer's guarded-callback errors (someone's reel) and
    // while a private screen is focused.
    attachScreenshot: true,
    beforeScreenshot: (event) => screenCaptureAllowed && !isReelsGuardEvent(event),
    beforeBreadcrumb: (crumb) => withoutPrivateLabels(crumb),
    attachStacktrace: true,
    integrations: (integrations) => [
      ...integrations,
      Sentry.feedbackIntegration({
        // Shake the device on any screen to open the feedback form. iOS uses
        // UIKit motion detection, Android the accelerometer; no permissions and
        // no expo-sensors needed.
        enableShakeToReport: true,
        // "Capture this screen" button: snapshots what the user is looking at
        // and attaches it to the report.
        enableTakeScreenshot: true,
        showBranding: false,
        showName: true,
        showEmail: true,
        isNameRequired: false,
        isEmailRequired: false,
        // Name/email prefill comes from the Sentry user scope (set by
        // setSentryUser()); the form reads `_getUser()` directly. We do NOT
        // pass `useSentryUser` here: in 8.11.1 its values are used verbatim, so
        // `{ email: "email" }` would prefill the literal string "email".
        colorScheme: "dark",
        formTitle: "Report a bug",
        messageLabel: "What happened?",
        messagePlaceholder:
          "What went wrong, and what did you expect instead?",
        submitButtonLabel: "Send feedback",
        cancelButtonLabel: "Cancel",
        addScreenshotButtonLabel: "Attach a screenshot",
        captureScreenshotButtonLabel: "Capture this screen",
        removeScreenshotButtonLabel: "Remove screenshot",
        successMessageText: "Thanks, we got it.",
        styles: FEEDBACK_STYLES,
      }),
    ],
  });

  initialized = true;
}

/** Whether Sentry is live (a real DSN was provided and init ran). */
export function isSentryEnabled(): boolean {
  return initialized;
}

/** Open the Sentry feedback form. No-ops when Sentry is not initialized. */
export function showFeedback(): void {
  if (!initialized) return;
  Sentry.showFeedbackForm();
}

/**
 * Attribute errors and feedback to the signed-in athlete so reports are
 * actionable, and so the feedback form prefills name/email. No-ops when Sentry
 * is not initialized.
 */
export function setSentryUser(user: {
  id: string;
  email?: string;
  username?: string;
}): void {
  if (!initialized) return;
  // `username` is Sentry's standard attribution/search field; `name` is what the
  // feedback form reads to prefill the Name input (it falls back to the scope
  // user's `name`, which the Sentry User type allows via its index signature).
  Sentry.setUser({
    id: user.id,
    email: user.email,
    username: user.username,
    name: user.username,
  });
}

/**
 * Clear the attributed user on sign-out. No-ops when Sentry is not initialized.
 */
export function clearSentryUser(): void {
  if (!initialized) return;
  Sentry.setUser(null);
}

/**
 * Set a searchable tag on the global Sentry scope, so every event from this
 * launch carries it. Safe to call before init; the call is dropped.
 *
 * For facts about the BUILD rather than about one error: the things you
 * want to filter and group by in the Sentry UI, not read off a single
 * stack trace.
 */
export function setSentryTag(key: string, value: string): void {
  if (!initialized) return;
  Sentry.setTag(key, value);
}

/**
 * Report an error to Sentry. Safe to call even when Sentry is not
 * initialized; the call is silently dropped. `tags` make the event
 * searchable (for example the stories viewer's `reels.guard`).
 */
export function captureException(
  error: unknown,
  context?: Record<string, unknown>,
  tags?: Record<string, string>,
): void {
  if (!initialized) return;

  if (!context && !tags) {
    Sentry.captureException(error);
    return;
  }
  Sentry.captureException(error, { ...(context ? { extra: context } : {}), ...(tags ? { tags } : {}) });
}

/**
 * Leave a breadcrumb on the current scope: attached to the next event this
 * launch sends, never sent on its own. Safe to call before init.
 */
export function addBreadcrumb(crumb: {
  category: string;
  message: string;
  level?: "debug" | "info" | "warning" | "error";
  data?: Record<string, unknown>;
}): void {
  if (!initialized) return;
  Sentry.addBreadcrumb({ level: "info", ...crumb });
}

/**
 * Send one non-exception event (a funnel outcome such as an upload that
 * landed). Safe to call before init; the call is dropped.
 */
export function captureMessage(
  message: string,
  options: { level?: "info" | "warning" | "error"; tags?: Record<string, string>; extra?: Record<string, unknown> } = {},
): void {
  if (!initialized) return;
  Sentry.captureMessage(message, {
    level: options.level ?? "info",
    tags: options.tags,
    extra: options.extra,
  });
}
