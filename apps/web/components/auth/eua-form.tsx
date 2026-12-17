"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LEGAL_WEB_PATHS } from "@jits/shared/legal/paths";
import { UNDERAGE_COPY } from "@jits/shared/utils";
import {
  isAtLeastMinAge,
  isValidWeight,
  MIN_AGE_COPY,
} from "@/lib/profile-setup/signup-form-validation";
import { AppHeader } from "@/components/layout/app-header";
import { Plate } from "@/components/ui/elo-system";
import { Checkbox } from "@/components/ui/checkbox";
import { CityAutocomplete } from "@/components/profile-setup/city-autocomplete";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { inviteTokenFromNextPath } from "@/lib/invites/next-path";

interface ProfileValues {
  weight: string;
  gender: "M" | "F" | "";
  dateOfBirth: string;
  city: string;
  gymId: string;
  freeAgent: boolean;
}

interface EuaFormProps {
  needsProfile: boolean;
  gyms: { id: string; name: string }[];
  cities: string[];
  initialProfile: ProfileValues;
  /** Safe same-origin path to continue to (invite ?next=). */
  next?: string | null;
  /**
   * The Terms' "Key points" section, rendered by the server page
   * (`<LegalExcerpt>` over `firstSection(TERMS_EN)`), so the ~75 KB document
   * and its parser stay out of this client component's bundle: this file
   * imports only `@jits/shared/legal/paths` (no document text). The waiver
   * bullet (Section 5) is its first item; the full Terms and the Privacy
   * Policy are linked under it (owner decision, jits-rog5.8).
   */
  terms: ReactNode;
}

/** `invite`: the invite path defers city and uses the contract-7 age copy. */
function validateProfile(v: ProfileValues, invite: boolean): string | null {
  if (!isValidWeight(v.weight)) {
    return "Enter a valid weight in pounds (50-400).";
  }
  if (v.gender !== "M" && v.gender !== "F") {
    return "Select a gender.";
  }
  if (!v.dateOfBirth || !isAtLeastMinAge(v.dateOfBirth)) {
    return invite ? UNDERAGE_COPY : MIN_AGE_COPY;
  }
  if (!invite && !v.city.trim()) {
    return "Enter your city.";
  }
  return null;
}

