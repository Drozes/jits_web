/**
 * The keyboard follows the APP theme on the shared inputs (specs/signup-gk
 * 8.1), and the root layout restores the stored preference before the first
 * themed paint instead of forcing dark (source guard, like the other guards:
 * the root layout pulls in every native bootstrap and is not rendered here).
 */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { colorScheme } from "nativewind";
import { AuthFormField } from "@/components/auth/auth-form-field";
import { EloTextInput } from "@/components/profile-setup/elo-form-field";
import { ForceDarkTheme } from "@/lib/theme/force-dark-theme";

afterEach(() => act(() => colorScheme.set("system")));

describe("keyboardAppearance follows the app theme", () => {
  it.each(["light", "dark"] as const)("%s app, same keyboard", (scheme) => {
    act(() => colorScheme.set(scheme));
    render(
      <>
        <AuthFormField label="Email" testID="auth" />
        <EloTextInput testID="elo" />
      </>,
    );
    expect(screen.getByTestId("auth").props.keyboardAppearance).toBe(scheme);
    expect(screen.getByTestId("elo").props.keyboardAppearance).toBe(scheme);
  });

  it("a caller can still override it", () => {
    act(() => colorScheme.set("dark"));
    render(<EloTextInput testID="elo" keyboardAppearance="light" />);
    expect(screen.getByTestId("elo").props.keyboardAppearance).toBe("light");
  });

  it("a subtree pinned dark gets a dark keyboard", () => {
    act(() => colorScheme.set("light"));
    render(
      <ForceDarkTheme>
        <EloTextInput testID="elo" />
      </ForceDarkTheme>,
    );
    expect(screen.getByTestId("elo").props.keyboardAppearance).toBe("dark");
  });
});

describe("root layout theme (source guard)", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "..", "app", "_layout.tsx"), "utf8");
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

  it("no longer forces dark at module scope", () => {
    expect(code).not.toMatch(/colorScheme\.set\(/);
  });

  it("restores the stored preference at module scope and gates the first themed paint on it", () => {
    expect(code).toMatch(/^void restoreThemePreference\(\);$/m);
    expect(code).toMatch(/useThemeRestored\(\)/);
    expect(code).toMatch(/if \(!fontsLoaded \|\| !themeRestored\) return/);
  });

  it("mounts a status bar that follows the app theme", () => {
    expect(code).toMatch(/<ThemedStatusBar overMedia=\{!revealDone\} \/>/);
  });
});
