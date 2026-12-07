import { CalendarDays, RotateCcw } from "lucide-react";
import { easternTodayDate, toDateParam } from "@/lib/est";
import { describeDateRange } from "@/lib/date-range-label";

const RESULT_CODE_COLORS: Record<string, string> = {
  Interested:
    "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200",
  "Not Interested":
    "bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300",
  "No Answer":
    "bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-950/40 dark:border-sky-800 dark:text-sky-200",
  "Left Voicemail":
    "bg-violet-50 border-violet-200 text-violet-800 dark:bg-violet-950/40 dark:border-violet-800 dark:text-violet-200",
  "Left Message":
    "bg-blue-50 border-blue-200 text-blue-800 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-200",
  "Call Lead Back":
    "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200",
  "Interested Again":
    "bg-cyan-50 border-cyan-200 text-cyan-800 dark:bg-cyan-950/40 dark:border-cyan-800 dark:text-cyan-200",
  DNC: "bg-red-50 border-red-200 text-red-800 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200",
  "Bad Number":
    "bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-200",
};
const DEFAULT_COLOR =
  "bg-gray-50 border-gray-200 text-gray-700 dark:bg-gray-900 dark:border-gray-700 dark:text-gray-300";

const DATE_BOX =
  "rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-700 dark:bg-slate-900";
const DATE_BOX_LABEL =
  "text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";
const DATE_BOX_VALUE =
  "mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100";

type CallReportSummaryProps = {
  isLoading: boolean;
  totalCalls: number;
  byResult: Record<string, number>;
  /** The range the report was fetched for, 'YYYY-MM-DD' (Eastern days). */
  startDate: string;
  endDate: string;
  /** Shown only while the range is not today. */
  onResetToToday?: () => void;
};

/**
 * The body of a Call Report panel: which dates the numbers cover, the total
 * for exactly those dates, then the per-outcome cards.
 *
 * The total used to read "Total calls: N" with the range only inside the
 * picker button, so a filtered total was read as today's and compared against
 * the "Calls Today" card. The From / To boxes and the total's own caption now
 * say which days are counted, whatever the picker shows.
 */
export function CallReportSummary({
  isLoading,
  totalCalls,
  byResult,
  startDate,
  endDate,
  onResetToToday,
}: CallReportSummaryProps) {
  const range = describeDateRange(
    startDate,
    endDate,
    toDateParam(easternTodayDate()),
  );
  const entries = Object.entries(byResult).sort((a, b) => b[1] - a[1]);

  const totalCaption = range.isToday
    ? "Total calls today"
    : range.isSingleDay
      ? `Total calls on ${range.from}`
      : `Total calls, ${range.from} to ${range.to}`;

  const daysLabel = range.isToday
    ? "Today"
    : range.dayCount === 1
      ? "1 day"
      : `${range.dayCount} days`;

  return (
    <div className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-stretch gap-3">
        <div className="min-w-44 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 dark:border-indigo-800 dark:bg-indigo-950/40">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
            {totalCaption}
          </p>
          <p className="mt-0.5 text-2xl font-bold text-indigo-900 dark:text-indigo-100">
            {isLoading ? "—" : totalCalls}
          </p>
        </div>

        <div className={DATE_BOX}>
          <p className={DATE_BOX_LABEL}>From</p>
          <p className={DATE_BOX_VALUE}>{range.from}</p>
        </div>
        <div className={DATE_BOX}>
          <p className={DATE_BOX_LABEL}>To</p>
          <p className={DATE_BOX_VALUE}>{range.to}</p>
        </div>
        <div className={DATE_BOX}>
          <p className={DATE_BOX_LABEL}>Period</p>
          <p className={`${DATE_BOX_VALUE} flex items-center gap-1.5`}>
            <CalendarDays className="h-4 w-4 text-slate-400" />
            {daysLabel}
          </p>
        </div>

        {!range.isToday && onResetToToday ? (
          <button
            type="button"
            onClick={onResetToToday}
            className="inline-flex cursor-pointer items-center gap-1.5 self-center rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Back to today
          </button>
        ) : null}
      </div>

      {!range.isToday ? (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          Date filter is on. These numbers count calls from {range.from}
          {range.isSingleDay ? "" : ` to ${range.to}`} only, so they will not
          match the &quot;Calls Today&quot; figure.
        </p>
      ) : null}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-xl border bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No calls logged {range.isToday ? "today" : "for these dates"}.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {entries.map(([code, count]) => (
            <div
              key={code}
              className={`rounded-xl border px-4 py-3 ${RESULT_CODE_COLORS[code] ?? DEFAULT_COLOR}`}
            >
              <p className="text-2xl font-bold">{count}</p>
              <p className="mt-1 text-xs font-medium">{code}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
