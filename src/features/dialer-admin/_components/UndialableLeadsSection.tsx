import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ExternalLink, RefreshCw } from "lucide-react";
import {
  dialerAdminApi,
  type BrandWithSettings,
  type UndialableLead,
  type UndialableLeadsPage,
  type UndialableReason,
} from "../_lib/dialerAdminApi";
import { Section, errMessage, ghost, input, td, th } from "./adminUi";

const PAGE_SIZE = 50;

/** What is wrong, and what fixes it. */
const REASON: Record<UndialableReason, { label: string; fix: string }> = {
  has_extension: { label: "The number has an extension", fix: "The dialer cannot dial an extension. Give the lead a direct number, or leave it for manual calls." },
  invalid_number: { label: "No valid 10-digit number", fix: "Correct the phone number: 10 digits, US or Canada." },
  timezone_unknown: { label: "Time zone missing or unknown", fix: "Set the time zone to EST, CST, MST or PST, so the dialer knows the calling hours." },
  timezone_international: { label: "International time zone", fix: "The dialer only calls EST, CST, MST and PST. Call this lead by hand." },
};

const REASONS = Object.keys(REASON) as UndialableReason[];

function reasonLabel(code: string): string {
  return REASON[code as UndialableReason]?.label ?? code.replace(/_/g, " ");
}

/**
 * Where "Open lead" goes: the Leads page, searched for this lead, with its
 * drawer open. The search is what brings the lead onto the page the drawer
 * opens from.
 */
function leadHref(lead: UndialableLead): string {
  const params = new URLSearchParams();
  if (lead.fullName) params.set("search", lead.fullName);
  params.set("lead", lead.leadId);
  return `/leads?${params.toString()}`;
}

/**
 * General leads the predictive dialer always skips, and why, so a manager can
 * fix them. Per brand, with a filter by agent and by reason.
 */
export function UndialableLeadsSection({ brands }: { brands: BrandWithSettings[] }) {
  const [brandCode, setBrandCode] = useState(brands.find((b) => b.settings.enabled)?.code ?? brands[0]?.code ?? "");
  const [agentUserId, setAgentUserId] = useState("");
  const [reason, setReason] = useState<UndialableReason | "">("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<UndialableLeadsPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    if (!brandCode) return;
    let cancelled = false;
    setLoading(true);
    dialerAdminApi
      .undialableLeads({ brandCode, agentUserId: agentUserId || undefined, reason: reason || undefined, page, pageSize: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [brandCode, agentUserId, reason, page, reloads]);

  const refresh = useCallback(() => setReloads((n) => n + 1), []);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const brandTotal = data ? data.agents.reduce((n, a) => n + a.total, 0) : 0;
  const select = `${input} w-auto`;

  return (
    <Section
      title="Leads the dialer cannot call"
      hint="General leads the predictive dialer always skips, with the reason for each. Fix the lead and it is dialed like any other; until then it can only be called by hand."
      actions={
        <button type="button" className={ghost} onClick={refresh} disabled={loading}>
          <RefreshCw aria-hidden="true" className="h-4 w-4" /> Refresh
        </button>
      }
    >
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
          Brand
          <select
            className={`${select} mt-1 block`}
            value={brandCode}
            onChange={(e) => {
              setBrandCode(e.target.value);
              setAgentUserId("");
              setPage(1);
            }}
          >
            {brands.map((b) => (
              <option key={b.id} value={b.code}>
                {b.code}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
          Agent
          <select
            className={`${select} mt-1 block`}
            value={agentUserId}
            onChange={(e) => {
              setAgentUserId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All agents{data ? ` (${brandTotal})` : ""}</option>
            {(data?.agents ?? []).map((a) => (
              <option key={a.agentUserId} value={a.agentUserId}>
                {a.agentName ?? "Unnamed agent"} ({a.total})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">
          Reason
          <select
            className={`${select} mt-1 block`}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value as UndialableReason | "");
              setPage(1);
            }}
          >
            <option value="">Every reason</option>
            {REASONS.map((r) => (
              <option key={r} value={r}>
                {REASON[r].label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
          The list could not be loaded: {error}
        </p>
      )}

      {data && data.agents.length > 0 && (
        <p className="mb-3 text-sm text-slate-600 dark:text-gray-300" data-testid="undialable-summary">
          {brandTotal} {brandTotal === 1 ? "lead" : "leads"} on {data.brand} cannot be dialed:{" "}
          {data.agents.map((a) => `${a.agentName ?? "Unnamed agent"} ${a.total}`).join(" · ")}.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px]" data-testid="undialable-leads">
          <thead>
            <tr className="border-b border-slate-200 dark:border-gray-800">
              <th className={th}>Lead</th>
              <th className={th}>Agent</th>
              <th className={th}>Number the dialer would use</th>
              <th className={th}>Time zone</th>
              <th className={th}>Why it cannot be dialed</th>
              <th className={th}></th>
            </tr>
          </thead>
          <tbody>
            {(data?.leads ?? []).map((lead) => (
              <tr key={lead.leadId} data-testid="undialable-lead" data-lead-id={lead.leadId} className="border-b border-slate-100 dark:border-gray-800">
                <td className={td}>
                  <div className="font-semibold">{lead.fullName ?? "No name"}</div>
                  <div className="text-xs text-slate-500 dark:text-gray-400">
                    {[lead.companySymbol, lead.companyName].filter(Boolean).join(" · ") || "No company"}
                  </div>
                </td>
                <td className={td}>{lead.agentName ?? "—"}</td>
                <td className={`${td} tabular-nums`}>
                  {lead.phone ?? "No number"}
                  {lead.extension ? ` ext. ${lead.extension}` : ""}
                </td>
                <td className={td}>{lead.timezone || "Not set"}</td>
                <td className={td}>
                  <ul className="space-y-1">
                    {(lead.reasons.length ? lead.reasons : lead.reason ? [lead.reason] : []).map((r) => (
                      <li key={r}>
                        <span className="font-semibold">{reasonLabel(r)}</span>
                        {REASON[r] && <span className="block text-xs text-slate-500 dark:text-gray-400">{REASON[r].fix}</span>}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  <Link
                    to={leadHref(lead)}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="undialable-open"
                    aria-label={`Open ${lead.fullName ?? "this lead"} in a new tab`}
                    className={`${ghost} text-xs`}
                  >
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" /> Open lead
                  </Link>
                </td>
              </tr>
            ))}
            {data && data.leads.length === 0 && (
              <tr>
                <td className={td} colSpan={6}>
                  {data.total === 0 && !agentUserId && !reason
                    ? `Every General lead on ${data.brand} can be dialed. Nothing to fix.`
                    : "No leads match this filter."}
                </td>
              </tr>
            )}
            {!data && !error && (
              <tr>
                <td className={td} colSpan={6}>
                  {brandCode ? "Loading…" : "No brand to show."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && data.total > data.pageSize && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm text-slate-600 dark:text-gray-300">
          <span>
            {(data.page - 1) * data.pageSize + 1}–{Math.min(data.page * data.pageSize, data.total)} of {data.total}
          </span>
          <button type="button" className={ghost} disabled={loading || data.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} aria-label="Previous page">
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
          <button type="button" className={ghost} disabled={loading || data.page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))} aria-label="Next page">
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}
    </Section>
  );
}
