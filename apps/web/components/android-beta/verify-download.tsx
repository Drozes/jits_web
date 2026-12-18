import { ChevronDown } from "lucide-react";
import { ANDROID_BETA_RELEASE_URL, ANDROID_SIGNING_CERT_SHA256 } from "@/lib/android-beta";
import { BODY, SECTION_HEADING } from "./styles";

/** Collapsible signing certificate fingerprint and a link to the checksum. */
export function VerifyDownload() {
  return (
    <details className="group" data-testid="verify-download" style={{ borderTop: "1px solid var(--border-hairline)", paddingTop: "var(--space-4)" }}>
      {/* display:flex hides the native disclosure triangle, so a chevron shows the open state (it turns over when open). */}
      <summary
        className="list-none [&::-webkit-details-marker]:hidden"
        style={{ ...SECTION_HEADING, cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}
      >
        Verify the download
        <ChevronDown
          aria-hidden="true"
          data-testid="verify-download-chevron"
          size={20}
          className="shrink-0 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
          style={{ color: "var(--text-tertiary)" }}
        />
      </summary>
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", paddingTop: "var(--space-2)" }}>
        <p style={BODY}>
          The app is signed with our certificate. Android checks this signature on every update, so only an app signed by us
          can replace the one you install. Its SHA-256 fingerprint:
        </p>
        <code
          data-testid="signing-fingerprint"
          style={{ fontFamily: "var(--font-mono)", fontSize: "var(--size-num-xs)", color: "var(--text-primary)", wordBreak: "break-all", lineHeight: 1.6 }}
        >
          {ANDROID_SIGNING_CERT_SHA256}
        </code>
        <p style={BODY}>
          The file&apos;s SHA-256 checksum is published on the{" "}
          <a href={ANDROID_BETA_RELEASE_URL} target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-primary)", textUnderlineOffset: 3 }}>
            GitHub release page
          </a>
          .
        </p>
      </div>
    </details>
  );
}
