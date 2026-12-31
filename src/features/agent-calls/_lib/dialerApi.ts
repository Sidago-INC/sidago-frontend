import { api } from "@/lib/api";

export type DialerMode = "off" | "simulator" | "vicidial" | "ringbaba";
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

/**
 * Where the agent's session has got to, as the backend reports it
 * (dialer-progress.ts there). "dialing" covers both dialing and waiting for an
 * answer: the dialer does not report the moment a call starts to ring.
 */
export type DialerStage =
  | "not_started"
  | "connecting_phone"
  | "loading_leads"
  | "dialing"
  | "on_call"
  | "paused"
  | "nothing_to_dial";

/** Why nothing can be dialed. A string, so a code added later still type-checks and gets the default sentence. */
export type NothingToDialCode =
  | "dialer_not_configured"
  | "brand_off"
  | "daily_cap_reached"
  | "safety_stop"
  | "brand_daily_limit"
  | "no_caller_id"
  | "dialer_refused_leads"
  | "outside_calling_hours"
  | "leads_need_fixing"
  | "leads_held_back"
  | "all_companies_called_today";

export type NothingToDialReason = {
  code: NothingToDialCode | (string & {});
  /** The numbers behind the code; 0 or null where they do not apply. */
  numbers: {
    leadsChecked: number;
    outsideHours: number;
    hasExtension: number;
    badNumber: number;
    unknownTimezone: number;
    heldBack: number;
    noCallerId: number;
    sendFailed: number;
    /** The brand's daily limit of leads per agent; 0 = none. */
    dailyCap: number;
    sentToday: number | null;
  };
  /** outside_calling_hours only: when the next time zone opens (ISO) and which (EST, CST, MST, PST). */
  nextOpensAt: string | null;
  nextOpensZone: string | null;
  /** dialer_not_configured only: names of the missing server settings. */
  missingConfig: string[];
};

export type DialerProgress = {
  stage: DialerStage;
  /** When the session entered its current state (ISO); null if not known. */
  since: string | null;
  leadsInDialer: number;
  /** When the oldest waiting lead reached the dialer (ISO); null with none. */
  dialingSince: string | null;
  /** When the dialer last looked at this agent's leads (ISO). */
  feedAt: string | null;
  /** Set for nothing_to_dial, and for not_started when a switch stops all dialing. */
  reason: NothingToDialReason | null;
};

export type DialerState = {
  ok: boolean;
  mode: DialerMode;
  missingConfig: string[];
  /** Staging: every dialed number is replaced by a test phone. */
  testPhonesOnly?: boolean;
  /** Start-up progress and the reason when nothing can be dialed. Absent on a backend older than this screen. */
  progress?: DialerProgress | null;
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

/** canLeave false: no message may be left, so the button only hangs up. */
export type VoicemailOption = {
  canLeave: boolean;
  recording: string | null;
  reason: "cap" | "no_recording" | "no_number" | null;
};

export type ActiveCall = {
  callId: string;
  leadId: string;
  brandId: string;
  phone: string;
  attemptCode: string;
  at: string;
  /** RingBABA's own id of the call. The agent's browser phone names the same id. */
  recordId?: string;
  /** Set by the page only: the call's key from the moment the phone reported it (earlyCall.ts). */
  key?: string;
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
  /** The number it was sent to the dialer with, 10 digits: what the browser phone names when the call connects. */
  dialled?: string | null;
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
  /** The same object as DialerState.progress, refreshed with every activity poll. */
  progress?: DialerProgress | null;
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

  /** RingBABA: a one-time sign-in for the hidden browser phone. */
  phoneToken: (agentSlug: string): Promise<{ ok: boolean; token: string }> => api.post("/dialer/session/phone-token", { agentSlug }),
  /** RingBABA: the phone is signed in, so calls may come. */
  phoneReady: (agentSlug: string): Promise<{ ok: boolean; status: DialerStatus }> => api.post("/dialer/session/phone-ready", { agentSlug }),

  pause: (agentSlug: string) => api.post("/dialer/session/pause", { agentSlug }),
  resume: (agentSlug: string) => api.post("/dialer/session/resume", { agentSlug }),
  /** status "on_call": someone answered in that moment, so the session stays open and `message` says so. */
  stop: (agentSlug: string): Promise<{ ok: boolean; status: string; message?: string }> => api.post("/dialer/session/stop", { agentSlug }),
  hangup: (agentSlug: string) => api.post("/dialer/session/hangup", { agentSlug }),
  /** RingBABA: what the voicemail button will do for this call. */
  voicemailOption: (agentSlug: string, callId: string): Promise<VoicemailOption> =>
    api.get(`/dialer/session/voicemail?agentSlug=${encodeURIComponent(agentSlug)}&callId=${encodeURIComponent(callId)}`),
  /** RingBABA: leaves the agent's recording on the voicemail that answered (or hangs up), logs the call and frees the agent. */
  leaveVoicemail: (agentSlug: string, callId: string): Promise<{ ok: boolean; left: boolean; recording: string | null }> =>
    api.post("/dialer/session/voicemail", { agentSlug, callId }),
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
