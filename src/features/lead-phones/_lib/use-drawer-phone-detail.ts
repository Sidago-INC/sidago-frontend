import { useMemo } from "react";
import { useAuth } from "@/providers/AuthProvider";
import { useBrandsWithAgents } from "@/hooks/useBrandsWithAgents";
import { resolveMarkVoidAgentSlug } from "@/features/agent-calls/_lib/markVoid";
import { useLeadCallDetail } from "@/features/leads/_lib/hooks";

/**
 * The lead detail (phones, next phone, preferred number) for a backoffice
 * drawer. Same query the All Leads drawer uses, so the Phone Numbers card and
 * the Preferred Phone field read the same data in every drawer.
 */
export function useDrawerPhoneDetail(
  leadId: string | null | undefined,
  brandCode: string,
  assigneeName: string | null | undefined,
  enabled: boolean,
) {
  const { user } = useAuth();
  const { data: brandsWithAgents, isLoading: brandsLoading } =
    useBrandsWithAgents(user?.role);
  const agentSlug = useMemo(
    () => resolveMarkVoidAgentSlug(brandsWithAgents, brandCode, assigneeName),
    [brandsWithAgents, brandCode, assigneeName],
  );
  return useLeadCallDetail(leadId, agentSlug, enabled && !brandsLoading);
}
