import { test } from "node:test";
import assert from "node:assert/strict";
import { describeNothingToDial, screenStage, slowStageClockStart, slowStageHint, stepIndex, WAITING_FOR_ANSWER_AFTER_MS } from "./dialerProgress.ts";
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

test("once waiting for an answer has been shown it is kept while leads remain in the dialer", () => {
  const at = Date.parse("2026-12-03T15:05:00Z");
  // A refill: the oldest lead still in the dialer arrived one second ago.
  const refilled = progress({ stage: "dialing", leadsInDialer: 4, dialingSince: "2026-12-03T15:04:59Z" });
  assert.equal(screenStage("ready", refilled, at), "dialing");
  assert.equal(screenStage("ready", refilled, at, "dialing"), "dialing");
  assert.equal(screenStage("ready", refilled, at, "loading_leads"), "dialing");
  assert.equal(screenStage("ready", refilled, at, "waiting_for_answer"), "waiting_for_answer");
});

test("waiting for an answer is not kept once no lead is left, or when the status changes", () => {
  const at = Date.parse("2026-12-03T15:05:00Z");
  assert.equal(screenStage("ready", progress({ stage: "loading_leads" }), at, "waiting_for_answer"), "loading_leads");
  assert.equal(screenStage("ready", progress({ stage: "nothing_to_dial" }), at, "waiting_for_answer"), "nothing_to_dial");
  const dialing = progress({ stage: "dialing", leadsInDialer: 2, dialingSince: "2026-12-03T15:04:59Z" });
  assert.equal(screenStage("paused", dialing, at, "waiting_for_answer"), "paused");
  assert.equal(screenStage("on_call", dialing, at, "waiting_for_answer"), "on_call");
  // The next leads after an empty dialer start at "Dialing" again.
  assert.equal(screenStage("ready", dialing, at, "loading_leads"), "dialing");
});

test("a slow stage is timed from when the screen first showed it, never from an older time", () => {
  const firstShown = Date.parse("2026-12-03T15:00:25Z");
  // The phone took 25 s to connect and the screen still holds the "starting" time.
  const stale = progress({ stage: "loading_leads", since: "2026-12-03T15:00:00Z" });
  assert.equal(slowStageClockStart("loading_leads", stale, firstShown), firstShown);
  // Ready for five minutes when a refill shows "Loading your leads" for a moment.
  const longReady = progress({ stage: "loading_leads", since: "2026-12-03T14:55:00Z" });
  assert.equal(slowStageClockStart("loading_leads", longReady, firstShown), firstShown);
  assert.equal(slowStageHint("loading_leads", firstShown + 5_000 - slowStageClockStart("loading_leads", longReady, firstShown)), null);
  // No time from the backend, or a stage it does not time: the screen's own.
  assert.equal(slowStageClockStart("connecting_phone", progress({ since: null }), firstShown), firstShown);
  assert.equal(slowStageClockStart("connecting_phone", null, firstShown), firstShown);
  assert.equal(slowStageClockStart("waiting_for_answer", stale, firstShown), firstShown);
  // A backend time later than the screen's (clocks differ) is not made earlier.
  const later = progress({ stage: "loading_leads", since: "2026-12-03T15:00:30Z" });
  assert.equal(slowStageClockStart("loading_leads", later, firstShown), Date.parse("2026-12-03T15:00:30Z"));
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
