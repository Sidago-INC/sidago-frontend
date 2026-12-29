import type { LeadPhone } from "@/features/lead-phones/_lib/types";

import type { BrandEmailProgress } from "@/features/lead-emails/_lib/progress";
export type QueueLead = {
  leadId: string;
  leadIdExternal: string;
  fullName: string;
  // The lead's primary number; null when it has no live number (every number is
  // retired), which the API sends as-is.
  phone: string | null;
  phoneExtension: string | null;
  email: string;
  role: string;
  timezone: string;
  contactType: string;
  leadType: string;
  lastCalledDate: string | null;
  followUpDate: string | null;
  /** Calls queue only: set on a General lead whose booked call back is due. */
  nextFollowUpDate?: string | null;
  companyId: string;
  // Nullable: the Calls Log LEFT JOINs companies, so a lead with no company
  // arrives with both of these null.
  companyName: string | null;
  companySymbol: string | null;
  notWorkAnymore: boolean;
  matchedBlock: number;
  timezonePriority: string;
  // The one number rotation picked for the next call (null for a lead with no
  // recorded numbers - `phone` is then all there is). The queue carries only
  // this; the full list comes with the lead detail.
  nextPhoneId?: string | null;
  nextPhoneNumber?: string | null;
  nextPhoneExtension?: string | null;
};

export type QueueResponse = {
  ok: boolean;
  agentSlug: string;
  brandCode: string;
  count: number;
  counts: { hot: number; general: number };
  data: QueueLead[];
};

// The Calls Log sidebar. Counts span the agent's WHOLE row-set, not the loaded
// page — the page used to render "500" for a bucket holding 10,818 leads
// because it counted what had arrived rather than what exists.
export type CallsLogSummaryResponse = {
  ok: boolean;
  agentSlug: string;
  brandCode: string;
  groups: CallsLogGroup[];
  total: number;
};

export type CallsLogGroup = {
  leadType: string;
  total: number;
  /** Ordered EST, CST, MST, PST, then the no-timezone bucket ("") last. */
  timezones: { timezone: string; count: number }[];
};

// One page of one (leadType, timezone) bucket.
export type CallsLogPageResponse = {
  ok: boolean;
  agentSlug: string;
  brandCode: string;
  data: QueueLead[];
  meta: {
    total_count: number;
    per_page: number;
    current_page: number;
    total_pages: number;
  };
};

export type HistoryByBrand = Record<string, HistoryEntry[]>;

export type HistoryEntry = {
  id: string;
  calledAt: string;
  resultCode: string;
  notes: string | null;
  agentName: string;
  durationSeconds: number | null;
  source: string;
  mightyCallId: string | null;
  /** The number actually dialled. Null on calls from before multiple numbers. */
  phoneDialled?: string | null;
};

export type RelatedContact = {
  id: string;
  fullName: string;
  role: string;
  phone: string | null;
  email: string;
  // Served by the detail endpoint so the "All Company Contacts" card no longer
  // has to be stitched together from whichever rows the page happens to hold.
  contactType?: string | null;
  leadType?: string | null;
  companyName?: string | null;
  companySymbol?: string | null;
};

export type BrandState = {
  brandId: string;
  brandCode: string;
  leadType: string;
  lastCalledDate: string | null;
  followUpDate: string | null;
  nextFollowUpDate: string | null;
  dateBecameHot: string | null;
  dateBecameIgnore: string | null;
  callResultCode: string | null;
  toBeCalledByUserId: string | null;
  /** Assigned agent display name when provided by brand-state list/detail. */
  toBeCalledBy?: string | null;
  /** Preferred display-name field from lead detail / brand-state APIs. */
  toBeCalledByName?: string | null;
  lastFixedDate: string | null;
  /** Stage + "Sent n/3" for this brand. */
  email?: BrandEmailProgress | null;
};

export type LeadDetailResponse = {
  ok: boolean;
  lead: {
    id: string;
    leadIdExternal: string;
    fullName: string;
    /** Primary number; null when the lead has no live number. */
    phone: string | null;
    phoneExtension: string | null;
    email: string;
    role: string;
    timezone: string;
    contactType: string;
    /** The lead's own free-text secondary contacts — NOT the related-lead list. */
    otherContacts: string | null;
    notWorkAnymore: boolean;
    companyId: string;
    counterB: number;
    counterF: number;
    counterFixes: number;
    /**
     * "Lead Fixed Date": MAX(lead_flags.resolved_at) over the lead's resolved
     * 'fix' flags, all brands (ISO, UTC), or null when never fixed. This is
     * the date the Card Details shows - phone-specific `phoneFixedAt` below
     * only moves when a number actually changes.
     */
    leadFixedDate?: string | null;
    /**
     * Phone-specific fix stamp (leads.phone_fixed_at), ISO UTC or null. Kept
     * for older backends / callers; not what "Lead Fixed Date" renders.
     * Optional: an older backend does not send it.
     */
    phoneFixedAt?: string | null;
    /** Cross-brand last action timestamp when provided by lead detail. */
    lastActionDate?: string | null;
  };
  // Null when the lead has no company. The backend already types this as
  // `CompanyCoreRow | null`; declaring it non-null here meant every `?.` in
  // the callers was voluntary rather than enforced.
  company: {
    id: string;
    companyName: string | null;
    companySymbol: string | null;
    timezone: string | null;
    country: string | null;
  } | null;
  brandState: BrandState;
  peerBrandStates: BrandState[];
  history: HistoryEntry[] | HistoryByBrand;
  relatedContacts: RelatedContact[];
  /** Every number the lead has, retired included (for the drawer / phone card). */
  phones?: LeadPhone[];
  /** The number the next dial will use. */
  nextPhone?: LeadPhone | null;
  /**
   * True while a result just logged for this lead is still being applied in the
   * background: `phones` and `nextPhone` do not reflect it yet. Refetch until it
   * is false before trusting `nextPhone` for another call.
   */
  numbersUpdating?: boolean;
  /** Some detail payloads surface this at the root instead of under lead. */
  lastActionDate?: string | null;
};

/** What POST /agent-calls/log-result answers with (the fields this app reads). */
export type LogResultResponse = {
  callLogId: string;
  leadId: string;
  /**
   * Call Lead Back only: the two dates the lead returns to the same agent,
   * 'YYYY-MM-DD'. firstTouch is the agent's date or the next day (+1);
   * secondTouch is one week later (+7).
   */
  callBackSchedule?: { firstTouch: string; secondTouch: string } | null;
};

export type LogResultBody = {
  agentSlug: string;
  leadId: string;
  callId?: string;
  resultCode: string;
  notes?: string;
  followUpDate?: string;
  durationSeconds?: number;
  mightyCallId?: string;
  source?: string;
  /** The lead_phones row that was called - the outcome is recorded on it. */
  leadPhoneId?: string;
  /**
   * One id per logical submission, reused when the same submission is retried.
   * The backend returns the original call log for a repeated id.
   */
  clientRequestId?: string;
};
