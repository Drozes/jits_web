/**
 * The Home "On the mat now" strip (spec 028, section 5.2): who among friends,
 * gym-mates and people nearby is live right now.
 *
 * Draws its own side padding and bottom hairline, so render it edge to edge.
 * Its height is one for the whole mount, in every state: it follows the text
 * size only, never a flag answer that lands after the first draw.
 * `focused` is whether Home is the focused screen: nothing is read otherwise.
 */
import * as React from "react";
import { View, useWindowDimensions } from "react-native";
import { useRouter, type Href } from "expo-router";
import type { AthleteGuardRow } from "@jits/shared/api/queries";
import type { HomeMatPerson } from "@jits/shared/api/home-mat";
import { ARENA_HREF } from "@/lib/arena/constants";
import { HOME_INVITE_HREF } from "@/lib/dashboard/invite-offer";
import { stripHeight } from "@/lib/home-mat/layout";
import type { AskKind } from "@/lib/home-mat/model";
import { useHomeMat } from "@/lib/home-mat/use-home-mat";
import { useInvitesEnabled } from "@/lib/invites/use-invites-enabled";
import { useRegisterScreenCover } from "@/lib/layout/screen-cover";
import { usePalette } from "@/lib/theme/palette";
import { AskSheet } from "./ask-sheet";
import { FaceSheet } from "./face-sheet";
import {
  AskBlock,
  FacesRow,
  FacesSkeleton,
  NobodyRow,
  OnePersonRow,
  StripHeader,
} from "./strip-states";

export interface HomeMatStripProps {
  athlete: AthleteGuardRow;
  focused: boolean;
  /** `get_home_flags().nearby_ask`: the strip may ask for location. */
  nearbyAsk: boolean;
  /** `mayOfferInvite`: Home's rule for showing an invite, the flag aside. */
  inviteAllowed?: boolean;
}

export const HomeMatStrip = React.memo(function HomeMatStrip({
  athlete,
  focused,
  nearbyAsk,
  inviteAllowed = false,
}: HomeMatStripProps) {
  const router = useRouter();
  const p = usePalette();
  const { fontScale } = useWindowDimensions();
  const invitesOn = useInvitesEnabled();
  // The first draw's flag sets the height for the mount. A later "off" still
  // stops the ask; a later "on" waits for the next mount, which has room for it.
  const [roomForAsk] = React.useState(nearbyAsk);
  const { view, requestNearby, dismissAsk } = useHomeMat(athlete.id, focused, roomForAsk && nearbyAsk);

  // The person and the note stay set while their sheet animates out.
  const [face, setFace] = React.useState<{ person: HomeMatPerson | null; open: boolean }>({
    person: null,
    open: false,
  });
  const [note, setNote] = React.useState<{ ask: AskKind; open: boolean }>({ ask: "turn_on", open: false });

  const openFace = React.useCallback((person: HomeMatPerson) => setFace({ person, open: true }), []);
  const closeFace = React.useCallback(() => setFace((f) => (f.open ? { ...f, open: false } : f)), []);
  const openNote = React.useCallback((ask: AskKind) => setNote({ ask, open: true }), []);
  const closeNote = React.useCallback(() => setNote((n) => (n.open ? { ...n, open: false } : n)), []);
  useRegisterScreenCover(face.open || note.open);

  React.useEffect(() => {
    if (focused) return;
    closeFace();
    closeNote();
  }, [focused, closeFace, closeNote]);

  const openArena = React.useCallback(() => router.push(ARENA_HREF as Href), [router]);
  const openInvite = React.useCallback(() => router.push(HOME_INVITE_HREF as Href), [router]);
  const sheetArena = React.useCallback(() => {
    closeFace();
    openArena();
  }, [closeFace, openArena]);
  const sheetProfile = React.useCallback(
    (athleteId: string) => {
      closeFace();
      router.push(`/athlete/${athleteId}` as Href);
    },
    [closeFace, router],
  );

  return (
    <View
      testID="home-mat-strip"
      // Fixed, not a minimum: the tallest state that can appear sets it. The
      // rule is styled, not classed: `border-hairline` would draw all sides.
      style={{ height: stripHeight(fontScale, roomForAsk), borderBottomWidth: 1, borderBottomColor: p.hairline }}
    >
      {view.kind === "ask" ? (
        <View className="grow justify-center">
          <AskBlock ask={view.ask} onAsk={openNote} onNotNow={dismissAsk} />
        </View>
      ) : (
        <>
          <StripHeader onPress={openArena} />
          {view.kind === "loading" ? <FacesSkeleton /> : null}
          {view.kind === "people" ? (
            <FacesRow people={view.people} ask={view.ask} onFace={openFace} onAsk={openNote} />
          ) : null}
          {view.kind === "one" || view.kind === "nobody" ? (
            <View className="grow justify-center">
              {view.kind === "one" ? (
                <OnePersonRow person={view.person} onPress={openFace} />
              ) : (
                <NobodyRow
                  reason={view.reason}
                  onPress={openArena}
                  onInvite={inviteAllowed && invitesOn ? openInvite : undefined}
                />
              )}
            </View>
          ) : null}
        </>
      )}

      <FaceSheet
        open={face.open}
        person={face.person}
        onClose={closeFace}
        onProfile={sheetProfile}
        onArena={sheetArena}
      />
      <AskSheet
        open={note.open}
        ask={note.ask}
        onClose={closeNote}
        onContinue={() => void requestNearby()}
        onNotNow={dismissAsk}
      />
    </View>
  );
});
