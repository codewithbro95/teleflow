import { actions, type Action, type Snapshot } from "./model.ts";

export type Control = {
  seq: number;
  at: number;
  action: Action;
  value?: unknown;
};
export type Update = { ack: number; at: number; state: Snapshot };
export type LinkStatus = "connected" | "interrupted" | "ended";

export function isControl(value: unknown): value is Control {
  if (!value || typeof value !== "object") return false;
  const c = value as Control;
  if (
    !Number.isSafeInteger(c.seq) ||
    c.seq < 1 ||
    !Number.isSafeInteger(c.at) ||
    !actions.includes(c.action)
  )
    return false;
  if (c.action === "mode") return c.value === "auto" || c.value === "voice";
  if (c.action === "speed" || c.action === "fontSize") {
    const [min, max] = c.action === "speed" ? [30, 300] : [24, 96];
    return (
      typeof c.value === "number" &&
      Number.isFinite(c.value) &&
      c.value >= min &&
      c.value <= max
    );
  }
  return c.value === undefined;
}

export function isUpdate(value: unknown): value is Update {
  if (!value || typeof value !== "object") return false;
  const { ack, at, state: s } = value as Update;
  return (
    Number.isSafeInteger(ack) &&
    ack >= 0 &&
    Number.isSafeInteger(at) &&
    !!s &&
    typeof s.status === "string" &&
    s.status.length <= 120 &&
    typeof s.playing === "boolean" &&
    typeof s.mirror === "boolean" &&
    (s.mode === "auto" || s.mode === "voice") &&
    [s.speed, s.fontSize, s.countdown, s.position, s.total].every(
      Number.isFinite,
    ) &&
    s.position >= 0 &&
    s.position <= s.total &&
    s.total <= 200000
  );
}

const badCode = "Invalid pairing code. Use the code shown on the other device.";
export const pairingHelp =
  "Could not connect. Use the same Wi-Fi, allow local network access and try a fresh code. Guest networks and VPNs may block pairing.";

// Short aliases for boilerplate common to browser data-channel descriptions.
// Unknown attributes round-trip unchanged. Keep this list stable for tf1 codes.
const phrases = [
  "v=0\r\no=- ",
  " 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n",
  "a=group:BUNDLE ",
  "a=extmap-allow-mixed\r\n",
  "a=msid-semantic: WMS\r\n",
  "m=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n",
  "c=IN IP4 0.0.0.0\r\n",
  "a=candidate:",
  " 1 udp ",
  " typ host generation 0 ufrag ",
  " network-cost ",
  "a=ice-ufrag:",
  "a=ice-pwd:",
  "a=ice-options:trickle\r\n",
  "a=fingerprint:sha-256 ",
  "a=setup:actpass\r\n",
  "a=setup:active\r\n",
  "a=mid:",
  "a=sctp-port:5000\r\n",
  "a=max-message-size:262144\r\n",
  "a=end-of-candidates\r\n",
];
function compact(sdp: string) {
  if (sdp.includes("\0")) throw Error(badCode);
  return phrases.reduce(
    (text, phrase, index) =>
      text.replaceAll(phrase, "\0" + String.fromCharCode(65 + index)),
    sdp,
  );
}
function expand(text: string) {
  return text.replace(
    /\0([A-Z])/g,
    (_, key: string) => phrases[key.charCodeAt(0) - 65] ?? "",
  );
}

// Keep the browser's SDP, including its DTLS fingerprint and gathered ICE
// candidates. Compress it to keep both QR codes readable by ordinary cameras.
export async function encodeCode(
  type: "offer" | "answer",
  id: string,
  sdp: string,
) {
  const stream = new Blob([compact(sdp)])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const data = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return `tf1.${type === "offer" ? "o" : "a"}.${id}.${data}`;
}

