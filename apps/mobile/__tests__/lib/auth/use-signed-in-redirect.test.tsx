/**
 * The signed-out screens' "already signed in, go Home" redirect and the tab
 * guards hold still under the reset password screen (S8 review B1): only a
 * focused screen redirects, and nothing redirects while a password recovery
 * is in progress. Otherwise the behaviour is the old one.
 *
 * Source: apps/mobile/lib/auth/use-signed-in-redirect.ts, lib/auth/hooks.ts
 */
import * as React from "react";
import { renderHook } from "@testing-library/react-native";
import { NavigationContext } from "@react-navigation/native";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock("@/lib/supabase/client", () => ({ supabase: {} }));

import { AuthContext, type AuthState } from "@/lib/auth/auth-context";
import { useRequireAthlete, useRequireAuth } from "@/lib/auth/hooks";
import { useSignedInRedirect } from "@/lib/auth/use-signed-in-redirect";

type Ctx = { user: { id: string } | null; athlete?: { status: string } | null; isLoading?: boolean; recoveryInProgress?: boolean };

function wrapperFor(ctx: Ctx, focused?: boolean) {
  const value = { isLoading: false, recoveryInProgress: false, athlete: null, ...ctx } as unknown as AuthState;
  const navigation =
    focused === undefined ? undefined : { isFocused: () => focused, addListener: () => () => undefined };
  return function Wrapper({ children }: { children: React.ReactNode }) {
    const inner = <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
    return navigation ? (
      <NavigationContext.Provider value={navigation as never}>{inner}</NavigationContext.Provider>
    ) : (
      inner
    );
  };
}

beforeEach(() => mockReplace.mockClear());

describe("useSignedInRedirect", () => {
  it("sends a signed-in user Home from a focused screen (the old behaviour)", () => {
    renderHook(() => useSignedInRedirect(), { wrapper: wrapperFor({ user: { id: "u1" } }, true) });
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("also redirects outside a navigator (treated as focused)", () => {
    renderHook(() => useSignedInRedirect(), { wrapper: wrapperFor({ user: { id: "u1" } }) });
    expect(mockReplace).toHaveBeenCalledWith("/");
  });

  it("does nothing while signed out or while auth loads", () => {
    renderHook(() => useSignedInRedirect(), { wrapper: wrapperFor({ user: null }, true) });
    renderHook(() => useSignedInRedirect(), { wrapper: wrapperFor({ user: { id: "u1" }, isLoading: true }, true) });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("does nothing from a screen left mounted under another (unfocused)", () => {
    renderHook(() => useSignedInRedirect(), { wrapper: wrapperFor({ user: { id: "u1" } }, false) });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("does nothing while a password recovery is in progress, even focused", () => {
    renderHook(() => useSignedInRedirect(), {
      wrapper: wrapperFor({ user: { id: "u1" }, recoveryInProgress: true }, true),
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe("tab guards during a password recovery", () => {
  it("useRequireAuth does not send a signed-out screen to Sign in", () => {
    renderHook(() => useRequireAuth(), { wrapper: wrapperFor({ user: null, recoveryInProgress: true }) });
    expect(mockReplace).not.toHaveBeenCalled();
    renderHook(() => useRequireAuth(), { wrapper: wrapperFor({ user: null }) });
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("useRequireAthlete sends nowhere (not Sign in, not profile setup)", () => {
    renderHook(() => useRequireAthlete(), { wrapper: wrapperFor({ user: null, recoveryInProgress: true }) });
    renderHook(() => useRequireAthlete(), {
      wrapper: wrapperFor({ user: { id: "u1" }, athlete: { status: "pending" }, recoveryInProgress: true }),
    });
    expect(mockReplace).not.toHaveBeenCalled();
    renderHook(() => useRequireAthlete(), { wrapper: wrapperFor({ user: { id: "u1" }, athlete: { status: "pending" } }) });
    expect(mockReplace).toHaveBeenCalledWith("/profile-setup");
  });
});
