import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DIALER_RECORDING_EXPORT_LABEL,
  isPrivateAddress,
  recordingExportValue,
  recordingPath,
  splitTranscript,
  transcriptPath,
} from "./call-recording.ts";

const ID = "c0000000-0000-4000-8000-000000000001";

test("a dialer recording and its transcript are reached through the backend", () => {
  assert.equal(recordingPath(ID), `/dialer/recordings/${ID}`);
  assert.equal(transcriptPath(ID), `/dialer/transcripts/${ID}`);
});

test("the export names a dialer recording instead of giving an address", () => {
  assert.equal(
    recordingExportValue({ mcRecordingLink: null, hasDialerRecording: true }),
    DIALER_RECORDING_EXPORT_LABEL,
  );
  // Both set: the dialer recording is the one the screen plays.
  assert.equal(
    recordingExportValue({
      mcRecordingLink: "https://console.mightycall.com/r/1",
      hasDialerRecording: true,
    }),
    DIALER_RECORDING_EXPORT_LABEL,
  );
});

test("the export keeps a MightyCall link as it is", () => {
  assert.equal(
    recordingExportValue({ mcRecordingLink: "https://console.mightycall.com/r/1" }),
    "https://console.mightycall.com/r/1",
  );
  assert.equal(recordingExportValue({ mcRecordingLink: null }), "");
  assert.equal(recordingExportValue({ mcRecordingLink: "  ", hasDialerRecording: false }), "");
});

test("the export never writes a private address, even from an older backend", () => {
  // Before this change the API put recording_url into mcRecordingLink.
  assert.equal(
    recordingExportValue({ mcRecordingLink: "http://10.78.0.10/RECORDINGS/MP3/a.mp3" }),
    "",
  );
  // The screens' URL normaliser rewrites it to https://10.78…; still private.
  assert.equal(
    recordingExportValue({ mcRecordingLink: "https://10.77.0.10/RECORDINGS/MP3/a.mp3" }),
    "",
  );
});

test("isPrivateAddress knows the private ranges and leaves public hosts alone", () => {
  for (const url of [
    "http://10.78.0.10/x.mp3",
    "https://10.77.0.10:8080/x.mp3",
    "http://192.168.1.4/x",
    "http://172.16.0.1/x",
    "http://172.31.255.1/x",
    "http://127.0.0.1/x",
    "http://localhost:3000/x",
    "10.0.0.1/x",
  ]) {
    assert.equal(isPrivateAddress(url), true, url);
  }
  for (const url of [
    "https://console.mightycall.com/r/1",
    "https://172.32.0.1/x",
    "https://110.78.0.10/x",
    "https://example.com/10.0.0.1",
  ]) {
    assert.equal(isPrivateAddress(url), false, url);
  }
});

test("a two-channel transcript is split into its channel blocks", () => {
  assert.deepEqual(
    splitTranscript("[Channel 1] Hello, this is Ann.\n\n[Channel 2] Hi Ann. Who is this?"),
    [
      { label: "Channel 1", text: "Hello, this is Ann." },
      { label: "Channel 2", text: "Hi Ann. Who is this?" },
    ],
  );
});

test("a one-channel transcript is one unlabelled block", () => {
  assert.deepEqual(splitTranscript("Hello there.\nSecond line."), [
    { label: null, text: "Hello there.\nSecond line." },
  ]);
});

test("text before the first channel mark is kept, empty channels are dropped", () => {
  assert.deepEqual(splitTranscript("Intro. [Channel 1] [Channel 2] Only me."), [
    { label: null, text: "Intro." },
    { label: "Channel 2", text: "Only me." },
  ]);
});

test("no transcript text gives no blocks", () => {
  assert.deepEqual(splitTranscript(""), []);
  assert.deepEqual(splitTranscript("   \n"), []);
  assert.deepEqual(splitTranscript(null), []);
  assert.deepEqual(splitTranscript(undefined), []);
});
