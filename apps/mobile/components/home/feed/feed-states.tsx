/** The feed's empty, failed and last-line states (specs/home-feed 5.3). */
import { ActivityIndicator, Text, View } from "react-native";
import { useRouter } from "expo-router";
import type { HomeScope } from "@jits/shared/api/home-feed";
import { Button } from "@/components/ui/elo-system/button";
import { ARENA_HREF } from "@/lib/arena/constants";
import { logEmptyCta } from "@/lib/matches/telemetry";
import { PROFILE_SETUP_HREF } from "@/lib/onboarding/routes";
import { FEED_MAX_FONT_SCALE } from "@/lib/home-feed/layout";
import { useThemedTokens } from "@/lib/theme/use-theme";
import { typeStep } from "@/lib/typography";

interface StateProps {
  testID: string;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
}

function FeedMessage({ testID, title, body, action }: StateProps) {
  return (
    <View testID={testID} style={{ paddingHorizontal: 16, paddingTop: 32, paddingBottom: 16, gap: 8 }}>
      <Text
        className="font-heading text-ink"
        style={typeStep("title")}
        accessibilityRole="header"
        maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
      >
        {title}
      </Text>
      {body ? (
        <Text className="font-body text-ink-2" style={typeStep("body")} maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}>
          {body}
        </Text>
      ) : null}
      {action ? (
        <View style={{ marginTop: 8 }}>
          <Button
            label={action.label}
            onPress={action.onPress}
            variant="secondary"
            testID={`${testID}-action`}
            maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}
          />
        </View>
      ) : null}
    </View>
  );
}

export interface FeedEmptyProps {
  failed: boolean;
  scope: HomeScope;
  hasGym: boolean;
  onRetry: () => void;
  onShowForYou: () => void;
}

/** What stands where the posts would be when there are none. */
export function FeedEmpty({ failed, scope, hasGym, onRetry, onShowForYou }: FeedEmptyProps) {
  const router = useRouter();
  if (failed) {
    return (
      <FeedMessage
        testID="home-feed-error"
        title="Could not load highlights."
        body="Check your connection."
        action={{ label: "Try again", onPress: onRetry }}
      />
    );
  }
  if (scope === "my_gym" && !hasGym) {
    return (
      <FeedMessage
        testID="home-feed-no-gym"
        title="No home gym yet."
        body="Pick your gym to see highlights from the athletes you train with."
        action={{ label: "Pick your gym", onPress: () => router.push(PROFILE_SETUP_HREF) }}
      />
    );
  }
  if (scope === "my_gym") {
    return (
      <FeedMessage
        testID="home-feed-empty-gym"
        title="Nothing from your gym yet."
        body="Highlights land here after matches at your gym."
        action={{ label: "Show For you", onPress: onShowForYou }}
      />
    );
  }
  return (
    <FeedMessage
      testID="home-feed-empty"
      title="No highlights yet."
      body="Win a recorded match and your highlight lands here."
      action={{
        label: "Go to the Arena",
        onPress: () => {
          logEmptyCta({ surface: "home", state: "no_reels", cta: "arena" });
          router.push(ARENA_HREF);
        },
      }}
    />
  );
}

export interface FeedFooterProps {
  hasPosts: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  failed: boolean;
  onRetry: () => void;
}

/** Paging in flight, paging failed, or the end of the feed. */
export function FeedFooter({ hasPosts, hasMore, loadingMore, failed, onRetry }: FeedFooterProps) {
  const tokens = useThemedTokens();
  // With no posts, only a feed that still has pages has something to say here.
  if (!hasPosts && !hasMore) return null;
  if (failed) {
    return (
      <FeedMessage
        testID="home-feed-more-failed"
        title={hasPosts ? "Could not load more." : "Could not load highlights."}
        action={{ label: "Try again", onPress: onRetry }}
      />
    );
  }
  if (loadingMore) {
    return (
      <View testID="home-feed-loading-more" accessibilityLabel="Loading more highlights" style={{ padding: 24 }}>
        <ActivityIndicator color={tokens.textTertiary} />
      </View>
    );
  }
  if (hasMore) return null;
  return (
    <View testID="home-feed-end" style={{ paddingHorizontal: 16, paddingVertical: 16, alignItems: "center" }}>
      <Text className="font-body text-ink-3" style={typeStep("small")} maxFontSizeMultiplier={FEED_MAX_FONT_SCALE}>
        That is every highlight for now.
      </Text>
    </View>
  );
}
