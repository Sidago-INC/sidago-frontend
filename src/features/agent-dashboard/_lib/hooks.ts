import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { PaginationMeta } from "@/lib/pagination";
import { resolveLeaderboardBadgeStatuses } from "@/lib/resolveLeaderboardBadge";
import { ensureAbsoluteUrl } from "@/lib/url";
import { easternTodayDate, toDateParam, toMonthParam } from "@/lib/est";
import type { Agent } from "@/types";

type DailyScoresResponse = {
  ok: true;
  date: string;
  dailyScores: Array<{
    agentSlug: string;
    name: string;
    brandCode: string;
    callsMade: number;
    hotLeads: number;
    currentHotLeads: number;
    points: number;
    isWinner: boolean;
  }>;
};

type MonthlyScoresResponse = {
  ok: true;
  month: string;
  monthlyScores: Array<{
    agentSlug: string;
    name: string;
    brandCode: string;
    callsMade: number;
    hotLeads: number;
    lostHotLeads: number;
    contractsClosed: number;
    monthlyPoints: number;
    lastMonthPoints: number;
    allPoints: number;
    wins: number;
    isWinner: boolean;
  }>;
  /** Month's top scorer across all agents, name only (server-computed). */
  leaderName?: string | null;
};

function addMonths(date: Date, offset: number) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + offset);
  return next;
}

function brandCodeToLabel(brandCode: string): string {
  switch (brandCode.toLowerCase()) {
    case "svg":
      return "SVG";
    case "benton":
      return "Benton";
    case "95rm":
      return "95RM";
    default:
      return brandCode.toUpperCase();
  }
}

function splitAgentName(fullName: string): { name: string; surname: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);

  return {
    name: parts[0] ?? fullName,
    surname: parts.slice(1).join(" "),
  };
}

function createAgentBase(
  slug: string,
  fullName: string,
  brandCode: string,
): Agent {
  const { name, surname } = splitAgentName(fullName);

  return {
    recordId: slug,
    name,
    surname,
    email: "",
    brand: brandCodeToLabel(brandCode),
    hot_leads_today: 0,
    today_calls_made: 0,
    winner: false,
    monthly_calls: 0,
    monthly_hot_leads: 0,
    monthly_lost_hot_leads: 0,
    monthly_contract_closed: 0,
    monthly_points: 0,
    last_month_calls: 0,
    last_month_hot_lead: 0,
    last_month_contract_closed: 0,
    last_month_winner: false,
    last_month_points: 0,
    monthly_winner: false,
    last_month_lost_lead: 0,
    count_wins: 0,
    all_points: 0,
  };
}

function getOrCreateAgent(
  map: Map<string, Agent>,
  slug: string,
  fullName: string,
  brandCode: string,
) {
  const existing = map.get(slug);
  if (existing) {
    return existing;
  }

  const created = createAgentBase(slug, fullName, brandCode);
  map.set(slug, created);
  return created;
}

function mergeDashboardScores(params: {
  dailyScores: DailyScoresResponse["dailyScores"];
  currentMonthScores: MonthlyScoresResponse["monthlyScores"];
  previousMonthScores: MonthlyScoresResponse["monthlyScores"];
}) {
  const map = new Map<string, Agent>();

  params.currentMonthScores.forEach((score) => {
    const agent = getOrCreateAgent(
      map,
      score.agentSlug,
      score.name,
      score.brandCode,
    );

    agent.monthly_calls = score.callsMade;
    agent.monthly_hot_leads = score.hotLeads;
    agent.monthly_lost_hot_leads = score.lostHotLeads;
    agent.monthly_contract_closed = score.contractsClosed;
    agent.monthly_points = score.monthlyPoints;
    agent.count_wins = score.wins;
    agent.all_points = score.allPoints;
  });

  params.previousMonthScores.forEach((score) => {
    const agent = getOrCreateAgent(
      map,
      score.agentSlug,
      score.name,
      score.brandCode,
    );

    agent.last_month_calls = score.callsMade;
    agent.last_month_hot_lead = score.hotLeads;
    agent.last_month_lost_lead = score.lostHotLeads;
    agent.last_month_contract_closed = score.contractsClosed;
    agent.last_month_points = score.monthlyPoints;
  });

  params.dailyScores.forEach((score) => {
    const agent = getOrCreateAgent(
      map,
      score.agentSlug,
      score.name,
      score.brandCode,
    );

    agent.today_calls_made = score.callsMade;
    agent.hot_leads_today = score.hotLeads;
  });

  const agents = Array.from(map.values());
  const monthlyStatuses = resolveLeaderboardBadgeStatuses(
    agents,
    (agent) => agent.monthly_points,
    (agent) => agent.recordId,
  );
  const lastMonthStatuses = resolveLeaderboardBadgeStatuses(
    agents,
    (agent) => agent.last_month_points,
    (agent) => agent.recordId,
  );
  const dailyStatuses = resolveLeaderboardBadgeStatuses(
    params.dailyScores,
    (score) => score.points,
    (score) => score.agentSlug,
  );

  agents.forEach((agent) => {
    agent.monthly_winner =
      monthlyStatuses.get(agent.recordId) === "winner";
    agent.last_month_winner =
      lastMonthStatuses.get(agent.recordId) === "winner";
    agent.winner = dailyStatuses.get(agent.recordId) === "winner";
  });

  return agents;
}

