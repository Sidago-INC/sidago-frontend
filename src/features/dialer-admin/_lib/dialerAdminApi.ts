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
};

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
};

export type Overview = {
  ok: boolean;
  mode: "off" | "simulator" | "vicidial";
  missingConfig: string[];
  resultsSourceConfigured: boolean;
  webhooksConfigured: boolean;
  storageConfigured: boolean;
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
  setRecordingStatus: (id: string, status: Recording["status"]) =>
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
