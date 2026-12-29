import { Eye, Flame, PhoneCall } from "lucide-react";
import { Drawer } from "@/components/ui";
import type { QueueLead } from "../_lib/apiTypes";
import { isBookedCallBack } from "../_lib/clickToCall";
import type { DialerController } from "../_lib/useDialer";

const ZONES: Record<string, string> = {
  EST: "America/New_York",
  CST: "America/Chicago",
  MST: "America/Denver",
  PST: "America/Los_Angeles",
};

function theirTime(tz: string): string | null {
  const zone = ZONES[(tz ?? "").trim().toUpperCase()];
  return zone ? new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit" }).format(new Date()) : null;
}

function due(followUpDate: string | null): { text: string; overdue: boolean } {
  if (!followUpDate) return { text: "No call-back date", overdue: false };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  if (followUpDate < today) {
    const days = Math.round((Date.parse(today) - Date.parse(followUpDate)) / 86_400_000);
    return { text: `Overdue ${days} day${days === 1 ? "" : "s"}`, overdue: true };
  }
  if (followUpDate === today) return { text: "Due today", overdue: false };
  return { text: `Due ${followUpDate}`, overdue: false };
}

/**
 * Hot leads get their own way in. The predictive dialer never calls them (it
 * would hang up on someone who asked us to call back), so they are listed here
 * and called one click at a time.
 */
export function HotLeadsPanel({
  isOpen,
  onClose,
  hotLeads,
  dialer,
  onCall,
  onOpenLead,
}: {
  isOpen: boolean;
  onClose: () => void;
  hotLeads: QueueLead[];
  dialer: DialerController;
  onCall: (lead: QueueLead) => void;
  onOpenLead: ((lead: QueueLead) => void) | null;
}) {
  const title = dialer.mode === "ringbaba" ? "Hot leads and callbacks today" : "Hot leads today";
  // RingBABA: no call can go out before the browser phone is signed in.
  const connecting = dialer.mode === "ringbaba" && dialer.status === "starting";
  const canCall = dialer.sessionOpen && !connecting && !dialer.activeCall && !dialer.busy;
  const why = !dialer.available
    ? null
    : !dialer.sessionOpen
      ? "Click Start dialing first: calls go out through the dialer."
      : connecting
        ? "Connecting your phone… You can call when the page says Waiting for a call."
        : dialer.activeCall
          ? "Finish the live call first."
          : null;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      size="460px"
      header={
        <div className="flex items-center gap-2">
          <Flame className="h-5 w-5 text-rose-600" />
          <span className="text-base font-bold text-slate-800 dark:text-gray-100">{title} ({hotLeads.length})</span>
        </div>
      }
    >
      <div className="space-y-3 p-4" data-testid="hot-leads-panel">
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
          Hot leads and callbacks are <b>never</b> put in the predictive dialer. Call them yourself, one click each. They
          come first in your day.
        </p>
        {why && <p data-testid="hot-leads-why" className="text-xs text-slate-500 dark:text-gray-400">{why}</p>}
        {hotLeads.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-500 dark:text-gray-400">{dialer.mode === "ringbaba" ? "No Hot leads or callbacks due right now." : "No Hot leads due right now."}</p>
        )}
        <ul className="space-y-2">
          {hotLeads.map((lead) => {
            const d = due(lead.followUpDate);
            const t = theirTime(lead.timezone);
            return (
              <li key={lead.leadId} data-testid="hot-lead-row" data-lead-id={lead.leadId} className="rounded-xl border border-slate-200 p-3 dark:border-gray-800">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-800 dark:text-gray-100">
                      {lead.fullName}
                      {isBookedCallBack(lead) && (
                        <span data-testid="callback-badge" className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-200">Callback</span>
                      )}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-gray-400">
                      {[lead.companySymbol, lead.companyName].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-gray-300">
                      <span className={d.overdue ? "font-semibold text-rose-700 dark:text-rose-300" : ""}>{d.text}</span>
                      {t && ` · their time ${t} ${lead.timezone}`}
                      {lead.lastCalledDate && ` · last called ${lead.lastCalledDate}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    {dialer.available && (
                      <button
                        type="button"
                        disabled={!canCall}
                        onClick={() => onCall(lead)}
                        data-testid="hot-lead-call"
                        title={why ?? "Call this lead now"}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <PhoneCall className="h-4 w-4" /> {connecting ? "Connecting…" : "Call"}
                      </button>
                    )}
                    {onOpenLead && (
                      <button
                        type="button"
                        onClick={() => onOpenLead(lead)}
                        data-testid="hot-lead-open"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
                      >
                        <Eye className="h-4 w-4" /> Open
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Drawer>
  );
}
