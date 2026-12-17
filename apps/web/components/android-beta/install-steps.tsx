import { BODY, PLATE, SECTION_HEADING } from "./styles";

const STEPS = [
  <>Tap <strong>Download for Android</strong>. Chrome may warn that the file can be harmful: tap <strong>Download anyway</strong>.</>,
  <>Open the downloaded file. Android asks to allow installs from Chrome: tap <strong>Settings</strong>, turn on <strong>Allow from this source</strong>, then go back.</>,
  <>Tap <strong>Install</strong>.</>,
  <>If Google Play Protect shows <strong>App scan recommended</strong> or says the developer is unknown, tap <strong>Scan app</strong>, or tap <strong>More details</strong> and then <strong>Install anyway</strong>.</>,
];

/** The four install steps plus the Samsung Auto Blocker callout. */
export function InstallSteps() {
  return (
    <section aria-labelledby="install-steps" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      <h2 id="install-steps" style={SECTION_HEADING}>How to install</h2>
      <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {STEPS.map((step, i) => (
          <li
            key={i}
            style={{
              display: "grid",
              gridTemplateColumns: "auto 1fr",
              columnGap: "var(--space-4)",
              padding: "var(--space-4) 0",
              borderTop: i === 0 ? "none" : "1px solid var(--border-hairline)",
            }}
          >
            <span aria-hidden="true" style={{ fontFamily: "var(--font-mono)", fontSize: "var(--size-body)", fontVariantNumeric: "tabular-nums", color: "var(--text-tertiary)", paddingTop: 2 }}>
              {String(i + 1).padStart(2, "0")}
            </span>
            <p style={{ ...BODY, color: "var(--text-primary)" }}>{step}</p>
          </li>
        ))}
      </ol>
      <aside aria-labelledby="samsung-phones" data-testid="samsung-callout" style={PLATE}>
        <h3 id="samsung-phones" style={SECTION_HEADING}>Samsung phones</h3>
        <p style={BODY}>
          If the install is blocked, turn off Auto Blocker: <strong>Settings &gt; Security and privacy &gt; Auto Blocker</strong>
          {" > off. Install the app, then you can turn Auto Blocker back on."}
        </p>
      </aside>
    </section>
  );
}
