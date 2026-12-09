import test from "node:test";
import assert from "node:assert/strict";
import { encodeCode, decodeCode, isControl, isUpdate } from "../lib/phone.ts";

const id = "f6dc4a8f3cbf4103943a1a31";
const sdp = [
  "v=0",
  "o=- 1234 2 IN IP4 127.0.0.1",
  "s=-",
  "t=0 0",
  "a=group:BUNDLE 0",
  "m=application 9 UDP/DTLS/SCTP webrtc-datachannel",
  "c=IN IP4 0.0.0.0",
  "a=candidate:42 1 udp 123 host.local 4444 typ host generation 0 ufrag abcd",
  "a=ice-ufrag:abcd",
  "a=ice-pwd:unit-test-only",
  "a=fingerprint:sha-256 01:23:45",
  "a=mid:0",
  "a=sctp-port:5000",
  "a=x-unknown:keep this line",
  "",
].join("\r\n");

test("pairing preserves browser SDP, including vendor extensions and ICE candidates", async () => {
  for (const type of ["offer", "answer"] as const) {
    const code = await encodeCode(type, id, sdp);
    assert.ok(/^[\w.-]+$/.test(code));
    assert.deepEqual(await decodeCode(code, type, id), {
      id,
      description: { type, sdp },
    });
  }
});

test("wrong sessions, wrong direction and malformed replies are rejected", async () => {
  const code = await encodeCode("answer", id, sdp);
  await assert.rejects(
    decodeCode(code, "answer", "0".repeat(24)),
    /another session/,
  );
  await assert.rejects(decodeCode(code, "offer"), /Invalid pairing/);
  await assert.rejects(
    decodeCode(code.slice(0, -8), "answer"),
    /Invalid pairing/,
  );
  await assert.rejects(
    decodeCode(code + "x".repeat(3000), "answer"),
    /Invalid pairing/,
  );
});

test("pairing rejects media tracks, missing candidates and oversized decoded data", async () => {
  for (const raw of [
    sdp + "m=audio 9 UDP/TLS/RTP/SAVPF 0\r\n",
    sdp.replace("a=candidate:", "a=other:"),
    sdp + "x".repeat(17000),
  ]) {
    await assert.rejects(
      decodeCode(await encodeCode("offer", id, raw), "offer"),
      /Invalid pairing/,
    );
  }
});

test("remote controls require valid action, sequence, timestamp and bounded input", () => {
  const control = { seq: 1, at: 123, action: "play" };
  assert.ok(isControl(control));
  assert.ok(isControl({ ...control, action: "speed", value: 300 }));
  assert.ok(isControl({ ...control, action: "mode", value: "voice" }));
  for (const patch of [
    { action: "loadScript" },
    { seq: 0 },
    { at: NaN },
    { action: "mode", value: "unknown" },
    { action: "speed", value: 301 },
    { action: "fontSize", value: "36" },
    { action: "mirror", value: 1 },
  ]) {
    assert.equal(isControl({ ...control, ...patch }), false);
  }
});

test("phone accepts a playback snapshot and rejects malformed status and position", () => {
  const state = {
    status: "Ready",
    mode: "auto",
    playing: false,
    mirror: false,
    speed: 140,
    fontSize: 48,
    countdown: 0,
    position: 0,
    total: 140,
  };
  const update = { state, at: 345, ack: 0 };
  assert.ok(isUpdate(update));
  assert.equal(isUpdate({ ...update, state: { ...state, status: {} } }), false);
  assert.equal(
    isUpdate({ ...update, state: { ...state, position: 145 } }),
    false,
  );
  assert.equal(isUpdate({ ...update, ack: -1 }), false);
});
