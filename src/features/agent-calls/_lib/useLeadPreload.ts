import { useCallback, useEffect, useRef } from "react";
import { agentCallsApi } from "./agentCallsApi";
import type { LeadDetailResponse } from "./apiTypes";

const FRESH_MS = 5 * 60_000;
const MOST_KEPT = 20;

/**
 * Loads the details of the leads that are waiting in the dialer, one at a time,
 * so the lead is there the moment its call connects. Failures are left alone:
 * the page then loads the lead when it is shown, as always.
 */
export function useLeadPreload(agentSlug: string, leadIds: readonly string[]): (leadId: string) => LeadDetailResponse | null {
  const kept = useRef(new Map<string, { at: number; detail: LeadDetailResponse }>());
  const loading = useRef(new Set<string>());
  const wanted = leadIds.join(",");

  useEffect(() => {
    kept.current.clear();
  }, [agentSlug]);

  useEffect(() => {
    let gone = false;
    void (async () => {
      for (const leadId of wanted ? wanted.split(",") : []) {
        if (gone) return;
        const have = kept.current.get(leadId);
        if ((have && Date.now() - have.at < FRESH_MS) || loading.current.has(leadId)) continue;
        loading.current.add(leadId);
        try {
          const detail = await agentCallsApi.detail(leadId, agentSlug);
          kept.current.delete(leadId);
          kept.current.set(leadId, { at: Date.now(), detail });
          // The oldest goes first.
          for (const old of [...kept.current.keys()].slice(0, Math.max(0, kept.current.size - MOST_KEPT))) kept.current.delete(old);
        } catch {
          // Loaded when it is shown.
        } finally {
          loading.current.delete(leadId);
        }
      }
    })();
    return () => {
      gone = true;
    };
  }, [agentSlug, wanted]);

  return useCallback((leadId: string) => {
    const have = kept.current.get(leadId);
    return have && Date.now() - have.at < FRESH_MS * 2 ? have.detail : null;
  }, []);
}
