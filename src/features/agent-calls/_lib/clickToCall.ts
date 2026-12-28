import type { QueueLead } from "./apiTypes";

export const isBookedCallBack = (lead: Pick<QueueLead, "leadType" | "nextFollowUpDate">): boolean =>
  lead.leadType === "General" && Boolean(lead.nextFollowUpDate);

/**
 * The leads the agent calls with a click: Hot leads and, with RingBABA, due
 * call backs too. VICIdial still dials call backs itself, so they are not
 * listed there.
 */
export function clickToCallLeads(leads: QueueLead[], mode: string): QueueLead[] {
  return leads.filter((lead) => lead.leadType === "Hot" || (mode === "ringbaba" && isBookedCallBack(lead)));
}
