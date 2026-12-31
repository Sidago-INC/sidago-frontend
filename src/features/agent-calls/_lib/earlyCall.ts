import type { ActiveCall } from "./dialerApi.ts";

// The agent's browser phone knows at once that a person is on the line; the
// server hears of it a second or two later. Until then the page works with an
// "early" call, made from what the phone says and the leads already waiting in
// the dialer. The server's own call replaces it.
//
// RingBABA's phone does not pass on what was sent with the call (seen on a real
// call, 31 December 2026). It names the number that was dialled and RingBABA's
// own id of the call. So the lead is found by the number, and the server's
// call, which names the same id, is known to be this one by that.

/** RingBABA's `call` in the phone's events, as far as it is used here. `id` is its call_record_id. */
export type PhoneCall = { id?: string | null; direction?: string; number?: string | null; data?: { attempt?: unknown } | null };

/** A lead waiting in the dialer: our code for its call, and the number it was sent with. */
export type Waiting = { code: string; leadId: string; dialled?: string | null };

const EARLY = "early:";

export const isEarly = (call: ActiveCall | null): boolean => Boolean(call?.callId.startsWith(EARLY));

/** One call stays one call, also when the server's id replaces the early one. */
export const callKey = (call: ActiveCall | null): string | null => (call ? (call.key ?? (call.attemptCode || call.callId)) : null);

const lastTen = (number: string | null | undefined): string => (number ?? "").replace(/\D/g, "").slice(-10);

/** Our own attempt code, when the phone passes on what was sent with the call. Null for a call the dialer did not place. */
export function attemptOf(call: PhoneCall | null | undefined): string | null {
  const code = call?.direction === "auto" ? call.data?.attempt : null;
  return typeof code === "string" && /^\d{1,18}$/.test(code) ? code : null;
}

/**
 * The waiting lead this call is for. By our code when the phone has it; else
 * the one lead that was sent with this number. Null when none was, or more than
 * one: then only the server can say, and no name is shown until it does.
 * Null too for a call the dialer did not place: the server tells the page about those.
 */
export function waitingLeadOf(call: PhoneCall | null | undefined, waiting: readonly Waiting[]): { code: string; leadId: string } | null {
  if (call?.direction !== "auto") return null;
  const code = attemptOf(call);
  if (code) return { code, leadId: waiting.find((w) => w.code === code)?.leadId ?? "" };
  const number = lastTen(call.number);
  const sent = number.length === 10 ? waiting.filter((w) => w.dialled === number) : [];
  return sent.length === 1 ? { code: sent[0].code, leadId: sent[0].leadId } : null;
}

/** `found` is null while it is not known which lead this is: the page then says that a call is connected, and no name. */
export function earlyCall(call: PhoneCall, found: { code: string; leadId: string } | null, now = new Date()): ActiveCall {
  const callId = EARLY + (call.id || found?.code || now.getTime());
  return {
    callId,
    leadId: found?.leadId ?? "",
    brandId: "",
    phone: lastTen(call.number),
    attemptCode: found?.code ?? "",
    at: now.toISOString(),
    ...(call.id ? { recordId: call.id } : {}),
    key: callId,
  };
}

/** Whether the phone's event is about this early call. */
export function isOfEarly(early: ActiveCall | null, call: PhoneCall): boolean {
  if (!early || !isEarly(early)) return false;
  if (call.id && early.recordId) return call.id === early.recordId;
  const code = attemptOf(call);
  return code !== null && code === early.attemptCode;
}

/** Whether the server's call is the one the phone has already told the page about. */
export function isSameCall(early: ActiveCall | null, call: ActiveCall): early is ActiveCall {
  if (!early || !isEarly(early)) return false;
  // RingBABA's own id of the call settles it, when both sides name it.
  if (early.recordId && call.recordId) return early.recordId === call.recordId;
  if (early.attemptCode) return early.attemptCode === call.attemptCode;
  // No lead was found for it. An agent is on one call at a time, so the server's next call is this one.
  return true;
}

/** The server's word is final, also about the lead. Only the start of the timer is kept, and that it is the same call. */
export function confirmed(prev: ActiveCall | null, call: ActiveCall): ActiveCall {
  // Said a second time (the reply to a click, then the same over the socket).
  if (prev && prev.callId === call.callId) return { ...call, at: prev.at, ...(prev.key ? { key: prev.key } : {}) };
  return isSameCall(prev, call) ? { ...call, at: prev.at, key: callKey(prev) ?? undefined } : call;
}
