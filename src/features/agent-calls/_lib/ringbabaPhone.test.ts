import assert from "node:assert/strict";
import { test } from "node:test";
import { openPhone, phoneErrorMessage, type Cti } from "./ringbabaPhone.ts";

function fake(ready: Promise<unknown> = Promise.resolve()) {
  const handlers: Record<string, (p: { code?: string }) => void> = {};
  const seen = { opened: 0, destroyed: 0, ready: 0, errors: [] as string[] };
  const cti: Cti = {
    phone: () => {
      seen.opened++;
      return { ready, on: (name, fn) => void (handlers[name] = fn), destroy: () => void seen.destroyed++ };
    },
  };
  const opts = { token: async () => "t", onReady: () => void seen.ready++, onError: (m: string) => void seen.errors.push(m) };
  return { handlers, seen, cti, opts };
}
const settle = () => new Promise((r) => setImmediate(r));

test("reports ready and errors in plain words, and nothing after it is closed", async () => {
  const f = fake();
  const close = openPhone(f.opts, async () => f.cti);
  await settle();
  f.handlers.ready({});
  f.handlers.error({ code: "origin_not_allowed" });
  assert.equal(f.seen.ready, 1);
  assert.deepEqual(f.seen.errors, [phoneErrorMessage("origin_not_allowed")]);
  close();
  f.handlers.ready({});
  f.handlers.error({ code: "signed_out" });
  assert.equal(f.seen.ready, 1);
  assert.equal(f.seen.errors.length, 1);
  assert.equal(f.seen.destroyed, 1);
});

test("closed before the script arrives: no phone is opened", async () => {
  const f = fake();
  openPhone(f.opts, async () => f.cti)();
  await settle();
  assert.equal(f.seen.opened, 0);
});

test("a phone that never starts is an error, not an endless Starting", async () => {
  const f = fake(Promise.reject({ code: "timeout" }));
  openPhone(f.opts, async () => f.cti);
  await settle();
  assert.deepEqual(f.seen.errors, [phoneErrorMessage("timeout")]);
});

test("a script that cannot load is an error, not a silent phone", async () => {
  const f = fake();
  openPhone(f.opts, async () => Promise.reject(new Error("blocked")));
  await settle();
  assert.equal(f.seen.errors.length, 1);
});
