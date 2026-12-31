import assert from "node:assert/strict";
import { test } from "node:test";
import type { ActiveCall } from "./dialerApi.ts";
import { attemptOf, callKey, confirmed, earlyCall, isEarly } from "./earlyCall.ts";

const server: ActiveCall = { callId: "log-1", leadId: "lead-1", brandId: "b", phone: "2125550118", attemptCode: "80", at: "2026-12-31T15:00:03.000Z" };
const phone = { direction: "auto", number: "+12125550118", data: { attempt: "80" } };
const now = new Date("2026-12-31T15:00:00.000Z");

test("reads our code only from a call the dialer placed", () => {
  assert.equal(attemptOf(phone), "80");
  for (const other of [undefined, null, {}, { ...phone, direction: "out" }, { ...phone, direction: "in" }, { ...phone, data: null }, { ...phone, data: { attempt: 80 } }, { ...phone, data: { attempt: "80; x" } }]) {
    assert.equal(attemptOf(other), null);
  }
});

test("an early call becomes the server's call without starting over", () => {
  const early = earlyCall(phone, "80", "lead-1", now);
  assert.deepEqual([early.leadId, early.phone, isEarly(early), isEarly(server), isEarly(null)], ["lead-1", "2125550118", true, false, false]);
  const call = confirmed(early, server);
  assert.deepEqual(call, { ...server, at: early.at });
  assert.equal(callKey(call), callKey(early));
  assert.equal(callKey(null), null);
});

test("the server's lead wins, and another call never keeps this one's time", () => {
  assert.equal(confirmed(earlyCall(phone, "80", "lead-9", now), server).leadId, "lead-1");
  assert.deepEqual(confirmed(earlyCall(phone, "79", "lead-9", now), server), server);
  assert.deepEqual(confirmed(null, server), server);
  assert.equal(earlyCall({ direction: "auto" }, "80", undefined, now).leadId, "");
});