// ── Panel 1: call report ──────────────────────────────────────────────────

type CallReportResponse = {
  ok: true;
  startDate: string;
  endDate: string;
  agentSlug: string;
  brandCode: string;
  totalCalls: number;
  byResult: Record<string, number>;
};

export function useAgentCallReport(
  agentSlug: string | null | undefined,
  startDate: string,
  endDate: string,
) {
  return useQuery({
    queryKey: ["agent-dashboard", "call-report", agentSlug, startDate, endDate],
    queryFn: async () =>
      api.get(
        `/dashboard/call-report?agentSlug=${agentSlug}&startDate=${startDate}&endDate=${endDate}`,
      ) as Promise<CallReportResponse>,
    enabled: Boolean(agentSlug),
    staleTime: 60_000,
  });
}

// ── Panel 2: call details ─────────────────────────────────────────────────

export type CallDetailRow = {
  callLogId: string;
  calledAt: string;
  resultCode: string | null;
  notes: string | null;
  durationSeconds: number | null;
  mcDurationSeconds: number | null;
  mcRecordingLink: string | null;
  /** A dialer recording exists: played through the backend, see CallRecording. */
  hasDialerRecording?: boolean;
  hasTranscript?: boolean;
  source: string | null;
  leadId: string;
  leadIdExternal: string | null;
  fullName: string | null;
  companyName: string | null;
  companySymbol: string | null;
  leadType: string | null;
  // Carried so the downloadable call-results sheet can match the old CRM's
  // columns. The New CRM's export had only the lead's name and company.
  phone: string | null;
  phoneExtension: string | null;
  email: string | null;
  role: string | null;
  contactType: string | null;
  timezone: string | null;
  followUpDate: string | null;
  lastCalledByName: string | null;
};

type CallDetailsResponse = {
  ok: true;
  startDate: string;
  endDate: string;
  agentSlug: string;
  brandCode: string;
  data: CallDetailRow[];
  meta: PaginationMeta;
};

