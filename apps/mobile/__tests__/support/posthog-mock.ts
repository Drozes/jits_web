/**
 * A spy stand-in for `posthog-react-native` used by the analytics wrapper
 * suites: `jest.mock("posthog-react-native", () => require("../../support/posthog-mock").posthogModule())`.
 * Each constructed client is recorded on `__instances`. Ids behave like the
 * SDK's: identify moves the distinct id off the anonymous id, reset mints a
 * new anonymous id and makes it the distinct id again.
 */
export type MockPostHogClient = {
  key: string;
  options: Record<string, unknown>;
  distinctId: string;
  anonymousId: string;
  ready: jest.Mock;
  capture: jest.Mock;
  screen: jest.Mock;
  identify: jest.Mock;
  reset: jest.Mock;
  register: jest.Mock;
  unregister: jest.Mock;
  flush: jest.Mock;
  getDistinctId: () => string;
  getAnonymousId: () => string;
};

export function posthogModule() {
  const instances: MockPostHogClient[] = [];
  let anonCounter = 0;
  const behaviour: {
    throwOnConstruct: boolean;
    /** A distinct id restored from storage (a cold start after a previous identify). */
    persistedDistinctId: string | null;
    /** Replaces ready() for the next constructed client. */
    ready: (() => Promise<void>) | null;
  } = { throwOnConstruct: false, persistedDistinctId: null, ready: null };

  function MockPostHog(this: MockPostHogClient, key: string, options: Record<string, unknown>) {
    if (behaviour.throwOnConstruct) throw new Error("construct failed");
    anonCounter += 1;
    this.key = key;
    this.options = options;
    this.anonymousId = `anon-${anonCounter}`;
    this.distinctId = behaviour.persistedDistinctId ?? this.anonymousId;
    this.ready = jest.fn(behaviour.ready ?? (() => Promise.resolve()));
    this.capture = jest.fn();
    this.screen = jest.fn(() => Promise.resolve());
    this.identify = jest.fn((id: string) => {
      this.distinctId = id;
    });
    this.reset = jest.fn(() => {
      anonCounter += 1;
      this.anonymousId = `anon-${anonCounter}`;
      this.distinctId = this.anonymousId;
    });
    this.register = jest.fn(() => Promise.resolve());
    this.unregister = jest.fn(() => Promise.resolve());
    this.flush = jest.fn(() => Promise.resolve());
    this.getDistinctId = () => this.distinctId;
    this.getAnonymousId = () => this.anonymousId;
    instances.push(this);
  }

  return {
    __esModule: true,
    default: MockPostHog,
    PostHog: MockPostHog,
    __instances: instances,
    __behaviour: behaviour,
  };
}

type PosthogMockModule = ReturnType<typeof posthogModule>;

/** The mocked module's recorded clients and switches. */
export function posthogMock(): PosthogMockModule {
  return jest.requireMock("posthog-react-native") as PosthogMockModule;
}
