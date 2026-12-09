"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Reader } from "../reader";
import { defaults, type Settings } from "@/lib/model";
export default function Display() {
  const [state, setState] = useState<{
    script: string;
    settings: Settings;
    position: number;
    count: number;
    playing: boolean;
  }>({ script: "", settings: defaults, position: 0, count: 0, playing: false });
  const [connected, setConnected] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null),
    latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!/^[a-f0-9-]{36}$/.test(id)) return;
    const bc = new BroadcastChannel("teleflow-display-" + id);
    channel.current = bc;
    let seen = 0;
    bc.onmessage = (e) => {
      if (e.data?.type === "state") {
        setState(e.data);
        seen = Date.now();
        setConnected(true);
      }
    };
    bc.postMessage({ type: "ready" });
    const t = setInterval(() => {
      if (Date.now() - seen > 4000) setConnected(false);
      bc.postMessage({ type: "ready" });
    }, 2000);
    const key = (e: KeyboardEvent) => {
      const map: Record<string, string> = {
        ArrowLeft: "back",
        ArrowRight: "forward",
        ArrowUp: "previous",
        ArrowDown: "next",
        Home: "reset",
        m: "mirror",
      };
      if (e.code === "Space") {
        e.preventDefault();
        bc.postMessage({
          type: "action",
          action:
            latest.current.playing || latest.current.count ? "pause" : "play",
        });
      } else if (map[e.key]) {
        e.preventDefault();
        bc.postMessage({ type: "action", action: map[e.key] });
      } else if (e.key === "f")
        void document.documentElement.requestFullscreen().catch(() => {});
    };
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(t);
      bc.close();
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <main className="detached">
      <Reader {...state} />
      {!connected && (
        <div className="display-connection">
          Teleflow ·{" "}
          {state.script
            ? "Desktop disconnected. Reopen your studio to continue."
            : "Waiting for your Teleflow studio…"}
        </div>
      )}
      <button
        className="display-fullscreen"
        aria-label="Fullscreen display"
        onClick={() =>
          document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen()
        }
      >
        ⛶
      </button>
    </main>
  );
}
