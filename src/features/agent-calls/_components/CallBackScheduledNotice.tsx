import { CalendarClock, X } from "lucide-react";
import { formatDayLabel } from "@/lib/date-range-label";

export type CallBackScheduledInfo = {
  leadName: string;
  /** 'YYYY-MM-DD': the agent's date, or the day after the call (+1). */
  firstTouch: string;
  /** 'YYYY-MM-DD': one week later (+7). */
  secondTouch: string;
};

/**
 * Confirms the Call Lead Back schedule right after the result is saved.
 *
 * A Call Lead Back lead leaves the queue until its first date, so without
 * this the agent never saw that two call backs were booked, or for when.
 * Stays until dismissed or until the next result is saved.
 */
export function CallBackScheduledNotice({
  info,
  onDismiss,
}: {
  info: CallBackScheduledInfo;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
    >
      <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-300" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          Call back scheduled for {info.leadName}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <div className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 dark:border-emerald-800 dark:bg-emerald-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              First call back
            </p>
            <p className="text-sm font-semibold">
              {formatDayLabel(info.firstTouch)}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-white px-3 py-1.5 dark:border-emerald-800 dark:bg-emerald-950/60">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
              Second call back
            </p>
            <p className="text-sm font-semibold">
              {formatDayLabel(info.secondTouch)}
            </p>
          </div>
        </div>
        <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
          The lead returns to the same agent&apos;s queue on these dates.
        </p>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="cursor-pointer rounded-md p-1 text-emerald-700 transition hover:bg-emerald-100 dark:text-emerald-200 dark:hover:bg-emerald-900"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
