/**
 * The one message for a pull to refresh that failed with posts still on Home
 * (specs/home-feed 5.3): the app's error toast, over the list, so nothing
 * above the reader changes height.
 */
import { toast, type ToastHandle } from "@/components/ui/toast";

export const REFRESH_FAILED_NOTICE = {
  text1: "Could not refresh",
  description: "Check your connection and try again.",
};

let notice: ToastHandle | null = null;

export function showRefreshFailed(): void {
  notice = toast.error(REFRESH_FAILED_NOTICE);
}

/** While it shows, Home says nothing else about the same pull. */
export function isRefreshFailedUp(): boolean {
  return notice?.isUp() ?? false;
}

/** A read landed. Hides this message only, never a toast shown since. */
export function hideRefreshFailed(): void {
  notice?.hide();
  notice = null;
}
