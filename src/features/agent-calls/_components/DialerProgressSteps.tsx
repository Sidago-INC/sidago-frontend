import { Check, TriangleAlert } from "lucide-react";
import { START_STEPS, stepIndex, type ScreenStage } from "../_lib/dialerProgress";

type StepState = "done" | "current" | "blocked" | "todo";

const CIRCLE: Record<StepState, string> = {
  done: "border-emerald-600 bg-emerald-600 text-white",
  current: "border-emerald-600 bg-white text-emerald-700 dark:bg-gray-900 dark:text-emerald-300",
  blocked: "border-amber-500 bg-amber-500 text-white",
  todo: "border-slate-300 bg-white text-slate-400 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-500",
};

const LABEL: Record<StepState, string> = {
  done: "text-slate-600 dark:text-gray-300",
  current: "font-semibold text-slate-900 dark:text-gray-100",
  blocked: "font-semibold text-amber-800 dark:text-amber-200",
  todo: "text-slate-400 dark:text-gray-500",
};

// Read out with the label, so the state is never carried by colour alone.
const SPOKEN: Record<StepState, string> = {
  done: "done",
  current: "in progress",
  blocked: "stopped here",
  todo: "not started",
};

/**
 * The start-up steps in order: connecting your phone, loading your leads,
 * dialing, waiting for an answer. Finished steps get a tick, the current one a
 * ring with a soft pulse, and when nothing can be dialed the stepper stops at
 * "Loading your leads" with a warning mark.
 */
export function DialerProgressSteps({ stage }: { stage: ScreenStage }) {
  const current = stepIndex(stage);
  if (current < 0) return null;
  const blocked = stage === "nothing_to_dial";

  return (
    <ol data-testid="dialer-steps" data-stage={stage} aria-label="Start-up progress" className="mx-auto mt-5 flex w-full max-w-2xl items-start">
      {START_STEPS.map((step, i) => {
        const state: StepState = i < current ? "done" : i > current ? "todo" : blocked ? "blocked" : "current";
        return (
          <li
            key={step.stage}
            data-state={state}
            aria-current={state === "current" || state === "blocked" ? "step" : undefined}
            className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 px-1 text-center"
          >
            {/* The line from the previous step's circle to this one. */}
            {i > 0 && (
              <span
                aria-hidden="true"
                className={`absolute right-1/2 top-3.5 h-0.5 w-full -translate-y-1/2 ${
                  i <= current ? "bg-emerald-500 dark:bg-emerald-600" : "bg-slate-200 dark:bg-gray-700"
                }`}
              />
            )}
            <span className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold ${CIRCLE[state]}`}>
              {state === "done" ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : state === "blocked" ? (
                <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
              ) : state === "current" ? (
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-emerald-500 motion-safe:animate-pulse" />
              ) : (
                <span aria-hidden="true">{i + 1}</span>
              )}
            </span>
            <span className={`text-xs leading-tight sm:text-sm ${LABEL[state]}`}>
              {state === "blocked" ? "No leads to dial" : step.label}
              <span className="sr-only">: {SPOKEN[state]}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
