// Human labels for a 'YYYY-MM-DD' day and for a From/To range of them.
//
// Pure string/number work on purpose: no `new Date("YYYY-MM-DD")`, which is read
// as UTC midnight and shows the previous day in any timezone behind UTC. The
// day a label names is always the day in the string.

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 'YYYY-MM-DD' → 'Dec 7, 2026'. Anything else is returned unchanged. */
export function formatDayLabel(day: string): string {
  const match = DAY_PATTERN.exec(day);
  if (!match) return day;
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return day;
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

function dayNumber(day: string): number | null {
  const match = DAY_PATTERN.exec(day);
  if (!match) return null;
  return Math.round(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) /
      86_400_000,
  );
}

export type DateRangeSummary = {
  /** First day of the range, e.g. 'Dec 1, 2026'. */
  from: string;
  /** Last day of the range, e.g. 'Dec 7, 2026'. */
  to: string;
  isSingleDay: boolean;
  /** True only when the range is exactly today (one day). */
  isToday: boolean;
  /** Calendar days covered, both ends included. 0 when a date is malformed. */
  dayCount: number;
  /** 'Today (Dec 7, 2026)' | 'Dec 5, 2026' | 'Dec 1, 2026 to Dec 7, 2026'. */
  text: string;
};

/**
 * Describes the range the API was asked for. `today` is the Eastern business
 * day as 'YYYY-MM-DD' — pass it in, so "today" means the same day the server
 * counts under.
 */
export function describeDateRange(
  startDate: string,
  endDate: string,
  today: string,
): DateRangeSummary {
  const from = formatDayLabel(startDate);
  const to = formatDayLabel(endDate);
  const isSingleDay = startDate === endDate;
  const isToday = isSingleDay && startDate === today;

  const first = dayNumber(startDate);
  const last = dayNumber(endDate);
  const dayCount =
    first === null || last === null || last < first ? 0 : last - first + 1;

  const text = isToday
    ? `Today (${from})`
    : isSingleDay
      ? from
      : `${from} to ${to}`;

  return { from, to, isSingleDay, isToday, dayCount, text };
}

/**
 * The message shown when a call result is saved. A Call Lead Back books two
 * call backs, so its message names both dates; `schedule` is what the server
 * answered with. Every other result gets the plain message.
 */
export function outcomeSavedMessage(
  schedule: { firstTouch: string; secondTouch: string } | null | undefined,
): string {
  if (!schedule) return "Call outcome logged successfully.";
  return (
    "Call Lead Back saved. " +
    `First call back: ${formatDayLabel(schedule.firstTouch)}. ` +
    `Second call back: ${formatDayLabel(schedule.secondTouch)}.`
  );
}
