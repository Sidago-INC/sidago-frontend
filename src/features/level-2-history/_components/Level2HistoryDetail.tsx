import type { ReactNode } from "react";
import type { Level2HistoryRow } from "../_lib/data";

// Every field of one Level 2 history row, shown when the row is clicked.
// The grid only has room for the main columns; this is where the rest live.

function Field({ label, value }: { label: string; value: ReactNode }) {
  const empty = value === "" || value === null || value === undefined;
  return (
    <div className="flex flex-col gap-0.5 border-b border-slate-100 py-2.5 last:border-b-0 dark:border-gray-800">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400">
        {label}
      </dt>
      <dd className="text-sm text-slate-800 dark:text-slate-100">
        {empty ? <span className="text-slate-400 dark:text-slate-500">—</span> : value}
      </dd>
    </div>
  );
}

export function Level2HistoryDetail({ row }: { row: Level2HistoryRow }) {
  const extraLeadTypes = Object.entries(row.extraLeadTypes ?? {});

  return (
    <dl className="px-1">
      <Field label="Lead" value={row.leadFullName || row.lead} />
      <Field label="Company" value={row.companySymbol} />
      <Field label="Campaign" value={row.campaign} />
      <Field label="Level 2 Agent" value={row.level_2_agent} />
      <Field label="Added By" value={row.submitted_by} />
      <Field label="Level 2 Result Update" value={row.level_2_result_update} />
      <Field
        label="Updated Notes"
        value={
          row.updated_notes ? (
            <span className="whitespace-pre-wrap">{row.updated_notes}</span>
          ) : (
            ""
          )
        }
      />
      <Field label="Call Back Date" value={row.call_back_date} />
      <Field label="Current Follow-up Date" value={row.follow_up_date} />
      <Field label="Created Date" value={row.created_date} />
      <Field label="Lead Type SVG" value={row.lead_type_sidago} />
      <Field label="Lead Type Benton" value={row.lead_type_benton} />
      <Field label="Lead Type 95 RM" value={row.lead_type_95rm} />
      {extraLeadTypes.map(([code, value]) => (
        <Field key={code} label={`Lead Type ${code.toUpperCase()}`} value={value ?? ""} />
      ))}
    </dl>
  );
}
