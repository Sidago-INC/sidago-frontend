import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, FlaskConical, Play, Users } from "lucide-react";
import type { DialerController } from "../_lib/useDialer";
import type { SimulatorStatus } from "../_lib/dialerApi";

const NEXT_CALL: Array<{ status: SimulatorStatus; label: string }> = [
  { status: "NA", label: "Nobody answers" },
  { status: "B", label: "The line is busy" },
  { status: "DC", label: "The number is disconnected" },
  { status: "AL", label: "A machine answers, voicemail is played" },
  { status: "AA", label: "A machine answers, no voicemail" },
  { status: "DROP", label: "A person answers but no agent is free" },
  { status: "PDROP", label: "The call fails on the network" },
];

const btn =
  "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

/**
 * Staging only. Stands in for VICIdial and the phone network so the flow can
 * be tested before the server exists. Agents never see it: in production
 * VICIdial dials, detects machines and reports every result by itself.
 * Every control acts on this page's agent's leads only.
 */
export function SimulatorPanel({ dialer }: { dialer: DialerController }) {
  const [open, setOpen] = useState(true);
  const [next, setNext] = useState<SimulatorStatus>("NA");
  const live = Boolean(dialer.activeCall);
  // Fold away while a call is live, so the panel never covers the outcome
  // buttons; open again once the outcome is saved (unless folded by hand).
  const foldedForCall = useRef(false);
  useEffect(() => {
    if (live) {
      setOpen((wasOpen) => {
        foldedForCall.current = wasOpen;
        return false;
      });
    } else if (foldedForCall.current) {
      foldedForCall.current = false;
      setOpen(true);
    }
  }, [live]);
  if (!dialer.isSimulator || !dialer.sessionOpen) return null;

  return (
    <aside data-testid="sim-panel" data-open={open ? "yes" : "no"} className="fixed bottom-4 right-4 z-40 w-[340px] max-w-[calc(100vw-2rem)] rounded-xl border-2 border-dashed border-orange-300 bg-white shadow-xl dark:border-orange-800 dark:bg-gray-900">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-testid="sim-toggle"
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
      >
        <FlaskConical className="h-4 w-4 text-orange-600" />
        <span className="text-xs font-bold uppercase tracking-wide text-orange-700 dark:text-orange-300">
          Staging simulator · testers only
        </span>
        {!open && live && (
          <span className="text-[10px] font-semibold normal-case text-slate-500 dark:text-gray-400">folded during the call</span>
        )}
        {dialer.autoRun && (
          <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-bold uppercase text-orange-800 dark:bg-orange-900/40 dark:text-orange-200">
            running
          </span>
        )}
        {open ? <ChevronDown className="ml-auto h-4 w-4 text-slate-400" /> : <ChevronUp className="ml-auto h-4 w-4 text-slate-400" />}
      </button>
      {open && (
        <div className="space-y-3 border-t border-orange-200 px-3 pb-3 pt-2 dark:border-orange-900">
          <p className="text-xs text-slate-600 dark:text-gray-400">
            Plays the part of VICIdial and the phone network. Agents never see this panel: in production VICIdial dials,
            detects machines and reports every result by itself.
          </p>

          <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-orange-50 p-2 dark:bg-orange-950/30">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4"
              checked={dialer.autoRun}
              data-testid="sim-autorun"
              onChange={(e) => dialer.setAutoRun(e.target.checked)}
            />
            <span className="text-xs text-slate-700 dark:text-gray-200">
              <b>Run calls automatically.</b> One call plays out every few seconds with a realistic mix (most ring out,
              some reach a machine, about 1 in 8 answers). It waits while you're on a call or paused, so you can work it
              like a real shift.
            </span>
          </label>

          <div className="space-y-2">
            <p className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Or step by step
              <span className="normal-case tracking-normal text-slate-600 dark:text-gray-300">Waiting: {dialer.waiting ?? 0}</span>
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" className={`${btn} border border-slate-300 text-slate-700 dark:border-gray-700 dark:text-gray-200`} disabled={dialer.busy} onClick={dialer.sim.tick} data-testid="sim-fill">
                Fill the dialer now
              </button>
              <button type="button" className={`${btn} bg-blue-600 text-white hover:bg-blue-500`} disabled={dialer.busy || live} onClick={dialer.sim.answer} data-testid="sim-answer">
                A person answers
              </button>
              <button
                type="button"
                className={`${btn} col-span-2 border border-blue-300 text-blue-800 dark:border-blue-800 dark:text-blue-200`}
                disabled={dialer.busy || live}
                onClick={() => dialer.sim.answerMany(2)}
                data-testid="sim-answer-two"
                title="Shows what happens when more people answer than there are free agents"
              >
                <Users className="h-3.5 w-3.5" /> Two people answer at once
              </button>
            </div>
            <div className="flex gap-1.5">
              <select
                value={next}
                onChange={(e) => setNext(e.target.value as SimulatorStatus)}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
                aria-label="How the next call ends"
                data-testid="sim-next"
              >
                {NEXT_CALL.map((n) => (
                  <option key={n.status} value={n.status}>
                    Next call: {n.label}
                  </option>
                ))}
              </select>
              <button type="button" className={`${btn} bg-slate-800 text-white hover:bg-slate-700 dark:bg-gray-700`} disabled={dialer.busy} onClick={() => dialer.sim.result(next)} data-testid="sim-play">
                <Play className="h-3.5 w-3.5" /> Play
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
