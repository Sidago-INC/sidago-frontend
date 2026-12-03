import { useEffect, useState } from "react";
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

/**
 * The screen pop: shown above the lead's details the moment a person is
 * connected, so the agent sees who they are talking to before "hello" ends.
 * Notes and the outcome are the page's usual cards below, which save to this
 * same call: there is one call log, not a second system.
 */
export function LiveCallCard({ dialer, lead }: { dialer: DialerController; lead: QueueLead }) {
  const call = dialer.activeCall;
  const [, tick] = useState(0);
  // The keypad starts closed on every call.
  const [padOpen, setPadOpen] = useState(false);
  const callId = call?.callId ?? null;
  useEffect(() => setPadOpen(false), [callId]);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);
  if (!call) return null;
  const zone = ZONES[(lead.timezone ?? "").trim().toUpperCase()];
  const theirTime = zone
    ? new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date())
    : null;

  return (
    <section data-testid="live-call" data-lead-id={lead.leadId} data-call-id={call.callId} className="rounded-2xl border-2 border-blue-300 bg-blue-50 p-4 shadow-sm dark:border-blue-800 dark:bg-blue-950/40">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1 text-xs font-bold uppercase tracking-wide text-white">
          <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> Live call · {elapsed(call.at)}
        </span>
        <div className="min-w-0">
          <p className="truncate text-lg font-bold text-blue-950 dark:text-blue-50">{lead.fullName}</p>
          <p className="text-sm text-blue-900/80 dark:text-blue-100/80">
            {[lead.companySymbol, lead.companyName].filter(Boolean).join(" · ")}
            {" · "}
            <PhoneCall className="mb-0.5 inline h-3.5 w-3.5" /> {call.phone}
            {theirTime && ` · their time ${theirTime} ${lead.timezone}`}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {/* Not tied to dialer.busy: the pad stays usable between presses. */}
          <button
            type="button"
            onClick={() => setPadOpen((open) => !open)}
            data-testid="live-call-keypad"
            aria-expanded={padOpen}
            aria-controls="dialer-keypad"
            title="Press digits into this call, for example to get through a phone menu"
            className={`dialer-focus inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
              padOpen
                ? "border-blue-600 bg-blue-600 text-white hover:bg-blue-500"
                : "border-blue-300 bg-white text-blue-900 hover:bg-blue-100 dark:border-blue-700 dark:bg-gray-900 dark:text-blue-100 dark:hover:bg-blue-900/40"
            }`}
          >
            <Grip className="h-4 w-4" /> Keypad
            {dialer.dtmfDigits && !padOpen && (
              <span className="rounded-full bg-blue-100 px-1.5 text-xs tabular-nums text-blue-900 dark:bg-blue-900/60 dark:text-blue-100">{dialer.dtmfDigits.length}</span>
            )}
          </button>
          <button
            type="button"
            onClick={dialer.hangup}
            data-testid="live-call-hangup"
            disabled={dialer.busy}
            className="dialer-focus inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
          >
            <PhoneOff className="h-4 w-4" /> Hang up
          </button>
        </div>
      </div>
      {padOpen && (
        <div className="mt-3 flex justify-end">
          <DialerKeypad digits={dialer.dtmfDigits} error={dialer.dtmfError} onPress={dialer.sendDtmf} />
        </div>
      )}
      {!padOpen && dialer.dtmfError && (
        <p role="alert" className="mt-2 text-right text-xs font-medium text-red-700 dark:text-red-300">Keypad: {dialer.dtmfError}</p>
      )}
      <p className="mt-2 text-xs text-blue-900/80 dark:text-blue-100/80">
        Type notes and pick an outcome below when you finish. They save to this call, in the same call history as every
        other call. The next call comes after you pick the outcome.
      </p>
    </section>
  );
}
