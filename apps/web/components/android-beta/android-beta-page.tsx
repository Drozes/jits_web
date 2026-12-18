import Link from "next/link";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LANDING_COLUMN } from "@/components/landing/styles";
import { Wordmark } from "@/components/ui/elo-system";
import { APP_STORE_URL } from "@/lib/app-links";
import { InstallSteps } from "./install-steps";
import { IosNote } from "./ios-note";
import { PlayTestingLine } from "./play-testing-line";
import { BODY, PLATE, SECTION_HEADING } from "./styles";
import { VerifyDownload } from "./verify-download";

/** The stable download link; the route handler redirects to the APK. */
export const ANDROID_DOWNLOAD_PATH = "/android/download";

/**
 * The Android beta install page (/android): a sideload guide while the
 * Google Play listing waits for approval. Same dark brand island as the
 * landing (data-theme="dark"). Static and server-rendered; only the iPhone
 * note runs in the browser.
 */
export function AndroidBetaPage({ appStoreUrl = APP_STORE_URL }: { appStoreUrl?: string | null }) {
  return (
    <main
      data-theme="dark"
      data-testid="android-beta"
      style={{ background: "var(--bg-primary)", color: "var(--text-primary)", minHeight: "100svh", overflowX: "hidden" }}
    >
      <div style={{ ...LANDING_COLUMN, display: "flex", flexDirection: "column", gap: "var(--space-6)", paddingTop: "max(var(--space-6), env(safe-area-inset-top))", paddingBottom: "var(--space-10)" }}>
        <Link href="/" aria-label="ELO RATED home" style={{ alignSelf: "flex-start", textDecoration: "none" }}>
          <Wordmark size="sm" />
        </Link>
        <IosNote appStoreUrl={appStoreUrl} />
        <header style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <h1 style={{ fontFamily: "var(--font-display)", fontWeight: 400, fontSize: "var(--size-display-s)", lineHeight: "var(--lh-display)", letterSpacing: "var(--ls-mark)", margin: 0 }}>
            ELO RATED for Android (beta)
          </h1>
          <p style={BODY}>We&apos;re on the way to Google Play. For now, install the beta directly from this page.</p>
          <PlayTestingLine />
          <p style={{ ...BODY, fontSize: "var(--size-body)", color: "var(--text-tertiary)" }}>For adults 18 and over.</p>
        </header>
        <a
          href={ANDROID_DOWNLOAD_PATH}
          data-testid="android-download"
          className="font-heading font-bold uppercase"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 56,
            background: "var(--accent-cta)",
            color: "var(--text-on-accent)",
            borderRadius: "var(--radius-sm)",
            fontSize: "var(--size-label-l)",
            letterSpacing: "var(--ls-caps)",
            textDecoration: "none",
          }}
        >
          Download for Android
        </a>
        <InstallSteps />
        <section aria-labelledby="already-installed" style={PLATE}>
          <h2 id="already-installed" style={SECTION_HEADING}>Already installed?</h2>
          <p style={BODY}>
            Most updates arrive automatically inside the app. For bigger updates we&apos;ll ask you to download again from
            this page. When we launch on Google Play, we&apos;ll let you know how to switch over (we expect it to be a simple
            update, no reinstall).
          </p>
        </section>
        <VerifyDownload />
      </div>
      <LandingFooter />
    </main>
  );
}
