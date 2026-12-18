import { ANDROID_PLAY_TESTING_URL } from "@/lib/android-beta";
import { BODY } from "./styles";

/**
 * One line for people already on the Google Play closed-test list: a plain
 * text link to the Play testing opt-in page, never a button, so Download for
 * Android stays the page's only CTA.
 */
export function PlayTestingLine() {
  return (
    <p style={BODY}>
      Already on our Google Play testing list?{" "}
      <a
        href={ANDROID_PLAY_TESTING_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="android-play-testing-link"
        style={{ color: "var(--text-primary)", textDecoration: "underline", textUnderlineOffset: 3 }}
      >
        Get it from Google Play
      </a>{" "}
      instead.
    </p>
  );
}
