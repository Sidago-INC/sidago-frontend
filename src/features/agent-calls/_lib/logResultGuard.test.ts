import { test } from "node:test";
import assert from "node:assert/strict";
import { isRepeatOfSaved, requestIdFor, submitKey } from "./logResultGuard.ts";

const base = { leadId: "L1", resultCode: "No Answer", notes: "", followUpDate: null, phoneId: "P1" };

test("a retry of the same submission reuses its request id", () => {
  let n = 0;
  const makeId = () => `id-${++n}`;
  const key = submitKey(base);
  const first = requestIdFor(null, key, makeId);
  const retry = requestIdFor(first.pending, key, makeId);
  assert.equal(first.id, "id-1");
  assert.equal(retry.id, "id-1");
  assert.equal(n, 1, "no new id was generated for the retry");
});

test("a different submission gets a new request id", () => {
  let n = 0;
  const makeId = () => `id-${++n}`;
  const first = requestIdFor(null, submitKey(base), makeId);
  const other = requestIdFor(first.pending, submitKey({ ...base, resultCode: "Bad Number" }), makeId);
  assert.notEqual(other.id, first.id);
});

test("the same result on the same lead and phone is a repeat", () => {
  const saved = { leadId: "L1", phoneId: "P1", resultCode: "No Answer" };
  assert.equal(isRepeatOfSaved(saved, { leadId: "L1", phoneId: "P1", resultCode: "No Answer" }), true);
});

test("a different result, another phone, or another lead is not a repeat", () => {
  const saved = { leadId: "L1", phoneId: "P1", resultCode: "No Answer" };
  assert.equal(isRepeatOfSaved(saved, { leadId: "L1", phoneId: "P1", resultCode: "Bad Number" }), false);
  assert.equal(isRepeatOfSaved(saved, { leadId: "L1", phoneId: "P2", resultCode: "No Answer" }), false);
  assert.equal(isRepeatOfSaved(saved, { leadId: "L2", phoneId: "P1", resultCode: "No Answer" }), false);
});

test("nothing saved yet is never a repeat", () => {
  assert.equal(isRepeatOfSaved(null, { leadId: "L1", phoneId: null, resultCode: "No Answer" }), false);
});
