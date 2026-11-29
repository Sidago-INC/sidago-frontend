import { Flame, Info, ListOrdered, Pause, Play, Power, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useRef } from "react";
import type { DialerController } from "../_lib/useDialer";
import type { AgentScreenLogin } from "../_lib/dialerApi";

const STATUS_LABEL: Record<string, { label: string; className: string; dot: string }> = {
  idle: { label: "Dialer off", className: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300", dot: "bg-slate-400" },
  ended: { label: "Dialer off", className: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300", dot: "bg-slate-400" },
  starting: { label: "Starting…", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200", dot: "bg-amber-500" },
  ready: { label: "Waiting for a call", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200", dot: "bg-emerald-500 animate-pulse" },
  paused: { label: "Paused", className: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200", dot: "bg-amber-500" },
  on_call: { label: "On a call", className: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200", dot: "bg-blue-600 animate-pulse" },
};

/**
 * The hidden VICIdial agent screen. The login is POSTed into the frame by a
 * form that submits itself once, so the passwords are never part of a URL.
 */
function AgentScreenFrame({ login }: { login: AgentScreenLogin }) {
  const formRef = useRef<HTMLFormElement>(null);
  const frameName = "vicidial-agent-session";
  useEffect(() => {
    formRef.current?.submit();
  }, [login]);
  return (
    <>
      <iframe
        name={frameName}
        title="VICIdial agent session"
        allow="microphone; autoplay"
        style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none", border: 0 }}
      />
      <form ref={formRef} method="post" action={login.action} target={frameName} style={{ display: "none" }}>
        {Object.entries(login.fields).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} readOnly />
        ))}
      </form>
    </>
  );
}

const btn =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

/**
 * The dialing bar at the top of the Calls page: status, the agent's controls,
 * how many of their leads are in the dialer, and the Hot leads button (Hot
 * leads are never auto-dialled, so they get their own way in).
 *
 * For agents it renders nothing when the dialer is off or not switched on for
 * the brand, so the page is unchanged; someone who can manage the dialer gets a
 * one-line pointer to the settings instead.
 */
export function DialerBar({
  dialer,
  hotCount,
  onOpenHot,
}: {
  dialer: DialerController;
  hotCount: number;
  onOpenHot: () => void;
}) {
  if (!dialer.available && !dialer.sessionOpen) {
    if (dialer.mode === "off" || !dialer.canManage) return null;
    return (
      <section data-testid="dialer-off-note" className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 shadow-sm dark:border-gray-800 dark:bg-gray-900 dark:text-gray-300">
        <Info className="h-4 w-4 shrink-0" />
        <span>
          Predictive dialing is off for <b>{dialer.brand.toUpperCase() || "this brand"}</b>, so this agent has no dialer
          controls.
        </span>
        <Link to="/dialer-admin" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
          Switch it on in Predictive Dialer settings
        </Link>
      </section>
    );
  }
  const s = STATUS_LABEL[dialer.status] ?? STATUS_LABEL.idle;

  return (
    <section data-testid="dialer-bar" data-status={dialer.status} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-slate-800 dark:text-gray-100">
          Predictive dialing{dialer.brand ? ` · ${dialer.brand.toUpperCase()}` : ""}
        </span>
        <span data-testid="dialer-status" className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>
          <span className={`h-2 w-2 rounded-full ${s.dot}`} />
          {s.label}
        </span>
        {dialer.sessionOpen && dialer.waiting !== null && (
          <span
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-gray-800 dark:text-gray-200"
            title="Your leads waiting in the dialer right now (one per company)"
            data-testid="dialer-waiting-count"
            data-count={dialer.waiting ?? 0}
          >
            <ListOrdered className="h-3.5 w-3.5" /> In the dialer: {dialer.waiting}
          </span>
        )}
        {dialer.isSimulator && (
          <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-800 dark:bg-orange-900/40 dark:text-orange-200">
            Staging simulator: nothing is really dialled
          </span>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenHot}
            data-testid="hot-leads-button"
            data-count={hotCount}
            className={`${btn} ${
              hotCount > 0
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
            }`}
            title="Hot leads and callbacks due today. The dialer never calls these: you call them yourself."
          >
            <Flame className="h-4 w-4" /> Hot leads today
            <span className={`rounded-full px-1.5 text-xs ${hotCount > 0 ? "bg-white/25" : "bg-slate-200 dark:bg-gray-700"}`}>{hotCount}</span>
          </button>
          {!dialer.sessionOpen && (
            <button type="button" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`} disabled={dialer.busy} onClick={dialer.start} data-testid="dialer-start">
              <Power className="h-4 w-4" /> Start dialing
            </button>
          )}
          {dialer.sessionOpen && dialer.status !== "paused" && (
            <button type="button" className={`${btn} bg-amber-500 text-white hover:bg-amber-400`} disabled={dialer.busy || dialer.status === "on_call"} onClick={dialer.pause} data-testid="dialer-pause">
              <Pause className="h-4 w-4" /> Pause
            </button>
          )}
          {dialer.status === "paused" && (
            <button type="button" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`} disabled={dialer.busy} onClick={dialer.resume} data-testid="dialer-resume">
              <Play className="h-4 w-4" /> Resume
            </button>
          )}
          {dialer.sessionOpen && (
            <button
              type="button"
              className={`${btn} border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800`}
              disabled={dialer.busy || dialer.status === "on_call"}
              onClick={dialer.stop}
              data-testid="dialer-stop"
            >
              <X className="h-4 w-4" /> Stop
            </button>
          )}
        </div>
      </div>

      {!dialer.sessionOpen && (
        <p data-testid="dialer-hint" className="mt-2 text-xs text-slate-500 dark:text-gray-400">
          <b>Start dialing</b> and the dialer calls your General leads for you, several at once, and connects you to
          whoever answers. Hot leads and callbacks are never auto-dialled: call them from <b>Hot leads today</b>.
        </p>
      )}

      {(dialer.error || dialer.notice) && (
        <div
          data-testid="dialer-message"
          data-kind={dialer.error ? "error" : "notice"}
          className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
            dialer.error
              ? "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"
              : "bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-100"
          }`}
        >
          <span className="flex-1">{dialer.error ?? dialer.notice}</span>
          <button type="button" aria-label="Dismiss" onClick={dialer.clearMessages}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* VICIdial's own agent screen and browser phone, kept out of sight.
          It must stay rendered (not display:none) for the audio to run. */}
      {dialer.agentScreen && <AgentScreenFrame login={dialer.agentScreen} />}
    </section>
  );
}
