"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { getProfilePhotoUrl } from "@/lib/utils";
import { getInitials, PROFILE_PHOTO_MIME_TYPES } from "@jits/shared/utils";
import { removeProfilePhoto, uploadProfilePhoto } from "@jits/shared/api/profile-photo";

interface ProfilePhotoUploadProps {
  athleteId: string;
  displayName: string;
  profilePhotoUrl: string | null;
  /** Hide the "Change photo" / "Remove" text actions (the avatar stays tappable). */
  showLabel?: boolean;
  /** Called after a successful upload or removal so the parent can refresh. */
  onPhotoChange?: () => void;
}

/**
 * Own profile photo picker (web). ELO design system: an 80px square plate
 * (4px radius, hairline border, no shadow), photo or mono initials, and
 * text actions below. Uploads through `@jits/shared/api/profile-photo`
 * (JPEG/PNG/WebP up to 5 MB, the bucket limits), which writes a `?v=`
 * versioned key so every cached copy refreshes.
 */
export function ProfilePhotoUpload({
  athleteId,
  displayName,
  profilePhotoUrl,
  showLabel = true,
  onPhotoChange,
}: ProfilePhotoUploadProps) {
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [photo, setPhoto] = useState(profilePhotoUrl);
  const inputRef = useRef<HTMLInputElement>(null);
  const displayUrl = getProfilePhotoUrl(photo);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy("upload");
    const res = await uploadProfilePhoto(createClient(), {
      athleteId,
      body: file,
      contentType: file.type,
      size: file.size,
      previous: photo,
    });
    setBusy(null);
    if (!res.ok) {
      toast.error(res.stage === "invalid" ? res.message : "Couldn't update your photo. Try again.");
      return;
    }
    setPhoto(res.profilePhotoUrl);
    toast.success("Photo updated");
    onPhotoChange?.();
  }

  async function handleRemove() {
    if (!photo) return;
    setBusy("remove");
    const res = await removeProfilePhoto(createClient(), { athleteId, current: photo });
    setBusy(null);
    if (!res.ok) {
      toast.error("Couldn't remove your photo. Try again.");
      return;
    }
    setPhoto(null);
    toast.success("Photo removed");
    onPhotoChange?.();
  }

  const status = busy === "upload" ? "Uploading…" : busy === "remove" ? "Removing…" : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--space-2)" }}>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy !== null}
        aria-label={photo ? "Change photo" : "Add photo"}
        data-testid="profile-photo-button"
        style={{
          width: 80,
          height: 80,
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border-hairline-strong)",
          background: "var(--bg-elevated)",
          overflow: "hidden",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: busy ? "progress" : "pointer",
          opacity: busy ? 0.6 : 1,
          padding: 0,
        }}
      >
        {displayUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote avatar (storage or SSO host)
          <img
            src={displayUrl}
            alt={displayName}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <span
            className="font-mono"
            style={{
              fontWeight: 700,
              fontSize: "var(--size-num-m)",
              letterSpacing: "var(--ls-caps)",
              color: "var(--text-primary)",
            }}
          >
            {getInitials(displayName || "?")}
          </span>
        )}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={PROFILE_PHOTO_MIME_TYPES.join(",")}
        className="hidden"
        onChange={handleFileChange}
        disabled={busy !== null}
        data-testid="profile-photo-input"
      />

      {showLabel && (
        <div style={{ display: "flex", gap: "var(--space-4)", alignItems: "center" }}>
          {status ? (
            <span className="font-mono uppercase" style={actionStyle("var(--text-tertiary)")}>
              {status}
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="font-heading uppercase"
                style={actionStyle("var(--text-primary)")}
              >
                {photo ? "Change photo" : "Add photo"}
              </button>
              {photo ? (
                <button
                  type="button"
                  onClick={handleRemove}
                  className="font-heading uppercase"
                  style={actionStyle("var(--text-tertiary)")}
                >
                  Remove
                </button>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function actionStyle(color: string): React.CSSProperties {
  return {
    background: "none",
    border: "none",
    padding: "var(--space-2) 0",
    cursor: "pointer",
    color,
    fontFamily: "var(--font-heading)",
    fontWeight: 700,
    fontSize: "var(--size-label-s)",
    letterSpacing: "var(--ls-caps-l)",
  };
}
