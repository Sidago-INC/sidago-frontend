export type ExtraBrandState = {
  leadType: string | null;
  toBeCalledBy: string | null;
  lastCalledDate: string | null;
  /** The call-back date ("To Be Called On"). */
  followUpDate?: string | null;
  dateBecomeHot: string | null;
};

// Keyed by brand code. Holds only brands added after svg, 95rm and benton.
export type ExtraBrandStates = Record<string, ExtraBrandState>;

export type HotLeadRow = {
  // UUID from leads.id — populated by server-side report APIs and used as the
  // target for PATCH /api/leads/:leadId. Optional because mock-data generators
  // still produce HotLeadRow objects without UUIDs in dev/storybook contexts.
  leadId?: string;
  lead: string;
  companyName: string;
  companySymbol: string;
  fullName: string;
  phone: string;
  /** Live numbers on the lead (All Leads grid). The list itself is in the drawer. */
  phoneCount?: number;
  role?: string;
  email: string;
  timezone: string;
  contactType: string;
  svgLeadType: string;
  svgToBeCalledBy: string;
  svgLastCallDate: string;
  /** Call-back date (follow_up_date) — the drawer's "To Be Called On". */
  svgFollowUpDate?: string;
  bentonLeadType: string;
  bentonToBeCalledBy: string;
  bentonLastCallDate: string;
  bentonFollowUpDate?: string;
  rm95LeadType: string;
  rm95ToBeCalledBy: string;
  rm95LastCallDate: string;
  svgDateBecomeHot: string;
  bentonDateBecomeHot: string;
  rm95DateBecomeHot: string;
  lastActionDate: string;
  lastFixedDate?: string;
  notWorked?: boolean;
  extraBrandStates?: ExtraBrandStates;
  // Ever Been Hot rows for an added brand.
  phaseToBeCalledBy?: string | null;
  phaseDateBecomeHot?: string | null;
};
