/**
 * No screen capture by error reporting while a private screen is focused
 * (jr_be spec 027, amendment 3): `setScreenCaptureAllowed` over the real
 * `initSentry` options and `@sentry/core`'s real `captureFeedback`.
 *
 * Source: lib/error-tracking/sentry.ts
 */
import * as fs from "fs";
import * as path from "path";
import { captureFeedback } from "@sentry/core";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: { SENTRY_DSN: "https://key@example.ingest.sentry.io/1" } } },
}));

interface Options {
  beforeSend: (event: unknown) => unknown;
  beforeScreenshot: (event: { tags?: Record<string, unknown> }) => boolean;
  beforeBreadcrumb: (crumb: Record<string, unknown>) => Record<string, unknown>;
  integrations: (defaults: unknown[]) => unknown[];
}

type Listener = (feedback: unknown, hint?: Record<string, unknown>) => void;

const MANAGER = "@sentry/react-native/dist/js/feedback/FeedbackFormManager";

function load(
  over: {
    client?: "missing" | "throws";
    integration?: "missing";
    takeScreenshot?: boolean;
    button?: "showing" | "throws";
  } = {},
) {
  // The SDK's floating "Take Screenshot" button, as its manager tracks it.
  let buttonVisible = over.button === "showing";
  const button = {
    visible: () => buttonVisible,
    hide: jest.fn(() => {
      buttonVisible = false;
    }),
    show: jest.fn(() => {
      buttonVisible = true;
    }),
  };
  let init!: Options;
  const form = { name: "MobileFeedback", options: { enableTakeScreenshot: over.takeScreenshot ?? true } };
  const listeners: Listener[] = [];
  const client = {
    getIntegrationByName: jest.fn((name: string) =>
      over.integration !== "missing" && name === "MobileFeedback" ? form : undefined,
    ),
    on: jest.fn((hook: string, listener: Listener) => {
      if (hook === "beforeSendFeedback") listeners.push(listener);
    }),
    emit: (_hook: string, feedback: unknown, hint?: Record<string, unknown>) =>
      listeners.forEach((l) => l(feedback, hint)),
  };
  let sentry!: typeof import("@/lib/error-tracking/sentry");
  // The manager is asked for on each call, after this function returns.
  jest.resetModules();
  jest.isolateModules(() => {
    jest.doMock("@sentry/react-native", () => ({
      init: (options: Options) => (init = options),
      feedbackIntegration: () => form,
      getClient: () => {
        if (over.client === "throws") throw new Error("boom");
        return over.client === "missing" ? undefined : client;
      },
    }));
    jest.doMock(MANAGER, () => ({
      ScreenshotButtonManager: {
        isFormVisible: () => {
          if (over.button === "throws") throw new Error("moved");
          return buttonVisible;
        },
      },
      hideScreenshotButton: button.hide,
      showScreenshotButton: button.show,
    }));
    sentry = require("@/lib/error-tracking/sentry");
  });
  sentry.initSentry();
  init.integrations([]);

  /** What the form does on submit, through the SDK's own function. */
  const sendFeedback = () => {
    const captureEvent = jest.fn();
    captureFeedback(
      { message: "it broke" },
      { attachments: [{ filename: "shot.png", data: new Uint8Array([1]) }] },
      { getClient: () => client, captureEvent } as never,
    );
    return captureEvent.mock.calls[0] as [{ contexts: { feedback: { message: string } } }, Record<string, unknown>];
  };
  return { sentry, init, form, client, listeners, sendFeedback, button };
}

const ERROR = { exception: { values: [] }, tags: {} };
const REELS = { exception: { values: [] }, tags: { "reels.guard": "player" } };
const touch = () => ({
  category: "touch",
  message: "Touch event within element: Disconnect Test Mac",
  data: { path: [{ label: "Disconnect Test Mac" }] },
});

