

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

type LegacyBrand = "svg" | "95rm" | "benton";

export type BrandStatePatch = {
  lead_type?: string;
  to_be_called_by?: string | null;
  last_called_date?: string | null;
  // The call-back date: lead_brand_state.follow_up_date.
  follow_up_date?: string | null;
};

export type ExtraBrandStatePatch = BrandStatePatch & { brandCode: string };

export type LeadPatchBody = {
  fix_submit?: boolean;
  lead?: {
    full_name?: string;
    phone?: string;
    phone_extension?: string;
    email?: string;
    role?: string;
    contact_type?: string;
    other_contacts?: string;
    not_work_anymore?: boolean;
    company_name?: string;
    // No first_name / last_name: `leads` has no such columns (only full_name),
    // and the global ValidationPipe runs forbidNonWhitelisted, so sending them
    // failed the whole PATCH with "property first_name should not exist".
    // The drawer's First/Last Name fields were removed rather than faked.
  };
  // The DTO rejects unknown keys, so any other brand goes in `others`.
  brandStates?: Partial<Record<LegacyBrand, BrandStatePatch>> & {
    others?: ExtraBrandStatePatch[];
  };
};

type PatchSuccess = {
  ok: true;
  leadId: string;
  updated: { lead: number; brandStates: Record<string, number> };
};

// Routes through the shared `api` client so the request automatically gets
// the Bearer access token plus 401 → silent-refresh → retry behaviour.
async function patchLead(leadId: string, body: LeadPatchBody) {
  return (await api.patch(`/leads/${leadId}`, body)) as PatchSuccess;
}

export function useUpdateLead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leadId, body }: { leadId: string; body: LeadPatchBody }) =>
      patchLead(leadId, body),
    onSuccess: () => {
      // A single lead edit can affect any of the report views, so invalidate
      // all of them. Cheap because invalidation only triggers refetches for
      // queries currently mounted on the screen.
      qc.invalidateQueries({ queryKey: ["currently-hot"] });
      qc.invalidateQueries({ queryKey: ["unassigned-hot"] });
      qc.invalidateQueries({ queryKey: ["ever-been-hot"] });
      qc.invalidateQueries({ queryKey: ["recent-interest"] });
      qc.invalidateQueries({ queryKey: ["closed-contracts"] });
      // The lead detail carries "Lead Fixed Date"; a Fix Lead save resolves the
      // flag, so a drawer still open on that lead must refetch rather than
      // keep showing the pre-fix value.
      qc.invalidateQueries({ queryKey: ["lead-call-detail"] });
    },
  });
}