export function EuaForm({
  needsProfile,
  gyms,
  cities,
  initialProfile,
  next = null,
  terms,
}: EuaFormProps) {
  const router = useRouter();
  const invite = inviteTokenFromNextPath(next) !== null;
  const [accepted, setAccepted] = useState(false);
  const [profile, setProfile] = useState<ProfileValues>(initialProfile);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const onChange = (patch: Partial<ProfileValues>) =>
    setProfile((p) => ({ ...p, ...patch }));

  const handleSubmit = async () => {
    if (!accepted) return;
    setError(null);

    if (needsProfile) {
      const msg = validateProfile(profile, invite);
      if (msg) {
        setError(msg);
        return;
      }
    }

    setIsLoading(true);
    const supabase = createClient();

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("Not signed in.");

      const { data: athlete, error: athleteError } = await supabase
        .from("athletes")
        .select("id")
        .eq("auth_user_id", user.id)
        .single();
      if (athleteError || !athlete) {
        throw new Error("Athlete profile not found. Please complete signup first.");
      }

      // Fill the profile fields. The backend `handle_athlete_activation`
      // trigger flips status pending -> active off this update once weight +
      // (gym OR free_agent) are present, so we never write `status` directly
      // (the `guard_athlete_columns` trigger would silently revert it).
      if (needsProfile) {
        const gymId = profile.gymId.trim();
        const { error: updateError } = await supabase
          .from("athletes")
          .update({
            current_weight: parseFloat(profile.weight),
            gender: profile.gender,
            date_of_birth: profile.dateOfBirth,
            city: profile.city.trim() || null,
            primary_gym_id: gymId || null,
            free_agent: !gymId,
          })
          .eq("id", athlete.id);
        if (updateError) throw updateError;
      }

      const { data: waiver, error: waiverError } = await supabase
        .from("waivers")
        .select("id")
        .eq("slug", "app-liability-v1")
        .eq("is_active", true)
        .single();
      if (waiverError || !waiver) {
        throw new Error("Waiver record missing. Contact support.");
      }

      // Idempotent: the app waiver has a null session_id, so the unique
      // constraint won't catch repeat inserts. Check before inserting.
      const { data: existingAck } = await supabase
        .from("waiver_acknowledgements")
        .select("id")
        .eq("athlete_id", athlete.id)
        .eq("waiver_id", waiver.id)
        .is("session_id", null)
        .maybeSingle();
      if (!existingAck) {
        const { error: ackError } = await supabase
          .from("waiver_acknowledgements")
          .insert({ athlete_id: athlete.id, waiver_id: waiver.id });
        if (ackError) throw ackError;
      }

      router.push(safeNextPath(next));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record agreement.");
      setIsLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100svh", background: "var(--bg-primary)", display: "flex", flexDirection: "column" }}>
      <AppHeader title={needsProfile ? "Finish Setup" : "Terms of Service"} back />
      <div
        style={{
          flex: 1,
          maxWidth: 560,
          width: "100%",
          margin: "0 auto",
          padding: "var(--space-5)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {needsProfile && (
          <div style={{ marginBottom: "var(--space-4)" }}>
            <SectionHeading label="Your Details" />

            <Field label="Weight">
              <div style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-2)", width: "100%" }}>
                <input
                  type="number"
                  inputMode="decimal"
                  min={50}
                  max={400}
                  step={0.1}
                  style={{ ...FIELD_INPUT_STYLE, flex: 1 }}
                  value={profile.weight}
                  onChange={(e) => onChange({ weight: e.target.value })}
                />
                <span
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "var(--size-label-s)",
                    textTransform: "uppercase",
                    letterSpacing: "var(--ls-caps-l)",
                    color: "var(--text-tertiary)",
                    fontWeight: 700,
                  }}
                >
                  LBS
                </span>
              </div>
            </Field>

            <Field label="Gender">
              <div
                style={{
                  display: "flex",
                  gap: "var(--space-4)",
                  marginTop: "var(--space-1)",
                  color: "var(--text-primary)",
                  fontFamily: "var(--font-body)",
                }}
              >
                <label style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="gender"
                    value="M"
                    checked={profile.gender === "M"}
                    onChange={() => onChange({ gender: "M" })}
                  />
                  Male
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="gender"
                    value="F"
                    checked={profile.gender === "F"}
                    onChange={() => onChange({ gender: "F" })}
                  />
                  Female
                </label>
              </div>
            </Field>

            <Field label="Date of Birth">
              <input
                type="date"
                style={FIELD_INPUT_STYLE}
                value={profile.dateOfBirth}
                onChange={(e) => onChange({ dateOfBirth: e.target.value })}
              />
            </Field>

            <Field label="City">
              <CityAutocomplete
                value={profile.city}
                onChange={(city) => onChange({ city })}
                suggestions={cities}
                inputStyle={{ ...FIELD_INPUT_STYLE, fontFamily: "var(--font-body)" }}
              />
            </Field>

            <Field label="Home Gym">
              <select
                style={FIELD_INPUT_STYLE}
                value={profile.gymId}
                onChange={(e) => onChange({ gymId: e.target.value })}
              >
                <option value="">Free agent (no gym)</option>
                {gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <Plate
          style={{
            flex: 1,
            overflowY: "auto",
            marginBottom: "var(--space-4)",
            fontFamily: "var(--font-body)",
            fontSize: "var(--size-body-s)",
            color: "var(--text-secondary)",
            lineHeight: 1.6,
            maxHeight: "60vh",
          }}
          role="region"
          aria-label="Terms of Service: key points"
          tabIndex={0}
        >
          {terms}
        </Plate>

        <p
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "var(--space-4)",
            margin: "0 0 var(--space-4)",
            fontFamily: "var(--font-body)",
            fontSize: "var(--size-body-s)",
          }}
        >
          <LegalLink href={LEGAL_WEB_PATHS.terms.en}>Read the full Terms of Service</LegalLink>
          <LegalLink href={LEGAL_WEB_PATHS.privacy.en}>Read the Privacy Policy</LegalLink>
        </p>

        <label
          data-testid="eua-agree-label"
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "var(--space-3)",
            marginBottom: "var(--space-4)",
            color: "var(--text-primary)",
            fontFamily: "var(--font-body)",
            fontSize: "var(--size-body-s)",
            cursor: "pointer",
          }}
        >
          <Checkbox
            checked={accepted}
            onCheckedChange={(v: boolean | "indeterminate") => setAccepted(v === true)}
            style={{ marginTop: 2 }}
          />
          {/* Plain text: a link inside a label would toggle the box or steal the click. */}
          <span>
            I agree to the Terms of Service, including the Assumption of Risk, Waiver and Release of Liability in
            Section 5, and I have read the Privacy Policy.
          </span>
        </label>

        {error && (
          <p
            style={{
              fontFamily: "var(--font-body)",
              fontSize: "var(--size-body-s)",
              color: "var(--state-negative)",
              margin: "0 0 var(--space-3)",
            }}
          >
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!accepted || isLoading}
          className="font-heading font-bold uppercase"
          style={{
            background: "var(--accent-cta)",
            color: "var(--text-on-accent)",
            border: "1px solid transparent",
            borderRadius: "var(--radius-sm)",
            padding: "var(--space-3) var(--space-5)",
            fontSize: "var(--size-label-l)",
            letterSpacing: "var(--ls-caps)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "var(--space-2)",
            width: "100%",
            cursor: !accepted || isLoading ? "not-allowed" : "pointer",
            opacity: !accepted || isLoading ? "var(--opacity-disabled)" : 1,
            transition: "background var(--motion-hover)",
          }}
        >
          {isLoading ? "Saving..." : needsProfile ? "Create Account" : "Agree & Continue"}
        </button>
      </div>
    </div>
  );
}

