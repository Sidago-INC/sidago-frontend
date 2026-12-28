import assert from "node:assert/strict";
import { test } from "node:test";
import type { QueueLead } from "./apiTypes.ts";
import { clickToCallLeads } from "./clickToCall.ts";

const lead = (leadId: string, leadType: string, nextFollowUpDate: string | null = null) =>
  ({ leadId, leadType, nextFollowUpDate }) as QueueLead;
const leads = [lead("hot", "Hot"), lead("plain", "General"), lead("callback", "General", "2026-12-28")];
const ids = (mode: string) => clickToCallLeads(leads, mode).map((l) => l.leadId);

test("RingBABA: Hot leads and due call backs are called with a click", () => {
  assert.deepEqual(ids("ringbaba"), ["hot", "callback"]);
});

test("VICIdial: only Hot leads, as before", () => {
  assert.deepEqual(ids("vicidial"), ["hot"]);
});