export async function decodeCode(
  raw: string,
  type: "offer" | "answer",
  expectedId?: string,
) {
  const code = raw.trim();
  const match = /^tf1\.([oa])\.([a-f0-9]{24})\.([\w-]{1,2800})$/.exec(code);
  if (!match || match[1] !== (type === "offer" ? "o" : "a"))
    throw Error(badCode);
  const [, , id, data] = match;
  if (expectedId !== undefined && expectedId !== id)
    throw Error(
      "That reply belongs to another session. Scan the current studio code again.",
    );
  try {
    const binary = atob(data.replaceAll("-", "+").replaceAll("_", "/"));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"))
      .getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let sdp = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      sdp += decoder.decode(value, { stream: true });
      if (sdp.length > 16384) {
        await reader.cancel();
        throw Error();
      }
    }
    sdp = expand(sdp + decoder.decode());
    if (sdp.length > 16384) throw Error();
    // Only application data. Never negotiate audio or video from a scanned link.
    if (
      !sdp.startsWith("v=0\r\n") ||
      sdp.match(/^m=/gm)?.length !== 1 ||
      !/^m=application .+webrtc-datachannel/m.test(sdp) ||
      !/^a=fingerprint:sha-256 /im.test(sdp) ||
      !/^a=candidate:/m.test(sdp)
    )
      throw Error();
    return { id, description: { type, sdp } };
  } catch {
    throw Error(badCode);
  }
}

export class PhoneLink {
  private peer: RTCPeerConnection;
  private channel: RTCDataChannel;
  private id = "";
  private closed = false;
  private timer?: ReturnType<typeof setTimeout>;
  private opened = false;
  constructor(
    private readonly status: (status: LinkStatus) => void,
    receive: (message: unknown) => void,
  ) {
    if (
      typeof RTCPeerConnection === "undefined" ||
      typeof CompressionStream === "undefined" ||
      typeof DecompressionStream === "undefined"
    )
      throw Error(
        "Open Teleflow in a current version of Chrome, Safari or Firefox to pair a phone.",
      );
    this.peer = new RTCPeerConnection({ iceServers: [] });
    this.channel = this.peer.createDataChannel("teleflow", {
      negotiated: true,
      id: 0,
      ordered: true,
    });
    this.channel.onopen = () => {
      if (this.closed) return;
      clearTimeout(this.timer);
      this.opened = true;
      status("connected");
    };
    this.channel.onmessage = ({ data }) => {
      if (this.closed || typeof data !== "string" || data.length > 2048) return;
      let message: unknown;
      try {
        message = JSON.parse(data);
      } catch {
        return;
      }
      receive(message);
    };
    this.channel.onclose = () => this.end();
    this.channel.onerror = () => this.end();
    this.peer.onconnectionstatechange = () => {
      if (this.closed) return;
      const state = this.peer.connectionState;
      if (state === "failed" || state === "closed") this.end();
      else if (this.opened && state === "disconnected") {
        status("interrupted");
        this.expireAfter(20000);
      } else if (this.opened && state === "connected") {
        clearTimeout(this.timer);
        status("connected");
      }
    };
  }
  private expireAfter(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.end(), ms);
  }
  private async prepare(type: "offer" | "answer") {
    const peer = this.peer;
    await peer.setLocalDescription(
      type === "offer" ? await peer.createOffer() : await peer.createAnswer(),
    );
    if (peer.iceGatheringState !== "complete") {
      await new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timeout);
          peer.removeEventListener("icegatheringstatechange", check);
          resolve();
        };
        const timeout = setTimeout(finish, 4500);
        const check = () => {
          if (peer.iceGatheringState === "complete") finish();
        };
        peer.addEventListener("icegatheringstatechange", check);
        check();
      });
    }
    const sdp = peer.localDescription?.sdp;
    if (this.closed || !sdp || !/^a=candidate:/m.test(sdp))
      throw Error(pairingHelp);
    if (!this.opened) this.expireAfter(180000);
    return encodeCode(type, this.id, sdp);
  }
  async offer() {
    this.id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    return this.prepare("offer");
  }
  async reply(offer: string) {
    const { id, description } = await decodeCode(offer, "offer");
    this.id = id;
    await this.peer.setRemoteDescription(description);
    return this.prepare("answer");
  }
  async accept(reply: string) {
    const { description } = await decodeCode(reply, "answer", this.id);
    await this.peer.setRemoteDescription(description);
    if (!this.opened) this.expireAfter(20000);
  }
  send(data: Update | Control) {
    if (
      this.closed ||
      this.channel.readyState !== "open" ||
      this.channel.bufferedAmount > 8192
    )
      return false;
    try {
      this.channel.send(JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }
  private end() {
    if (this.closed) return;
    this.close();
    this.status("ended");
  }
  close() {
    this.closed = true;
    clearTimeout(this.timer);
    this.channel.close();
    this.peer.close();
  }
}
