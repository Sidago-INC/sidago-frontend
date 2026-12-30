import assert from "node:assert/strict";
import { test } from "node:test";
import { voicemailButton, voicemailNotice } from "./voicemailButton.ts";

test("offers to leave the recording, also before the server has answered", () => {
  assert.equal(voicemailButton(null).label, "Leave voicemail");
  const known = voicemailButton({ canLeave: true, recording: "Cold 2", reason: null });
  assert.equal(known.label, "Leave voicemail");
  assert.match(known.title, /after the beep.*"Cold 2"/);
});

test("says that it only hangs up when no message may be left, and why", () => {
  const capped = voicemailButton({ canLeave: false, recording: null, reason: "cap" });
  assert.equal(capped.label, "Skip voicemail");
  assert.equal(capped.leaves, false);
  assert.match(capped.title, /enough voicemails.*No Answer/);
  assert.match(voicemailButton({ canLeave: false, recording: null, reason: "no_number" }).title, /not set up/);
});

test("tells what was done", () => {
  assert.match(voicemailNotice({ left: true, recording: "Cold 2" }), /^Voicemail left \(Cold 2\)/);
  assert.match(voicemailNotice({ left: false, recording: null }), /No Answer/);
});
