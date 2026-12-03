import { useEffect, useState } from "react";
import { CircleCheck, Headphones, Loader2, Pause, PhoneCall, TriangleAlert, type LucideIcon } from "lucide-react";
import { dialerAdminApi, type LiveAgentState, type LiveBrand, type LiveStats, type LiveView } from "../_lib/dialerAdminApi";
import { Pill, Section, errMessage, td, th } from "./adminUi";

const REFRESH_MS = 5_000;

const STATE: Record<LiveAgentState, { label: string; icon: LucideIcon; className: string }> = {
  starting: { label: "Connecting phone", icon: Loader2, className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200" },
  ready: { label: "Waiting for a call", icon: Headphones, className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200" },
  on_call: { label: "On a call", icon: PhoneCall, className: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200" },
  paused: { label: "Paused", icon: Pause, className: "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200" },
};

function percent(value: number | null): string {
  return value === null ? "—" : `${value.toFixed(1)}%`;
}

/** "45 s", "12 min", "2 h 05 min": how long, measured on the server's clock. */
function duration(fromIso: string | null, atIso: string): string {
  if (!fromIso) return "—";
  const seconds = Math.max(0, Math.round((Date.parse(atIso) - Date.parse(fromIso)) / 1000));
  if (!Number.isFinite(seconds)) return "—";
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

/**
 * The live manager view: who is dialing and their state, leads waiting, today's
 * counts, and the answer rate and dropped-call rate against the limit.
 *
 * Refreshes every few seconds while this screen is open and the browser tab is
 * in view; it stops when the manager leaves the page or switches tab, and
 * starts again (with a fresh read) when they come back.
 */
export function LiveSection() {
  const [view, setView] = useState<LiveView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tabVisible, setTabVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");

  useEffect(() => {
    const onChange = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);

  useEffect(() => {
    if (!tabVisible) return;
    let cancelled = false;
    let inFlight = false;
    const load = async () => {
      if (inFlight) return; // a slow answer must not pile requests up
      inFlight = true;
      try {
        const res = await dialerAdminApi.live();
        if (cancelled) return;
        setView(res);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(errMessage(err));
      } finally {
        inFlight = false;
      }
    };
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [tabVisible]);

  const dialing = view ? view.brands.reduce((n, b) => n + b.agents.length, 0) : 0;

  return (
    <Section
      title="Live"
      hint="Who is dialing now, and how the calls are going. Refreshes every 5 seconds while this page is open."
      actions={
        view && (
          <span className="text-xs text-slate-500 dark:text-gray-400" data-testid="live-updated">
            Updated {new Date(view.at).toLocaleTimeString()}
          </span>
        )
      }
    >
      {error && (
        <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
          <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            The live view could not be refreshed: {error}
            {view ? " The figures below are the last ones received." : ""}
          </span>
        </p>
      )}
      {!view && !error && <p className="text-sm text-slate-500 dark:text-gray-400">Loading the live view…</p>}
      {view && view.brands.length === 0 && (
        <p className="text-sm text-slate-500 dark:text-gray-400">
          Dialing is not switched on for any brand, and nobody is dialing.
        </p>
      )}
      {view && view.brands.length > 0 && (
        <div className="space-y-4" data-testid="live-brands" data-dialing={dialing}>
          {view.brands.map((b) => (
            <BrandLive key={b.brandId} b={b} at={view.at} recentMinutes={view.recentMinutes} />
          ))}
        </div>
      )}
    </Section>
  );
}

function BrandLive({ b, at, recentMinutes }: { b: LiveBrand; at: string; recentMinutes: number }) {
  const lines = b.lines.gentle
    ? `1 line per agent (gentler dialing: only one agent is on; ${b.lines.configured} when a second joins)`
    : `${b.lines.inForce ?? b.lines.configured} ${(b.lines.inForce ?? b.lines.configured) === 1 ? "line" : "lines"} per free agent at most`;

  return (
    <div data-testid={`live-brand-${b.brand}`} className="rounded-lg border border-slate-200 p-3 dark:border-gray-800">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="font-bold uppercase text-slate-900 dark:text-gray-100">{b.brand}</span>
        <Pill ok={b.dialingEnabled}>{b.dialingEnabled ? "Dialing on" : "Dialing off"}</Pill>
        <span className="text-sm text-slate-600 dark:text-gray-300">
          {b.agents.length} {b.agents.length === 1 ? "agent" : "agents"} dialing · {b.leadsWaiting} {b.leadsWaiting === 1 ? "lead" : "leads"} waiting in the
          dialer · {lines}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-3 dark:border-gray-800">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">Answer rate</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <RateFigure label="Today" value={b.today.answerRate} detail={`${b.today.answered} of ${b.today.placed} calls answered by a person`} />
            <RateFigure label={`Last ${recentMinutes} min`} value={b.last30Minutes.answerRate} detail={`${b.last30Minutes.answered} of ${b.last30Minutes.placed}`} />
          </div>
        </div>
        <DroppedRate b={b} recentMinutes={recentMinutes} />
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[640px]" data-testid="live-counts">
          <caption className="sr-only">Calls by result, today and in the last {recentMinutes} minutes</caption>
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}></th>
              <th className={th}>Placed</th>
              <th className={th}>Connected</th>
              <th className={th}>No answer</th>
              <th className={th}>Busy</th>
              <th className={th}>Machine</th>
              <th className={th}>Bad number</th>
              <th className={th}>Dropped</th>
              <th className={th}>Failed</th>
            </tr>
          </thead>
          <tbody>
            <CountsRow label="Today" s={b.today} />
            <CountsRow label={`Last ${recentMinutes} min`} s={b.last30Minutes} />
          </tbody>
        </table>
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px]" data-testid="live-agents">
          <caption className="sr-only">Agents dialing now on {b.brand}</caption>
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}>Agent</th>
              <th className={th}>State</th>
              <th className={th}>For</th>
              <th className={th}>Leads waiting</th>
              <th className={th}>Dialing since</th>
            </tr>
          </thead>
          <tbody>
            {b.agents.map((a) => {
              const s = STATE[a.state] ?? STATE.starting;
              const Icon = s.icon;
              return (
                <tr key={a.userId} data-testid="live-agent" data-state={a.state} className="border-b border-slate-100 dark:border-gray-800">
                  <td className={td}>
                    <div className="font-semibold">{a.name ?? a.slug ?? "Unknown agent"}</div>
                    {!a.pageAlive && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" /> Their dialer page has not answered for 2 minutes: no leads are sent to them
                      </div>
                    )}
                  </td>
                  <td className={td}>
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>
                      <Icon aria-hidden="true" className="h-3.5 w-3.5" /> {s.label}
                    </span>
                  </td>
                  <td className={`${td} tabular-nums`}>{duration(a.since, at)}</td>
                  <td className={`${td} tabular-nums`}>{a.leadsWaiting}</td>
                  <td className={`${td} tabular-nums`}>{new Date(a.sessionStartedAt).toLocaleTimeString()}</td>
                </tr>
              );
            })}
            {b.agents.length === 0 && (
              <tr>
                <td className={td} colSpan={5}>
                  Nobody is dialing on {b.brand} right now.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RateFigure({ label, value, detail }: { label: string; value: number | null; detail: string }) {
  return (
    <div>
      <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">{label}</span>{" "}
      <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-gray-100">{percent(value)}</span>
      <div className="text-xs text-slate-500 dark:text-gray-400">{value === null ? "no calls yet" : detail}</div>
    </div>
  );
}

/**
 * Dropped calls (a person answered and no agent was free) against the limit.
 * Over the limit is said in words, with a warning sign and a heavier frame as
 * well as the red: it must not depend on seeing colour.
 */
function DroppedRate({ b, recentMinutes }: { b: LiveBrand; recentMinutes: number }) {
  const over = b.today.overDroppedLimit || b.last30Minutes.overDroppedLimit;
  const limit = `${b.droppedCallLimitPercent.toFixed(1)}%`;
  const verdict = (s: LiveStats) =>
    s.droppedRate === null ? "nobody has answered yet" : s.overDroppedLimit ? `OVER the ${limit} limit` : `within the ${limit} limit`;

  return (
    <div
      data-testid="live-dropped-rate"
      data-over={over ? "yes" : "no"}
      className={
        over
          ? "rounded-lg border-2 border-red-600 bg-red-50 p-3 dark:border-red-500 dark:bg-red-950/40"
          : "rounded-lg border border-slate-200 p-3 dark:border-gray-800"
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">Dropped-call rate · limit {limit}</span>
        {over ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-white">
            <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" /> Over the limit
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
            <CircleCheck aria-hidden="true" className="h-3.5 w-3.5" /> Within the limit
          </span>
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <DroppedFigure label="Today" s={b.today} verdict={verdict(b.today)} />
        <DroppedFigure label={`Last ${recentMinutes} min`} s={b.last30Minutes} verdict={verdict(b.last30Minutes)} />
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
        Dropped = a person answered and no agent was free, so the dialer hung up. The rate is dropped calls out of calls a person answered.
        {over && " Fewer lines per agent, or more agents dialing, brings it down."}
      </p>
    </div>
  );
}

function DroppedFigure({ label, s, verdict }: { label: string; s: LiveStats; verdict: string }) {
  return (
    <div>
      <span className="text-xs font-semibold text-slate-500 dark:text-gray-400">{label}</span>{" "}
      <span className={`text-lg font-bold tabular-nums ${s.overDroppedLimit ? "text-red-700 underline decoration-2 dark:text-red-300" : "text-slate-900 dark:text-gray-100"}`}>
        {percent(s.droppedRate)}
      </span>
      <div className={`text-xs ${s.overDroppedLimit ? "font-bold text-red-700 dark:text-red-300" : "text-slate-500 dark:text-gray-400"}`}>
        {s.dropped} of {s.answered} answered · {verdict}
      </div>
    </div>
  );
}

function CountsRow({ label, s }: { label: string; s: LiveStats }) {
  const cell = `${td} tabular-nums`;
  return (
    <tr className="border-b border-slate-100 dark:border-gray-800">
      <th scope="row" className={`${td} text-left font-semibold`}>
        {label}
      </th>
      <td className={cell}>{s.placed}</td>
      <td className={cell}>{s.connected}</td>
      <td className={cell}>{s.noAnswer}</td>
      <td className={cell}>{s.busy}</td>
      <td className={cell}>{s.machine}</td>
      <td className={cell}>{s.badNumber}</td>
      <td className={`${cell} ${s.dropped > 0 ? "font-semibold" : ""}`}>{s.dropped}</td>
      <td className={cell}>{s.failed}</td>
    </tr>
  );
}
