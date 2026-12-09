"use client";
/* Initial connection errors are derived from the browser URL on mount. */
/* eslint-disable react-hooks/set-state-in-effect */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Radio,
  Play,
  Pause,
  ArrowLeft,
  ArrowRight,
  SkipBack,
  SkipForward,
  RotateCcw,
  FlipHorizontal2,
  Smartphone,
} from "lucide-react";
import { randomId } from "@/lib/id";
import { remoteRequest } from "@/lib/remote";
import { startPolling } from "@/lib/polling";
import type { Action, Snapshot } from "@/lib/model";
export default function Remote() {
  const [state, setState] = useState<Snapshot | null>(null),
    [online, setOnline] = useState(false),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [pending, setPending] = useState(false),
    [speed, setSpeed] = useState(140);
  const identity = useRef({ id: "", token: "" }),
    latest = useRef(0),
    pendingCommand = useRef<{ sequence: number | null; sent: number } | null>(
      null,
    ),
    pollingRef = useRef<ReturnType<typeof startPolling> | null>(null);
  useEffect(() => {
    const reload = () => location.reload();
    window.addEventListener("hashchange", reload);
    return () => window.removeEventListener("hashchange", reload);
  }, []);
  useEffect(() => {
    const [id, token] = location.hash.slice(1).split(":");
    if (!/^[a-f0-9-]{36}$/.test(id || "") || !token) {
      setError(
        "Open the remote link from the QR code in your Teleflow studio.",
      );
      setLoading(false);
      return;
    }
    identity.current = { id, token };
    const polling = startPolling(
      async (signal) => {
        const r = await remoteRequest(
          { type: "poll", ...identity.current },
          signal,
        );
        if (signal.aborted) return;
        setState(r.state);
        const command = pendingCommand.current;
        if (command?.sequence != null && r.ack >= command.sequence) {
          pendingCommand.current = null;
          setPending(false);
        }
        if (!pendingCommand.current && Date.now() - latest.current > 1200)
          setSpeed(r.state.speed);
        setOnline(r.online);
        if (
          command &&
          Date.now() - command.sent > 15000 &&
          pendingCommand.current
        ) {
          pendingCommand.current = null;
          setPending(false);
          setError(
            "The desktop did not confirm the control. Check its connection and try again.",
          );
        } else setError("");
        setLoading(false);
      },
      (e) => {
        setError(e instanceof Error ? e.message : "Reconnecting…");
        setOnline(false);
        setLoading(false);
      },
      200,
    );
    pollingRef.current = polling;
    const wake = () => {
      if (document.visibilityState === "visible") polling.wake();
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      polling.stop();
      pollingRef.current = null;
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  const send = useCallback(
    async (action: Action, value?: unknown) => {
      if (!online || pendingCommand.current) return;
      const command = { sequence: null as number | null, sent: Date.now() };
      pendingCommand.current = command;
      setPending(true);
      latest.current = Date.now();
      try {
        const receipt = await remoteRequest({
          type: "command",
          ...identity.current,
          commandId: randomId(),
          action,
          value,
        });
        command.sequence = receipt.sequence;
        pollingRef.current?.wake();
        navigator.vibrate?.(12);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Control failed. Try again.");
        pendingCommand.current = null;
        setPending(false);
      }
    },
    [online],
  );
  const progress = state?.total
    ? Math.round((state.position / state.total) * 100)
    : 0;
  return (
    <main className="remote-page">
      <header>
        <Link className="brand" href="/">
          <span className="brand-mark">
            <Radio size={23} />
          </span>
          Teleflow
        </Link>
        <span className="remote-badge">REMOTE</span>
      </header>
      <div className="remote-content">
        <div className={`connection-pill ${online ? "connected" : ""}`}>
          <span className="status-dot" />
          {loading
            ? "Connecting…"
            : online
              ? "Connected to your studio"
              : "Desktop not connected"}
        </div>
        <h1>You’re in control.</h1>
        <p>Keep your studio open on your computer.</p>
        {error && (
          <div className="remote-error" role="alert">
            {error}
          </div>
        )}
        <div className="remote-progress">
          <span>
            {state?.mode === "voice" ? "Voice follow" : "Auto-scroll"}
          </span>
          <strong>{progress}%</strong>
          <div className="progress-track">
            <div style={{ width: progress + "%" }} />
          </div>
          <small>
            {state?.position || 0} of {state?.total || 0} words
          </small>
        </div>
        <fieldset disabled={!online || pending}>
          <button
            className="remote-play"
            onClick={() =>
              send(state?.playing || state?.countdown ? "pause" : "play")
            }
          >
            {state?.playing || state?.countdown ? (
              <Pause size={29} fill="currentColor" />
            ) : (
              <Play size={29} fill="currentColor" />
            )}
            {state?.countdown
              ? "Cancel countdown"
              : state?.playing
                ? "Pause"
                : "Start"}
          </button>
          <div className="remote-nav">
            <button
              aria-label="Previous sentence"
              onClick={() => send("previous")}
            >
              <SkipBack />
              <span>Sentence</span>
            </button>
            <button aria-label="Previous word" onClick={() => send("back")}>
              <ArrowLeft />
              <span>Word</span>
            </button>
            <button aria-label="Next word" onClick={() => send("forward")}>
              <ArrowRight />
              <span>Word</span>
            </button>
            <button aria-label="Next sentence" onClick={() => send("next")}>
              <SkipForward />
              <span>Sentence</span>
            </button>
          </div>
          <label className="range-field">
            <span>
              Reading speed
              <output>
                {speed}
                <small>wpm</small>
              </output>
            </span>
            <input
              aria-label="Remote reading speed"
              type="range"
              min={30}
              max={300}
              value={speed}
              onChange={(e) => {
                latest.current = Date.now();
                setSpeed(+e.target.value);
              }}
              onPointerUp={() => send("speed", speed)}
              onKeyUp={() => send("speed", speed)}
            />
          </label>
          <div className="remote-options">
            <button onClick={() => send("mirror")} aria-pressed={state?.mirror}>
              <FlipHorizontal2 size={20} />
              Mirror {state?.mirror ? "on" : "off"}
            </button>
            <button onClick={() => send("reset")}>
              <RotateCcw size={20} />
              Restart
            </button>
            <button
              aria-label="Smaller text"
              onClick={() =>
                send("fontSize", Math.max(24, (state?.fontSize || 44) - 2))
              }
            >
              A−<span>Smaller</span>
            </button>
            <button
              aria-label="Larger text"
              onClick={() =>
                send("fontSize", Math.min(96, (state?.fontSize || 44) + 2))
              }
            >
              A+<span>Larger</span>
            </button>
          </div>
          <label className="field">
            Prompting mode
            <select
              aria-label="Remote prompting mode"
              value={state?.mode || "voice"}
              onChange={(e) => send("mode", e.target.value)}
            >
              <option value="voice">Voice follow</option>
              <option value="auto">Auto-scroll</option>
            </select>
          </label>
        </fieldset>
        <p className="remote-footnote">
          <Smartphone size={15} />
          Your script stays on the computer.
        </p>
      </div>
    </main>
  );
}
