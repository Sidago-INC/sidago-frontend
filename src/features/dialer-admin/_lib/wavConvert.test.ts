import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeWav16, isDialerWav, mixToMono, readWavInfo, resampleMono } from "./wavConvert.ts";

test("a WAV written here is exactly what the dialer needs", () => {
  const wav = encodeWav16(new Float32Array(8000 * 4), 8000);
  const info = readWavInfo(wav);
  assert.ok(isDialerWav(info));
  assert.deepEqual(info, { audioFormat: 1, channels: 1, sampleRate: 8000, bits: 16, dataBytes: 8000 * 4 * 2 });
  assert.equal(wav.byteLength, 44 + 8000 * 4 * 2);
});

test("a WAV at another rate is not passed through", () => {
  assert.equal(isDialerWav(readWavInfo(encodeWav16(new Float32Array(100), 44100))), false);
});

test("something that is not a WAV is not read as one", () => {
  assert.equal(readWavInfo(new ArrayBuffer(100)), null);
  assert.equal(isDialerWav(null), false);
});

test("samples are clipped to 16 bits", () => {
  const view = new DataView(encodeWav16(new Float32Array([0, 1, -1, 2, -2]), 8000));
  const at = (i: number) => view.getInt16(44 + i * 2, true);
  assert.deepEqual([at(0), at(1), at(2), at(3), at(4)], [0, 32767, -32768, 32767, -32768]);
});

test("two channels are averaged into one", () => {
  const mono = mixToMono([new Float32Array([1, 0, 0.5]), new Float32Array([0, 0, 0.5])]);
  assert.deepEqual(Array.from(mono), [0.5, 0, 0.5]);
});

test("resampling keeps the length in seconds", () => {
  assert.equal(resampleMono(new Float32Array(48000 * 3), 48000, 8000).length, 8000 * 3);
  assert.equal(resampleMono(new Float32Array(4000 * 3), 4000, 8000).length, 8000 * 3);
  const same = new Float32Array(10);
  assert.equal(resampleMono(same, 8000, 8000), same);
});

test("going down in rate averages the samples each output sample covers", () => {
  const out = resampleMono(new Float32Array([1, 1, 0, 0, 0.5, 0.5]), 16000, 8000);
  assert.deepEqual(Array.from(out), [1, 0, 0.5]);
});
