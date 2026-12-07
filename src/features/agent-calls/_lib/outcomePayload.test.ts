import { test } from "node:test";
import assert from "node:assert/strict";
import {
  followUpForOutcome,
  followUpToSubmit,
  isUntouchedBookedCallBack,
  notesAfterSave,
  notesToSubmit,
} from "./outcomePayload.ts";

test("notes: typed text is trimmed and sent", () => {
  assert.equal(notesToSubmit("  Called back, asked for pricing  "), "Called back, asked for pricing");
});

test("notes: empty and whitespace-only text sends nothing", () => {
  assert.equal(notesToSubmit(""), undefined);
  assert.equal(notesToSubmit("   \n\t "), undefined);
});

test("notes: after a save the box clears if it still holds the submitted text", () => {
  assert.equal(notesAfterSave("New note", "New note"), "");
  assert.equal(notesAfterSave("  New note  ", "New note"), "");
});

test("notes: text typed while the request was in flight is kept", () => {
  assert.equal(notesAfterSave("Second note typed later", "First note"), "Second note typed later");
});

test("notes: a box with nothing submitted is left as typed", () => {
  assert.equal(notesAfterSave("draft", ""), "draft");
  assert.equal(notesAfterSave("", ""), "");
});

test("follow-up: an unchanged stored date is not submitted", () => {
  assert.equal(followUpToSubmit("2026-12-20", "2026-12-20"), undefined);
});

test("follow-up: a changed date is submitted", () => {
  assert.equal(followUpToSubmit("2026-12-20", "2026-12-31"), "2026-12-20");
  assert.equal(followUpToSubmit("2026-12-20", null), "2026-12-20");
});

test("follow-up: no stored date and no new date sends nothing", () => {
  assert.equal(followUpToSubmit("", null), undefined);
  assert.equal(followUpToSubmit("", undefined), undefined);
});

test("follow-up: a cleared date sends nothing (clear contract not settled)", () => {
  assert.equal(followUpToSubmit("", "2026-12-31"), undefined);
});

// ClickUp "+1 and +7 days". A date picked on the Calls page is saved at once,
// so it equals the stored date when Call Lead Back is pressed.
test("Call Lead Back sends a date the agent picked on this screen, though it is already stored", () => {
  assert.equal(
    followUpForOutcome({
      resultCode: "Call Lead Back",
      formDate: "2026-12-10",
      storedDate: "2026-12-10",
      pickedOnScreen: "2026-12-10",
    }),
    "2026-12-10",
  );
});

test("Call Lead Back sends no date when the stored one was not picked now, so +1 / +7 applies", () => {
  assert.equal(
    followUpForOutcome({
      resultCode: "Call Lead Back",
      formDate: "2026-12-05",
      storedDate: "2026-12-05",
      pickedOnScreen: null,
    }),
    undefined,
  );
  // A pick that was changed back afterwards does not count either.
  assert.equal(
    followUpForOutcome({
      resultCode: "Call Lead Back",
      formDate: "2026-12-05",
      storedDate: "2026-12-05",
      pickedOnScreen: "2026-12-10",
    }),
    undefined,
  );
});

test("Call Lead Back with no date at all sends nothing", () => {
  assert.equal(
    followUpForOutcome({
      resultCode: "Call Lead Back",
      formDate: "",
      storedDate: null,
      pickedOnScreen: null,
    }),
    undefined,
  );
});

test("other results keep the old rule: an unchanged date is not resubmitted, a changed one is", () => {
  assert.equal(
    followUpForOutcome({
      resultCode: "No Answer",
      formDate: "2026-12-10",
      storedDate: "2026-12-10",
      pickedOnScreen: "2026-12-10",
    }),
    undefined,
  );
  assert.equal(
    followUpForOutcome({
      resultCode: "Interested",
      formDate: "2026-12-20",
      storedDate: "2026-12-31",
      pickedOnScreen: null,
    }),
    "2026-12-20",
  );
});

test("a booked call back date the agent has not touched is not checked for being in the past", () => {
  assert.equal(isUntouchedBookedCallBack("2026-12-05", "2026-12-05", "2026-12-11"), true);
});

test("a changed date, or a lead with no second call back, is still checked", () => {
  assert.equal(isUntouchedBookedCallBack("2026-12-06", "2026-12-05", "2026-12-11"), false);
  assert.equal(isUntouchedBookedCallBack("2026-12-05", "2026-12-05", null), false);
  assert.equal(isUntouchedBookedCallBack("2026-12-05", "2026-12-05", ""), false);
});
