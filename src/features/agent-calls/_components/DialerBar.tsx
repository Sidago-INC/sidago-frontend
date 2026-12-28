import { Flame, Headphones, Info, ListOrdered, Loader2, Pause, PhoneCall, Play, Power, PowerOff, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import type { DialerController } from "../_lib/useDialer";
import type { AgentScreenLogin } from "../_lib/dialerApi";
import { screenStage, stageTitle } from "../_lib/dialerProgress";

type StatusLook = {
  /** The session status in words. The dialer test suite reads these exact labels. */
  label: string;
  icon: LucideIcon;
  spin?: boolean;
  /** The strip down the left edge of the bar. */
  strip: string;
  /** The icon tile. */
  tile: string;
  text: string;
  dot: string;
};

const OFF: StatusLook = {
  label: "Dialer off",
  icon: PowerOff,
  strip: "bg-slate-300 dark:bg-gray-700",
  tile: "bg-slate-100 text-slate-500 dark:bg-gray-800 dark:text-gray-400",
  text: "text-slate-700 dark:text-gray-200",
  dot: "bg-slate-400",
};

const STATUS_LOOK: Record<string, StatusLook> = {
  idle: OFF,
  ended: OFF,
  starting: {
    label: "Starting…",
    icon: Loader2,
    spin: true,
    strip: "bg-amber-400",
    tile: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    text: "text-amber-800 dark:text-amber-200",
    dot: "bg-amber-500",
  },
  ready: {
    label: "Waiting for a call",
    icon: Headphones,
    strip: "bg-emerald-500",
    tile: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    text: "text-emerald-800 dark:text-emerald-200",
    dot: "bg-emerald-500 motion-safe:animate-pulse",
  },
  paused: {
    label: "Paused",
    icon: Pause,
    strip: "bg-amber-400",
    tile: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    text: "text-amber-800 dark:text-amber-200",
    dot: "bg-amber-500",
  },
  on_call: {
    label: "On a call",
    icon: PhoneCall,
    strip: "bg-blue-600",
    tile: "bg-blue-600 text-white",
    text: "text-blue-800 dark:text-blue-200",
    dot: "bg-blue-600 motion-safe:animate-pulse",
  },
};

/**
 * The hidden VICIdial agent screen, opened by its address with the login in
 * the query string. VICIdial only goes straight through to the agent screen
 * when it is opened this way (production check 2026-11-29: a form POST into
 * the frame stops at its login form, which nobody can click inside a hidden
 * frame). The backend sends the login as action + fields.
 */
function AgentScreenFrame({ login }: { login: AgentScreenLogin }) {
  const src = `${login.action}?${new URLSearchParams(login.fields).toString()}`;
  return (
    <iframe
      key={src}
      src={src}
      title="VICIdial agent session"
      allow="microphone; autoplay"
      style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none", border: 0 }}
    />
  );
}

// 44 px tall: comfortable to hit while talking.
const btn =
  "dialer-focus inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const chip = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold";

/**
 * The dialing bar at the top of the Calls page: the session's state (said in
 * words, with an icon and a coloured strip, so it reads at a glance), the
 * agent's controls, how many of their leads are in the dialer, and the Hot
 * leads button (Hot leads are never auto-dialled, so they get their own way in).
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
  const s = STATUS_LOOK[dialer.status] ?? OFF;
  const StatusIcon = s.icon;
  // What the dialer is doing while the agent waits (loading leads, dialing,
  // nothing to dial). Read from what the page already has; the waiting view
  // below shows the same thing in full.
  const stage = dialer.status === "ready" ? screenStage(dialer.status, dialer.progress, Date.now()) : null;
  const stageNote = stage && stage !== "unknown" ? stageTitle(stage) : null;

  return (
    <section
      data-testid="dialer-bar"
      data-status={dialer.status}
      aria-label="Predictive dialing"
      className="relative overflow-hidden rounded-xl border border-slate-200 bg-white py-3 pl-5 pr-3 shadow-sm dark:border-gray-800 dark:bg-gray-900"
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 transition-colors ${s.strip}`} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${s.tile}`}>
            <StatusIcon className={`h-5 w-5 ${s.spin ? "motion-safe:animate-spin" : ""}`} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400">
              Predictive dialing{dialer.brand ? ` · ${dialer.brand.toUpperCase()}` : ""}
            </p>
            <p className={`flex items-center gap-2 text-lg font-bold leading-tight ${s.text}`} role="status" aria-live="polite">
              <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.dot}`} />
              <span data-testid="dialer-status">{s.label}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stageNote && (
            <span data-testid="dialer-stage" data-stage={stage ?? ""} className={`${chip} bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200`}>
              {stage === "nothing_to_dial" && <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />}
              {stageNote}
            </span>
          )}
          {dialer.sessionOpen && dialer.waiting !== null && (
            <span
              className={`${chip} bg-slate-100 tabular-nums text-slate-700 dark:bg-gray-800 dark:text-gray-200`}
              title="Your leads waiting in the dialer right now (one per company)"
              data-testid="dialer-waiting-count"
              data-count={dialer.waiting ?? 0}
            >
              <ListOrdered aria-hidden="true" className="h-3.5 w-3.5" /> In the dialer: {dialer.waiting}
            </span>
          )}
          {dialer.isSimulator && (
            <span className={`${chip} bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200`}>
              Staging simulator: nothing is really dialled
            </span>
          )}
          {dialer.testPhonesOnly && !dialer.isSimulator && (
            <span
              data-testid="dialer-test-phones"
              title="On staging every number the dialer calls is replaced by a test phone. No lead's own number rings."
              className={`${chip} bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200`}
            >
              <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" /> Staging: only the test phones are dialed
            </span>
          )}
        </div>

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
            <Flame aria-hidden="true" className="h-4 w-4" /> {dialer.mode === "ringbaba" ? "Hot leads and callbacks" : "Hot leads today"}
            <span className={`rounded-full px-1.5 text-xs tabular-nums ${hotCount > 0 ? "bg-white/25" : "bg-slate-200 dark:bg-gray-700"}`}>{hotCount}</span>
          </button>
          {!dialer.sessionOpen && (
            <button type="button" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`} disabled={dialer.busy} onClick={dialer.start} data-testid="dialer-start">
              <Power aria-hidden="true" className="h-4 w-4" /> Start dialing
            </button>
          )}
          {dialer.sessionOpen && dialer.status !== "paused" && (
            <button
              type="button"
              className={`${btn} bg-amber-500 text-white hover:bg-amber-400`}
              disabled={dialer.busy || dialer.status === "on_call"}
              title={dialer.status === "on_call" ? "Pick an outcome for the live call first" : undefined}
              onClick={dialer.pause}
              data-testid="dialer-pause"
            >
              <Pause aria-hidden="true" className="h-4 w-4" /> Pause
            </button>
          )}
          {dialer.status === "paused" && (
            <button type="button" className={`${btn} bg-emerald-600 text-white hover:bg-emerald-500`} disabled={dialer.busy} onClick={dialer.resume} data-testid="dialer-resume">
              <Play aria-hidden="true" className="h-4 w-4" /> Resume
            </button>
          )}
          {dialer.sessionOpen && (
            <button
              type="button"
              className={`${btn} border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800`}
              disabled={dialer.busy || dialer.status === "on_call"}
              title={dialer.status === "on_call" ? "Pick an outcome for the live call first" : undefined}
              onClick={dialer.stop}
              data-testid="dialer-stop"
            >
              <X aria-hidden="true" className="h-4 w-4" /> Stop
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
          role={dialer.error ? "alert" : "status"}
          className={`mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm ${
            dialer.error
              ? "bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200"
              : "bg-sky-50 text-sky-900 dark:bg-sky-950/40 dark:text-sky-100"
          }`}
        >
          {dialer.error ? <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> : <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />}
          <span className="flex-1">{dialer.error ?? dialer.notice}</span>
          <button
            type="button"
            aria-label="Dismiss this message"
            onClick={dialer.clearMessages}
            className="dialer-focus -m-1 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* VICIdial's own agent screen and browser phone, kept out of sight.
          It must stay rendered (not display:none) for the audio to run. */}
      {dialer.agentScreen && <AgentScreenFrame login={dialer.agentScreen} />}
    </section>
  );
}
