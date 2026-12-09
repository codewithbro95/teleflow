import test from "node:test";
import assert from "node:assert/strict";
import { ScrollFollower } from "../lib/scroll.ts";

function setup() {
  let now = 0,
    id = 0;
  const frames = new Map<number, (time: number) => void>();
  const viewport = { scrollTop: 0 };
  const follower = new ScrollFollower(viewport, {
    now: () => now,
    request: (cb) => {
      frames.set(++id, cb);
      return id;
    },
    cancel: (key) => {
      frames.delete(key);
    },
  });
  return {
    viewport,
    follower,
    frames,
    step(time: number) {
      now = time;
      const callbacks = [...frames.values()];
      frames.clear();
      callbacks.forEach((cb) => cb(now));
    },
  };
}
test("rapid word updates on the same line do not delay scrolling", () => {
  const { viewport, follower, step, frames } = setup();
  follower.move(100);
  for (let time = 20; time <= 120; time += 20) {
    step(time);
    follower.move(100);
  }
  assert.equal(viewport.scrollTop, 100);
  assert.equal(frames.size, 0);
});
test("a newly read line catches up promptly and reduced motion moves immediately", () => {
  const { viewport, follower, step, frames } = setup();
  follower.move(100);
  step(60);
  assert.ok(viewport.scrollTop > 80);
  follower.move(200);
  step(180);
  assert.equal(viewport.scrollTop, 200);
  follower.move(400, true);
  assert.equal(viewport.scrollTop, 400);
  assert.equal(frames.size, 0);
  follower.move(500);
  follower.stop();
  assert.equal(frames.size, 0);
});
