import { useCallback, useEffect, useRef } from "react";
import { agentCallsApi } from "./agentCallsApi";
import type { LeadDetailResponse } from "./apiTypes";

const FRESH_MS = 5 * 60_000;
const MOST_KEPT = 20;

/**
 * Loads the details of the leads that are waiting in the dialer, two at a time,
 * so the lead is there the moment its call connects. Failures are left alone:
 * the page then loads the lead when it is shown, as always.
 *
 * Two, not one: a lead takes about 2 seconds to load, and with one at a time
 * the lead whose call connected first was still waiting for its turn (seen on a
 * real call, 31 December 2026).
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
    const leadIds = wanted ? wanted.split(",") : [];
    let next = 0;
    const work = async () => {
      while (!gone && next < leadIds.length) {
        const leadId = leadIds[next++];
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
    };
    void work();
    void work();
    return () => {
      gone = true;
    };
  }, [agentSlug, wanted]);

  return useCallback((leadId: string) => {
    const have = kept.current.get(leadId);
    return have && Date.now() - have.at < FRESH_MS * 2 ? have.detail : null;
  }, []);
}
