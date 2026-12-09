import test from "node:test";
import assert from "node:assert/strict";
import { startPolling } from "../lib/polling.ts";

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
test("commands trigger immediate acknowledgement without overlapping host requests", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  let resolve: (applied: boolean) => void = () => {};
  const polling = startPolling(
    () => {
      calls++;
      return new Promise<boolean>((done) => {
        resolve = done;
      });
    },
    (e) => assert.fail(String(e)),
    150,
  );
  t.after(() => polling.stop());
  assert.equal(calls, 1);
  polling.wake();
  polling.wake();
  assert.equal(calls, 1);
  resolve(true);
  await flush();
  t.mock.timers.tick(0);
  assert.equal(calls, 2);
  resolve(false);
  await flush();
  t.mock.timers.tick(149);
  assert.equal(calls, 2);
  t.mock.timers.tick(1);
  assert.equal(calls, 3);
});
test("recovery wakes polling immediately and stopping ignores late responses", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0,
    errors = 0;
  let signal: AbortSignal | undefined;
  let resolve: () => void = () => {};
  const polling = startPolling(
    async (s) => {
      signal = s;
      calls++;
      if (calls === 1) throw Error("offline");
      await new Promise<void>((done) => {
        resolve = done;
      });
    },
    () => {
      errors++;
    },
    200,
  );
  await flush();
  assert.equal(errors, 1);
  t.mock.timers.tick(200);
  assert.equal(calls, 1);
  polling.wake();
  assert.equal(calls, 2);
  polling.stop();
  assert.equal(signal?.aborted, true);
  resolve();
  await flush();
  t.mock.timers.tick(10000);
  assert.equal(calls, 2);
});
