import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActiveCall } from "./dialerApi.ts";
import { attemptOf, callKey, confirmed, earlyCall, isEarly, isOfEarly, isSameCall, waitingLeadOf } from "./earlyCall.ts";

const server: ActiveCall = { callId: "log-1", leadId: "lead-1", brandId: "b", phone: "2125550118", attemptCode: "80", at: "2026-12-31T15:00:03.000Z", recordId: "rec-1" };
// As RingBABA's phone sent it on a real call (31 December 2026): the number and RingBABA's own id, nothing of what was sent with the call.
const phone = { id: "rec-1", direction: "auto", number: "+12125550118", name: "", campaign: "SVG", state: "talking", lead: { id: "rb-lead", name: "", vip: false } };
const waiting = [
  { code: "80", leadId: "lead-1", dialled: "2125550118" },
  { code: "81", leadId: "lead-2", dialled: "2125550119" },
  { code: "82", leadId: "lead-3", dialled: null },
];
const now = new Date("2026-12-31T15:00:00.000Z");

test("finds the waiting lead by the number the phone names", () => {
  assert.deepEqual(waitingLeadOf(phone, waiting), { code: "80", leadId: "lead-1" });
  assert.deepEqual(waitingLeadOf({ ...phone, number: "(212) 555-0119" }, waiting), { code: "81", leadId: "lead-2" });
  assert.deepEqual(waitingLeadOf({ ...phone, number: "12125550119" }, waiting), { code: "81", leadId: "lead-2" });
});

test("names no lead when none or more than one was sent with that number", () => {
  assert.equal(waitingLeadOf({ ...phone, number: "+12125550100" }, waiting), null);
  assert.equal(waitingLeadOf(phone, [...waiting, { code: "83", leadId: "lead-4", dialled: "2125550118" }]), null);
  assert.equal(waitingLeadOf(phone, []), null);
  for (const number of [undefined, null, "", "5550118", "+1"]) assert.equal(waitingLeadOf({ ...phone, number }, waiting), null);
});

test("leaves every call the dialer did not place to the server", () => {
  for (const other of [undefined, null, {}, { ...phone, direction: "out" }, { ...phone, direction: "in" }, { ...phone, direction: "manual" }]) {
    assert.equal(waitingLeadOf(other, waiting), null);
  }
});

test("uses our own code when the phone does pass it on", () => {
  assert.equal(attemptOf({ ...phone, data: { attempt: "81" } }), "81");
  // The code wins over the number.
  assert.deepEqual(waitingLeadOf({ ...phone, data: { attempt: "81" } }, waiting), { code: "81", leadId: "lead-2" });
  // Sent to the dialer since the last look: the code is known, the lead not yet.
  assert.deepEqual(waitingLeadOf({ ...phone, data: { attempt: "99" } }, waiting), { code: "99", leadId: "" });
  for (const other of [phone, { ...phone, direction: "out", data: { attempt: "80" } }, { ...phone, data: null }, { ...phone, data: { attempt: 80 } }, { ...phone, data: { attempt: "80; x" } }]) {
    assert.equal(attemptOf(other), null);
  }
});

test("an early call becomes the server's call without starting over", () => {
  const early = earlyCall(phone, waitingLeadOf(phone, waiting), now);
  assert.deepEqual([early.leadId, early.phone, early.attemptCode, early.recordId, isEarly(early), isEarly(server), isEarly(null)], ["lead-1", "2125550118", "80", "rec-1", true, false, false]);
  const call = confirmed(early, server);
  assert.deepEqual(call, { ...server, at: early.at, key: callKey(early) });
  assert.equal(callKey(call), callKey(early));
  assert.equal(isEarly(call), false);
  // The reply to a click, then the same call over the socket: still the same call.
  assert.equal(callKey(confirmed(call, { ...server })), callKey(early));
  assert.equal(callKey(null), null);
});

test("a call whose lead is not known stays one call when the lead is found, and when the server names it", () => {
  const early = earlyCall(phone, null, now);
  assert.deepEqual([early.leadId, early.attemptCode, early.callId], ["", "", "early:rec-1"]);
  // Found by looking at the dialer again.
  const found = { ...early, leadId: "lead-1", attemptCode: "80" };
  assert.equal(callKey(found), callKey(early));
  for (const prev of [early, found]) {
    const call = confirmed(prev, server);
    assert.equal(callKey(call), callKey(early));
    assert.deepEqual([call.callId, call.leadId, call.at], ["log-1", "lead-1", early.at]);
  }
  // A server that does not name RingBABA's id: the agent is on one call, so it is this one.
  assert.equal(isSameCall(early, { ...server, recordId: undefined }), true);
});

test("the server's lead wins, and another call never keeps this one's time", () => {
  // The number matched the wrong lead; RingBABA's id says it is the same call.
  const wrong = earlyCall(phone, { code: "81", leadId: "lead-2" }, now);
  assert.deepEqual([confirmed(wrong, server).leadId, confirmed(wrong, server).at], ["lead-1", wrong.at]);
  // Another call: RingBABA's id differs, or (without ids) our code does.
  const other = earlyCall({ ...phone, id: "rec-0" }, waitingLeadOf(phone, waiting), now);
  assert.deepEqual(confirmed(other, server), server);
  const unnamed = earlyCall({ ...phone, id: null, data: { attempt: "79" } }, { code: "79", leadId: "lead-9" }, now);
  assert.deepEqual(confirmed(unnamed, { ...server, recordId: undefined }), { ...server, recordId: undefined });
  assert.deepEqual(confirmed(null, server), server);
  // A call from the server is never taken for an early one.
  assert.equal(isSameCall(server, server), false);
});

test("knows which early call the phone's later news is about", () => {
  const early = earlyCall(phone, waitingLeadOf(phone, waiting), now);
  assert.equal(isOfEarly(early, phone), true);
  assert.equal(isOfEarly(early, { ...phone, id: "rec-2" }), false);
  assert.equal(isOfEarly(server, phone), false);
  assert.equal(isOfEarly(null, phone), false);
  const unnamed = earlyCall({ direction: "auto", data: { attempt: "80" } }, { code: "80", leadId: "lead-1" }, now);
  assert.equal(isOfEarly(unnamed, { direction: "auto", data: { attempt: "80" } }), true);
  assert.equal(isOfEarly(unnamed, { direction: "auto", data: { attempt: "81" } }), false);
  assert.equal(isOfEarly(unnamed, { direction: "auto" }), false);
});
