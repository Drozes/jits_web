import * as React from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Check, Upload } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProgressTrack } from "@/components/video-status/film-status-bits";
import type { DoneUploadView } from "@/lib/match-flow/done-upload-view";
import { TIMEKEEPER_COPY } from "@/lib/match-flow/timekeeper-copy";
import { useModalAnimation } from "@/lib/motion";
import { ON_MEDIA, usePalette } from "@/lib/theme/palette";
import { TABULAR, TRACKING, typeStep } from "@/lib/typography";
import { COMPACT_COPY } from "@/lib/video/video-status-copy";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { FightButton, Mono } from "../fight/fight-ui";
import { MatchUploadLine } from "../match-upload-line";

const C = TIMEKEEPER_COPY;

function Plate({ children, testID, a11y }: { children: React.ReactNode; testID: string; a11y?: { label: string; pct: number } }) {
  const p = usePalette();
  return (
    <View
      testID={testID}
      accessible={a11y != null}
      accessibilityRole={a11y ? "progressbar" : undefined}
      accessibilityLabel={a11y?.label}
      accessibilityValue={a11y ? { min: 0, max: 100, now: a11y.pct } : undefined}
      style={{ backgroundColor: p.plate, borderWidth: 1, borderColor: p.hairline, borderRadius: FIGHT_RADIUS.plate, padding: 14, gap: 10 }}
    >
      {children}
    </View>
  );
}

function PlateHead({ icon, text, trailing }: { icon: React.ReactNode; text: string; trailing?: string }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {icon}
      <Text className="flex-1 font-mono-bold" style={[typeStep("caption"), { letterSpacing: TRACKING["caps-l"], color: p.text }, TABULAR]}>
        {text}
      </Text>
      {trailing ? (
        <Text className="font-mono-bold" style={[typeStep("caption"), { color: p.text2 }, TABULAR]}>
          {trailing}
        </Text>
      ) : null}
    </View>
  );
}

function PlateBody({ text }: { text: string }) {
  const p = usePalette();
  return (
    <Text className="font-body" style={[typeStep("small"), { color: p.text2 }]}>
      {text}
    </Text>
  );
}

/**
 * The timekeeper's film on the done screen (board P-TKS-07): uploading in
 * today's binary, "KEEP ELO RATED OPEN · {pct}%" (TKS-324) with its track and
 * TKS-325 (frame 7); uploading where the binary uploads in the background,
 * "YOUR ANGLE: UPLOADING" with "{pct}%" and TKS-337 (frame 9); up, "YOUR FILM
 * IS UP" (TKS-333) and TKS-334 (frame 8b); paused or failed, the shipped
 * upload line with its Try again; nothing at all when this phone has no film
 * on its way (`doneUploadView`).
 */
export function DoneFilmPlate({ matchId, view }: { matchId: string; view: DoneUploadView }) {
  const p = usePalette();
  if (view.kind === "uploading" && !view.background) {
    const head = C["TKS-324"]({ pct: String(view.pct) });
    return (
      <Plate testID="timekeeper-done-keep-open" a11y={{ label: head, pct: view.pct }}>
        <PlateHead icon={<Upload size={14} color={p.text} />} text={head} />
        <ProgressTrack testID="timekeeper-done-upload-track" percent={view.pct} color={p.text} />
        <PlateBody text={C["TKS-325"]} />
      </Plate>
    );
  }
  if (view.kind === "uploading") {
    const head = COMPACT_COPY.uploading.toUpperCase();
    return (
      <Plate testID="timekeeper-done-upload-background" a11y={{ label: COMPACT_COPY.uploading, pct: view.pct }}>
        <PlateHead icon={<Upload size={14} color={p.text2} />} text={head} trailing={`${view.pct}%`} />
        <ProgressTrack testID="timekeeper-done-upload-track" percent={view.pct} color={p.text2} />
        <PlateBody text={C["TKS-337"]} />
      </Plate>
    );
  }
  if (view.kind === "up") {
    return (
      <Plate testID="timekeeper-done-film-up">
        <PlateHead icon={<Check size={14} color={p.text} />} text={C["TKS-333"]} />
        <PlateBody text={C["TKS-334"]} />
      </Plate>
    );
  }
  if (view.kind === "attention") return <MatchUploadLine matchId={matchId} />;
  return null;
}

/** "TIMED · {n} MATCHES" (TKS-331, TKS-332; frame 8b): how many matches this person has timed. */
export function TimedRow({ n }: { n: number }) {
  const p = usePalette();
  const count = C["TKS-332"]({ n: String(n) });
  return (
    <View
      testID="timekeeper-done-timed"
      accessible
      accessibilityLabel={`${C["TKS-331"]} ${count}`}
      style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: p.hairline }}
    >
      <Mono color={p.text3}>{C["TKS-331"]}</Mono>
      <Mono bold size="title" spacing="caps-l" color={p.text}>
        {count}
      </Mono>
    </View>
  );
}

/**
 * Frame 8: Done while the film is still uploading in a binary with no
 * background upload. The upload manager runs app-wide and keeps going after
 * the screen is gone; only leaving the foreground pauses it (iOS suspends
 * it, and the return resumes it, `video-upload-manager.ts`
 * `ensureUploadListeners`), which is what TKS-328 says. Go to Home (TKS-329)
 * is the sheet's primary; Stay here (TKS-330) is quiet text, and so is a tap
 * on the scrim.
 */
export function StillUploadingSheet({ visible, leaving, onGoHome, onStay }: { visible: boolean; leaving: boolean; onGoHome: () => void; onStay: () => void }) {
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const animationType = useModalAnimation("slide");
  return (
    <Modal visible={visible} transparent animationType={animationType} onRequestClose={onStay}>
      <View style={{ flex: 1, justifyContent: "flex-end" }} onAccessibilityEscape={onStay}>
        <Pressable accessible={false} importantForAccessibility="no" onPress={onStay} style={{ flex: 1, backgroundColor: ON_MEDIA.scrim }} />
        <View
          testID="timekeeper-done-still-uploading"
          accessibilityViewIsModal
          accessibilityLabel={C["TKS-A073"]}
          className="rounded-t-lg"
          style={{ backgroundColor: p.plate, paddingHorizontal: 16, paddingTop: 20, paddingBottom: insets.bottom + 16, gap: 12 }}
        >
          <Text accessibilityRole="header" className="font-heading" style={[typeStep("title"), { color: p.text }]}>
            {C["TKS-327"]}
          </Text>
          <Text className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
            {C["TKS-328"]}
          </Text>
          <FightButton testID="timekeeper-done-go-home" label={C["TKS-329"]} onPress={onGoHome} busy={leaving} />
          <FightButton testID="timekeeper-done-stay" variant="ghost" label={C["TKS-330"]} onPress={onStay} disabled={leaving} />
        </View>
      </View>
    </Modal>
  );
}

/**
 * Frame 8b, for a timekeeper who was not live going into the match: "Up for
 * a match yourself?" (TKS-335) and a secondary Go live (TKS-114). Its own
 * testID: the harness taps the Arena toggle by the label "Go live".
 */
export function GoLiveOffer({ onPress, leaving }: { onPress: () => void; leaving: boolean }) {
  const p = usePalette();
  return (
    <View style={{ gap: 10 }}>
      <Text className="font-body" style={[typeStep("body"), { color: p.text2, textAlign: "center" }]}>
        {C["TKS-335"]}
      </Text>
      <FightButton testID="timekeeper-done-go-live" variant="secondary" label={C["TKS-114"]} onPress={onPress} busy={leaving} />
    </View>
  );
}
