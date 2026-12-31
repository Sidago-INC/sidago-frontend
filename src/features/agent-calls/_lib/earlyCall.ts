import type { ActiveCall } from "./dialerApi.ts";

// The agent's browser phone knows at once that a person is on the line; the
// server hears of it 3 seconds later. Until then the page works with an "early"
// call, made from what the phone says and the leads already waiting in the
// dialer. The server's own call, which has the same attempt code, replaces it.

/** RingBABA's `call` in the phone's events, as far as it is used here. */
export type PhoneCall = { direction?: string; number?: string | null; data?: { attempt?: unknown } | null };

const EARLY = "early:";

export const isEarly = (call: ActiveCall | null): boolean => Boolean(call?.callId.startsWith(EARLY));

/** One call stays one call, also when the server's id replaces the early one. */
export const callKey = (call: ActiveCall | null): string | null => (call ? call.attemptCode || call.callId : null);

/** Our own attempt code, which was sent with a call the dialer places. Null for any other call: the server tells the page about those. */
export function attemptOf(call: PhoneCall | null | undefined): string | null {
  const code = call?.direction === "auto" ? call.data?.attempt : null;
  return typeof code === "string" && /^\d{1,18}$/.test(code) ? code : null;
}

/** `leadId` is empty while it is not known which lead this is: the page then says that a call is connected, and no name. */
export function earlyCall(call: PhoneCall, code: string, leadId: string | undefined, now = new Date()): ActiveCall {
  return {
    callId: EARLY + code,
    leadId: leadId ?? "",
    brandId: "",
    phone: (call.number ?? "").replace(/\D/g, "").slice(-10),
    attemptCode: code,
    at: now.toISOString(),
  };
}

/** The server's word is final, also about the lead. Only the start of the timer is kept. */
export function confirmed(prev: ActiveCall | null, call: ActiveCall): ActiveCall {
  return prev && isEarly(prev) && prev.attemptCode === call.attemptCode ? { ...call, at: prev.at } : call;
}
