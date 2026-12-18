import type { CSSProperties } from "react";

/** Section heading on the /android page (DM Sans caps). */
export const SECTION_HEADING: CSSProperties = {
  fontFamily: "var(--font-heading)",
  fontWeight: 700,
  fontSize: "var(--size-heading-s)",
  textTransform: "uppercase",
  letterSpacing: "var(--ls-caps)",
  color: "var(--text-primary)",
  margin: 0,
};

/** Body prose on the /android page. */
export const BODY: CSSProperties = {
  fontFamily: "var(--font-body)",
  fontSize: "var(--size-body-l)",
  lineHeight: "var(--lh-relaxed)",
  color: "var(--text-secondary)",
  margin: 0,
};

/** A plate: one background step up, hairline edge, no shadow. */
export const PLATE: CSSProperties = {
  background: "var(--bg-elevated)",
  border: "1px solid var(--border-hairline)",
  borderRadius: "var(--radius-md)",
  padding: "var(--space-4)",
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-2)",
};
