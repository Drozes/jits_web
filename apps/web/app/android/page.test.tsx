import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AndroidBetaPage } from "@/components/android-beta/android-beta-page";
import { isAppleMobile } from "@/components/android-beta/ios-note";
import { ANDROID_PLAY_TESTING_URL, ANDROID_SIGNING_CERT_SHA256 } from "@/lib/android-beta";
import AndroidPage, { metadata } from "./page";

const APPLE = "https://apps.apple.com/app/id6774629438";
const PIXEL_UA = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

afterEach(() => {
  vi.restoreAllMocks();
});

function withUserAgent(ua: string) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
}

describe("/android", () => {
  it("is unlisted and titled for the beta", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.title).toEqual({ absolute: "ELO RATED for Android (beta)" });
  });

  it("renders the title, the download button, the steps and the Samsung callout", () => {
    withUserAgent(PIXEL_UA);
    render(<AndroidPage />);
    expect(screen.getByRole("heading", { level: 1, name: "ELO RATED for Android (beta)" })).toBeInTheDocument();
    expect(screen.getByText(/18 and over/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download for Android" })).toHaveAttribute("href", "/android/download");
    const steps = screen.getByRole("heading", { name: "How to install" }).parentElement!.querySelectorAll("ol > li");
    expect(steps).toHaveLength(4);
    expect(steps[0]).toHaveTextContent("Download anyway");
    expect(steps[1]).toHaveTextContent("Allow from this source");
    expect(steps[3]).toHaveTextContent("Scan app (it is safe to scan)");
    expect(steps[3]).toHaveTextContent("More details, then Install anyway (on some phones: Install without scanning)");
    expect(screen.getByRole("list")).toHaveAttribute("role", "list");
    expect(screen.getByTestId("samsung-callout")).toHaveTextContent("Settings > Security and privacy > Auto Blocker > off. Install the app");
    const installed = screen.getByRole("heading", { name: "Already installed?" }).parentElement!;
    expect(installed).toHaveTextContent("For bigger updates we'll ask you to download again from this page.");
    expect(installed).toHaveTextContent("we'll let you know how to switch over");
    expect(installed).not.toHaveTextContent("without reinstalling");
    expect(screen.queryByTestId("ios-note")).toBeNull();
  });

  it("links testers already on the Play list to Google Play, as a text link under the intro", () => {
    expect(ANDROID_PLAY_TESTING_URL).toBe("https://play.google.com/apps/testing/com.elorated.mobile");
    render(<AndroidBetaPage appStoreUrl={null} />);
    const link = screen.getByRole("link", { name: "Get it from Google Play" });
    expect(link).toBe(screen.getByTestId("android-play-testing-link"));
    expect(link).toHaveAttribute("href", "https://play.google.com/apps/testing/com.elorated.mobile");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.parentElement).toHaveTextContent("Already on our Google Play testing list? Get it from Google Play instead.");
    expect(link.closest("header")).not.toBeNull();
    expect(link.getAttribute("style")).not.toContain("--accent-cta");
    expect(screen.queryByText(/click here/i)).toBeNull();
    // The page keeps exactly one download CTA, and it stays the sideload.
    expect(screen.getAllByTestId("android-download")).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: /download for android/i })).toHaveLength(1);
    expect(screen.getByText(/18 and over/)).toBeInTheDocument();
  });

  it("shows the signing fingerprint and links the release checksum", () => {
    render(<AndroidBetaPage appStoreUrl={null} />);
    expect(screen.getByTestId("signing-fingerprint")).toHaveTextContent(ANDROID_SIGNING_CERT_SHA256);
    expect(screen.getByRole("link", { name: "GitHub release page" })).toHaveAttribute(
      "href",
      "https://github.com/Drozes/jits_web/releases/tag/android-beta",
    );
  });

  it("makes the Verify the download summary visibly tappable with a hidden chevron", () => {
    render(<AndroidBetaPage appStoreUrl={null} />);
    const details = screen.getByTestId("verify-download");
    const summary = details.querySelector("summary")!;
    expect(summary).toHaveTextContent("Verify the download");
    const chevron = screen.getByTestId("verify-download-chevron");
    expect(summary).toContainElement(chevron);
    expect(chevron).toHaveAttribute("aria-hidden", "true");
    expect(chevron.getAttribute("class")).toContain("group-open:rotate-180");
    expect(details).toHaveClass("group");
  });

  it("points iPhone visitors at the App Store", () => {
    withUserAgent(IPHONE_UA);
    render(<AndroidBetaPage appStoreUrl={APPLE} />);
    expect(screen.getByTestId("ios-note")).toHaveTextContent("for Android phones only");
    expect(screen.getByRole("link", { name: "Get it on the App Store" })).toHaveAttribute("href", APPLE);
  });

  it("shows the iPhone note without a link while the App Store URL is unset", () => {
    withUserAgent(IPHONE_UA);
    render(<AndroidBetaPage appStoreUrl={null} />);
    expect(screen.getByTestId("ios-note")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Get it on the App Store" })).toBeNull();
  });

  it("has no em dashes in its copy", () => {
    const { container } = render(<AndroidBetaPage appStoreUrl={APPLE} />);
    expect(container.textContent).not.toMatch(/\u2014/);
  });
});

describe("isAppleMobile", () => {
  it.each([
    [IPHONE_UA, 0, true],
    ["Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)", 0, true],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 5, true],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0, false],
    [PIXEL_UA, 5, false],
  ])("%s (touch %i) -> %s", (ua, touch, expected) => {
    expect(isAppleMobile(ua, touch)).toBe(expected);
  });
});
