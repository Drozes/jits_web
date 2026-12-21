// A fake PostHog REST API (fetch-shaped) for the sync, CLI and auth tests. Nothing here talks
// to the network.

export const KEY = "phx_testKEY0123456789abcdefABCDEF";
export const PROJECT = "4242";

/**
 * @param {{ dashboards?: object[], insights?: object[], key?: string, project?: string,
 *           failOn?: (method: string, path: string) => number | null, pageSize?: number }} [opts]
 */
export function fakePostHog({ dashboards = [], insights = [], key = KEY, project = PROJECT, failOn = () => null, pageSize = 100 } = {}) {
  const state = { dashboards: dashboards.map((d) => ({ ...d })), insights: insights.map((i) => ({ ...i })), nextId: 1000 };
  const calls = [];
  const reply = (status, body) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => null }, text: async () => (body === undefined ? "" : JSON.stringify(body)) });
  const page = (items, url) => {
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const slice = items.slice(offset, offset + pageSize);
    const more = offset + pageSize < items.length;
    const next = more ? `https://us.posthog.com${url.pathname}?limit=${pageSize}&offset=${offset + pageSize}` : null;
    return { results: slice, next };
  };

  const fetch = async (raw, init = {}) => {
    const url = new URL(String(raw));
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: url.pathname, search: url.search, auth: init.headers?.Authorization, body });
    const failed = failOn(method, url.pathname);
    if (failed) return reply(failed, { detail: `boom ${init.headers?.Authorization}` });
    if (init.headers?.Authorization !== `Bearer ${key}`) return reply(401, { detail: "Invalid personal API key." });
    const base = `/api/projects/${project}`;
    if (!url.pathname.startsWith(`${base}/`)) return reply(403, { detail: "no access" });
    const rest = url.pathname.slice(base.length);
    if (rest === "/" && method === "GET") return reply(200, { id: Number(project), name: "ELO RATED" });
    const m = rest.match(/^\/(dashboards|insights)\/(?:(\d+)\/)?$/);
    if (!m) return reply(404, { detail: "not found" });
    const [, kind, id] = m;
    const list = state[kind];
    if (method === "DELETE") throw new Error("the tool must never delete");
    if (!id && method === "GET") return reply(200, page(list, url));
    if (!id && method === "POST") {
      const item = { id: state.nextId++, ...body, ...(kind === "insights" ? { dashboards: body.dashboards ?? [] } : {}) };
      list.push(item);
      return reply(201, item);
    }
    const item = list.find((x) => x.id === Number(id));
    if (!item) return reply(404, { detail: "not found" });
    if (method === "PATCH") {
      Object.assign(item, body);
      return reply(200, item);
    }
    if (method === "GET") return reply(200, item);
    return reply(405, {});
  };
  return { fetch, calls, state };
}

/** Capture CLI output. */
export function capture() {
  const lines = { out: [], err: [] };
  return { lines, stdout: (s) => lines.out.push(s), stderr: (s) => lines.err.push(s), text: () => [...lines.out, ...lines.err].join("\n") };
}

export const noKeychain = () => "";
export const sleep = async () => {};
