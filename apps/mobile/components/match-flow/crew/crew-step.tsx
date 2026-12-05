import * as React from "react";
import { View } from "react-native";
import { ratedWeightOf, type TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";
import { useMatchFlow } from "@/lib/match-flow/match-flow-context";
import { useMatchSyncContext } from "@/lib/match-flow/match-sync-context";
import { shortName } from "@/lib/match-flow/short-name";
import { SHIPPED_COPY, TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { useCrewLeave } from "@/lib/match-flow/use-crew-leave";
import { usePalette } from "@/lib/theme/palette";
import { OwnWeightEditSheet } from "../faceoff/own-weight-edit-sheet";
import { Mono } from "../fight/fight-ui";
import { CandidateList } from "./candidate-list";
import { NobodyFooter, PicksFooter } from "./crew-footer";
import { CrewHeading } from "./crew-heading";
import { useCrewRefreshWired, useRegisterCrewRefresh } from "./crew-refresh";
import { CrewTopBar } from "./crew-top-bar";
import {
  finderSections,
  leadLines,
  picksLine,
  primaryLabel,
  queueRoom,
  queueSummary,
  relationLines,
  rowSide,
  SEAT_FAIL_BANNER_MS,
  seatFailure,
  seatFailureText,
  visibleQueue,
  type ViewerCtx,
} from "./crew-view";
import { FilmingSetupCard, useFilmingSetupOffer, WhileYouWait } from "./filming-setup-card";
import { FindDecision } from "./find-decision";
import { QueueCard } from "./queue-card";
import { OpeningLine, SeatedCard, SeatFailBanner } from "./seat-cards";
import { useCrewCandidates } from "./use-crew-candidates";
import { useCrewQueue } from "./use-crew-queue";
import { serverNow, useRerenderAt } from "./use-seconds-left";
import { WeightCard } from "./weight-card";

export interface CrewStepProps {
  matchId: string;
  /** Where the athlete's Leave (cancel for all, before anyone is seated) exits to. */
  exitHref: string;
}

/**
 * "Who's timing?" (timekeeper mode, simplified: board P-TKS-01): the
 * athletes' finder, from the timekeeper-mode state the wizard reads
 * (`queue`, `seat`, `find`, `ready`). One screen for both athletes: the
 * heading and deadline, my weight for this match, the queue asked one at a
 * time, the people to pick (RECENT, HERE NOW, FRIENDS, or the server search),
 * the picks line and the one primary ("Ask {Name} + {n}" or "Add {Name}").
 * A seat shows the seated card while the wizard opens the face-off; a seat
 * that fails before the start shows the banner, the queue asks the next name
 * and both athletes stay ready (B-10). At 0:00 the decision card offers
 * "Keep looking (+5:00)" once. The first ask of the pre-picks fires on the
 * state hook's first tick (PM-TKS-30, Foundation's `use-timekeeper-state.ts`).
 */
export function CrewStep({ matchId, exitHref }: CrewStepProps) {
  const p = usePalette();
  const { match, roles, tkState } = useMatchFlow();
  const { reconcileNow } = useMatchSyncContext();
  const { cancelling, leave } = useCrewLeave({ matchId, exitHref });
  const [query, setQuery] = React.useState("");
  const [editing, setEditing] = React.useState(false);
  const { me, opponent } = roles;
  const ctx: ViewerCtx = {
    viewerId: me?.athleteId ?? "",
    side: me?.isChallenger === false ? "opponent" : "challenger",
    otherId: opponent?.athleteId ?? "",
    otherShort: opponent?.shortName ?? "",
  };
  const picker = useCrewCandidates({ matchId, query, onStale: reconcileNow });
  useRegisterCrewRefresh(picker.reload);
  const pullWired = useCrewRefreshWired();
  const queue = useCrewQueue({
    matchId,
    onChanged: () => {
      reconcileNow();
      void picker.reload();
    },
  });
  const filming = useFilmingSetupOffer(matchId, ctx.viewerId);

  const rows = tkState?.queue ?? [];
  const room = queueRoom(rows, ctx);
  const shown = visibleQueue(rows);
  const seat = tkState?.seat ?? null;
  const failure = seatFailure(rows, seat != null, serverNow());
  const newestEnd = rows.reduce<string | null>((at, r) => (r.closedAt && (!at || r.closedAt > at) ? r.closedAt : at), null);
  useRerenderAt(newestEnd ? new Date(Date.parse(newestEnd) + SEAT_FAIL_BANNER_MS).toISOString() : null);
  const sections = finderSections(picker.sections);
  const locked = queue.pressing != null;
  const pickedIds = queue.picks.map((x) => x.athleteId);
  const onToggle = (c: TimekeeperCandidateCard) => queue.toggle({ athleteId: c.athleteId, displayName: c.displayName }, room.myLeft);
  const isReady = (id: string | undefined) => !!id && !!tkState?.ready.some((r) => r.athleteId === id);
  const myLbs = me ? ratedWeightOf(tkState, me.athleteId) : null;
  const theirLbs = opponent ? ratedWeightOf(tkState, opponent.athleteId) : null;
  const deadlineAt = tkState?.find?.deadlineAt ?? match.timekeeper_deadline_at;
  const deciding = !seat && tkState?.find?.decisionDeadlineAt != null;
  const showLists = !seat && room.myLeft > 0;
  const label = showLists ? primaryLabel(queue.picks.map((x) => x.displayName)) : null;
  const weight = <WeightCard lbs={myLbs} onEdit={() => setEditing(true)} />;
  const asking = shown.some((r) => r.status === "asking");
  const seatRow = seat ? rows.find((r) => r.status === "seated" && r.athleteId === seat.timekeeper.id) : undefined;
  const standby = shown.filter((r) => r.status === "standby" || r.status === "queued");

  return (
    <View testID="crew-step" style={{ gap: 16 }}>
      <CrewTopBar cancelling={cancelling} onLeave={leave} leave={{ text: SHIPPED_COPY.leave.text, a11y: SHIPPED_COPY.leave.a11y }} />
      {seat ? (
        <>
          <SeatedCard
            timekeeperName={seat.timekeeper.displayName}
            relation={seatRow ? relationLines({ ...seatRow, pickedBy: rowSide(seatRow, ctx) }, ctx, "seated").relation : null}
            swapAvailable={tkState?.swapAvailable === true}
            swapping={queue.pressing === "swap"}
            locked={locked}
            onSwap={queue.swap}
          />
          {standby.length > 0 ? (
            <QueueCard
              title={C["TKS-077"]}
              rows={standby}
              all={rows}
              room={room}
              summary={tkState?.standby ? C["TKS-078"]({ bench: shortName(tkState.standby.displayName), timekeeper: shortName(seat.timekeeper.displayName) }) : null}
              ctx={ctx}
              askingAgain={queue.askingAgain}
              locked={locked}
              onAskAgain={queue.askAgain}
            />
          ) : null}
          {weight}
          <OpeningLine />
        </>
      ) : failure && me && opponent ? (
        <>
          <SeatFailBanner text={seatFailureText(failure)} me={me} opponent={opponent} myReady={isReady(me.athleteId)} opponentReady={isReady(opponent.athleteId)} />
          {shown.length > 0 ? (
            <QueueCard rows={shown} all={rows} room={room} summary={null} ctx={ctx} askingAgain={queue.askingAgain} locked={locked} onAskAgain={queue.askAgain} />
          ) : null}
          {weight}
        </>
      ) : (
        <>
          {pullWired && sections?.nobodyHere && shown.length === 0 && !picker.results ? (
            <View style={{ alignItems: "center" }}>
              <Mono testID="crew-pull-hint" size="micro" color={p.text3}>
                {C["TKS-084"]}
              </Mono>
            </View>
          ) : null}
          <CrewHeading lines={leadLines(rows, ctx)} deadlineAt={deadlineAt} />
          {weight}
          {shown.length > 0 ? (
            <QueueCard
              rows={shown}
              all={rows}
              room={room}
              summary={queueSummary(shown, room)}
              ctx={ctx}
              askingAgain={queue.askingAgain}
              locked={locked}
              onAskAgain={queue.askAgain}
            />
          ) : null}
          {filming.show ? (
            <FilmingSetupCard offer={filming} />
          ) : asking && !showLists ? (
            <WhileYouWait />
          ) : null}
          {showLists ? (
            <CandidateList
              sections={sections}
              loadError={picker.loadError}
              onRetry={() => void picker.reload()}
              query={query}
              onQuery={setQuery}
              results={picker.results}
              searching={picker.searching}
              ctx={ctx}
              picked={pickedIds}
              limit={room.myLeft}
              locked={locked}
              onToggle={onToggle}
            />
          ) : null}
          {showLists && sections?.nobodyHere && shown.length === 0 && !picker.results ? <NobodyFooter cancelling={cancelling} onLeave={leave} /> : null}
          {label ? (
            <PicksFooter
              line={picksLine(room, queue.picks.length, ctx)}
              label={label}
              busy={queue.pressing === "add"}
              disabled={locked && queue.pressing !== "add"}
              onPress={queue.addPicks}
            />
          ) : null}
        </>
      )}
      <FindDecision
        visible={deciding}
        canExtend={tkState?.find?.extensionUsed !== true}
        pressing={queue.pressing === "extend" || queue.pressing === "cancel" ? queue.pressing : null}
        onExtend={queue.extend}
        onCancel={queue.cancelSearch}
      />
      {me ? (
        <OwnWeightEditSheet
          visible={editing}
          matchId={matchId}
          origin="finder"
          currentLbs={myLbs}
          opponentWeightSeen={theirLbs}
          opponentName={opponent?.shortName ?? ""}
          editsLeft={tkState?.myReadyEditsLeft ?? null}
          onSaved={() => {
            setEditing(false);
            reconcileNow();
          }}
          onClose={() => setEditing(false)}
        />
      ) : null}
    </View>
  );
}
