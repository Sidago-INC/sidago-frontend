import { test } from "node:test";
import assert from "node:assert/strict";
import { describeNothingToDial, screenStage, slowStageHint, stepIndex, WAITING_FOR_ANSWER_AFTER_MS } from "./dialerProgress.ts";
import type { DialerProgress, NothingToDialReason } from "./dialerApi.ts";

const numbers: NothingToDialReason["numbers"] = {
  leadsChecked: 0,
  outsideHours: 0,
  hasExtension: 0,
  badNumber: 0,
  unknownTimezone: 0,
  heldBack: 0,
  noCallerId: 0,
  sendFailed: 0,
  dailyCap: 0,
  sentToday: null,
};

const reason = (code: string, extra: Partial<NothingToDialReason> = {}): NothingToDialReason => ({
  code,
  numbers,
  nextOpensAt: null,
  nextOpensZone: null,
  missingConfig: [],
  ...extra,
});

const progress = (extra: Partial<DialerProgress>): DialerProgress => ({
  stage: "loading_leads",
  since: null,
  leadsInDialer: 0,
  dialingSince: null,
  feedAt: null,
  reason: null,
  ...extra,
});

const CODES = [
  "dialer_not_configured",
  "brand_off",
  "daily_cap_reached",
  "no_caller_id",
  "dialer_refused_leads",
  "outside_calling_hours",
  "leads_need_fixing",
  "leads_held_back",
  "all_companies_called_today",
];

test("every reason code the backend defines has its own sentence", () => {
  const fallback = describeNothingToDial(reason("something_new"));
  const seen = new Set<string>();
  for (const code of CODES) {
    const text = describeNothingToDial(reason(code));
    assert.notEqual(text, fallback, code);
    assert.ok(!seen.has(text), `${code} repeats another code's sentence`);
    assert.ok(!text.includes(code), `${code} shows its code to the agent`);
    seen.add(text);
  }
});

test("an unknown code gets the safe default", () => {
  assert.match(describeNothingToDial(reason("something_new")), /no lead it can call for you right now/);
});

test("outside calling hours names the zone and the agent's own time", () => {
  const text = describeNothingToDial(reason("outside_calling_hours", { nextOpensAt: "2026-12-03T17:00:00Z", nextOpensZone: "PST" }), {
    now: new Date("2026-12-03T15:30:00Z"),
    timeZone: "America/New_York",
  });
  assert.match(text, /Calling in Pacific time opens at 12:00\sPM your time\./);
});

test("outside calling hours says tomorrow when the next opening is the next day", () => {
  const text = describeNothingToDial(reason("outside_calling_hours", { nextOpensAt: "2026-12-04T14:00:00Z", nextOpensZone: "EST" }), {
    now: new Date("2026-12-03T23:30:00Z"),
    timeZone: "America/New_York",
  });
  assert.match(text, /Calling in Eastern time opens tomorrow at 9:00\sAM your time\./);
});

test("outside calling hours without a time still reads as a sentence", () => {
  assert.match(describeNothingToDial(reason("outside_calling_hours")), /Calls start again by themselves/);
});

test("leads that need fixing lists only the problems that apply", () => {
  const text = describeNothingToDial(reason("leads_need_fixing", { numbers: { ...numbers, hasExtension: 4, badNumber: 1 } }));
  assert.match(text, /4 have an extension and 1 has no valid 10-digit number/);
  assert.ok(!text.includes("time zone"));
});

test("the session status wins over an older progress report", () => {
  const p = progress({ stage: "dialing", leadsInDialer: 3, dialingSince: "2026-12-03T15:00:00Z" });
  assert.equal(screenStage("paused", p, Date.parse("2026-12-03T15:01:00Z")), "paused");
  assert.equal(screenStage("starting", p, Date.parse("2026-12-03T15:01:00Z")), "connecting_phone");
});

test("dialing becomes waiting for an answer a few seconds after the leads arrived", () => {
  const at = Date.parse("2026-12-03T15:00:00Z");
  const p = progress({ stage: "dialing", leadsInDialer: 3, dialingSince: "2026-12-03T15:00:00Z" });
  assert.equal(screenStage("ready", p, at + 1_000), "dialing");
  assert.equal(screenStage("ready", p, at + WAITING_FOR_ANSWER_AFTER_MS), "waiting_for_answer");
});

test("without progress from the backend the stage is unknown", () => {
  assert.equal(screenStage("ready", null, Date.now()), "unknown");
  assert.equal(stepIndex("unknown"), -1);
});

test("a slow stage gets a hint only after its normal time", () => {
  assert.equal(slowStageHint("connecting_phone", 5_000), null);
  assert.match(slowStageHint("connecting_phone", 20_000) ?? "", /microphone/);
  assert.match(slowStageHint("connecting_phone", 60_000) ?? "", /Stop, then Start dialing again/);
  assert.equal(slowStageHint("waiting_for_answer", 600_000), null);
});
