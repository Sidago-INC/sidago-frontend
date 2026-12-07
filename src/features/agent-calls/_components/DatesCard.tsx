import { CalendarClock, Clock4, Wrench } from "lucide-react";
import { CardShell } from "@/components/ui/CardShell";
import { SectionLabel } from "@/components/ui/SectionLabel";
import { DatePickerField } from "@/components/ui/DatePickerField";
import { DateReadonlyRow } from "./DateReadonlyRow";

import { getMinCallBackDate } from "../_lib/utils";

type Props = {
  callBackDate: string;
  callBackDateError?: string;
  lastCalledDate: string;
  lastFixedDate: string;
  /**
   * The second date of a Call Lead Back schedule (one week after the first),
   * 'YYYY-MM-DD'. Empty when the lead has no schedule.
   */
  secondCallBackDate?: string;
  onChangeCallBackDate: (value: string) => void;
};

export function DatesCard({
  callBackDate,
  callBackDateError,
  lastCalledDate,
  lastFixedDate,
  secondCallBackDate = "",
  onChangeCallBackDate,
}: Props) {
  return (
    <CardShell className="space-y-3">
      <SectionLabel>Dates</SectionLabel>

      <DatePickerField
        label="Call Back Date"
        value={callBackDate}
        onChange={onChangeCallBackDate}
        placeholder="Pick a date"
        minDate={getMinCallBackDate(lastCalledDate)}
        error={callBackDateError}
      />

      {/* Call Lead Back books two dates: "Call Back Date" above is the first,
          this is the second. It moves up into Call Back Date once the first
          call back has been made. */}
      <DateReadonlyRow
        icon={CalendarClock}
        label="Second Call Back"
        value={secondCallBackDate}
      />
      <DateReadonlyRow
        icon={Clock4}
        label="Last Called"
        value={lastCalledDate}
      />
      <DateReadonlyRow
        icon={Wrench}
        label="Lead Fixed Date"
        value={lastFixedDate}
      />
    </CardShell>
  );
}
