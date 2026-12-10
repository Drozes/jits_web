/**
 * `signup_location` telemetry (spec addendum "location at signup", board
 * P-GS-L2). The backend's `log_location_event` only accepts the events its
 * CHECK lists (`go_live_attempt`, `match_start`, `drift_check`,
 * `drift_prompt`), so these are NOT sent there: until a backend context
 * exists (follow-up), each event is a Sentry breadcrumb only, attached to the
 * next error this launch reports. No coordinates are ever included.
 */
import { addBreadcrumb } from "@/lib/error-tracking/sentry";

export type SignupLocationEvent =
  | "card_shown"
  | "use_tapped"
  | "type_tapped"
  | "permission_granted"
  | "permission_denied"
  | "timeout"
  | "city_matched"
  | "city_unmatched"
  | "skipped_not_askable";

export function reportSignupLocationEvent(event: SignupLocationEvent): void {
  addBreadcrumb({ category: "signup_location", message: event });
}
