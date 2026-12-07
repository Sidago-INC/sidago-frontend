

import clsx from "clsx";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { CalendarRange, X } from "lucide-react";
import { type DateRange, DayPicker } from "react-day-picker";
import { easternTodayDate } from "@/lib/est";
import { formatDayLabel } from "@/lib/date-range-label";

type DateRangePickerProps = {
  value?: DateRange;
  onChange: (value: DateRange | undefined) => void;
  placeholder?: string;
  className?: string;
  /** Adds one-click ranges (Today, Yesterday, Last 7 days, …) to the panel. */
  showPresets?: boolean;
};

function formatDate(date?: Date) {
  if (!date) {
    return "";
  }

  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return formatDayLabel(`${year}-${month}-${day}`);
}

function sameDay(a?: Date, b?: Date) {
  return Boolean(
    a &&
      b &&
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate(),
  );
}

function getLabel(value?: DateRange, placeholder = "Pick a date range") {
  if (!value?.from && !value?.to) {
    return placeholder;
  }

  if (value.from && value.to) {
    // One day picked twice reads as that day, not "Dec 7 to Dec 7".
    return sameDay(value.from, value.to)
      ? formatDate(value.from)
      : `${formatDate(value.from)} to ${formatDate(value.to)}`;
  }

  if (value.from) {
    return formatDate(value.from);
  }

  return formatDate(value.to);
}

function shiftDays(base: Date, days: number) {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

// "Today" is the Eastern business day, the same day the dashboards count under.
function buildPresets(): Array<{ label: string; range: DateRange }> {
  const today = easternTodayDate();
  const yesterday = shiftDays(today, -1);
  return [
    { label: "Today", range: { from: today, to: today } },
    { label: "Yesterday", range: { from: yesterday, to: yesterday } },
    { label: "Last 7 days", range: { from: shiftDays(today, -6), to: today } },
    { label: "Last 30 days", range: { from: shiftDays(today, -29), to: today } },
    {
      label: "This month",
      range: {
        from: new Date(today.getFullYear(), today.getMonth(), 1),
        to: today,
      },
    },
    {
      label: "Last month",
      range: {
        from: new Date(today.getFullYear(), today.getMonth() - 1, 1),
        to: new Date(today.getFullYear(), today.getMonth(), 0),
      },
    },
  ];
}

export function DateRangePicker({
  value,
  onChange,
  placeholder = "Pick a date range",
  className,
  showPresets = false,
}: DateRangePickerProps) {
  const hasValue = Boolean(value?.from || value?.to);
  const presets = showPresets ? buildPresets() : [];

  return (
    <Popover className="relative">
      <PopoverButton
        className={clsx(
          "flex h-10 w-full items-center justify-between gap-3 rounded-md border bg-white px-3 text-left text-xs transition outline-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 data-focus:outline-none data-focus:ring-0 dark:bg-slate-900",
          hasValue
            ? "border-slate-300 text-slate-700 dark:border-slate-600 dark:text-slate-100"
            : "border-slate-200 text-slate-400 dark:border-slate-700 dark:text-slate-500",
          className,
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <CalendarRange className="h-4 w-4 shrink-0" />
          <span className="truncate">{getLabel(value, placeholder)}</span>
        </span>
        <span className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 dark:text-slate-500">
          <X className={clsx("h-4 w-4", !hasValue && "opacity-0")} />
        </span>
      </PopoverButton>

      <PopoverPanel
        anchor="bottom start"
        className="z-320 mt-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-950"
      >
        {({ close }) => (
          <>
        {/* The two ends of the range, spelled out. The button above truncates,
            and the calendar alone does not say which click was the start. */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="min-w-32 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-700">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
              From
            </p>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {formatDate(value?.from) || "Pick a start date"}
            </p>
          </div>
          <div className="min-w-32 flex-1 rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-700">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
              To
            </p>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {formatDate(value?.to ?? value?.from) || "Pick an end date"}
            </p>
          </div>
          {hasValue ? (
            <button
              type="button"
              onClick={() => { onChange(undefined); close(); }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          ) : null}
        </div>
        {presets.length > 0 ? (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {presets.map((preset) => {
              const active =
                sameDay(value?.from, preset.range.from) &&
                sameDay(value?.to, preset.range.to);
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => { onChange(preset.range); close(); }}
                  className={clsx(
                    "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition",
                    active
                      ? "border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500"
                      : "border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800",
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        ) : null}
        <DayPicker
          mode="range"
          selected={value}
          onSelect={(range) => {
            onChange(range);
            // Do NOT close here. On react-day-picker v9 the first click already
            // returns { from: day, to: day }, so `if (range?.to) close()` shut
            // the picker after one click every time — the user picked 27 July,
            // the panel closed, the consumer widened the open range to today,
            // and they had to reopen and navigate back to July for the end
            // date. The Done button below closes it instead, which also keeps
            // a deliberate single-day range possible.
          }}
          numberOfMonths={2}
          showOutsideDays
          className="rdp-custom"
          classNames={{
            months: "flex flex-col gap-4 md:flex-row",
            month: "space-y-4",
            month_caption:
              "flex items-center justify-center pb-1 text-sm font-semibold text-slate-900 dark:text-slate-100",
            weekdays: "grid grid-cols-7 gap-1",
            weekday:
              "flex h-8 items-center justify-center text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500",
            week: "grid grid-cols-7 gap-1",
            day: "h-9 w-9 text-xs",
            day_button:
              "h-9 w-9 cursor-pointer rounded-xl text-xs text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800",
            today: "font-semibold text-indigo-700 dark:text-indigo-300",
            selected:
              "bg-indigo-600 text-white hover:bg-indigo-600 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-500",
            range_start:
              "bg-indigo-600 text-white hover:bg-indigo-600 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-500",
            range_end:
              "bg-indigo-600 text-white hover:bg-indigo-600 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-500",
            range_middle:
              "bg-indigo-100 text-indigo-900 hover:bg-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-100 dark:hover:bg-indigo-500/20",
            outside: "text-slate-300 dark:text-slate-700",
            chevron: "fill-slate-500 dark:fill-slate-400",
          }}
        />
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {!hasValue
              ? "Click a start date, then an end date"
              : value?.from && value?.to && !sameDay(value.from, value.to)
                ? "Range selected"
                : "Click another date for a range, or Done for one day"}
          </span>
          <button
            type="button"
            onClick={() => close()}
            className="cursor-pointer rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            Done
          </button>
        </div>
          </>
        )}
      </PopoverPanel>
    </Popover>
  );
}
