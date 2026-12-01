import { Flame, Headphones, ListOrdered, PhoneMissed } from "lucide-react";
import type { DialerController } from "../_lib/useDialer";
import { SKIP_REASON, automaticResultLabel } from "../_lib/dialerMessages";

const ZONES: Record<string, string> = {
  EST: "America/New_York",
  CST: "America/Chicago",
  MST: "America/Denver",
  PST: "America/Los_Angeles",
};

function localTime(tz: string | null): string {
  const zone = tz ? ZONES[tz.trim().toUpperCase()] : undefined;
  if (!zone) return tz ?? "—";
  const t = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date());
  return `${t} ${tz}`;
}

function clock(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

const TONE: Record<string, string> = {
  grey: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200",
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  red: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  blue: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
};

/**
 * Dialer mode, between calls. Replaces the manual lead list so there is only
 * one way of working at a time: the agent waits, and the next answered call
 * opens by itself. Shows what the dialer is doing so nothing is a black box:
 * the agent's leads in the dialer (one per company), why others were held
 * back, and the calls nobody took (already logged, nothing to do).
 */
export function DialerWaitingView({
  dialer,
  hotCount,
  onOpenHot,
}: {
  dialer: DialerController;
  hotCount: number;
  onOpenHot: () => void;
}) {
  const a = dialer.activity;
  const queue = a?.queue ?? [];
  const recent = a?.recent ?? [];
  const lastFeed = a?.lastFeed ?? null;
  const batches = [...new Set(queue.map((q) => q.batchNo).filter((n): n is number => n !== null))];
  const heldBack = lastFeed
    ? Object.entries(lastFeed.skipped).filter(([why, n]) => n > 0 && why !== "already_in_dialer" && why !== "not_general")
    : [];
  const paused = dialer.status === "paused";

  return (
    <div className="space-y-4" data-testid="dialer-waiting" data-paused={paused ? "yes" : "no"}>
      <section className="rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white p-6 text-center shadow-sm dark:border-emerald-900 dark:from-emerald-950/30 dark:to-gray-900">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
          <Headphones className={`h-7 w-7 text-emerald-700 dark:text-emerald-300 ${paused ? "" : "animate-pulse"}`} />
        </div>
        <h2 data-testid="dialer-waiting-title" className="text-xl font-bold text-slate-800 dark:text-gray-100">
          {paused ? "Paused" : "Waiting for the next call"}
        </h2>
        <p className="mx-auto mt-1 max-w-xl text-sm text-slate-600 dark:text-gray-300">
          {paused
            ? "No calls will come to you until you click Resume."
            : "The dialer is calling your leads. When someone answers, their details open here automatically and you hear a chime. Calls nobody takes are logged for you."}
        </p>
        {queue.length === 0 && !paused && lastFeed && (
          <p data-testid="dialer-nothing-to-dial" className="mx-auto mt-3 max-w-xl rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            Nothing to dial right now.
            {heldBack.length > 0 && ` Held back: ${heldBack.map(([why, n]) => `${n} ${SKIP_REASON[why] ?? why}`).join("; ")}.`}
          </p>
        )}
        {hotCount > 0 && (
          <button
            type="button"
            onClick={onOpenHot}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-500"
          >
            <Flame className="h-4 w-4" /> {hotCount} Hot {hotCount === 1 ? "lead is" : "leads are"} due today: call them yourself
          </button>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <section data-testid="dialer-queue" className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-3 dark:border-gray-800 dark:bg-gray-900">
          <header className="flex flex-wrap items-baseline gap-2 border-b border-slate-200 px-4 py-3 dark:border-gray-800">
            <ListOrdered className="h-4 w-4 self-center text-slate-500" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-gray-100">In the dialer now</h3>
            <span className="text-xs text-slate-500 dark:text-gray-400">
              {queue.length} of your leads · one per company
              {batches.length > 0 && ` · batch ${batches.map((b) => `#${b}`).join(", ")}`}
            </span>
          </header>
          {queue.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-gray-400">No leads waiting.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-gray-800/60 dark:text-gray-400">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Company</th>
                    <th className="px-4 py-2 font-semibold">Lead</th>
                    <th className="px-4 py-2 font-semibold">Their time</th>
                    <th className="px-4 py-2 font-semibold">If a machine answers</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((q) => (
                    <tr
                      key={q.code}
                      data-testid="dialer-queue-row"
                      data-lead-id={q.leadId}
                      data-company={q.companySymbol ?? ""}
                      data-priority={q.isPriority ? "yes" : "no"}
                      data-batch={q.batchNo ?? ""}
                      className="border-t border-slate-100 dark:border-gray-800"
                    >
                      <td className="px-4 py-2">
                        <span className="font-semibold text-slate-800 dark:text-gray-100">{q.companySymbol ?? "—"}</span>
                        {q.isPriority && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                            Retry first
                          </span>
                        )}
                      </td>
                      <td className="max-w-[16rem] truncate px-4 py-2 text-slate-700 dark:text-gray-200" title={q.leadName ?? ""}>
                        {q.leadName ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-slate-600 dark:text-gray-300">{localTime(q.timezone)}</td>
                      <td className="whitespace-nowrap px-4 py-2 text-slate-600 dark:text-gray-300">
                        {q.voicemailSkipReason === "cap"
                          ? "No voicemail (already got 3)"
                          : q.voicemailSkipReason === "no_recording"
                            ? "No voicemail (no recording)"
                            : q.voicemailCategory === "non_cold"
                              ? "Non-cold voicemail"
                              : q.voicemailCategory === "cold"
                                ? "Cold voicemail"
                                : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <footer data-testid="dialer-queue-footer" className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
            Hot leads and callbacks are never in this list. Only one lead per company is dialled at a time, because a
            company is called once a day.
            {heldBack.length > 0 && queue.length > 0 && (
              <> Last round held back: {heldBack.map(([why, n]) => `${n} ${SKIP_REASON[why] ?? why}`).join("; ")}.</>
            )}
          </footer>
        </section>

        <section data-testid="auto-results" className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2 dark:border-gray-800 dark:bg-gray-900">
          <header className="flex items-baseline gap-2 border-b border-slate-200 px-4 py-3 dark:border-gray-800">
            <PhoneMissed className="h-4 w-4 self-center text-slate-500" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-gray-100">Calls nobody took</h3>
            <span className="text-xs text-slate-500 dark:text-gray-400">logged automatically</span>
          </header>
          {recent.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500 dark:text-gray-400">None yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-gray-800">
              {recent.map((r) => {
                const label = automaticResultLabel(r);
                return (
                  <li key={r.id} data-testid="auto-result" data-dial-result={r.dialResult ?? ""} data-result-code={r.resultCode ?? ""} className="px-4 py-2 text-sm">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs tabular-nums text-slate-400">{clock(r.calledAt)}</span>
                      <span className="font-semibold text-slate-800 dark:text-gray-100">{r.companySymbol ?? "—"}</span>
                      <span className="truncate text-slate-600 dark:text-gray-300" title={r.leadName ?? ""}>
                        {r.leadName ?? ""}
                      </span>
                    </div>
                    <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-xs font-medium ${TONE[label.tone]}`}>{label.text}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <footer className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500 dark:border-gray-800 dark:text-gray-400">
            Each one is saved to that lead&apos;s Calls History with the same rules as a manual call. Nothing for you to do.
          </footer>
        </section>
      </div>
    </div>
  );
}
