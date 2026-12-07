// Pure rules for what an outcome submission sends and what the notes box keeps.
// No React or API imports, so these can be unit tested directly.

/**
 * The note sent with an outcome: only what the agent typed, trimmed. Empty or
 * whitespace-only text sends nothing. Historical notes never reach this function.
 */
export function notesToSubmit(typed: string): string | undefined {
  const trimmed = typed.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * The follow-up date sent with an outcome. Sent only when it differs from the
 * stored date, so an unchanged date is never resubmitted. A cleared date sends
 * nothing: the clear-date contract is not settled (see the PR notes).
 */
export function followUpToSubmit(
  formDate: string,
  storedDate: string | null | undefined,
): string | undefined {
  const next = formDate.trim();
  const stored = storedDate ?? "";
  if (next === stored) return undefined;
  return next || undefined;
}

/**
 * After a successful save, the box is cleared only if it still holds the text
 * that was submitted. Text typed while the request was in flight is kept.
 */
export function notesAfterSave(current: string, submitted: string): string {
  return current.trim() === submitted ? "" : current;
}

/**
 * The follow-up date sent with a result on the Calls page.
 *
 * As followUpToSubmit, plus one case: a date the agent picked on this screen
 * is saved the moment it is picked, so by the time the result is logged it
 * equals the stored date and would not be sent. For Call Lead Back that lost
 * the pick - the server then booked the default +1 / +7 over it. A date picked
 * on this screen is therefore sent with Call Lead Back even though it is
 * already stored. An older stored date is not: the server books +1 / +7.
 */
export function followUpForOutcome(args: {
  resultCode: string;
  formDate: string;
  storedDate: string | null | undefined;
  /** The date the agent picked for this lead on this screen, if any. */
  pickedOnScreen: string | null | undefined;
}): string | undefined {
  const changed = followUpToSubmit(args.formDate, args.storedDate);
  if (changed) return changed;
  const date = args.formDate.trim();
  if (
    args.resultCode === "Call Lead Back" &&
    date &&
    args.pickedOnScreen === date
  ) {
    return date;
  }
  return undefined;
}

/**
 * True when the Call Back Date on screen is a booked Call Lead Back date the
 * agent has not touched. Such a date is not checked for being in the past: a
 * lead booked for Saturday is called on Monday, and "cannot be in the past"
 * then forced the agent to pick a new date before any result could be saved,
 * which also dropped the second (+7) call back.
 */
export function isUntouchedBookedCallBack(
  formDate: string,
  storedDate: string | null | undefined,
  secondCallBack: string | null | undefined,
): boolean {
  return Boolean(secondCallBack) && formDate.trim() === (storedDate ?? "");
}
