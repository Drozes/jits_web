"use client";

import { useSyncExternalStore } from "react";
import { BODY, PLATE } from "./styles";

/** iPhone, iPad or iPod (iPadOS desktop mode reports Macintosh with touch). */
export function isAppleMobile(ua: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}

const noop = () => () => {};

/**
 * A note for iPhone visitors, pointing at the App Store. Decided in the
 * browser so the page itself stays static; renders nothing on the server.
 */
export function IosNote({ appStoreUrl }: { appStoreUrl: string | null }) {
  const ios = useSyncExternalStore(
    noop,
    () => isAppleMobile(navigator.userAgent, navigator.maxTouchPoints),
    () => false,
  );
  if (!ios) return null;
  return (
    <aside data-testid="ios-note" style={PLATE}>
      <p style={{ ...BODY, color: "var(--text-primary)" }}>On an iPhone? This download is for Android phones only.</p>
      {appStoreUrl && (
        <a
          href={appStoreUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-heading font-bold uppercase"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 44,
            border: "1px solid var(--border-hairline-strong)",
            borderRadius: "var(--radius-sm)",
            color: "var(--text-primary)",
            fontSize: "var(--size-label-l)",
            letterSpacing: "var(--ls-caps)",
            textDecoration: "none",
          }}
        >
          Get it on the App Store
        </a>
      )}
    </aside>
  );
}
