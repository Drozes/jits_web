import * as React from "react";
import { ActivityIndicator, Text, View } from "react-native";
import type { TimekeeperCandidateCard } from "@jits/shared/api/timekeeper";
import { Button } from "@/components/ui/elo-system/button";
import { usePalette } from "@/lib/theme/palette";
import { typeStep } from "@/lib/typography";
import { TIMEKEEPER_COPY as C } from "@/lib/match-flow/timekeeper-copy";
import { CandidateSection, type CandidateRowsState } from "./candidate-section";
import { CrewSearch } from "./crew-search";
import type { FinderSections } from "./crew-view";

export interface CandidateListProps extends CandidateRowsState {
  /** Null until the first read lands. */
  sections: FinderSections | null;
  loadError: boolean;
  onRetry: () => void;
  query: string;
  onQuery: (text: string) => void;
  /** Server results for 3 letters or more; null while no search applies. */
  results: TimekeeperCandidateCard[] | null;
  searching: boolean;
}

/**
 * Who the athletes can ask (P-TKS-01 frames 2, 3b and 6): the search field
 * (server search from 3 letters, B-17), then either SEARCH RESULTS or the
 * three sections in their order, RECENT TIMEKEEPERS, HERE NOW (UPDATES
 * LIVE), FRIENDS. RECENT and HERE NOW say so when empty (frame 6); FRIENDS
 * hides when empty. A failed first read offers the shipped retry (TK-P16).
 * This file is the harness's slice marker M2: keep it.
 */
export function CandidateList({ sections, loadError, onRetry, query, onQuery, results, searching, ...rows }: CandidateListProps) {
  const p = usePalette();
  const search = <CrewSearch value={query} onChange={onQuery} />;
  if (!sections) {
    return (
      <View style={{ gap: 16 }}>
        {search}
        {loadError ? (
          <View testID="crew-load-error" style={{ alignItems: "center", gap: 10, paddingVertical: 20 }}>
            <Text accessibilityRole="alert" className="font-body" style={[typeStep("body"), { color: p.text2, textAlign: "center" }]}>
              {C["TK-P16"].text}
            </Text>
            <Button testID="crew-load-retry" variant="secondary" height={44} label={C["TK-P16"].action} onPress={onRetry} />
          </View>
        ) : (
          <ActivityIndicator testID="crew-loading" color={p.text3} style={{ paddingVertical: 20 }} />
        )}
      </View>
    );
  }
  if (results) {
    return (
      <View style={{ gap: 16 }}>
        {search}
        {results.length === 0 && !searching ? (
          <Text testID="crew-search-empty" className="font-body" style={[typeStep("body"), { color: p.text2 }]}>
            {C["TK-P15"]}
          </Text>
        ) : (
          <CandidateSection testID="crew-section-search" title={C["TKS-085"]} rows={results} empty={null} context="search" {...rows} />
        )}
      </View>
    );
  }
  return (
    <View style={{ gap: 16 }}>
      {search}
      <CandidateSection testID="crew-section-recent" title={C["TKS-011"]} rows={sections.recent} empty={C["TKS-088"]} context="candidate" {...rows} />
      <CandidateSection
        testID="crew-section-here"
        title={C["TKS-019"]}
        right={C["TKS-020"]}
        rows={sections.hereNow}
        empty={C["TKS-089"]}
        context="candidate"
        {...rows}
      />
      <CandidateSection testID="crew-section-friends" title={C["TK-P5"]} rows={sections.friends} empty={null} context="candidate" {...rows} />
    </View>
  );
}