describe("setScreenCaptureAllowed", () => {
  it("changes nothing until a screen asks", () => {
    const { init, form, client, sendFeedback } = load();
    expect(init.beforeScreenshot(ERROR)).toBe(true);
    expect(init.beforeScreenshot(REELS)).toBe(false);
    expect(init.beforeBreadcrumb(touch())).toEqual(touch());
    expect(form.options.enableTakeScreenshot).toBe(true);
    expect(client.on).not.toHaveBeenCalled();
    expect(sendFeedback()[1].attachments).toHaveLength(1);
  });

  it("on focus: no screenshot, no capture button, no attachment, no touch labels", () => {
    const { sentry, init, form, sendFeedback } = load();
    sentry.setScreenCaptureAllowed(false);
    expect(init.beforeScreenshot(ERROR)).toBe(false);
    expect(init.beforeScreenshot(REELS)).toBe(false);
    expect(form.options.enableTakeScreenshot).toBe(false);
    const [event, hint] = sendFeedback();
    expect(hint.attachments).toBeUndefined();
    // The feedback itself still goes.
    expect(event.contexts.feedback.message).toBe("it broke");
    for (const category of ["touch", "ui.multiClick"]) {
      expect(JSON.stringify(init.beforeBreadcrumb({ ...touch(), category }))).not.toContain("Test Mac");
    }
    const rpc = { category: "fetch", message: "POST staff_link_status", data: { status_code: 200 } };
    expect(init.beforeBreadcrumb(rpc)).toEqual(rpc);
  });

  it("still sends the error itself", () => {
    const { sentry, init } = load();
    sentry.setScreenCaptureAllowed(false);
    const event = { exception: { values: [{ type: "Error" }] }, user: { id: "a" } };
    expect(init.beforeSend(event)).toBe(event);
  });

  it("on blur or unmount: everything back as it was", () => {
    const { sentry, init, form, sendFeedback } = load();
    sentry.setScreenCaptureAllowed(false);
    sentry.setScreenCaptureAllowed(true);
    expect(init.beforeScreenshot(ERROR)).toBe(true);
    expect(init.beforeScreenshot(REELS)).toBe(false);
    expect(form.options.enableTakeScreenshot).toBe(true);
    expect(sendFeedback()[1].attachments).toHaveLength(1);
    expect(init.beforeBreadcrumb(touch())).toEqual(touch());
  });

  it("restores the option it found, after repeated calls, and listens once", () => {
    const off = load({ takeScreenshot: false });
    off.sentry.setScreenCaptureAllowed(false);
    off.sentry.setScreenCaptureAllowed(true);
    expect(off.form.options.enableTakeScreenshot).toBe(false);

    const { sentry, form, listeners } = load();
    sentry.setScreenCaptureAllowed(false);
    sentry.setScreenCaptureAllowed(false);
    sentry.setScreenCaptureAllowed(true);
    expect(form.options.enableTakeScreenshot).toBe(true);
    sentry.setScreenCaptureAllowed(false);
    expect(form.options.enableTakeScreenshot).toBe(false);
    expect(listeners).toHaveLength(1);
  });

  it("puts the floating screenshot button away and shows it again after", () => {
    const { sentry, button } = load({ button: "showing" });
    sentry.setScreenCaptureAllowed(false);
    expect(button.visible()).toBe(false);
    sentry.setScreenCaptureAllowed(false);
    sentry.setScreenCaptureAllowed(true);
    expect(button.visible()).toBe(true);
    // Once: a later blur must not bring back what the athlete has closed since.
    button.hide();
    sentry.setScreenCaptureAllowed(true);
    expect(button.visible()).toBe(false);
    expect(button.show).toHaveBeenCalledTimes(1);
  });

  it("leaves the floating button alone when it was not showing", () => {
    const { sentry, button } = load();
    sentry.setScreenCaptureAllowed(false);
    sentry.setScreenCaptureAllowed(true);
    expect(button.hide).not.toHaveBeenCalled();
    expect(button.show).not.toHaveBeenCalled();
  });

  it("hides the button even with no client, and survives a manager that throws", () => {
    const missing = load({ button: "showing", client: "missing" });
    missing.sentry.setScreenCaptureAllowed(false);
    expect(missing.button.visible()).toBe(false);

    const { sentry, form, init } = load({ button: "throws" });
    expect(() => sentry.setScreenCaptureAllowed(false)).not.toThrow();
    // The rest of the protection still applies.
    expect(form.options.enableTakeScreenshot).toBe(false);
    expect(init.beforeScreenshot(ERROR)).toBe(false);
    expect(() => sentry.setScreenCaptureAllowed(true)).not.toThrow();
  });

  it.each([
    ["the client is missing", { client: "missing" as const }],
    ["the SDK throws", { client: "throws" as const }],
    ["the feedback integration is missing", { integration: "missing" as const }],
  ])("never throws when %s, and errors still carry no screenshot", (_case, over) => {
    const { sentry, init, form } = load(over);
    expect(() => sentry.setScreenCaptureAllowed(false)).not.toThrow();
    expect(init.beforeScreenshot(ERROR)).toBe(false);
    expect(() => sentry.setScreenCaptureAllowed(true)).not.toThrow();
    expect(init.beforeScreenshot(ERROR)).toBe(true);
    expect(form.options.enableTakeScreenshot).toBe(true);
  });

  it("still strips attachments when only the feedback integration is missing", () => {
    const { sentry, sendFeedback } = load({ integration: "missing" });
    sentry.setScreenCaptureAllowed(false);
    expect(sendFeedback()[1].attachments).toBeUndefined();
  });
});

/** Read from the installed SDK: an upgrade that moves these must fail here. */
describe("the installed @sentry/react-native", () => {
  const sdk = (file: string) =>
    fs.readFileSync(path.join(path.dirname(require.resolve("@sentry/react-native/package.json")), "dist/js", file), "utf8");

  it("names the feedback integration and reads its option as this code expects", () => {
    expect(sdk("feedback/integration.js")).toContain("MOBILE_FEEDBACK_INTEGRATION_NAME = 'MobileFeedback'");
    expect(sdk("feedback/FeedbackForm.js")).toContain("config.enableTakeScreenshot && !this.state.attachmentUri");
    expect(sdk("feedback/FeedbackFormProvider.js")).toContain("getFeedbackOptions()");
  });

  it("shows and hides its floating screenshot button through this file", () => {
    const manager = sdk("feedback/FeedbackFormManager.js");
    for (const name of ["showScreenshotButton", "hideScreenshotButton", "ScreenshotButtonManager", "isFormVisible()"]) {
      expect(manager).toContain(name);
    }
    // The form's button and the floating one go through the same manager.
    expect(sdk("feedback/FeedbackForm.js")).toContain("showScreenshotButton()");
    expect(sdk("feedback/ScreenshotButton.js")).toContain("hideScreenshotButton()");
    expect(sdk("feedback/FeedbackFormProvider.js")).toContain("ScreenshotButtonManager.initialize(");
    // Still not exported from the index: if it is one day, import it from there.
    expect(sdk("index.js")).not.toContain("showScreenshotButton");
  });

  it("asks beforeScreenshot before picturing an error, and files touches as these categories", () => {
    expect(sdk("integrations/screenshot.js")).toContain("beforeScreenshot");
    expect(sdk("touchevents.js")).toContain("DEFAULT_BREADCRUMB_CATEGORY = 'touch'");
    expect(sdk("ragetap.js")).toContain("category: 'ui.multiClick'");
  });
});
