import type { ReelItem } from "@/lib/highlight/reel-types";

/** A face a ready tile draws over its poster (PFA M-2, SHIP AV-6-1). */
export interface TileFace {
  name: string | null;
  firstName?: string | null;
  lastName?: string | null;
  /** Raw `profile_photo_url`. */
  photoUrl: string | null;
}

/**
 * The face a ready tile draws: the reel's subject (`opponentName` carries
 * the subject's name on another athlete's reel), or the viewer's own face on
 * an own reel. Null when the lane draws no faces (only Home does).
 */
export function tileFace(item: ReelItem, faced: boolean | undefined, ownFace: TileFace | null | undefined): TileFace | null {
  if (!faced) return null;
  if (item.isOwn) return ownFace ?? null;
  return { name: item.opponentName, photoUrl: item.subjectPhotoUrl ?? null };
}
