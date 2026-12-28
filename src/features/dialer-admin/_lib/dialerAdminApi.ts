import { api } from "@/lib/api";
import { downloadAuthed, postMultipart } from "@/lib/upload";

export type DialerSettings = {
  enabled: boolean;
  campaignId: string;
  listId: string;
  leadsPerReadyAgent: number;
  callingWindowStart: string;
  callingWindowEnd: string;
  voicemailCapPerContact: number;
  abandonedCooldownMinutes: number;
  /** Pacing on the VICIdial campaign: the most lines rung at once per free agent. */
  maxLinesPerAgent: number;
  /** Pacing: seconds each number rings before the dialer gives up. */
  ringSeconds: number;
  /** Most leads the dialer sends for one agent in a day. 0 = no limit. */
  dailyLeadsPerAgent: number;
  /**
   * The dropped-call limit the live view measures against, in percent of
   * answered calls. Display only: VICIdial enforces its own campaign limit.
   * Absent on a backend older than the live view.
   */
  droppedCallLimitPercent?: number;
  /** Gentler dialing with one agent: one line while only one agent is dialing. Absent on an older backend. */
  gentleSingleAgent?: boolean;
  /** RingBABA only: the most calls the brand makes in a day. Absent on an older backend. */
  dailyCallsPerBrand?: number;
};

/** RingBABA only: today's safety limits for a brand. */
export type Protection = {
  stop: "too_many_dropped" | "too_many_short" | "too_many_refused" | null;
  callsToday: number;
  callsPerDay: number;
  callsLeft: number;
};

// ── Live manager view (GET /dialer/admin/live) ──────────────────────────────
export type LiveAgentState = "starting" | "ready" | "on_call" | "paused";

export type LiveAgent = {
  userId: string;
  name: string | null;
  slug: string | null;
  state: LiveAgentState;
  /** When they entered that state (ISO); null if the backend restarted since. */
  since: string | null;
  sessionStartedAt: string;
  lastHeartbeatAt: string | null;
  /** False when their dialer page has been quiet for 2 minutes: the dialer sends them no leads. */
  pageAlive: boolean;
  leadsWaiting: number;
};

/** Calls by what the line did, with the two rates. Rates are percentages with one decimal, or null with nothing to divide by. */
export type LiveStats = {
  /** Calls that got a result from the phone network (everything below except failed). */
  placed: number;
  connected: number;
  noAnswer: number;
  busy: number;
  machine: number;
  badNumber: number;
  /** A person answered and no agent was free. */
  dropped: number;
  failed: number;
  /** connected + dropped. */
  answered: number;
  /** answered / placed. */
  answerRate: number | null;
  /** dropped / answered. */
  droppedRate: number | null;
  overDroppedLimit: boolean;
};

export type LiveBrand = {
  brand: string;
  brandId: string;
  dialingEnabled: boolean;
  agents: LiveAgent[];
  /** Every lead of the brand waiting in the dialer. */
  leadsWaiting: number;
  droppedCallLimitPercent: number;
  lines: {
    configured: number;
    gentleSingleAgent: boolean;
    /** What this backend last set on the campaign; null if it has set none since it started. */
    inForce: number | null;
    /** Held to one line because only one agent is dialing. */
    gentle: boolean;
  };
  today: LiveStats;
  last30Minutes: LiveStats;
};

export type LiveView = { ok: boolean; at: string; recentMinutes: number; brands: LiveBrand[] };

// ── Leads the dialer can never call (GET /dialer/admin/undialable-leads) ────
export type UndialableReason = "has_extension" | "invalid_number" | "timezone_unknown" | "timezone_international";

export type UndialableLead = {
  leadId: string;
  fullName: string | null;
  companyName: string | null;
  companySymbol: string | null;
  agentUserId: string;
  agentName: string | null;
  /** The number the dialer would use next. */
  phone: string | null;
  extension: string | null;
  timezone: string;
  /** The first of `reasons`. */
  reason: UndialableReason | null;
  reasons: UndialableReason[];
};

export type UndialableAgentCount = {
  agentUserId: string;
  agentName: string | null;
  total: number;
  hasExtension: number;
  invalidNumber: number;
  timezoneUnknown: number;
  timezoneInternational: number;
};

