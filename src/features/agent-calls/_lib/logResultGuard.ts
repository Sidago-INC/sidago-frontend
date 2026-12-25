// Keeps one call result from being logged twice.
//
// Production (12/23): the same agent logged the same result on the same lead,
// on the same phone, 7-15 seconds apart. Both requests reached the backend and
// both were saved. After a save the lead stays on screen while the queue
// reloads, and the outcome buttons are enabled again in that gap, so a second
// click wrote a second call log.
//
// Two defences, both here:
//  1. requestIdFor: each logical submission gets one id, and a retry of the
//     same submission (after a network failure) reuses it. The backend returns
//     the original call log for a repeated id, instead of writing another.
//  2. isRepeatOfSaved: the same result already saved for this lead and phone is
//     not sent again while the lead is still on screen.

export type PendingSubmit = { key: string; id: string };
export type SavedResult = { leadId: string; phoneId: string | null; resultCode: string };

/** What makes two submissions "the same" from the agent's side. */
export function submitKey(parts: {
  leadId: string;
  resultCode: string;
  notes: string;
  followUpDate: string | null | undefined;
  phoneId: string | null | undefined;
}): string {
  return JSON.stringify([
    parts.leadId,
    parts.resultCode,
    parts.notes,
    parts.followUpDate ?? null,
    parts.phoneId ?? null,
  ]);
}

/**
 * The request id to send for this submission. The same key as the pending
 * submission reuses its id (a retry); any other key gets a new id.
 */
export function requestIdFor(
  pending: PendingSubmit | null,
  key: string,
  makeId: () => string,
): { id: string; pending: PendingSubmit } {
  if (pending && pending.key === key) return { id: pending.id, pending };
  const next = { key, id: makeId() };
  return { id: next.id, pending: next };
}

/**
 * True when this exact result (same code) was already saved for this lead and
 * this phone. A different result, or another number, is not a repeat.
 */
export function isRepeatOfSaved(
  saved: SavedResult | null,
  submit: { leadId: string; phoneId: string | null | undefined; resultCode: string },
): boolean {
  return (
    saved !== null &&
    saved.leadId === submit.leadId &&
    saved.phoneId === (submit.phoneId ?? null) &&
    saved.resultCode === submit.resultCode
  );
}
