import { api } from "@/lib/api";

export type DialerMode = "off" | "simulator" | "vicidial";
export type DialerStatus = "starting" | "ready" | "paused" | "on_call" | "ended";

export type DialerSession = {
  id: string;
  userId: string;
  brandId: string;
  campaignId: string | null;
  status: DialerStatus;
  startedAt: string;
  lastHeartbeatAt: string | null;
};

export type DialerState = {
  ok: boolean;
  mode: DialerMode;
  missingConfig: string[];
  brand: string;
  enabled: boolean;
  /** This agent has an active predictive-dialer account (pilot: per agent). */
  agentLinked?: boolean;
  session: DialerSession | null;
  /** The viewer may change dialer settings (admin / dialer.manage). */
  canManage?: boolean;
  /** A connected call still waiting for its outcome (restored after a refresh). */
  activeCall?: ActiveCall | null;
};

export type ActiveCall = {
  callId: string;
  leadId: string;
  brandId: string;
  phone: string;
  attemptCode: string;
  at: string;
};

export type SimulatorStatus = "NA" | "B" | "DC" | "AA" | "AL" | "DROP" | "PDROP";

/** Reply to "a call connected": the simulator and one-click dial return the screen pop too. */
export type ConnectResult = { ok: boolean; callLogId?: string; reason?: string; attemptCode?: string; call?: ActiveCall };

export type FeedBrandReport = {
  brand: string;
  readyAgents: number;
  target: number;
  open: number;
  pushed: number;
  removed: number;
  failed: number;
  skipped: Record<string, number>;
  /** The batch recorded for this run (null when nothing was sent or taken back). */
  batchNo: number | null;
};

/** One lead waiting in the dialer for this agent. */
export type DialerQueueRow = {
  code: string;
  leadId: string;
  leadName: string | null;
  companySymbol: string | null;
  companyName: string | null;
  timezone: string | null;
  status: string;
  isPriority: boolean;
  callerId: string | null;
  voicemailCategory: string | null;
  voicemailSkipReason: string | null;
  pushedAt: string;
  batchNo: number | null;
};

/** A call no agent took, logged automatically. */
export type AutomaticResult = {
  id: string;
  calledAt: string;
  leadName: string | null;
  companySymbol: string | null;
  resultCode: string | null;
  dialResult: string | null;
  voicemailStatus: string | null;
};

export type DialerActivity = {
  ok: boolean;
  queue: DialerQueueRow[];
  recent: AutomaticResult[];
  brandTotal: number;
  lastFeed: (FeedBrandReport & { at: string }) | null;
};

export type AnswerManyReply = {
  ok: boolean;
  outcomes: Array<{ outcome: string; toThisAgent: boolean; leadName?: string | null; phone?: string; resultCode?: string | null }>;
  call: ActiveCall | null;
};

export type SimResultReply = {
  ok: boolean;
  outcome: string;
  attemptCode: string;
  status: SimulatorStatus;
  leadName?: string | null;
  phone?: string;
  resultCode?: string | null;
  voicemailStatus?: string | null;
};

/**
 * How the hidden agent screen logs in: the browser POSTs `fields` to `action`
 * inside the frame, so the VICIdial passwords never sit in a URL.
 */
export type AgentScreenLogin = { action: string; fields: Record<string, string> };

export const dialerApi = {
  state: (agentSlug: string): Promise<DialerState> =>
    api.get(`/dialer/session?agentSlug=${encodeURIComponent(agentSlug)}`),

  start: (agentSlug: string): Promise<{ ok: boolean; mode: DialerMode; session: DialerSession; agentScreen: AgentScreenLogin | null }> =>
    api.post("/dialer/session/start", { agentSlug }),

  pause: (agentSlug: string) => api.post("/dialer/session/pause", { agentSlug }),
  resume: (agentSlug: string) => api.post("/dialer/session/resume", { agentSlug }),
  stop: (agentSlug: string) => api.post("/dialer/session/stop", { agentSlug }),
  hangup: (agentSlug: string) => api.post("/dialer/session/hangup", { agentSlug }),
  /**
   * In-call keypad: plays the digits (0-9, * and #, at most 20) into the live
   * call. Refused with a plain message (409) when the phone is not connected
   * or the keypad is not switched on in the dialer.
   */
  sendDtmf: (agentSlug: string, digits: string): Promise<{ ok: boolean; sent: number }> =>
    api.post("/dialer/session/dtmf", { agentSlug, digits }),
  heartbeat: (agentSlug: string) => api.post("/dialer/session/heartbeat", { agentSlug }),

  activity: (agentSlug: string): Promise<DialerActivity> =>
    api.get(`/dialer/activity?agentSlug=${encodeURIComponent(agentSlug)}`),

  manualDial: (agentSlug: string, leadId: string): Promise<ConnectResult> =>
    api.post("/dialer/manual-dial", { agentSlug, leadId }),

  outcome: (body: {
    agentSlug: string;
    leadId: string;
    callId: string;
    resultCode: string;
    notes?: string;
    followUpDate?: string;
  }): Promise<{ ok: boolean; warning: string | null; dispositionSent: boolean }> =>
    api.post("/dialer/outcome", body),

  // ── Staging simulator ──
  simTick: (agentSlug: string): Promise<{ ok: boolean; feed: { brands: FeedBrandReport[] } }> =>
    api.post("/dialer/simulator/tick", { agentSlug }),
  simAnswer: (agentSlug: string): Promise<ConnectResult> => api.post("/dialer/simulator/answer", { agentSlug }),
  simAnswerMany: (agentSlug: string, count: number): Promise<AnswerManyReply> =>
    api.post("/dialer/simulator/answer-many", { agentSlug, count }),
  simResult: (agentSlug: string, status: SimulatorStatus): Promise<SimResultReply> =>
    api.post("/dialer/simulator/result", { agentSlug, status }),
  simState: (agentSlug: string): Promise<{ ok: boolean; hopper: Array<{ code: string; phone: string }> }> =>
    api.get(`/dialer/simulator/state?agentSlug=${encodeURIComponent(agentSlug)}`),
};
