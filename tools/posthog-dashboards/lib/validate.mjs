// Checks every definition before anything is printed or sent: unique ids, plain-language
// text, a known query shape, the internal filter, and only events and properties that exist
// in the app's catalog (lib/catalog.mjs). Used by the CLI and by the tests.

import { PERSON_PROPERTIES, SUPER_PROPERTIES } from "./catalog.mjs";
import { hasInternalFilter } from "./filters.mjs";
import { QUERY_KINDS } from "./query.mjs";

const ID_RE = /^[a-z0-9]+(\.[a-z0-9-]+)+$/;

// PostHog stores insight and dashboard names, and insight descriptions, in 400-character
// columns and answers a longer value with 400 "max_length". Dashboard descriptions are not
// documented as capped, so the same limit is applied to be safe. The check runs on the
// payloads, so it counts the "Managed in code: <id>" marker and any ".all" suffix.
export const POSTHOG_MAX_LENGTH = Object.freeze({ name: 400, description: 400 });

/** Problems when a payload's name or description is longer than PostHog accepts. */
export function lengthProblems(where, payload) {
  const problems = [];
  for (const [field, max] of Object.entries(POSTHOG_MAX_LENGTH)) {
    const len = String(payload?.[field] ?? "").length;
    if (len > max) problems.push(`${where}: ${field} is ${len} characters as stored (marker included); PostHog allows ${max}`);
  }
  return problems;
}
const DASHES_RE = /[\u2014\u2015]/;

/** Every EventsNode in a query (series, funnel steps, inside GroupNodes). */
export function eventNodes(source) {
  const nodes = [];
  const walk = (n) => {
    if (!n) return;
    if (n.kind === "GroupNode") n.nodes.forEach(walk);
    else if (n.kind === "EventsNode") nodes.push(n);
  };
  (source.series ?? []).forEach(walk);
  return nodes;
}

/** Events a query uses, including retention entities. */
export function eventsOf(source) {
  const names = eventNodes(source).map((n) => n.event);
  if (source.kind === "RetentionQuery") names.push(source.retentionFilter.targetEntity.id, source.retentionFilter.returningEntity.id);
  return names;
}

function eventsOfStep(q, index) {
  const s = q.series[index];
  if (!s) return [];
  return s.kind === "GroupNode" ? s.nodes.map((n) => n.event) : [s.event];
}

function breakdownProps(source) {
  const b = source.breakdownFilter;
  if (!b) return [];
  if (b.breakdowns) return b.breakdowns.map((x) => ({ key: x.property, type: x.type }));
  return [{ key: b.breakdown, type: b.breakdown_type }];
}

// A retention grid is week by week (cumulative: false: the share active in that particular
// week) or cumulative (the share active in that week or any later one). The description must
// say which, so a reader never takes one for the other.
export const RETENTION_WORDING = Object.freeze({
  weekByWeek: "that particular week",
  cumulative: /\bor (?:a |any )?later\b/i,
});

/** Problems when a retention insight's description does not match its cumulative flag. */
export function retentionWordingProblems(where, description, retentionFilter) {
  const text = String(description ?? "");
  const saysWeekByWeek = text.includes(RETENTION_WORDING.weekByWeek);
  const saysCumulative = RETENTION_WORDING.cumulative.test(text);
  if (retentionFilter?.cumulative === true) {
    return saysCumulative && !saysWeekByWeek ? [] : [`${where}: cumulative retention must say "that week or a later one", not "that particular week"`];
  }
  return saysWeekByWeek && !saysCumulative ? [] : [`${where}: week-by-week retention (cumulative: false) must say "that particular week" and not "or a later one"`];
}

/**
 * @param {readonly object[]} dashboards definitions (lib/definitions.mjs)
 * @param {readonly object[]} desired output of buildDesired (payloads)
 * @param {{ events: Record<string, string[]> }} catalog
 * @param {{ includeInternal?: boolean }} [opts]
 * @returns {string[]} problems; empty means valid
 */
export function validate(dashboards, desired, catalog, { includeInternal = false } = {}) {
  const problems = [];
  const seen = new Set();
  const propOk = (event, p) => {
    if (p.type === "person") return PERSON_PROPERTIES.includes(p.key);
    if (SUPER_PROPERTIES.includes(p.key)) return true;
    return (catalog.events[event] ?? []).includes(p.key);
  };

  for (const d of dashboards) {
    if (seen.has(d.id)) problems.push(`duplicate dashboard id ${d.id}`);
    seen.add(d.id);
    if (!d.name || !d.description) problems.push(`dashboard ${d.id} needs a name and a description`);
    if (DASHES_RE.test(`${d.name}${d.description}`)) problems.push(`dashboard ${d.id}: no em dashes in text`);
    for (const i of d.insights) {
      const where = `insight ${i.id}`;
      if (!ID_RE.test(i.id) || !i.id.startsWith(`${d.id}.`)) problems.push(`${where}: id must look like ${d.id}.<name>`);
      if (seen.has(i.id)) problems.push(`duplicate insight id ${i.id}`);
      seen.add(i.id);
      if (!i.name || i.name.length > 80) problems.push(`${where}: name missing or over 80 characters`);
      if (!i.description || i.description.length < 40) problems.push(`${where}: description missing or too short for Thomas`);
      if (DASHES_RE.test(`${i.name}${i.description}`)) problems.push(`${where}: no em dashes in text`);
      const q = i.query;
      if (!QUERY_KINDS.includes(q.kind)) {
        problems.push(`${where}: unsupported query kind ${q.kind}`);
        continue;
      }
      const events = eventsOf(q);
      for (const e of events) if (!(e in catalog.events)) problems.push(`${where}: unknown event "${e}"`);
      for (const n of eventNodes(q)) {
        for (const p of n.properties ?? []) if (!propOk(n.event, p)) problems.push(`${where}: event "${n.event}" has no property "${p.key}"`);
      }
      const attributed = q.kind === "FunnelsQuery" && q.funnelsFilter?.breakdownAttributionType === "step";
      for (const bp of breakdownProps(q)) {
        // A funnel breakdown attributed to one step only needs the property on that step;
        // any other breakdown needs it on every series.
        const mustHave = attributed ? eventsOfStep(q, q.funnelsFilter.breakdownAttributionValue) : events;
        if (!mustHave.every((e) => propOk(e, bp))) problems.push(`${where}: breakdown "${bp.key}" is not a property of every event in ${mustHave.join(", ")}`);
      }
      if (q.kind === "RetentionQuery") problems.push(...retentionWordingProblems(where, i.description, q.retentionFilter));
      if (q.properties) problems.push(`${where}: put filters on series; the query-level properties are reserved for the internal filter`);
    }
  }

  for (const d of desired) {
    problems.push(...lengthProblems(`payload ${d.id}`, d.payload));
    for (const i of d.insights) {
      problems.push(...lengthProblems(`payload ${i.id}`, i.payload));
      const viz = i.payload.query;
      if (viz.kind !== "InsightVizNode" || !QUERY_KINDS.includes(viz.source?.kind)) problems.push(`payload ${i.id}: not an InsightVizNode with a supported source`);
      if (!includeInternal && !hasInternalFilter(viz.source?.properties)) problems.push(`payload ${i.id}: internal filter missing`);
      if (includeInternal && hasInternalFilter(viz.source?.properties)) problems.push(`payload ${i.id}: include-internal variant still filters`);
      if ("filters" in i.payload) problems.push(`payload ${i.id}: deprecated filters field`);
    }
  }
  return problems;
}
