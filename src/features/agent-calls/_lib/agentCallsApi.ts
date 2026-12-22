import { api } from "@/lib/api";
import type {
  CallsLogPageResponse,
  CallsLogSummaryResponse,
  QueueResponse,
  LeadDetailResponse,
  LogResultBody,
  LogResultResponse,
  HistoryEntry,
} from "./apiTypes";

export const AGENT_SLUG_MAP: Record<string, string> = {
  mariz: "mariz-cabido",
  tom: "tom-silver",
  chris: "chris-moore",
};

export function resolveAgentSlug(cookieKey: string): string {
  return AGENT_SLUG_MAP[cookieKey] ?? cookieKey;
}

export const agentCallsApi = {
  // `timezone` narrows the queue to one timezone server-side, before the
  // per-category cuts. Omit it for the normal priority-ordered queue.
  queue: (agentSlug: string, timezone?: string): Promise<QueueResponse> => {
    const params = new URLSearchParams({ agentSlug, limit: "500" });
    if (timezone !== undefined) params.set("timezone", timezone);
    return api.get(`/agent-calls/queue?${params.toString()}`);
  },

  // Bucket counts for the sidebar. Cheap enough to refetch on every search
  // keystroke (debounced) — it is a single GROUP BY over the agent's row-set.
  callsLogSummary: (
    agentSlug: string,
    search?: string,
  ): Promise<CallsLogSummaryResponse> => {
    const params = new URLSearchParams({ agentSlug });
    if (search?.trim()) params.set("search", search.trim());
    return api.get(`/agent-calls/calls-log/summary?${params.toString()}`);
  },

  // One page of one bucket. `timezone` is deliberately sent even when empty —
  // "" is the bucket for leads with no timezone at all, so it cannot be
  // treated as "unset". Pass undefined to span every timezone instead.
  callsLogPage: (args: {
    agentSlug: string;
    leadType?: string;
    timezone?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<CallsLogPageResponse> => {
    const params = new URLSearchParams({ agentSlug: args.agentSlug });
    if (args.leadType) params.set("leadType", args.leadType);
    if (args.timezone !== undefined) params.set("timezone", args.timezone);
    if (args.search?.trim()) params.set("search", args.search.trim());
    if (args.page) params.set("page", String(args.page));
    if (args.limit) params.set("limit", String(args.limit));
    return api.get(`/agent-calls/calls-log?${params.toString()}`);
  },

  detail: (
    leadId: string,
    agentSlug: string,
    historyLimit = 50,
  ): Promise<LeadDetailResponse> =>
    api.get(
      `/agent-calls/lead/${leadId}/detail?agentSlug=${encodeURIComponent(agentSlug)}&historyLimit=${historyLimit}`,
    ),

  // Call history for every brand, not scoped to one agent. Same data the Leads
  // drawer shows. Keyed by brand code (svg, benton, 95rm, ...).
  leadHistory: (leadId: string): Promise<{ ok: boolean; history: Record<string, HistoryEntry[]> }> =>
    api.get(`/agent-calls/lead/${leadId}/history`),

  skip: (agentSlug: string, leadId: string) =>
    api.post("/agent-calls/skip", { agentSlug, leadId }),

  followUp: (agentSlug: string, leadId: string, followUpDate: string) =>
    api.patch("/agent-calls/follow-up", { agentSlug, leadId, followUpDate }),

  markVoid: (agentSlug: string, leadId: string, notWorkAnymore = false) =>
    api.post("/agent-calls/mark-void", { agentSlug, leadId, notWorkAnymore }),

  // Same composite lead PATCH the Call Logs drawer uses for its email edits.
  updateEmail: (leadId: string, email: string) =>
    api.patch(`/leads/${leadId}`, { lead: { email } }),

  logResult: (body: LogResultBody): Promise<LogResultResponse> =>
    api.post("/agent-calls/log-result", body),
};
