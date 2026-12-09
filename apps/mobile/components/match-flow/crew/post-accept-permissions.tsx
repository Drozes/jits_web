import * as React from "react";
import { Text, View } from "react-native";
import { Mic, MicOff, Video } from "lucide-react-native";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import type { ReleaseSeatOutcome } from "@/lib/match-flow/timekeeper-actions";
import { FIGHT_RADIUS } from "../fight/fight-tokens";
import { Mono } from "../fight/fight-ui";
import { FaceoffTopBar, LeaveButton } from "../faceoff/faceoff-top-bar";
import { usePostAcceptPermissions, type PermissionSource } from "./use-post-accept-permissions";

export interface PostAcceptPermissionsProps {
  matchId: string;
  /** The athletes' short names, challenger first ("YOU'RE TIMING {A} VS {B}"). */
  athletes: { a: string; b: string };
  /** Both asked (or already granted): open the face-off. `microphone` false films without sound. */
  onDone: (result: { microphone: boolean }) => void;
  /** The camera was refused and the seat release returned: the caller's reasoned exit (P-TKS-05 frame 5). */
  onSeatReleased: (outcome: ReleaseSeatOutcome) => void;
  /** The top bar's Leave (the timekeeper's own Leave policy, the caller's). */
  onLeave: () => void;
  /** Leave is in flight. */
  leaving?: boolean;
  /** Where permissions are read and asked; expo-camera by default. */
  permissions?: PermissionSource;
}

/**
 * Right after Accept: the camera and the microphone (P-TKS-02 frames 3 and
 * 3b). Mounted inside the match screen before the timekeeper's face-off, so
 * the seat's heartbeat keeps running through the OS prompts. It draws nothing
 * while it reads the current grants, and moves straight on when both are
 * already granted. The OS prompts open by themselves; there is no in-app
 * button. A denied microphone films without sound and offers no Settings
 * link (Round 4 B1, X-11): one quiet line says how to add sound after the
 * match. Amber only as the denied icon's colour and its rule, never a fill.
 */
export function PostAcceptPermissions({ matchId, athletes, onDone, onSeatReleased, onLeave, leaving = false, permissions }: PostAcceptPermissionsProps) {
  const p = usePalette();
  const phase = usePostAcceptPermissions({ matchId, source: permissions, onDone, onSeatReleased });
  if (phase === "checking" || phase === "done") return null;
  const micOff = phase === "mic_denied";
  return (
    <View testID="post-accept-permissions" style={{ flex: 1, gap: 20 }}>
      <FaceoffTopBar
        label={C["TK-F1"]}
        labelTestID="post-accept-top-label"
        leave={
          <LeaveButton
            testID="post-accept-leave"
            accessibilityRole="button"
            accessibilityLabel={C["TKS-A031"]}
            cancelling={leaving}
            onPress={onLeave}
          />
        }
      />
      <View style={{ flexDirection: "row", gap: 10, paddingTop: 24 }}>
        <IconTile testID="post-accept-camera" rule={p.strong}>
          <Video size={20} color={p.text} />
        </IconTile>
        {micOff ? (
          <IconTile testID="post-accept-mic-off" rule={p.amber}>
            <MicOff size={20} color={p.amber} />
          </IconTile>
        ) : (
          <IconTile testID="post-accept-mic" rule={p.strong}>
            <Mic size={20} color={p.text} />
          </IconTile>
        )}
      </View>
      <Text testID="post-accept-timing" className="font-mono-medium uppercase tabular-nums" style={[typeStep("caption"), { color: p.text3 }]}>
        {C["TKS-115"]({ athleteA: athletes.a, athleteB: athletes.b })}
      </Text>
      {micOff ? (
        <View style={{ gap: 10 }}>
          <Text testID="post-accept-title" accessibilityRole="header" className="font-heading" style={[typeStep("headline"), { color: p.text }]}>
            {C["TKS-119"]}
          </Text>
          <Text className="font-body" style={[typeStep("callout"), { color: p.text2 }]}>
            {C["TKS-120"]}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text testID="post-accept-title" accessibilityRole="header" className="font-heading" style={[typeStep("headline"), { color: p.text }]}>
            {C["TKS-116"]}
          </Text>
          <Text className="font-body" style={[typeStep("callout"), { color: p.text2 }]}>
            {C["TKS-117"]}
          </Text>
        </View>
      )}
      <View style={{ flex: 1 }} />
      {micOff ? (
        <Text testID="post-accept-sound-later" className="font-body" style={[typeStep("small"), { color: p.text2 }]}>
          {C["TKS-121"]}
        </Text>
      ) : null}
      <View style={{ alignItems: "center", paddingBottom: 16 }}>
        <Mono testID="post-accept-footer" color={p.text3} maxFontSizeMultiplier={1.3}>
          {micOff ? C["TKS-080"] : C["TKS-118"]}
        </Mono>
      </View>
    </View>
  );
}

/** An icon in a ruled tile: the colour is carried by the icon and the rule only, never a fill (X-03). */
function IconTile({ children, rule, testID }: { children: React.ReactNode; rule: string; testID: string }) {
  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: rule,
        borderRadius: FIGHT_RADIUS.plate,
      }}
    >
      {children}
    </View>
  );
}