const FIELD_LABEL_STYLE: React.CSSProperties = {
  fontFamily: "var(--font-heading)",
  fontSize: "var(--size-label-s)",
  textTransform: "uppercase",
  letterSpacing: "var(--ls-caps-l)",
  color: "var(--text-tertiary)",
  fontWeight: 700,
};

const FIELD_INPUT_STYLE: React.CSSProperties = {
  background: "var(--bg-elevated)",
  border: "1px solid var(--border-hairline-strong)",
  borderRadius: "var(--radius-xs)",
  padding: "var(--space-3) var(--space-4)",
  color: "var(--text-primary)",
  fontFamily: "var(--font-mono)",
  fontVariantNumeric: "tabular-nums",
  fontSize: "var(--size-num-m)",
  width: "100%",
  outline: "none",
  transition: "border-color var(--motion-hover)",
};

/** Opens in a new tab so the half-filled form is kept. */
function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      target="_blank"
      rel="noopener"
      style={{ color: "var(--text-primary)", textDecoration: "underline", textUnderlineOffset: 2 }}
    >
      {children}
    </Link>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "var(--space-2)",
        marginBottom: "var(--space-4)",
      }}
    >
      <label style={FIELD_LABEL_STYLE}>{label}</label>
      {children}
    </div>
  );
}

function SectionHeading({ label }: { label: string }) {
  return (
    <div
      className="font-heading font-bold uppercase"
      style={{
        fontSize: "var(--size-label-l)",
        letterSpacing: "var(--ls-caps-l)",
        color: "var(--text-tertiary)",
        marginBottom: "var(--space-3)",
      }}
    >
      {label}
    </div>
  );
}
