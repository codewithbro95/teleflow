import test from "node:test";
import assert from "node:assert/strict";
import { SpeechController, type Recognition } from "../lib/speech.ts";
import { matchTranscript, tokenize } from "../lib/tracking.ts";
class Fake implements Recognition {
  static instances: Fake[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 0;
  onstart: Recognition["onstart"] = null;
  onend: Recognition["onend"] = null;
  onerror: Recognition["onerror"] = null;
  onresult: Recognition["onresult"] = null;
  aborted = false;
  constructor() {
    Fake.instances.push(this);
  }
  start() {
    this.onstart?.();
  }
  abort() {
    this.aborted = true;
    this.onend?.();
  }
}
test("recognition restarts, anchors revised interim results, and stops permanently on pause", async () => {
  let cursor = 2;
  const heard: Array<[string, number]> = [];
  const controller = new SpeechController(Fake, {
    position: () => cursor,
    transcript: (t, a) => heard.push([t, a]),
    status: () => {},
    fatal: () => {
      throw Error("unexpected");
    },
  });
  controller.start("pt-PT");
  const first = Fake.instances.at(-1)!;
  assert.equal(first.lang, "pt-PT");
  assert.ok(first.interimResults);
  first.onresult?.({
    resultIndex: 0,
    results: [{ isFinal: false, 0: { transcript: "hello" } }],
  });
  cursor = 4;
  first.onresult?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "hello there" } }],
  });
  assert.deepEqual(heard, [
    ["hello", 2],
    ["hello there", 2],
  ]);
  first.onend?.();
  await new Promise((r) => setTimeout(r, 550));
  assert.notEqual(Fake.instances.at(-1), first);
  const last = Fake.instances.at(-1)!;
  controller.stop();
  assert.ok(last.aborted);
  const length = Fake.instances.length;
  await new Promise((r) => setTimeout(r, 550));
  assert.equal(Fake.instances.length, length);
});
test("permission denial is fatal and does not retry", () => {
  let error = "";
  const c = new SpeechController(Fake, {
    position: () => 0,
    transcript: () => {},
    status: () => {},
    fatal: (e) => (error = e),
  });
  c.start("en-US");
  const r = Fake.instances.at(-1)!;
  r.onerror?.({ error: "not-allowed" });
  assert.match(error, /denied/);
  assert.ok(r.aborted);
  c.stop();
});
test("stale recognition results after stopping are ignored", () => {
  let calls = 0;
  const c = new SpeechController(Fake, {
    position: () => 0,
    transcript: () => calls++,
    status: () => {},
    fatal: () => {},
  });
  c.start("en-US");
  const callback = Fake.instances.at(-1)!.onresult;
  c.stop();
  callback?.({
    resultIndex: 0,
    results: [{ isFinal: true, 0: { transcript: "old result" } }],
  });
  assert.equal(calls, 0);
});

test("pause and immediate resume restart listening without moving backwards", () => {
  let cursor = 12;
  const heard: Array<[string, number]> = [];
  const c = new SpeechController(Fake, {
    position: () => cursor,
    transcript: (text, anchor) => heard.push([text, anchor]),
    status: () => {},
    fatal: (message) => assert.fail(message),
  });
  c.resume("en-US");
  const first = Fake.instances.at(-1)!;
  const stale = first.onresult;
  c.stop();
  c.resume("en-US");
  const resumed = Fake.instances.at(-1)!;
  assert.notEqual(resumed, first);
  assert.ok(first.aborted);
  c.resume("en-US");
  assert.equal(Fake.instances.at(-1), resumed);
  const result = {
    resultIndex: 0,
    results: [{ isFinal: false, 0: { transcript: "continue from here" } }],
  };
  stale?.(result);
  resumed.onresult?.(result);
  assert.deepEqual(heard, [["continue from here", 12]]);
  cursor = 15;
  c.stop();
});

test("voice following continues at the next word after repeated pause/resume", () => {
  const words = tokenize(
    "Every great video starts with a conversation and an idea worth sharing.",
  );
  let cursor = 0;
  const c = new SpeechController(Fake, {
    position: () => cursor,
    transcript: (text, anchor) => {
      cursor = matchTranscript(words, text, anchor, "en-US", cursor);
    },
    status: () => {},
    fatal: (message) => assert.fail(message),
  });
  for (let index = 0; index < words.length; index++) {
    c.resume("en-US");
    Fake.instances.at(-1)!.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: words[index].text } }],
    });
    assert.equal(cursor, index + 1);
    c.stop();
    assert.equal(cursor, index + 1);
  }
});

test("a failing recognition constructor is reported instead of crashing playback", () => {
  class Unavailable extends Fake {
    constructor() {
      super();
      throw Error("unavailable");
    }
  }
  let error = "";
  const c = new SpeechController(Unavailable, {
    position: () => 0,
    transcript: () => {},
    status: () => {},
    fatal: (e) => (error = e),
  });
  c.start("en-US");
  assert.match(error, /unavailable/);
  c.stop();
});
test("a synchronous abort error cannot recurse or relaunch a stopped mic", () => {
  class SyncAbort extends Fake {
    abort() {
      this.onerror?.({ error: "aborted" });
      super.abort();
    }
  }
  const c = new SpeechController(SyncAbort, {
    position: () => 0,
    transcript: () => {},
    status: () => {},
    fatal: (message) => assert.fail(message),
  });
  c.start("en-US");
  const mic = Fake.instances.at(-1)!;
  mic.onerror?.({ error: "network" });
  assert.ok(mic.aborted);
  c.stop();
});
