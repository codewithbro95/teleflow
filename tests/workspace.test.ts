import test from "node:test";
import assert from "node:assert/strict";
import { queueSave, restoreWorkspace } from "../lib/workspace.ts";
import { defaults } from "../lib/model.ts";

test("flushing on page exit saves the last keystroke once", () => {
  const writes: string[] = [];
  const save = (script: string) =>
    queueSave(
      { script, title: "Test", settings: defaults },
      (_, raw) => writes.push(raw),
      (ok) => assert.ok(ok),
    );
  const first = save("draft");
  first.cancel();
  first.flush();
  const last = save("draft!");
  last.flush();
  last.flush();
  assert.equal(writes.length, 1);
  assert.equal(restoreWorkspace(writes[0])?.script, "draft!");
});
test("failed saves stay pending and can be retried", () => {
  const results: boolean[] = [];
  const pending = queueSave(
    { script: "", title: "", settings: defaults },
    () => {
      if (!results.length) throw Error("full");
    },
    (ok) => results.push(ok),
  );
  pending.flush();
  pending.flush();
  assert.deepEqual(results, [false, true]);
});
test("restore accepts intentionally blank scripts, sanitizes preferences and rejects corrupt data", () => {
  assert.equal(restoreWorkspace(null), null);
  assert.throws(() => restoreWorkspace('{"script":123}'));
  const restored = restoreWorkspace(
    JSON.stringify({
      script: "",
      settings: { mode: "voice", speed: 700, highlight: "wrong" },
    }),
  );
  assert.equal(restored?.script, "");
  assert.equal(restored?.settings.speed, 300);
  assert.equal(restored?.settings.mode, "voice");
  assert.equal(restored?.settings.highlight, defaults.highlight);
});
