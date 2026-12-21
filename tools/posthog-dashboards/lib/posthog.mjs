// PostHog REST client and credential loading. The personal API key is sent only in the
// Authorization header, never in a URL, and is never printed, logged or written to a file;
// HTTP error text is scrubbed of it before it reaches an Error message.

import { spawnSync } from "node:child_process";

export const HOST = "https://us.posthog.com";
export const KEYCHAIN = { key: "elo-posthog-personal-key", project: "elo-posthog-project-id", account: "elo" };
/** Personal API keys look like `phx_` plus letters and digits. */
export const KEY_RE = /^phx_[A-Za-z0-9_-]{8,}$/;
export const PROJECT_RE = /^[0-9]{1,12}$/;

/**
 * Keychain lookup: the item `auth` writes (service + account "elo") first, then any item
 * with that service name. Empty string when absent or not on macOS.
 */
export function readKeychain(service, { spawn = spawnSync, platform = process.platform } = {}) {
  if (platform !== "darwin") return "";
  for (const args of [
    ["find-generic-password", "-s", service, "-a", KEYCHAIN.account, "-w"],
    ["find-generic-password", "-s", service, "-w"],
  ]) {
    const r = spawn("security", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    if (r.status === 0 && String(r.stdout ?? "").trim()) return String(r.stdout).trim();
  }
  return "";
}

/**
 * The key (env POSTHOG_PERSONAL_API_KEY, else Keychain) and the project id (--project, else
 * env POSTHOG_PROJECT_ID, else Keychain). Returns { key, projectId, missing } where missing
 * lists what is absent; throws a generic Error when a value is malformed.
 */
export function loadCredentials({ env = process.env, keychain = readKeychain, project } = {}) {
  const key = String(env.POSTHOG_PERSONAL_API_KEY || keychain(KEYCHAIN.key) || "").trim();
  const projectId = String(project || env.POSTHOG_PROJECT_ID || keychain(KEYCHAIN.project) || "").trim();
  if (key && !KEY_RE.test(key)) throw new Error("The PostHog personal API key is malformed (it should start with phx_).");
  if (projectId && !PROJECT_RE.test(projectId)) throw new Error("The PostHog project id must be a number (Settings, Project, Project ID).");
  const missing = [];
  if (!key) missing.push("key");
  if (!projectId) missing.push("project");
  return { key, projectId, missing };
}

export class PostHogError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export class PostHogClient {
  /**
   * @param {{ key: string, projectId: string, host?: string, fetch?: typeof fetch,
   *           sleep?: (ms:number)=>Promise<void>, maxRetries?: number }} opts
   */
  constructor({ key, projectId, host = HOST, fetch: f = globalThis.fetch, sleep, maxRetries = 4 }) {
    this.key = key;
    this.projectId = projectId;
    this.host = host;
    this.fetch = f;
    this.sleep = sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.maxRetries = maxRetries;
    this.writeCount = 0;
  }

  scrub(text) {
    return String(text ?? "").split(this.key).join("<key>").slice(0, 300);
  }

  /** One request with retries: 429 always backs off; 5xx retries GET and PATCH, never POST. */
  async request(method, path, body) {
    const url = `${this.host}${path}`;
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await this.fetch(url, {
          method,
          headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json", Accept: "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch {
        if (method !== "POST" && attempt < this.maxRetries) {
          await this.sleep(500 * 2 ** attempt);
          continue;
        }
        throw new PostHogError(`Could not reach PostHog (${method} ${path}).`, 0);
      }
      const retryable = res.status === 429 || (res.status >= 500 && method !== "POST");
      if (retryable && attempt < this.maxRetries) {
        const after = Number(res.headers?.get?.("retry-after"));
        await this.sleep(Number.isFinite(after) && after > 0 ? after * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      const text = await res.text();
      if (!res.ok) throw new PostHogError(`PostHog ${method} ${path} failed with ${res.status}: ${this.scrub(text)}`, res.status);
      if (method !== "GET") this.writeCount++;
      return text ? JSON.parse(text) : null;
    }
  }

  /** Every page of a list endpoint (DRF `results` + `next`). */
  async list(path) {
    const out = [];
    let next = `${path}${path.includes("?") ? "&" : "?"}limit=100`;
    while (next) {
      const page = await this.request("GET", next);
      out.push(...(page?.results ?? []));
      next = page?.next ? new URL(page.next).pathname + new URL(page.next).search : null;
    }
    return out;
  }

  project() {
    return this.request("GET", `/api/projects/${this.projectId}/`);
  }
  listDashboards() {
    return this.list(`/api/projects/${this.projectId}/dashboards/`);
  }
  listInsights() {
    return this.list(`/api/projects/${this.projectId}/insights/?saved=true`);
  }
  createDashboard(payload) {
    return this.request("POST", `/api/projects/${this.projectId}/dashboards/`, payload);
  }
  updateDashboard(id, payload) {
    return this.request("PATCH", `/api/projects/${this.projectId}/dashboards/${id}/`, payload);
  }
  createInsight(payload) {
    return this.request("POST", `/api/projects/${this.projectId}/insights/`, payload);
  }
  updateInsight(id, payload) {
    return this.request("PATCH", `/api/projects/${this.projectId}/insights/${id}/`, payload);
  }
}
