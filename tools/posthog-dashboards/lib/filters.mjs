// The one internal-traffic filter every insight carries (AND-ed at the query level).
//
// - app_channel: a super property on every event (apps/mobile/lib/analytics/super-properties.ts):
//   the EAS channel baked into the binary ("production", "preview", "development"), or "dev"
//   for a Metro session. Only "production" is real users.
// - platform_role: person property from identify; the database enum is member | admin |
//   founder (packages/shared/src/types/database.ts). Admin and founder accounts are the team.
// - is_bot: person property from identify; the local match-loop bot and test accounts.
//
// Person filters use `is_not`, which PostHog treats as true when the property is missing, so
// the anonymous events a new athlete sends before identify (welcome, signup) still count.

/** @returns {object[]} a fresh copy, so no caller can mutate the shared definition. */
export function internalFilter() {
  return [
    { key: "app_channel", value: ["production"], operator: "exact", type: "event" },
    { key: "platform_role", value: ["admin", "founder"], operator: "is_not", type: "person" },
    { key: "is_bot", value: ["true"], operator: "is_not", type: "person" },
  ];
}

/** True when `properties` carries every clause of the internal filter. */
export function hasInternalFilter(properties) {
  if (!Array.isArray(properties)) return false;
  return internalFilter().every((want) =>
    properties.some((p) => p.key === want.key && p.type === want.type && p.operator === want.operator && JSON.stringify(p.value) === JSON.stringify(want.value)),
  );
}
