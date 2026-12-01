import { useEffect, useState } from "react";
import { PhoneCall, PhoneOff } from "lucide-react";
import type { QueueLead } from "../_lib/apiTypes";
import type { DialerController } from "../_lib/useDialer";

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
        <button
          type="button"
          onClick={dialer.hangup}
          data-testid="live-call-hangup"
          disabled={dialer.busy}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-50"
        >
          <PhoneOff className="h-4 w-4" /> Hang up
        </button>
      </div>
      <p className="mt-2 text-xs text-blue-900/80 dark:text-blue-100/80">
        Type notes and pick an outcome below when you finish. They save to this call, in the same call history as every
        other call. The next call comes after you pick the outcome.
      </p>
    </section>
  );
}
