/**
 * Lazy loader for the bundled US + Canada city list (`@jits/shared/geo`,
 * about 18k labels). Kept in its own module so the dynamic import stays off
 * the cold-start path and tests can swap it for a synchronous require.
 */
export function loadCityDataset(): Promise<typeof import("@jits/shared/geo")> {
  return import("@jits/shared/geo");
}
