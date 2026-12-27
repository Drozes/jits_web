import { createVideoPlayer, type VideoPlayer } from "expo-video";

/**
 * The feed's player: silent and looping. It mixes with other audio (so the
 * athlete's music is never interrupted or ducked), never keeps the screen
 * awake, shows no lock screen or AirPlay entry and stops in the background.
 * It never selects an audio track: Android keeps that for every item, iOS
 * ignores it without an item, so the controller repeats it per item. The
 * caller releases it.
 */
export function createFeedPlayer(): VideoPlayer {
  const player = createVideoPlayer(null);
  player.muted = true;
  try {
    player.audioTrack = null;
  } catch {
    /* muted still holds */
  }
  player.loop = true;
  player.audioMixingMode = "mixWithOthers";
  player.keepScreenOnWhilePlaying = false;
  player.showNowPlayingNotification = false;
  player.allowsExternalPlayback = false;
  player.staysActiveInBackground = false;
  return player;
}