export type UndialableLeadsPage = {
  ok: boolean;
  brand: string;
  page: number;
  pageSize: number;
  total: number;
  leads: UndialableLead[];
  /** Always the whole brand, whatever the filter. */
  agents: UndialableAgentCount[];
};

// ── Voicemail recordings against what the dialer really has ─────────────────
export type RecordingDialerState = "loaded" | "waiting" | "missing" | "incomplete" | "no_master_copy";

export type RecordingCheckRow = {
  id: string;
  brandCode: string;
  category: string;
  label: string | null;
  agentName: string | null;
  vicidialFile: string;
  state: RecordingDialerState;
  wasLoaded: boolean;
  isLoaded: boolean;
  action: "none" | "marked_loaded" | "unmarked" | "uploaded" | "upload_failed";
  error: string | null;
};

export type VoicemailCheckReport = {
  at: string;
  trigger: "tick" | "manual" | "approval";
  /** Automatic loading on: the check also marks, unmarks and sends files. Off: it only reports. */
  autoload: boolean;
  /** False when the dialer's files could not be read; then `error` says why and nothing was changed. */
  ok: boolean;
  error: string | null;
  approved: number;
  loaded: number;
  waiting: number;
  /** missing + incomplete + no_master_copy */
  notInDialer: number;
  recordings: RecordingCheckRow[];
};

export type VoicemailCheckReply = { ok: boolean; autoload: boolean; check: VoicemailCheckReport | null };

/** One run of the feeder that sent (or took back) leads, with what happened to them. */
export type DialerBatch = {
  batchNo: number;
  brandCode: string;
  trigger: "tick" | "manual";
  readyAgents: number;
  target: number;
  pushed: number;
  removed: number;
  failed: number;
  skipped: Record<string, number>;
  createdAt: string;
  connected: number;
  noAnswer: number;
  machine: number;
  invalid: number;
  abandoned: number;
  networkFailed: number;
  stillDialing: number;
};

export type BrandWithSettings = {
  id: string;
  code: string;
  displayName: string | null;
  isActive: boolean;
  settings: DialerSettings;
  protection?: Protection | null;
};

export type Overview = {
  ok: boolean;
  mode: "off" | "simulator" | "vicidial" | "ringbaba";
  missingConfig: string[];
  resultsSourceConfigured: boolean;
  webhooksConfigured: boolean;
  storageConfigured: boolean;
  /** Staging: every dialed number is replaced by one of `testPhones`. */
  testPhonesOnly?: boolean;
  testPhones?: string[];
  /** Approved recordings are sent to the dialer automatically (DIALER_VOICEMAIL_AUTOLOAD). */
  voicemailAutoload?: boolean;
  /** The last comparison of approved recordings with the dialer's files; null before the first. */
  voicemailCheck?: VoicemailCheckReport | null;
  lastSync: { at: string; read: number; errors: number; outcomes: Record<string, number> } | null;
  health: {
    attemptsLast24h: Array<{ status: string; n: number }>;
    openSessions: Array<{ brandCode: string; status: string; n: number }>;
    voicemailLast24h: Array<{ status: string; n: number }>;
    recordingsPendingApproval: number;
    numbersResting: number;
    callsToday: Array<{ dialResult: string; n: number }>;
  };
  brands: BrandWithSettings[];
};

export type AgentAccount = {
  userId: string;
  slug: string | null;
  fullName: string | null;
  brandCodes: string | null;
  vicidialUser: string | null;
  phoneLogin: string | null;
  isActive: boolean | null;
};

export type CallerIdNumber = {
  id: string;
  brandCode: string;
  number: string;
  pool: string;
  status: "active" | "resting" | "retired";
  registered: boolean;
  dailyCap: number;
  restUntil: string | null;
  notes: string | null;
  usedToday: number;
};

export type Recording = {
  id: string;
  brandId: string;
  brandCode: string;
  agentUserId: string | null;
  agentName: string | null;
  category: "cold" | "non_cold";
  label: string | null;
  vicidialFile: string;
  durationSeconds: string | null;
  status: "pending" | "approved" | "rejected" | "retired";
  loadedInVicidialAt: string | null;
  approvedAt: string | null;
  createdAt: string;
};

