import assert from "node:assert/strict";
import { test } from "node:test";
import { openPhone, phoneErrorMessage, upToSixTimes, type Cti } from "./ringbabaPhone.ts";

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
  // Opened four times, each one taken away again, and only then reported.
  assert.deepEqual([f.seen.opened, f.seen.destroyed], [4, 3]);
  assert.deepEqual(f.seen.errors, [phoneErrorMessage("timeout")]);
});

test("a phone whose page gets stuck is opened again by itself, long before RingBABA reports it", async () => {
  const waits = { asks: 20, ready: 60 };
  const later = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const tokens: Array<() => Promise<string>> = [];
  const f = fake(new Promise(() => {}));
  const cti: Cti = {
    phone: (o) => {
      tokens.push(o.token);
      return f.cti.phone(o);
    },
  };
  const close = openPhone(f.opts, async () => cti, waits);
  await later(30);
  assert.deepEqual([f.seen.opened, f.seen.destroyed], [2, 1]);
  // The second one asks for its sign-in: it is left alone and gets ready.
  await tokens[1]();
  await later(35);
  assert.equal(f.seen.opened, 2);
  f.handlers.ready({});
  await later(80);
  assert.deepEqual([f.seen.opened, f.seen.ready, f.seen.errors.length], [2, 1, 0]);
  close();
});

test("an error we have no words for shows its code, so it can be looked up", () => {
  assert.match(phoneErrorMessage("sign_in_failed"), /this code: sign_in_failed\.$/);
  assert.doesNotMatch(phoneErrorMessage(undefined), /code/);
  assert.match(phoneErrorMessage("signed_out"), /signed out/);
});

test("a script that cannot load is an error, not a silent phone", async () => {
  const f = fake();
  openPhone(f.opts, async () => Promise.reject(new Error("blocked")));
  await settle();
  assert.equal(f.seen.errors.length, 1);
});

test("loads once when it works, tries again when the connection drops, and gives up after six tries", async () => {
  const run = async (failures: number) => {
    let tries = 0;
    const waits: number[] = [];
    const work = async () => {
      if (++tries <= failures) throw new Error("dropped");
      return "loaded";
    };
    const result = await upToSixTimes(work, async (ms) => void waits.push(ms)).catch((e: Error) => e.message);
    return { result, tries, waits };
  };
  assert.deepEqual(await run(0), { result: "loaded", tries: 1, waits: [] });
  assert.deepEqual(await run(2), { result: "loaded", tries: 3, waits: [1000, 2000] });
  assert.deepEqual(await run(9), { result: "dropped", tries: 6, waits: [1000, 2000, 3000, 4000, 5000] });
});
