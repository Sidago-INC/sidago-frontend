import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Grip, PhoneCall, PhoneOff } from "lucide-react";
import type { QueueLead } from "../_lib/apiTypes";
import type { DialerController } from "../_lib/useDialer";
import { DialerKeypad } from "./DialerKeypad";

const ZONES: Record<string, string> = {
  EST: "America/New_York",
  CST: "America/Chicago",
  MST: "America/Denver",
  PST: "America/Los_Angeles",
};

function elapsed(fromIso: string): string {
  const s = Math.max(0, Math.floor((Date.now() - Date.parse(fromIso)) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// 48 px tall: the two controls an agent reaches for mid-conversation.
const control =
  "dialer-focus inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/**
 * The screen pop: shown above the lead's details the moment a person is
 * connected, so the agent sees who they are talking to before "hello" ends.
 * Notes and the outcome are the page's usual cards below, which save to this
 * same call: there is one call log, not a second system.
 *
 * It appears as soon as the call is known, before the lead's details have
 * loaded (`lead` is null for that moment): the timer, the number and Hang up
 * are there at once, and the name fills in without the card moving.
 */
export function LiveCallCard({ dialer, lead }: { dialer: DialerController; lead: QueueLead | null }) {
  const call = dialer.activeCall;
  const reduceMotion = useReducedMotion();
  const [, tick] = useState(0);
  // The keypad starts closed on every call.
  const [padOpen, setPadOpen] = useState(false);
  const callId = call?.callId ?? null;
  useEffect(() => setPadOpen(false), [callId]);
  // After Hang up the call is over: the pad closes and cannot be opened again for this call.
  const padEnded = dialer.dtmfEnded;
  useEffect(() => {
    if (padEnded) setPadOpen(false);
  }, [padEnded]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  if (!call) return null;
  const zone = lead ? ZONES[(lead.timezone ?? "").trim().toUpperCase()] : undefined;
  const theirTime = zone
    ? new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date())
    : null;
  const company = lead ? [lead.companySymbol, lead.companyName].filter(Boolean).join(" · ") : "";

  return (
    <motion.section
      // One entrance per call: a short drop-in so the arrival is felt, skipped
      // for anyone who has asked their system for less motion.
      key={call.callId}
      initial={reduceMotion ? false : { opacity: 0, y: -10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      data-testid="live-call"
      data-lead-id={lead?.leadId ?? call.leadId}
      data-call-id={call.callId}
      aria-label="Live call"
      className="rounded-2xl border-2 border-blue-500 bg-blue-50 p-4 shadow-md shadow-blue-200/60 sm:p-5 dark:border-blue-500 dark:bg-blue-950/40 dark:shadow-none"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex min-w-[7.5rem] shrink-0 flex-col items-center rounded-xl bg-blue-600 px-4 py-2 text-white">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
            <span aria-hidden="true" className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-white opacity-75 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
            Live call
          </span>
          {/* Fixed-width digits, so the timer does not wobble as it counts. */}
          <span role="timer" aria-label="Time on this call" className="font-mono text-3xl font-bold leading-tight tabular-nums">
            {elapsed(call.at)}
          </span>
        </div>

        <div className="min-w-0 flex-1 basis-64">
          <p className="truncate text-xl font-bold text-blue-950 sm:text-2xl dark:text-blue-50" title={lead?.fullName ?? undefined}>
            {lead ? lead.fullName : "Call connected"}
          </p>
          <p className="text-sm text-blue-900/80 dark:text-blue-100/80">
            {lead ? company : "Opening the lead's details…"}
            {company && " · "}
            {!lead && " · "}
            <PhoneCall aria-hidden="true" className="mb-0.5 inline h-3.5 w-3.5" /> <span className="tabular-nums">{call.phone}</span>
            {theirTime && lead && ` · their time ${theirTime} ${lead.timezone}`}
          </p>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {/* Not tied to dialer.busy: the pad stays usable between presses. */}
          <button
            type="button"
            onClick={() => setPadOpen((open) => !open)}
            data-testid="live-call-keypad"
            aria-expanded={padOpen && !padEnded}
            aria-controls="dialer-keypad"
            disabled={padEnded}
            title={
              padEnded
                ? "You have hung up: no more digits can be pressed into this call"
                : "Press digits into this call, for example to get through a phone menu"
            }
            className={`${control} border-2 ${
              padOpen && !padEnded
                ? "border-blue-600 bg-blue-600 text-white hover:bg-blue-500"
                : "border-blue-300 bg-white text-blue-900 hover:bg-blue-100 dark:border-blue-700 dark:bg-gray-900 dark:text-blue-100 dark:hover:bg-blue-900/40"
            }`}
          >
            <Grip aria-hidden="true" className="h-5 w-5" /> Keypad
            {dialer.dtmfDigits && !padOpen && (
              <span
                aria-label={`${dialer.dtmfDigits.length} digits pressed`}
                className="rounded-full bg-blue-100 px-1.5 text-xs tabular-nums text-blue-900 dark:bg-blue-900/60 dark:text-blue-100"
              >
                {dialer.dtmfDigits.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={dialer.hangup}
            data-testid="live-call-hangup"
            disabled={dialer.busy}
            className={`${control} bg-red-600 px-5 text-white hover:bg-red-500`}
          >
            <PhoneOff aria-hidden="true" className="h-5 w-5" /> Hang up
          </button>
        </div>
      </div>

      {padOpen && !padEnded && (
        <div className="mt-3 flex justify-end">
          <DialerKeypad digits={dialer.dtmfDigits} error={dialer.dtmfError} onPress={dialer.sendDtmf} />
        </div>
      )}
      {!padOpen && dialer.dtmfError && (
        <p role="alert" className="mt-2 text-right text-xs font-medium text-red-700 dark:text-red-300">
          Keypad: {dialer.dtmfError}
        </p>
      )}

      <p className="mt-3 text-xs text-blue-900/80 dark:text-blue-100/80">
        Type notes and pick an outcome below when you finish. They save to this call, in the same call history as every
        other call. The next call comes after you pick the outcome.
      </p>
    </motion.section>
  );
}
