"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Maximize, Minimize, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyMedia,
  EmptyDescription,
} from "@/components/ui/empty";
import { Reader } from "../reader";
import { Notice } from "../controls";
import type { Settings } from "@/lib/model";

type DisplayState = {
  script: string;
  settings: Settings;
  position: number;
  count: number;
  playing: boolean;
};

export default function Display() {
  const [state, setState] = useState<DisplayState | null>(null);
  const [connected, setConnected] = useState(false);
  const [full, setFull] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setError(
        "Fullscreen is unavailable in this browser. Maximize the display window instead.",
      );
    }
  };
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!/^[a-f0-9-]{36}$/.test(id) || typeof BroadcastChannel === "undefined")
      return;
    const bc = new BroadcastChannel("teleflow-display-" + id);
    let seen = 0;
    bc.onmessage = ({ data }) => {
      if (data?.type === "state") setState(data);
      else if (data?.type === "tick" && latest.current) {
        setState((previous) => previous && { ...previous, ...data });
      } else return;
      seen = Date.now();
      setConnected(true);
    };
    bc.postMessage({ type: "ready" });
    const timer = setInterval(() => {
      if (Date.now() - seen > 4000) {
        setConnected(false);
        bc.postMessage({ type: "ready" });
      }
    }, 1500);
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const map: Record<string, string> = {
        ArrowLeft: "back",
        ArrowRight: "forward",
        ArrowUp: "previous",
        ArrowDown: "next",
        Home: "reset",
        m: "mirror",
        M: "mirror",
      };
      if (e.key.toLowerCase() === "f") {
        if (!e.repeat) void fullscreen();
        return;
      }
      const current = latest.current;
      if (!current) return;
      if (e.code === "Space") {
        if ((e.target as HTMLElement).closest("button:focus-visible")) return;
        e.preventDefault();
        if (!e.repeat)
          bc.postMessage({
            type: "action",
            action: current.playing || current.count ? "pause" : "play",
          });
      } else if (map[e.key]) {
        e.preventDefault();
        bc.postMessage({ type: "action", action: map[e.key] });
      } else if (["+", "=", "-"].includes(e.key)) {
        bc.postMessage({
          type: "action",
          action: "fontSize",
          value: current.settings.fontSize + (e.key === "-" ? -2 : 2),
        });
      }
    };
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    window.addEventListener("keydown", key);
    return () => {
      clearInterval(timer);
      bc.close();
      document.removeEventListener("fullscreenchange", sync);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return (
    <main className="detached">
      {state ? (
        <Reader {...state} />
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Monitor />
            </EmptyMedia>
            <EmptyTitle>Waiting for the studio</EmptyTitle>
            <EmptyDescription>
              Choose Pop out in your Teleflow studio to connect this display.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {((!connected && state) || error) && (
        <div className="display-connection">
          <Notice dismiss={error ? () => setError("") : undefined}>
            {error ||
              "Studio disconnected. Open Pop out again from the studio."}
          </Notice>
        </div>
      )}
      <Button
        size="icon-lg"
        variant="secondary"
        className="display-fullscreen"
        aria-label={full ? "Exit fullscreen" : "Fullscreen display"}
        onClick={fullscreen}
      >
        {full ? (
          <Minimize data-icon="inline-start" />
        ) : (
          <Maximize data-icon="inline-start" />
        )}
      </Button>
    </main>
  );
}