export type VoicemailRule = {
  id?: string;
  position?: number;
  condition: "established_contact" | "always";
  category: "cold" | "non_cold";
  isActive: boolean;
};

const BASE = "/dialer/admin";

export const dialerAdminApi = {
  overview: (): Promise<Overview> => api.get(`${BASE}/overview`),
  updateSettings: (brandCode: string, patch: Partial<DialerSettings>): Promise<{ ok: boolean; settings: DialerSettings; warning: string | null }> =>
    api.put(`${BASE}/settings/${encodeURIComponent(brandCode)}`, patch),
  batches: (limit = 20): Promise<{ batches: DialerBatch[] }> => api.get(`${BASE}/batches?limit=${limit}`),

  /** Who is dialing, leads waiting, today's counts and the two rates, per brand. Cheap: safe to refresh every few seconds. */
  live: (): Promise<LiveView> => api.get(`${BASE}/live`),

  /** General leads the dialer always skips, with why. Paged. */
  undialableLeads: (q: {
    brandCode: string;
    agentUserId?: string;
    reason?: UndialableReason;
    page?: number;
    pageSize?: number;
  }): Promise<UndialableLeadsPage> => {
    const params = new URLSearchParams({ brandCode: q.brandCode });
    if (q.agentUserId) params.set("agentUserId", q.agentUserId);
    if (q.reason) params.set("reason", q.reason);
    if (q.page) params.set("page", String(q.page));
    if (q.pageSize) params.set("pageSize", String(q.pageSize));
    return api.get(`${BASE}/undialable-leads?${params.toString()}`);
  },

  /** The last check of approved recordings against the dialer's files. */
  recordingsCheck: (): Promise<VoicemailCheckReply> => api.get(`${BASE}/recordings/check`),
  /** Check now. With automatic loading on it also marks, unmarks and sends files. */
  runRecordingsCheck: (): Promise<VoicemailCheckReply> => api.post(`${BASE}/recordings/check`, {}),

  agents: (): Promise<{ agents: AgentAccount[] }> => api.get(`${BASE}/agents`),
  upsertAgent: (body: {
    userId: string;
    vicidialUser: string;
    vicidialPass?: string;
    phoneLogin: string;
    phonePass?: string;
    isActive: boolean;
  }) => api.put(`${BASE}/agents`, body),

  numbers: (): Promise<{ numbers: CallerIdNumber[] }> => api.get(`${BASE}/numbers`),
  createNumber: (body: { brandCode: string; number: string; registered?: boolean; dailyCap?: number; notes?: string }) =>
    api.post(`${BASE}/numbers`, body),
  updateNumber: (id: string, body: Partial<Pick<CallerIdNumber, "status" | "registered" | "dailyCap" | "notes">>) =>
    api.patch(`${BASE}/numbers/${id}`, body),

  recordings: (): Promise<{ recordings: Recording[] }> => api.get(`${BASE}/recordings`),
  uploadRecording: (form: FormData) => postMultipart<{ recording: Recording }>(`${BASE}/recordings`, form),
  /** With automatic loading on, approving also sends the file to the dialer: `load` says whether that worked. */
  setRecordingStatus: (
    id: string,
    status: Recording["status"],
  ): Promise<{ ok: boolean; recording: Recording | null; load?: { ok: boolean; error: string | null } }> =>
    api.patch(`${BASE}/recordings/${id}/status`, { status }),
  setRecordingLoaded: (id: string, loaded: boolean) =>
    api.patch(`${BASE}/recordings/${id}/loaded`, { loaded }),
  downloadRecording: (rec: Recording) =>
    downloadAuthed(`${BASE}/recordings/${rec.id}/audio`, `${rec.vicidialFile}.wav`),

  rules: (brandCode: string): Promise<{ rules: VoicemailRule[] }> =>
    api.get(`${BASE}/rules/${encodeURIComponent(brandCode)}`),
  replaceRules: (brandCode: string, rules: VoicemailRule[]) =>
    api.put(`${BASE}/rules/${encodeURIComponent(brandCode)}`, {
      rules: rules.map(({ condition, category, isActive }) => ({ condition, category, isActive })),
    }),
};
