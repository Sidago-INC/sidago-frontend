import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { DateRangePicker } from "@/components/ui";
import { easternTodayDate, rangeToDateParams, toDateParam } from "@/lib/est";
import { describeDateRange } from "@/lib/date-range-label";
import { Panel } from "./Panel";
import { CallReportSummary } from "./CallReportSummary";
import { useAgentCallReport } from "../_lib/hooks";

const todayRange = (): DateRange => ({
  from: easternTodayDate(),
  to: easternTodayDate(),
});

export function AgentCallReportPanel({
  agentSlug,
}: {
  agentSlug: string | null;
}) {
  const [dateRange, setDateRange] = useState<DateRange | undefined>(todayRange);
  const { startDate, endDate } = rangeToDateParams(dateRange);
  const { data, isLoading } = useAgentCallReport(agentSlug, startDate, endDate);
  const range = describeDateRange(
    startDate,
    endDate,
    toDateParam(easternTodayDate()),
  );

  return (
    <Panel
      title="Call Report"
      subtitle={`Your calls by outcome: ${range.text}`}
      action={
        <div className="w-72">
          <DateRangePicker
            value={dateRange}
            // Clearing the picker used to leave it blank while the report
            // silently fell back to today. Clear now means "today", and says so.
            onChange={(next) => setDateRange(next ?? todayRange())}
            placeholder="Select date range"
            showPresets
          />
        </div>
      }
    >
      <CallReportSummary
        isLoading={isLoading}
        totalCalls={data?.totalCalls ?? 0}
        byResult={data?.byResult ?? {}}
        startDate={startDate}
        endDate={endDate}
        onResetToToday={() => setDateRange(todayRange())}
      />
    </Panel>
  );
}
