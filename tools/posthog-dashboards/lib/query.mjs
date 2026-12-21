// Builders for PostHog insight queries in the current "query" format: an InsightVizNode
// wrapping a TrendsQuery, FunnelsQuery, RetentionQuery, StickinessQuery or LifecycleQuery.
// The deprecated `filters` insight format is never used.
//
// Every builder takes the internal-traffic filter through `withInternalFilter`
// (lib/filters.mjs), applied once per query at the query level, so a definition cannot
// forget it. `buildInsightQuery` is the only way definitions turn into payloads.

import { internalFilter } from "./filters.mjs";

export const QUERY_KINDS = Object.freeze(["TrendsQuery", "FunnelsQuery", "RetentionQuery", "StickinessQuery", "LifecycleQuery"]);

/** Drop keys whose value is undefined, so payloads stay minimal and comparable. */
export function compact(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
  return out;
}

/** An event property filter. `value` may be a scalar or a list; operators per PostHog. */
export function prop(key, value, operator = "exact", type = "event") {
  if (operator === "is_set" || operator === "is_not_set") return { key, operator, type };
  return { key, value: Array.isArray(value) ? value : [value], operator, type };
}

/**
 * One event series or funnel step.
 * @param {string} event
 * @param {{ label?: string, math?: string, mathHogql?: string, properties?: object[] }} [opts]
 */
export function ev(event, { label, math, mathHogql, properties } = {}) {
  return compact({
    kind: "EventsNode",
    event,
    name: event,
    custom_name: label,
    math,
    math_hogql: mathHogql,
    properties: properties && properties.length ? properties : undefined,
  });
}

/** A step or series that matches any of several events (PostHog GroupNode, OR only). */
export function anyOf(label, nodes, { math } = {}) {
  return compact({
    kind: "GroupNode",
    operator: "OR",
    name: label,
    custom_name: label,
    math,
    nodes: math ? nodes.map((n) => ({ ...n, math })) : nodes,
  });
}

/** HogQL math that counts distinct matches (spec 8.1: count on unique match_id). */
export const UNIQUE_MATCHES = { math: "hogql", mathHogql: "count(distinct properties.match_id)" };
/** HogQL math that counts distinct highlight reels. */
export const UNIQUE_HIGHLIGHTS = { math: "hogql", mathHogql: "count(distinct properties.highlight_id)" };
/** Unique people (PostHog "dau" math is unique persons per interval, whatever the interval). */
export const UNIQUE_PEOPLE = { math: "dau" };

const dateRange = (from, to) => compact({ date_from: from, date_to: to });

function trendsBreakdown(breakdown) {
  if (!breakdown) return undefined;
  const list = Array.isArray(breakdown) ? breakdown : [breakdown];
  return {
    breakdowns: list.map((b) => (typeof b === "string" ? { property: b, type: "event" } : { property: b.property, type: b.type ?? "event" })),
    breakdown_limit: 10,
  };
}

function funnelBreakdown(breakdown) {
  if (!breakdown) return undefined;
  const b = typeof breakdown === "string" ? { property: breakdown, type: "event" } : breakdown;
  return { breakdown: b.property, breakdown_type: b.type ?? "event", breakdown_limit: 10 };
}

/**
 * A trends insight.
 * @param {{ series: object[], interval?: string, dateFrom?: string, display?: string,
 *           formula?: string, formulaLabel?: string, percent?: boolean,
 *           breakdown?: string|object|Array<string|object> }} spec
 */
export function trends({ series, interval = "week", dateFrom = "-90d", display = "ActionsLineGraph", formula, formulaLabel, percent, breakdown }) {
  return {
    kind: "TrendsQuery",
    series,
    interval,
    dateRange: dateRange(dateFrom),
    trendsFilter: compact({
      display,
      formulaNodes: formula ? [compact({ formula, custom_name: formulaLabel })] : undefined,
      aggregationAxisFormat: percent ? "percentage_scaled" : undefined,
      decimalPlaces: percent ? 1 : undefined,
      showLegend: series.length > 1 || breakdown ? true : undefined,
    }),
    breakdownFilter: trendsBreakdown(breakdown),
  };
}

/**
 * A funnel insight. `windowDays` / `windowMinutes` is the conversion window.
 * `vizType`: "steps" (default), "time_to_convert" or "trends".
 * `breakdownAttributionStep`: attribute the breakdown value to this step (0-based).
 */
export function funnel({ steps, dateFrom = "-90d", windowDays, windowMinutes, vizType = "steps", breakdown, breakdownAttributionStep, interval }) {
  const window = windowMinutes ? { funnelWindowInterval: windowMinutes, funnelWindowIntervalUnit: "minute" } : { funnelWindowInterval: windowDays ?? 14, funnelWindowIntervalUnit: "day" };
  return compact({
    kind: "FunnelsQuery",
    series: steps,
    dateRange: dateRange(dateFrom),
    interval,
    funnelsFilter: compact({
      funnelVizType: vizType,
      funnelOrderType: "ordered",
      ...window,
      breakdownAttributionType: breakdownAttributionStep !== undefined ? "step" : undefined,
      breakdownAttributionValue: breakdownAttributionStep,
    }),
    breakdownFilter: funnelBreakdown(breakdown),
  });
}

const retentionEntity = (event) => ({ id: event, name: event, type: "events" });

/** A cohort retention insight: people who did `start` for the first time, coming back to do `returning`. */
export function retention({ start, returning, period = "Week", totalIntervals = 8, dateFrom = "-90d" }) {
  return {
    kind: "RetentionQuery",
    dateRange: dateRange(dateFrom),
    retentionFilter: {
      period,
      totalIntervals,
      targetEntity: retentionEntity(start),
      returningEntity: retentionEntity(returning),
      retentionType: "retention_first_time",
      retentionReference: "total",
      cumulative: false,
    },
  };
}

/** How many days in the interval people did the event. */
export function stickiness({ series, interval = "day", dateFrom = "-30d" }) {
  return {
    kind: "StickinessQuery",
    series,
    interval,
    dateRange: dateRange(dateFrom),
    stickinessFilter: { display: "ActionsBar" },
  };
}

/** New, returning, resurrecting and dormant people per interval (growth accounting). */
export function lifecycle({ event, interval = "week", dateFrom = "-90d" }) {
  return {
    kind: "LifecycleQuery",
    series: [ev(event)],
    interval,
    dateRange: dateRange(dateFrom),
    lifecycleFilter: { showLegend: true },
  };
}

/**
 * Wrap one source query for the insight API: the internal filter is added to the query's
 * own `properties` (AND with anything a definition set), unless `includeInternal`.
 */
export function buildInsightQuery(source, { includeInternal = false } = {}) {
  if (!QUERY_KINDS.includes(source.kind)) throw new Error(`Unsupported query kind: ${source.kind}`);
  const own = Array.isArray(source.properties) ? source.properties : [];
  const properties = includeInternal ? own : [...internalFilter(), ...own];
  return {
    kind: "InsightVizNode",
    source: compact({ ...source, properties: properties.length ? properties : undefined, filterTestAccounts: false }),
  };
}
