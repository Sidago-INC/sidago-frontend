import { useEffect, useRef, useState } from "react";
import {
  Flame,
  Headphones,
  Info,
  ListOrdered,
  Loader2,
  Pause,
  PhoneMissed,
  PhoneOff,
  PhoneOutgoing,
  TriangleAlert,
  Voicemail,
  type LucideIcon,
} from "lucide-react";
import type { DialerController } from "../_lib/useDialer";
import { SKIP_REASON, automaticResultLabel } from "../_lib/dialerMessages";
import {
  describeNothingToDial,
  screenStage,
  slowStageClockStart,
  slowStageHint,
  stageText,
  stageTitle,
  type ScreenStage,
} from "../_lib/dialerProgress";
import { DialerProgressSteps } from "./DialerProgressSteps";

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

// An icon with every result label, so the kind of result does not rest on colour.
const TONE_ICON: Record<string, LucideIcon> = {
  grey: PhoneMissed,
  amber: TriangleAlert,
  red: PhoneOff,
  blue: Voicemail,
};

// The look of the hero per stage: calm while things are on their way, green
// once the dialer is calling, amber when the agent has something to read.
const CALM = {
  card: "border-slate-200 from-slate-50 dark:border-gray-800 dark:from-gray-900",
  badge: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300",
};
const ACTIVE = {
  card: "border-emerald-200 from-emerald-50 dark:border-emerald-900 dark:from-emerald-950/30",
  badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
};
const NOTICE = {
  card: "border-amber-200 from-amber-50 dark:border-amber-900 dark:from-amber-950/20",
  badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
};
const HERO: Record<ScreenStage, { icon: LucideIcon; spin?: boolean; pulse?: boolean; card: string; badge: string }> = {
  connecting_phone: { icon: Loader2, spin: true, ...CALM },
  loading_leads: { icon: Loader2, spin: true, ...CALM },
  dialing: { icon: PhoneOutgoing, pulse: true, ...ACTIVE },
  waiting_for_answer: { icon: Headphones, pulse: true, ...ACTIVE },
  unknown: { icon: Headphones, pulse: true, ...ACTIVE },
  on_call: { icon: Headphones, ...ACTIVE },
  nothing_to_dial: { icon: Info, ...NOTICE },
  paused: { icon: Pause, ...NOTICE },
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

  // A one-second clock for this view only: it moves "Dialing" on to "Waiting
  // for an answer" and times a slow stage. It asks the server nothing.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const progress = dialer.progress;
  // The stage shown last is passed back in, so "Waiting for an answer" is
  // kept while leads remain in the dialer (see screenStage).
  const shown = useRef<{ stage: ScreenStage; at: number } | null>(null);
  const stage = screenStage(dialer.status, progress, now, shown.current ? shown.current.stage : null);
  // A slow stage is timed from the moment this screen first showed it, never
  // from an older time the backend reports.
  const firstSeen = shown.current && shown.current.stage === stage ? shown.current : { stage, at: now };
  shown.current = firstSeen;
  const startedAt = slowStageClockStart(stage, progress, firstSeen.at);
  // The simulator loads nothing by itself, so "slow" means nothing there: point at its panel instead.
  const slowHint = dialer.isSimulator
    ? stage === "loading_leads"
      ? 'Simulator: nothing loads by itself. Click "Fill the dialer now" in the simulator panel.'
      : null
    : slowStageHint(stage, Math.max(0, now - startedAt));
  const hero = HERO[stage];
  const HeroIcon = hero.icon;
  const reason = stage === "nothing_to_dial" ? (progress?.reason ?? null) : null;
  // A backend that does not report progress yet: the old "nothing to dial" line.
  const legacyNothingToDial = stage === "unknown" && queue.length === 0 && Boolean(lastFeed);

  return (
    <div className="space-y-4" data-testid="dialer-waiting" data-paused={paused ? "yes" : "no"} data-stage={stage}>
      <section className={`flex min-h-[21rem] flex-col items-center justify-center rounded-2xl border bg-gradient-to-b to-white p-6 text-center shadow-sm dark:to-gray-900 ${hero.card}`}>
        <div className={`mb-3 flex h-14 w-14 items-center justify-center rounded-full ${hero.badge}`}>
          <HeroIcon
            aria-hidden="true"
            className={`h-7 w-7 ${hero.spin ? "motion-safe:animate-spin" : ""} ${hero.pulse ? "motion-safe:animate-pulse" : ""}`}
          />
        </div>
        {/* Announced when the stage changes, so a screen reader hears what the eye sees. */}
        <div role="status" aria-live="polite">
          <h2 data-testid="dialer-waiting-title" className="text-xl font-bold text-slate-800 dark:text-gray-100">
            {stageTitle(stage)}
          </h2>
          <p className="mx-auto mt-1 max-w-xl text-sm text-slate-600 dark:text-gray-300">{stageText(stage)}</p>
        </div>
        {!paused && <DialerProgressSteps stage={stage} />}
        {slowHint && (
          <p data-testid="dialer-slow-hint" role="status" className="mx-auto mt-4 flex max-w-xl items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-left text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            {dialer.isSimulator ? <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> : <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>{slowHint}</span>
          </p>
        )}
        {reason && (
          <p
            data-testid="dialer-nothing-to-dial"
            data-reason={reason.code}
            role="status"
            className="mx-auto mt-4 flex max-w-xl items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-left text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {describeNothingToDial(reason, { brand: dialer.brand })}
              {dialer.canManage && reason.missingConfig.length > 0 && ` Missing on the server: ${reason.missingConfig.join(", ")}.`}
            </span>
          </p>
        )}
        {legacyNothingToDial && (
          <p data-testid="dialer-nothing-to-dial" className="mx-auto mt-3 max-w-xl rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            Nothing to dial right now.
            {heldBack.length > 0 && ` Held back: ${heldBack.map(([why, n]) => `${n} ${SKIP_REASON[why] ?? why}`).join("; ")}.`}
          </p>
        )}
        {hotCount > 0 && (
          <button
            type="button"
            onClick={onOpenHot}
            className="dialer-focus mt-5 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-500"
          >
            <Flame aria-hidden="true" className="h-4 w-4" /> {dialer.mode === "ringbaba"
              ? `${hotCount} Hot ${hotCount === 1 ? "lead or callback is" : "leads and callbacks are"} due: call them yourself`
              : `${hotCount} Hot ${hotCount === 1 ? "lead is" : "leads are"} due today: call them yourself`}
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
            <p data-testid="dialer-queue-empty" className="px-4 py-8 text-center text-sm text-slate-500 dark:text-gray-400">
              {stage === "connecting_phone"
                ? "No leads yet. They are sent once your phone is connected."
                : stage === "loading_leads"
                  ? "No leads yet. The dialer is choosing them now."
                  : stage === "nothing_to_dial"
                    ? "No leads in the dialer. The reason is above."
                    : "No leads waiting in the dialer."}
            </p>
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
            <PhoneMissed aria-hidden="true" className="h-4 w-4 self-center text-slate-500" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-gray-100">Calls nobody took</h3>
            <span className="text-xs text-slate-500 dark:text-gray-400">
              logged automatically{recent.length > 0 ? ` · latest ${recent.length}` : ""}
            </span>
          </header>
          {recent.length === 0 ? (
            <p data-testid="auto-results-empty" className="px-4 py-8 text-center text-sm text-slate-500 dark:text-gray-400">
              Nothing logged yet. Calls that ring out, reach a machine or hit a bad number appear here by themselves.
            </p>
          ) : (
            // Newest first. A fixed column for the time keeps every row lined
            // up, and the list scrolls inside the card instead of growing.
            <ul className="max-h-[26rem] divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
              {recent.map((r) => {
                const label = automaticResultLabel(r);
                const ResultIcon = TONE_ICON[label.tone];
                return (
                  <li
                    key={r.id}
                    data-testid="auto-result"
                    data-dial-result={r.dialResult ?? ""}
                    data-result-code={r.resultCode ?? ""}
                    className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 px-4 py-2.5 text-sm"
                  >
                    <span className="pt-0.5 text-xs tabular-nums text-slate-500 dark:text-gray-400">{clock(r.calledAt)}</span>
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <span className="shrink-0 font-semibold text-slate-800 dark:text-gray-100">{r.companySymbol ?? "—"}</span>
                        <span className="truncate text-slate-600 dark:text-gray-300" title={r.leadName ?? ""}>
                          {r.leadName ?? ""}
                        </span>
                      </div>
                      <span className={`mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium ${TONE[label.tone]}`}>
                        <ResultIcon aria-hidden="true" className="h-3 w-3 shrink-0" />
                        {label.text}
                      </span>
                    </div>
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