export function useAgentCallDetails(
  agentSlug: string | null | undefined,
  startDate: string,
  endDate: string,
  page: number,
  limit: number,
) {
  const params = new URLSearchParams({
    agentSlug: agentSlug ?? "",
    startDate,
    endDate,
    page: String(page),
    limit: String(limit),
  });

  return useQuery({
    queryKey: [
      "agent-dashboard",
      "call-details",
      agentSlug,
      startDate,
      endDate,
      page,
      limit,
    ],
    queryFn: async () => {
      const json = (await api.get(
        `/dashboard/call-details?${params.toString()}`,
      )) as CallDetailsResponse;
      return {
        ...json,
        data: json.data.map((row) => ({
          ...row,
          mcRecordingLink: row.mcRecordingLink
            ? ensureAbsoluteUrl(row.mcRecordingLink)
            : null,
        })),
      };
    },
    enabled: Boolean(agentSlug),
    // Keep the current page visible while the next one loads (Monthly Stats
    // pages through a month's calls without collapsing the list).
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

// ── Monthly Stats: exact date-range totals ────────────────────────────────

export type RangeScoreTotals = {
  callsMade: number;
  hotLeads: number;
  lostHotLeads: number;
  contractsClosed: number;
  points: number;
  daysWithScores: number;
};

type AgentRangeSummaryResponse = {
  ok: true;
  agentSlug: string;
  brandCode: string;
  startDate: string;
  endDate: string;
  totals: RangeScoreTotals;
};

export function useAgentRangeSummary(
  agentSlug: string | null | undefined,
  startDate: string | null,
  endDate: string | null,
) {
  return useQuery({
    queryKey: ["agent-dashboard", "range-summary", agentSlug, startDate, endDate],
    queryFn: async () =>
      api.get(
        `/dashboard/agent-range-summary?agentSlug=${agentSlug}&startDate=${startDate}&endDate=${endDate}`,
      ) as Promise<AgentRangeSummaryResponse>,
    enabled: Boolean(agentSlug && startDate && endDate),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** Ceiling the call-details endpoint accepts in one page. */
const CALL_DETAILS_MAX_LIMIT = 5000;

/**
 * Every call in the range, in one request — for the download button.
 *
 * The export used to be built from `visibleRows`, i.e. whatever page was on
 * screen, so an agent with 300 calls produced a 100-row file while the
 * dashboard directly above it said 300. That is half of what the sales team
 * reported as the download "containing very less information"; the other half
 * was the missing columns.
 *
 * One request rather than paging: the endpoint loads the whole range with a
 * single query and slices it in memory, so asking page by page would re-run
 * that same query once per page for no benefit.
 */
export async function fetchAllCallDetails(
  agentSlug: string,
  startDate: string,
  endDate: string,
): Promise<CallDetailRow[]> {
  const params = new URLSearchParams({
    agentSlug,
    startDate,
    endDate,
    page: "1",
    limit: String(CALL_DETAILS_MAX_LIMIT),
  });

  const json = (await api.get(
    `/dashboard/call-details?${params.toString()}`,
  )) as CallDetailsResponse;

  return json.data.map((row) => ({
    ...row,
    mcRecordingLink: row.mcRecordingLink
      ? ensureAbsoluteUrl(row.mcRecordingLink)
      : null,
  }));
}

// ── Panel 3: hot and closed ───────────────────────────────────────────────

export type HotAndClosedRow = {
  leadId: string;
  leadIdExternal: string | null;
  fullName: string | null;
  phone: string | null;
  phoneExtension: string | null;
  email: string | null;
  role: string | null;
  timezone: string | null;
  contactType: string | null;
  leadType: string | null;
  lastCalledDate: string | null;
  followUpDate: string | null;
  dateBecameHot: string | null;
  callResultCode: string | null;
  companyName: string | null;
  companySymbol: string | null;
};

type HotAndClosedResponse = {
  ok: true;
  agentSlug: string;
  brandCode: string;
  counts: { hot: number; contractClosed: number };
  data: HotAndClosedRow[];
  meta: PaginationMeta;
};

export function useAgentHotAndClosed(
  agentSlug: string | null | undefined,
  page: number,
  limit: number,
) {
  return useQuery({
    queryKey: ["agent-dashboard", "hot-and-closed", agentSlug, page, limit],
    queryFn: async () =>
      api.get(
        `/dashboard/hot-and-closed?agentSlug=${agentSlug}&page=${page}&limit=${limit}`,
      ) as Promise<HotAndClosedResponse>,
    enabled: Boolean(agentSlug),
    // Grid data: hold the previous page on screen while the next one loads.
    // Without this the hook drops to isLoading/undefined between keystrokes and
    // the page unmounts itself, taking the search box with it.
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

// ── All-agents merged scores (still used by StatusSection) ────────────────

export function useAgentDashboard(selectedDate = easternTodayDate()) {
  const date = toDateParam(selectedDate);
  const currentMonth = toMonthParam(selectedDate);
  const previousMonth = toMonthParam(addMonths(selectedDate, -1));

  return useQuery({
    queryKey: [
      "agent-dashboard",
      "scores",
      date,
      currentMonth,
      previousMonth,
    ],
    queryFn: async () => {
      const [daily, currentMonthly, previousMonthly] = await Promise.all([
        api.get(`/dashboard/daily-scores?date=${date}`) as Promise<DailyScoresResponse>,
        api.get(
          `/dashboard/monthly-scores?month=${currentMonth}`,
        ) as Promise<MonthlyScoresResponse>,
        api.get(
          `/dashboard/monthly-scores?month=${previousMonth}`,
        ) as Promise<MonthlyScoresResponse>,
      ]);

      return {
        agents: mergeDashboardScores({
          dailyScores: daily.dailyScores,
          currentMonthScores: currentMonthly.monthlyScores,
          previousMonthScores: previousMonthly.monthlyScores,
        }),
        reportDate: daily.date,
        currentReportMonth: currentMonthly.month,
        previousReportMonth: previousMonthly.month,
        // An agent now receives only their own monthly row, so the leader can't
        // be derived client-side from the roster — the server supplies it.
        monthlyLeaderName: currentMonthly.leaderName ?? null,
      };
    },
    staleTime: 60_000,
  }); 
}
