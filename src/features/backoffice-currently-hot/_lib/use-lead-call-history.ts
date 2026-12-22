import { useQuery } from "@tanstack/react-query";
import { agentCallsApi } from "@/features/agent-calls/_lib/agentCallsApi";
import { getHistoryEntries } from "@/features/agent-calls/_lib/history";
import type { HistoryEntry } from "@/features/agent-calls/_lib/apiTypes";
import { formatPhone } from "@/features/lead-phones/_lib/format";

export type LeadCallHistory = Record<string, HistoryEntry[]>;

// Real call history for one lead, all brands. The Currently Hot drawer used to
// show fixed sample text in its History fields; it now reads this instead, the
// same data the Leads drawer shows.
export function useLeadCallHistory(leadId: string | null | undefined) {
  return useQuery({
    queryKey: ["lead-call-history", leadId],
    enabled: Boolean(leadId),
    queryFn: async (): Promise<LeadCallHistory> => {
      const response = await agentCallsApi.leadHistory(leadId!);
      return response.history ?? {};
    },
    staleTime: 15_000,
  });
}

function formatCallDate(calledAt: string): string {
  return new Date(calledAt).toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });
}

// One line per call: date - agent - result - number dialled.
export function formatHistoryCalls(entries: HistoryEntry[]): string {
  return entries
    .map((entry) =>
      [
        formatCallDate(entry.calledAt),
        entry.agentName,
        entry.resultCode,
        entry.phoneDialled ? formatPhone(entry.phoneDialled) : null,
      ]
        .filter(Boolean)
        .join(" - "),
    )
    .join("\n");
}

// One line per call that has notes: date - agent - notes.
export function formatHistoryNotes(entries: HistoryEntry[]): string {
  return entries
    .filter((entry) => entry.notes)
    .map((entry) =>
      [formatCallDate(entry.calledAt), entry.agentName, entry.notes]
        .filter(Boolean)
        .join(" - "),
    )
    .join("\n");
}

export function historyForBrand(history: LeadCallHistory | undefined, brandCode: string) {
  return getHistoryEntries(history ?? {}, brandCode);
}
