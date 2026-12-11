/**
 * signInWithGoogle against the real @react-native-google-signin v16 result
 * shapes: v16 resolves a cancel as `{ type: "cancelled", data: null }`
 * instead of throwing, which must be a silent cancel (no toast) on Login and
 * Register. A success is `{ type: "success", data: { idToken } }`. The
 * pre-v16 thrown SIGN_IN_CANCELLED stays a cancel too.
 *
 * Renders the REAL AuthProvider; only the native module loader and Supabase are stubbed.
 * Source: lib/auth/auth-context.tsx
 */
import * as React from "react";
import { act, render } from "@testing-library/react-native";

const mockSignIn = jest.fn();
// The native module, behind the provider's lazy loader (jest cannot run a
// dynamic import()); signIn returns the v16 shapes below.
jest.mock("@/lib/auth/google-module", () => ({
  loadGoogleSignin: async () => ({
    GoogleSignin: {
      configure: jest.fn(),
      hasPlayServices: jest.fn(async () => true),
      signIn: (...a: unknown[]) => mockSignIn(...a),
    },
    statusCodes: { SIGN_IN_CANCELLED: "SIGN_IN_CANCELLED" },
  }),
}));

const mockSignInWithIdToken = jest.fn(async () => ({ data: {}, error: null }));
jest.mock("@/lib/supabase/client", () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        cb("INITIAL_SESSION", null);
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
      signInWithIdToken: (...a: unknown[]) => mockSignInWithIdToken(...(a as [])),
    },
  },
}));
jest.mock("@jits/shared/api/queries", () => ({
  getCurrentAthleteResult: async () => ({ ok: true, data: null }),
}));
jest.mock("@/lib/splash/elo-cache", () => ({ setCachedElo: jest.fn(() => Promise.resolve()) }));

import { AuthProvider, type AuthState } from "@/lib/auth/auth-context";
import { useAuth } from "@/lib/auth/hooks";

let auth: AuthState | null = null;
function Capture() {
  auth = useAuth();
  return null;
}

async function signIn() {
  render(
    <AuthProvider>
      <Capture />
    </AuthProvider>,
  );
  let res: Awaited<ReturnType<AuthState["signInWithGoogle"]>> | undefined;
  await act(async () => {
    res = await auth!.signInWithGoogle();
  });
  return res!;
}

beforeEach(() => {
  jest.clearAllMocks();
  auth = null;
});

describe("signInWithGoogle (google-signin v16 result shapes)", () => {
  it("treats a resolved { type: 'cancelled' } as a silent cancel", async () => {
    mockSignIn.mockResolvedValue({ type: "cancelled", data: null });
    const res = await signIn();
    expect(res).toEqual({ error: null, cancelled: true });
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  it("signs in to Supabase with the id token of a { type: 'success' } result", async () => {
    mockSignIn.mockResolvedValue({ type: "success", data: { idToken: "tok-1", user: {} } });
    const res = await signIn();
    expect(res).toEqual({ error: null });
    expect(mockSignInWithIdToken).toHaveBeenCalledWith({ provider: "google", token: "tok-1" });
  });

  it("still treats a thrown SIGN_IN_CANCELLED as a cancel", async () => {
    mockSignIn.mockRejectedValue(Object.assign(new Error("cancelled"), { code: "SIGN_IN_CANCELLED" }));
    expect(await signIn()).toEqual({ error: null, cancelled: true });
  });

  it("reports a success without an id token as an error", async () => {
    mockSignIn.mockResolvedValue({ type: "success", data: { idToken: null, user: {} } });
    expect(await signIn()).toEqual({ error: { message: "Google did not return an ID token." } });
  });
});
