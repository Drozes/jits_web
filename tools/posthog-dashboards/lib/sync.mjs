// Desired state (from lib/definitions.mjs), the plan against what PostHog has, and apply.
//
// Ownership: every dashboard and insight this tool creates carries a marker line at the end
// of its description, "Managed in code: <id>". Only items with that marker are ever updated,
// and nothing is ever deleted: an item whose id left the code is reported and left in place.

import { buildInsightQuery } from "./query.mjs";

export const MARKER_PREFIX = "Managed in code: ";
const MARKER_RE = /Managed in code: ([a-z0-9][a-z0-9.-]*)\s*$/;
export const INCLUDE_INTERNAL_SUFFIX = { id: ".all", name: " (including internal and test accounts)" };

export function withMarker(description, id) {
  return `${description}\n\n${MARKER_PREFIX}${id}`;
}

/** The managed id in a description, or null. */
export function markerOf(description) {
  const m = MARKER_RE.exec(String(description ?? ""));
  return m ? m[1] : null;
}

/**
 * The payloads to send. `includeInternal` builds the variant without the internal filter,
 * as separate dashboards (ids end in ".all") so it never touches the filtered ones.
 */
export function buildDesired(dashboards, { includeInternal = false } = {}) {
  const sfx = includeInternal ? INCLUDE_INTERNAL_SUFFIX : { id: "", name: "" };
  return dashboards.map((d) => {
    const id = `dash.${d.id}${sfx.id}`;
    return {
      id,
      payload: { name: `${d.name}${sfx.name}`, description: withMarker(d.description, id), pinned: !includeInternal },
      insights: d.insights.map((i) => {
        const iid = `${i.id}${sfx.id}`;
        return { id: iid, payload: { name: i.name, description: withMarker(i.description, iid), query: buildInsightQuery(i.query, { includeInternal }) } };
      }),
    };
  });
}

/** True when every key of `want` equals `have` (recursively); `have` may carry extra keys. */
export function isSubset(want, have) {
  if (Array.isArray(want)) return Array.isArray(have) && have.length === want.length && want.every((w, i) => isSubset(w, have[i]));
  if (want && typeof want === "object") return !!have && typeof have === "object" && Object.entries(want).every(([k, v]) => isSubset(v, have[k]));
  return want === have;
}

function indexManaged(items, warnings, kind) {
  const byId = new Map();
  for (const item of items) {
    if (item.deleted) continue;
    const id = markerOf(item.description);
    if (!id) continue;
    if (byId.has(id)) {
      const keep = byId.get(id).id < item.id ? byId.get(id) : item;
      warnings.push(`Two ${kind}s carry "${MARKER_PREFIX}${id}" (ids ${byId.get(id).id} and ${item.id}); using ${keep.id}. Delete the other one by hand if it is a copy.`);
      byId.set(id, keep);
    } else byId.set(id, item);
  }
  return byId;
}

/**
 * Compare desired with remote. `remote` is null when there are no credentials: then every
 * entry is a "create" and the plan is offline.
 * @returns {{ offline: boolean, actions: object[], orphans: object[], warnings: string[] }}
 */
export function planSync(desired, remote) {
  const warnings = [];
  const actions = [];
  const dashById = remote ? indexManaged(remote.dashboards, warnings, "dashboard") : new Map();
  const insightById = remote ? indexManaged(remote.insights, warnings, "insight") : new Map();
  const wantedIds = new Set();

  for (const d of desired) {
    wantedIds.add(d.id);
    const have = dashById.get(d.id);
    const dashChanged = have && (have.name !== d.payload.name || have.description !== d.payload.description);
    actions.push({ type: "dashboard", op: !have ? "create" : dashChanged ? "update" : "unchanged", id: d.id, remoteId: have?.id ?? null, payload: d.payload });
    for (const i of d.insights) {
      wantedIds.add(i.id);
      const hi = insightById.get(i.id);
      let op = "create";
      let onDashboard = false;
      if (hi) {
        onDashboard = !!have && (hi.dashboards ?? []).includes(have.id);
        const same = hi.name === i.payload.name && hi.description === i.payload.description && isSubset(i.payload.query, hi.query);
        op = same && onDashboard ? "unchanged" : "update";
      }
      actions.push({ type: "insight", op, id: i.id, dashboard: d.id, remoteId: hi?.id ?? null, existingDashboards: hi?.dashboards ?? [], onDashboard, payload: i.payload });
    }
  }

  const orphans = [];
  for (const [id, item] of [...dashById, ...insightById]) {
    if (!wantedIds.has(id)) orphans.push({ id, remoteId: item.id, name: item.name });
  }
  return { offline: !remote, actions, orphans, warnings };
}

/** Read the managed state from PostHog (read-only). */
export async function readRemote(client) {
  const [dashboards, insights] = await Promise.all([client.listDashboards(), client.listInsights()]);
  return { dashboards, insights };
}

/**
 * Execute a plan's create/update actions in order (dashboards before their insights).
 * An insight keeps any dashboards it was added to by hand: ours is added, none removed.
 */
export async function applyPlan(plan, client, { log = () => {} } = {}) {
  if (plan.offline) throw new Error("Cannot apply an offline plan.");
  const dashRemote = new Map();
  for (const a of plan.actions) {
    if (a.type === "dashboard") {
      if (a.op === "create") {
        const made = await client.createDashboard(a.payload);
        dashRemote.set(a.id, made.id);
        log(`created dashboard ${a.payload.name} (#${made.id})`);
      } else {
        dashRemote.set(a.id, a.remoteId);
        if (a.op === "update") {
          await client.updateDashboard(a.remoteId, { name: a.payload.name, description: a.payload.description });
          log(`updated dashboard ${a.payload.name} (#${a.remoteId})`);
        }
      }
      continue;
    }
    if (a.op === "unchanged") continue;
    const dashId = dashRemote.get(a.dashboard);
    const dashboards = [...new Set([...(a.existingDashboards ?? []), dashId])];
    if (a.op === "create") {
      const made = await client.createInsight({ ...a.payload, dashboards: [dashId] });
      log(`created insight ${a.payload.name} (#${made.id})`);
    } else {
      await client.updateInsight(a.remoteId, { ...a.payload, dashboards });
      log(`updated insight ${a.payload.name} (#${a.remoteId})`);
    }
  }
}

/** Human-readable plan. */
export function formatPlan(plan, { projectId } = {}) {
  const lines = [];
  lines.push(plan.offline ? "PostHog dashboards plan (offline: no credentials, nothing was read from PostHog)" : `PostHog dashboards plan for project ${projectId}`);
  const count = (op) => plan.actions.filter((a) => a.op === op).length;
  lines.push(`  ${count("create")} to create, ${count("update")} to update, ${count("unchanged")} unchanged`);
  for (const a of plan.actions) {
    const label = a.type === "dashboard" ? `\n[${a.op}] DASHBOARD ${a.payload.name}` : `  [${a.op}] ${a.payload.name}  (${a.id}, ${a.payload.query.source.kind})`;
    lines.push(label);
  }
  if (plan.orphans.length) {
    lines.push("\nManaged items no longer in code (left in place, never deleted):");
    for (const o of plan.orphans) lines.push(`  ${o.id}: ${o.name} (#${o.remoteId})`);
  }
  for (const w of plan.warnings) lines.push(`WARNING: ${w}`);
  return lines.join("\n");
}
