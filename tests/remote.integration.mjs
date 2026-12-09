// Run against a local server with the D1 migration applied.
import assert from "node:assert/strict";
const base = process.env.TELEFLOW_TEST_URL || "http://localhost:5173";
async function call(body, expected = 200) {
  const r = await fetch(base + "/api/remote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, expected);
  return r.json();
}
const state = {
  playing: false,
  position: 0,
  total: 100,
  speed: 140,
  mode: "auto",
  mirror: false,
  fontSize: 44,
  countdown: 0,
  status: "Ready",
};
const s = await call({ type: "create", state });
const host = { id: s.id, token: s.host },
  remote = { id: s.id, token: s.remote };
try {
  await call({ type: "poll", id: s.id, token: "invalid" }, 403);
  assert.deepEqual((await call({ type: "poll", ...remote })).state, state);
  const id = crypto.randomUUID();
  const receipt = await call({
    type: "command",
    ...remote,
    commandId: id,
    action: "forward",
  });
  assert.equal(
    (
      await call({
        type: "command",
        ...remote,
        commandId: id,
        action: "forward",
      })
    ).sequence,
    receipt.sequence,
  );
  const update = await call({ type: "host", ...host, ack: 0, state });
  assert.equal(update.commands.length, 1);
  assert.equal(update.commands[0].action, "forward");
  assert.equal(update.commands[0].sequence, receipt.sequence);
  assert.equal((await call({ type: "poll", ...remote })).ack, 0);
  assert.equal(update.connected, true);
  await call({ type: "host", ...remote, ack: 0, state }, 403);
  await call(
    {
      type: "command",
      ...remote,
      commandId: crypto.randomUUID(),
      action: "speed",
      value: 999,
    },
    400,
  );
  const ack = update.commands[0].sequence;
  const next = await call({
    type: "host",
    ...host,
    ack,
    state: { ...state, position: 1, playing: true },
  });
  assert.equal(next.commands.length, 0);
  const observed = await call({ type: "poll", ...remote });
  assert.equal(observed.state.position, 1);
  assert.equal(observed.state.playing, true);
  assert.equal(observed.ack, receipt.sequence);
  assert.ok(!("script" in observed.state));
  // Retrying a response lost on the network must not replay an applied command.
  const retry = await call({
    type: "command",
    ...remote,
    commandId: id,
    action: "forward",
  });
  assert.equal(retry.sequence, receipt.sequence);
  const reconnected = await call({ type: "host", ...host, ack: 0, state });
  assert.equal(reconnected.ack, receipt.sequence);
  assert.equal(reconnected.commands.length, 0);
  // Two controls can arrive in one host poll; preserve their order and confirm
  // both only when the resulting state has reached the server.
  const pause = await call({
    type: "command",
    ...remote,
    commandId: crypto.randomUUID(),
    action: "pause",
  });
  const play = await call({
    type: "command",
    ...remote,
    commandId: crypto.randomUUID(),
    action: "play",
  });
  const batch = await call({ type: "host", ...host, ack, state });
  assert.deepEqual(
    batch.commands.map((c) => c.action),
    ["pause", "play"],
  );
  assert.ok(pause.sequence < play.sequence);
  assert.equal((await call({ type: "poll", ...remote })).ack, ack);
  await call({
    type: "host",
    ...host,
    ack: play.sequence,
    state: { ...state, playing: true, position: 12 },
  });
  const resumed = await call({ type: "poll", ...remote });
  assert.equal(resumed.ack, play.sequence);
  assert.equal(resumed.state.position, 12);
  assert.equal(resumed.state.playing, true);
  await call({ type: "close", ...host });
  await call({ type: "poll", ...remote }, 410);
  console.log(
    "PASS: session creation, role authorization, command receipts, deduplication before/after acknowledgement, reconnect without replay, ordered pause/resume, state sync, invalid input, revocation, script privacy",
  );
} catch (e) {
  await call({ type: "close", ...host }).catch(() => {});
  throw e;
}
