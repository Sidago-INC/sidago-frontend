import { formatPhone } from "@/features/lead-phones/_lib/format";
import { getHistoryEntries } from "@/features/agent-calls/_lib/history";
import type {
  HistoryEntry,
  LeadDetailResponse,
} from "@/features/agent-calls/_lib/apiTypes";

export function formatCallLogDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });
}

// Entry-based formatters take history that is already in the order wanted
// (the Calls page sorts newest first). The history-based ones keep the
// original order, so Call Logs and Lead detail are unchanged.
export function formatNotesEntries(entries: HistoryEntry[]): string {
  return entries
    .filter((entry) => entry.notes)
    .map((entry) =>
      [formatCallLogDate(entry.calledAt), entry.agentName, entry.notes]
        .filter(Boolean)
        .join(" - "),
    )
    .join("\n");
}

// The predictive dialer's own result codes, in words. They never come from an
// agent's outcome button: they record what happened on the line.
const DIALER_RESULT_TEXT: Record<string, string> = {
  DIALER_CONNECTED: "Connected (outcome not saved yet)",
  DIALER_ABANDONED: "Answered, no agent free (no penalty)",
  DIALER_FAILED: "Network failure (no penalty)",
};

/** "No Answer (dialer, automatic)": which calls the dialer logged by itself. */
function callResultText(resultCode: string, source: string | null | undefined): string {
  const text = DIALER_RESULT_TEXT[resultCode] ?? resultCode;
  if (source === "dialer_auto") return `${text} (dialer, automatic)`;
  if (source === "dialer") return `${text} (dialer)`;
  return text;
}

export function formatCallsEntries(entries: HistoryEntry[]): string {
  return entries
    .map((entry) =>
      [
        formatCallLogDate(entry.calledAt),
        entry.agentName,
        entry.resultCode ? callResultText(entry.resultCode, entry.source) : "",
        // Which number was dialled, once calls start recording it.
        entry.phoneDialled ? formatPhone(entry.phoneDialled) : null,
      ]
        .filter(Boolean)
        .join(" - "),
    )
    .join("\n");
}

export function formatNotesHistory(
  history: LeadDetailResponse["history"],
  brandCode?: string,
): string {
  return formatNotesEntries(getHistoryEntries(history, brandCode));
}

export function formatCallsHistory(
  history: LeadDetailResponse["history"],
  brandCode?: string,
): string {
  return formatCallsEntries(getHistoryEntries(history, brandCode));
}

export function formatRelatedContacts(
  contacts: LeadDetailResponse["relatedContacts"],
): string {
  return contacts
    .map((contact) =>
      [
        contact.role ? `${contact.role}: ${contact.fullName}` : contact.fullName,
        formatPhone(contact.phone),
        contact.email,
      ]
        .filter(Boolean)
        .join(", "),
    )
    .join("\n");
}
