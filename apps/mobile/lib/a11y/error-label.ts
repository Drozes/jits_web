/**
 * The hint read on a control whose required-field error is folded into its
 * label (`labelWithError`). The error itself lives in the label, so users
 * with VoiceOver "Speak Hints" (or TalkBack usage hints) off still hear it;
 * the hint only adds "Required" and never repeats the error (jits-643p.20).
 */
export const REQUIRED_HINT = "Required";

/**
 * A control's accessibility label with its error after it ("Male, Pick one
 * to continue"), or the label alone while there is no error.
 */
export function labelWithError(label: string, error: string | null | undefined): string {
  return error ? `${label}, ${error}` : label;
}
