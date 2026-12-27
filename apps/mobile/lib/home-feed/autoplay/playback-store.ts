import { useCallback, useSyncExternalStore } from "react";
import type { VideoPlayer } from "expo-video";

/**
 * Which post holds the feed's one player. A tiny external store, so only the
 * card gaining or losing playback re-renders, never the list.
 */
export interface FeedPlaybackControls {
  /** A VideoView mounted on `player`; returns the unmount call. The player is never released in between. */
  bindView: (player: VideoPlayer) => () => void;
  /** The view of load `epoch` rendered a frame. */
  firstFrame: (epoch: number) => void;
}

export interface FeedPlaybackEntry {
  postId: string;
  player: VideoPlayer;
  /** One per loaded item; the card mounts a fresh VideoView for each. */
  epoch: number;
  /** A frame of this item is on screen, so the video may cover the poster. */
  visible: boolean;
  controls: FeedPlaybackControls;
}

let entry: FeedPlaybackEntry | null = null;
const listeners = new Set<() => void>();

export function publishFeedPlayback(next: FeedPlaybackEntry | null): void {
  if (next === entry) return;
  entry = next;
  for (const listener of [...listeners]) listener();
}

export function getFeedPlayback(): FeedPlaybackEntry | null {
  return entry;
}

export function subscribeFeedPlayback(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** This post's entry, or null. Re-renders only when that answer changes. */
export function useFeedPlayback(postId: string): FeedPlaybackEntry | null {
  const snapshot = useCallback(() => (entry && entry.postId === postId ? entry : null), [postId]);
  return useSyncExternalStore(subscribeFeedPlayback, snapshot, snapshot);
}
