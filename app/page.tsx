"use client";
/* Effects synchronize browser storage, microphone lifecycle, and playback completion. */
/* eslint-disable react-hooks/set-state-in-effect */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Mic,
  Play,
  Pause,
  ArrowLeft,
  ArrowRight,
  SkipBack,
  SkipForward,
  RotateCcw,
  Maximize,
  Minimize,
  ExternalLink,
  Smartphone,
  Upload,
  Clipboard,
  FileText,
  SlidersHorizontal,
  Keyboard,
  X,
  Check,
  Copy,
  FlipHorizontal2,
  Timer,
  Radio,
} from "lucide-react";
import {
  defaults,
  SAMPLE,
  safeSettings,
  languages,
  type Settings,
  type Snapshot,
  type Action,
} from "@/lib/model";
import { tokenize, matchTranscript, sentencePosition } from "@/lib/tracking";
import { SpeechController, speechConstructor } from "@/lib/speech";
import { remoteRequest } from "@/lib/remote";
import { startPolling } from "@/lib/polling";
import { Reader } from "./reader";
import QRCode from "qrcode";
import Link from "next/link";
import { randomId } from "@/lib/id";
import { importScript } from "@/lib/import-script";

type Session = { id: string; host: string; remote: string; expires: number };
export default function Teleflow() {
  const [script, setScript] = useState(SAMPLE),
    [title, setTitle] = useState("A little more human");
  const [settings, setSettings] = useState<Settings>(defaults),
    [position, setPosition] = useState(0),
    [playing, setPlaying] = useState(false),
    [count, setCount] = useState(0);
  const [ready, setReady] = useState(false),
    [status, setStatus] = useState("Ready when you are"),
    [error, setError] = useState(""),
    [heard, setHeard] = useState("");
  const [panel, setPanel] = useState<"script" | "display">("script"),
    [clean, setClean] = useState(false),
    [modal, setModal] = useState<"remote" | "keys" | null>(null);
  const [supported, setSupported] = useState(true),
    [session, setSession] = useState<Session | null>(null),
    [remoteStatus, setRemoteStatus] = useState("Waiting for your phone"),
    [qr, setQr] = useState(""),
    [remoteUrl, setRemoteUrl] = useState(""),
    [creating, setCreating] = useState(false),
    [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null),
    speech = useRef<SpeechController | null>(null),
    channel = useRef<BroadcastChannel | null>(null),
    popup = useRef<Window | null>(null),
    displayId = useRef("");
  const current = useRef({
    script,
    settings,
    position,
    playing,
    count,
    status,
  });
  useLayoutEffect(() => {
    current.current = { script, settings, position, playing, count, status };
  }, [script, settings, position, playing, count, status]);
  const [displayLink, setDisplayLink] = useState("/display"),
    [phoneOrigin, setPhoneOrigin] = useState("");
  const words = useMemo(
    () => tokenize(script, settings.language),
    [script, settings.language],
  );
  const wordsRef = useRef(words);
  useLayoutEffect(() => {
    wordsRef.current = words;
  }, [words]);
  const setPositionNow = useCallback((p: number) => {
    const n = Math.max(0, Math.min(wordsRef.current.length, p));
    current.current.position = n;
    setPosition(n);
  }, []);
  const stop = useCallback(() => {
    current.current.playing = false;
    current.current.count = 0;
    setPlaying(false);
    setCount(0);
    speech.current?.stop();
    setStatus("Paused");
  }, []);
  const change = useCallback((patch: Partial<Settings>) => {
    const next = safeSettings({ ...current.current.settings, ...patch });
    current.current.settings = next;
    setSettings(next);
  }, []);
  const beginPlayback = useCallback(() => {
    current.current.count = 0;
    current.current.playing = true;
    setCount(0);
    setPlaying(true);
    if (current.current.settings.mode === "voice")
      speech.current?.resume(current.current.settings.language);
    else setStatus("Auto-scrolling");
  }, []);
  const start = useCallback(() => {
    if (!wordsRef.current.length) {
      setError("Add a script before starting.");
      return;
    }
    if (current.current.settings.mode === "voice" && !speechConstructor()) {
      setError(
        "Voice recognition needs a supported browser such as desktop Chrome. Auto-scroll is available here.",
      );
      return;
    }
    setError("");
    setHeard("");
    if (current.current.position >= wordsRef.current.length) setPositionNow(0);
    if (current.current.settings.countdown > 0) {
      setCount(current.current.settings.countdown);
      current.current.count = current.current.settings.countdown;
      setStatus("Get ready");
    } else {
      beginPlayback();
    }
  }, [setPositionNow, beginPlayback]);
  const act = useCallback(
    (action: Action, value?: unknown) => {
      const c = current.current;
      if (action === "play") {
        if (!c.playing && !c.count) start();
      } else if (action === "pause") stop();
      else if (action === "reset") {
        stop();
        setPositionNow(0);
        setHeard("");
        setStatus("Ready when you are");
      } else if (
        action === "back" ||
        action === "forward" ||
        action === "previous" ||
        action === "next"
      ) {
        setPositionNow(
          action === "back"
            ? c.position - 1
            : action === "forward"
              ? c.position + 1
              : sentencePosition(
                  wordsRef.current,
                  c.position,
                  action === "next" ? 1 : -1,
                ),
        );
        // Navigation invalidates the recognizer's interim-result anchor.
        if (c.playing && c.settings.mode === "voice")
          speech.current?.start(c.settings.language);
      } else if (action === "mirror") change({ mirror: !c.settings.mirror });
      else if (action === "speed") change({ speed: Number(value) });
      else if (action === "fontSize") change({ fontSize: Number(value) });
      else if (action === "mode" && (value === "voice" || value === "auto")) {
        stop();
        change({ mode: value });
      }
    },
    [change, start, stop, setPositionNow],
  );
  const actionRef = useRef(act);
  useLayoutEffect(() => {
    actionRef.current = act;
  }, [act]);
  const snapshot = useCallback((): Snapshot => {
    const c = current.current;
    return {
      playing: c.playing,
      position: c.position,
      total: wordsRef.current.length,
      speed: c.settings.speed,
      mode: c.settings.mode,
      mirror: c.settings.mirror,
      fontSize: c.settings.fontSize,
      countdown: c.count,
      status: c.status,
    };
  }, []);
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("teleflow.workspace") || "null",
      );
      if (saved) {
        if (typeof saved.script === "string" && saved.script.length <= 200000)
          setScript(saved.script);
        if (typeof saved.title === "string")
          setTitle(saved.title.slice(0, 100));
        setSettings(safeSettings(saved.settings));
      }
    } catch {
      setError(
        "Your saved workspace could not be restored. You can still start a new script.",
      );
    }
    try {
      const saved = JSON.parse(
        sessionStorage.getItem("teleflow.remote") || "null",
      );
      if (
        saved &&
        saved.expires > Date.now() &&
        typeof saved.host === "string"
      ) {
        setSession(saved);
        const url =
          location.origin + "/remote#" + saved.id + ":" + saved.remote;
        setRemoteUrl(url);
        setPhoneOrigin(location.origin);
        void QRCode.toDataURL(url, { width: 260, margin: 2 }).then(setQr);
      }
    } catch {}
    setSupported(!!speechConstructor());
    setReady(true);
    const C = speechConstructor();
    if (C)
      speech.current = new SpeechController(C, {
        position: () => current.current.position,
        transcript: (text, anchor) => {
          if (
            !current.current.playing ||
            current.current.settings.mode !== "voice"
          )
            return;
          setHeard(text);
          const next = matchTranscript(
            wordsRef.current,
            text,
            Math.max(anchor, current.current.position - 40),
            current.current.settings.language,
            current.current.position,
          );
          setPositionNow(Math.max(current.current.position, next));
        },
        status: setStatus,
        fatal: (message) => {
          stop();
          setError(message);
        },
      });
    return () => speech.current?.stop();
  }, [setPositionNow, stop]);
  useEffect(() => {
    if (!ready) return;
    try {
      if (session)
        sessionStorage.setItem("teleflow.remote", JSON.stringify(session));
      else sessionStorage.removeItem("teleflow.remote");
    } catch {}
  }, [session, ready]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          "teleflow.workspace",
          JSON.stringify({ script, title, settings }),
        );
      } catch {
        setError(
          "Browser storage is full or unavailable. Export your script before closing.",
        );
      }
    }, 350);
    return () => clearTimeout(t);
  }, [script, title, settings, ready]);
  useEffect(() => {
    if (!count) return;
    const t = setTimeout(() => {
      // A pause may already have cancelled this countdown before cleanup runs.
      if (!current.current.count) return;
      if (current.current.count <= 1) beginPlayback();
      else {
        current.current.count--;
        setCount(current.current.count);
      }
    }, 1000);
    return () => clearTimeout(t);
  }, [count, beginPlayback]);
  useEffect(() => {
    if (!playing) return;
    if (settings.mode === "voice") speech.current?.resume(settings.language);
    else setStatus("Auto-scrolling");
    return () => speech.current?.stop();
  }, [playing, settings.mode, settings.language]);
  useEffect(() => {
    if (playing && position >= words.length) {
      stop();
      setStatus("Script complete");
    }
  }, [position, playing, words.length, stop]);
  useEffect(() => {
    if (!playing || settings.mode !== "auto") return;
    let previous = performance.now(),
      credit = 0;
    const timer = setInterval(() => {
      const now = performance.now();
      credit += ((now - previous) * current.current.settings.speed) / 60000;
      previous = now;
      if (credit >= 1) {
        const advance = Math.floor(credit);
        credit -= advance;
        setPositionNow(current.current.position + advance);
      }
    }, 40);
    return () => clearInterval(timer);
  }, [playing, settings.mode, setPositionNow]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).closest(
          'input,textarea,select,[contenteditable="true"],button',
        ) &&
        e.key !== "Escape"
      )
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const mapping: Record<string, Action> = {
        ArrowLeft: "back",
        ArrowRight: "forward",
        ArrowUp: "previous",
        ArrowDown: "next",
        Home: "reset",
      };
      if (e.key === "Escape") {
        setModal(null);
        setClean(false);
        return;
      }
      if (modal) return;
      if (e.code === "Space") {
        e.preventDefault();
        act(
          current.current.playing || current.current.count ? "pause" : "play",
        );
      } else if (mapping[e.key]) {
        e.preventDefault();
        act(mapping[e.key]);
      } else if (e.key.toLowerCase() === "m") act("mirror");
      else if (e.key.toLowerCase() === "f") setClean((c) => !c);
      else if (e.key === "+" || e.key === "=")
        change({ fontSize: current.current.settings.fontSize + 2 });
      else if (e.key === "-")
        change({ fontSize: current.current.settings.fontSize - 2 });
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [act, change, modal]);
  useEffect(() => {
    if (!playing) return;
    let lock: WakeLockSentinel | undefined;
    const request = () => {
      if (document.visibilityState === "visible")
        navigator.wakeLock
          ?.request("screen")
          .then((l) => {
            if (current.current.playing) lock = l;
            else void l.release();
          })
          .catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      void lock?.release();
      document.removeEventListener("visibilitychange", request);
    };
  }, [playing]);
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) setClean(false);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    displayId.current = randomId();
    setDisplayLink("/display#" + displayId.current);
    const bc = new BroadcastChannel("teleflow-display-" + displayId.current);
    channel.current = bc;
    const send = () => bc.postMessage({ type: "state", ...current.current });
    bc.onmessage = (e) => {
      if (e.data?.type === "ready") send();
      if (e.data?.type === "action")
        actionRef.current(e.data.action, e.data.value);
    };
    const timer = setInterval(send, 1000);
    return () => {
      clearInterval(timer);
      bc.close();
    };
  }, []);
  useEffect(() => {
    channel.current?.postMessage({
      type: "state",
      script,
      settings,
      position,
      playing,
      count,
      status,
    });
  }, [script, settings, position, playing, count, status]);
  useEffect(() => {
    if (!session) return;
    let ack = 0;
    const polling = startPolling(
      async (signal) => {
        const result = await remoteRequest(
          {
            type: "host",
            id: session.id,
            token: session.host,
            ack,
            state: snapshot(),
          },
          signal,
        );
        if (signal.aborted) return;
        ack = Math.max(ack, result.ack);
        setRemoteStatus(
          result.connected ? "Phone connected" : "Waiting for your phone",
        );
        let applied = false;
        for (const cmd of result.commands) {
          if (cmd.sequence > ack) {
            actionRef.current(cmd.action, JSON.parse(cmd.value));
            ack = cmd.sequence;
            applied = true;
          }
        }
        return applied;
      },
      (e) => {
        setRemoteStatus(
          e instanceof Error ? e.message : "Reconnecting remote…",
        );
      },
      150,
    );
    const wake = () => {
      if (document.visibilityState === "visible") polling.wake();
    };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      polling.stop();
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [session, snapshot]);
  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: {
          registerTool: (tool: unknown, options: unknown) => Promise<void>;
        };
      }
    ).modelContext;
    if (!context) return;
    const lifecycle = new AbortController();
    void Promise.resolve(
      context.registerTool(
        {
          name: "teleflow_control",
          description:
            "Control the local Teleflow teleprompter. Does not edit or transmit the script.",
          inputSchema: {
            type: "object",
            properties: {
              action: {
                type: "string",
                enum: [
                  "play",
                  "pause",
                  "back",
                  "forward",
                  "previous",
                  "next",
                  "reset",
                  "mirror",
                ],
              },
            },
            required: ["action"],
            additionalProperties: false,
          },
          annotations: { readOnlyHint: false },
          execute: async (input: unknown) => {
            const a = (input as { action?: string })?.action;
            if (
              ![
                "play",
                "pause",
                "back",
                "forward",
                "previous",
                "next",
                "reset",
                "mirror",
              ].includes(a || "")
            )
              throw new Error("Unknown control");
            actionRef.current(a as Action);
            await new Promise((r) => setTimeout(r, 50));
            return snapshot();
          },
        },
        { signal: lifecycle.signal },
      ),
    ).catch(() => {});
    return () => lifecycle.abort();
  }, [snapshot]);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement as HTMLElement;
    const handle = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[role=dialog] button,[role=dialog] input,[role=dialog] a",
        ),
      ).filter((e) => !e.hasAttribute("disabled"));
      if (!items.length) return;
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [modal]);
  const edit = (value: string) => {
    stop();
    setScript(value.slice(0, 200000));
    setPositionNow(0);
    setStatus("Ready when you are");
  };
  const upload = async (file?: File) => {
    if (!file) return;
    try {
      const imported = await importScript(file);
      edit(imported.text);
      setTitle(imported.title);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "This file could not be read.");
    }
  };
  const createRemote = async () => {
    setModal("remote");
    if (session) return;
    setCreating(true);
    setError("");
    try {
      const s = await remoteRequest({ type: "create", state: snapshot() });
      const url = `${location.origin}/remote#${s.id}:${s.remote}`;
      setSession(s);
      setRemoteUrl(url);
      setPhoneOrigin(location.origin);
      setQr(
        await QRCode.toDataURL(url, {
          width: 260,
          margin: 2,
          color: { dark: "#151817", light: "#ffffff" },
        }),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not create remote session.",
      );
    } finally {
      setCreating(false);
    }
  };
  const endRemote = async () => {
    if (!session) return;
    try {
      await remoteRequest({
        type: "close",
        id: session.id,
        token: session.host,
      });
      setSession(null);
      setQr("");
      setRemoteUrl("");
      setModal(null);
    } catch (e) {
      setError(String(e));
    }
  };
  const popout = () => {
    popup.current = window.open(
      "/display#" + displayId.current,
      "teleflow-" + displayId.current,
      "popup,width=1100,height=760",
    );
    if (!popup.current)
      setError(
        "Your browser blocked the pop-out. Allow pop-ups for Teleflow and try again.",
      );
  };
  const fullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      setClean(false);
    } else {
      setClean(true);
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        /* Clean view also works without fullscreen permission. */
      }
    }
  };
  const percent = words.length
    ? Math.round((position / words.length) * 100)
    : 0;
  return (
    <main className={`studio ${clean ? "clean" : ""}`}>
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <Radio size={23} />
          </span>
          Teleflow<span className="studio-label">STUDIO</span>
        </Link>
        <div className="top-note">
          <span className="local-dot" />
          Your words. Your pace.
        </div>
        <div className="top-actions">
          <button
            onClick={() => setModal("keys")}
            className="icon-button"
            aria-label="Keyboard shortcuts"
          >
            <Keyboard size={19} />
          </button>
          <span className="divider" />
          <button onClick={createRemote}>
            <Smartphone size={17} />
            Phone remote{session && <span className="local-dot" />}
          </button>
          <a
            className="popout-link"
            href={displayLink}
            target="_blank"
            rel="noopener"
            onClick={(e) => {
              e.preventDefault();
              popout();
            }}
          >
            <ExternalLink size={17} />
            Pop out
          </a>
        </div>
      </header>
      <div className="workspace">
        <aside className="sidebar">
          <div className="panel-tabs">
            <button
              className={panel === "script" ? "active" : ""}
              onClick={() => setPanel("script")}
            >
              <FileText size={16} />
              Script
            </button>
            <button
              className={panel === "display" ? "active" : ""}
              onClick={() => setPanel("display")}
            >
              <SlidersHorizontal size={16} />
              Display
            </button>
          </div>
          {panel === "script" ? (
            <>
              <div className="section-title">
                <span>YOUR SCRIPT</span>
                <div>
                  <button
                    className="icon-button"
                    aria-label="Paste script"
                    onClick={async () => {
                      try {
                        edit(await navigator.clipboard.readText());
                      } catch {
                        setError(
                          "Paste directly into the script editor with ⌘V or Ctrl+V.",
                        );
                      }
                    }}
                  >
                    <Clipboard size={16} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label="Upload script"
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload size={16} />
                  </button>
                </div>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.srt,.vtt,text/plain,text/markdown"
                hidden
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <div
                className="script-editor"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void upload(e.dataTransfer.files[0]);
                }}
              >
                <input
                  aria-label="Script title"
                  value={title}
                  maxLength={100}
                  onChange={(e) => setTitle(e.target.value)}
                />
                <textarea
                  aria-label="Your script"
                  spellCheck={false}
                  value={script}
                  placeholder="Paste your script here, or drop a text file…"
                  maxLength={200000}
                  onChange={(e) => edit(e.target.value)}
                />
                <div className="editor-meta">
                  <span>{words.length} words</span>
                  <span>
                    ~{Math.max(1, Math.ceil(words.length / settings.speed))} min
                    read
                  </span>
                </div>
              </div>
              <div className="script-actions">
                <span>
                  <Check size={13} />
                  Saved on this device
                </span>
                <button
                  onClick={() => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(
                      new Blob([script], { type: "text/plain" }),
                    );
                    a.download = (title || "Teleflow script") + ".txt";
                    a.click();
                    URL.revokeObjectURL(a.href);
                  }}
                >
                  Export
                </button>
              </div>
              <div className="section-divider" />
              <div className="section-title">PROMPTING MODE</div>
              <div className="mode-picker">
                <button
                  className={settings.mode === "voice" ? "selected" : ""}
                  onClick={() => act("mode", "voice")}
                >
                  <Mic size={17} />
                  Voice follow
                </button>
                <button
                  className={settings.mode === "auto" ? "selected" : ""}
                  onClick={() => act("mode", "auto")}
                >
                  <Play size={16} />
                  Auto-scroll
                </button>
              </div>
              <p className="field-help">
                {settings.mode === "voice"
                  ? "Speak naturally. Your script follows along."
                  : "A steady pace, set by you."}
              </p>
              {!supported && settings.mode === "voice" && (
                <p className="compatibility">
                  Use desktop Chrome for voice follow, or choose auto-scroll.
                </p>
              )}
              {settings.mode === "voice" ? (
                <label className="field">
                  Recognition language
                  <select
                    value={settings.language}
                    onChange={(e) => change({ language: e.target.value })}
                  >
                    {languages.map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <Range
                  label="Reading speed"
                  value={settings.speed}
                  unit="wpm"
                  min={30}
                  max={300}
                  onChange={(speed) => change({ speed })}
                />
              )}
              <label className="countdown-label">
                <span>
                  <Timer size={16} />
                  Start countdown
                </span>
                <select
                  aria-label="Start countdown"
                  value={settings.countdown}
                  onChange={(e) => change({ countdown: +e.target.value })}
                >
                  <option value={0}>Off</option>
                  <option value={3}>3 seconds</option>
                  <option value={5}>5 seconds</option>
                  <option value={10}>10 seconds</option>
                </select>
              </label>
              <div className="privacy-note">
                <Mic size={14} />
                <span>
                  Scripts stay on your device. Voice recognition may send audio
                  to your browser’s speech service.
                </span>
              </div>
            </>
          ) : (
            <div className="display-settings">
              <div className="section-title">MAKE IT YOURS</div>
              <Range
                label="Font size"
                value={settings.fontSize}
                unit="px"
                min={24}
                max={96}
                onChange={(fontSize) => change({ fontSize })}
              />
              <label className="field">
                Typeface
                <select
                  value={settings.font}
                  onChange={(e) => change({ font: e.target.value })}
                >
                  <option value="sans">System sans</option>
                  <option value="serif">Georgia</option>
                  <option value="mono">Monospace</option>
                  <option value="verdana">Verdana</option>
                </select>
              </label>
              <Range
                label="Text width"
                value={settings.width}
                unit="%"
                min={45}
                max={100}
                onChange={(width) => change({ width })}
              />
              <Range
                label="Reading position"
                value={settings.line}
                unit="%"
                min={20}
                max={60}
                onChange={(line) => change({ line })}
              />
              <Range
                label="Line spacing"
                value={settings.lineHeight}
                unit="×"
                min={1.2}
                max={2.2}
                step={0.1}
                onChange={(lineHeight) => change({ lineHeight })}
              />
              <div className="color-fields">
                {(["background", "color", "highlight"] as const).map((k, i) => (
                  <label key={k}>
                    {["Background", "Text", "Spotlight"][i]}
                    <input
                      type="color"
                      aria-label={
                        ["Background color", "Text color", "Spotlight color"][i]
                      }
                      value={settings[k]}
                      onChange={(e) => change({ [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <button
                className={`setting-toggle ${settings.mirror ? "enabled" : ""}`}
                aria-pressed={settings.mirror}
                onClick={() => act("mirror")}
              >
                <span>
                  <FlipHorizontal2 size={18} />
                  Mirror display
                </span>
                <span className="switch" />
              </button>
              <p className="field-help">
                Flip the text for a beam-splitter teleprompter.
              </p>
              <button
                className={`setting-toggle ${settings.showRecognizedSpeech ? "enabled" : ""}`}
                aria-pressed={settings.showRecognizedSpeech}
                onClick={() =>
                  change({
                    showRecognizedSpeech: !settings.showRecognizedSpeech,
                  })
                }
              >
                <span>
                  <Mic size={18} />
                  Show recognized speech
                </span>
                <span className="switch" />
              </button>
              <p className="field-help">
                Show what the microphone hears beneath the teleprompter.
              </p>
              <button
                className="text-button"
                onClick={() => {
                  stop();
                  setSettings(defaults);
                }}
              >
                Restore default settings
              </button>
            </div>
          )}
          <div className="sidebar-footer">
            <span className="mini-logo">
              <Radio size={16} />
            </span>
            Stay present. Keep flowing.
          </div>
        </aside>
        <section className="prompter-panel">
          <div className="reader-toolbar">
            <div>
              <span className="live-dot" />
              <span>TELEPROMPTER</span>
              <span className="toolbar-separator">/</span>
              <span className="script-name">{title || "Untitled script"}</span>
            </div>
            <div>
              <button
                className={settings.mirror ? "on icon-button" : "icon-button"}
                onClick={() => act("mirror")}
                aria-label="Mirror display"
                aria-pressed={settings.mirror}
              >
                <FlipHorizontal2 size={17} />
              </button>
              <button
                className="icon-button"
                onClick={fullscreen}
                aria-label={clean ? "Exit fullscreen" : "Fullscreen"}
              >
                {clean ? <Minimize size={17} /> : <Maximize size={17} />}
              </button>
            </div>
          </div>
          <Reader
            script={script}
            settings={settings}
            position={position}
            onPosition={(p) => {
              setPositionNow(p);
              if (playing && settings.mode === "voice")
                speech.current?.start(settings.language);
            }}
            count={count}
          />
          <div className="reader-bottom">
            <span className={`reading-status ${playing ? "is-live" : ""}`}>
              {playing && settings.mode === "voice" ? (
                <span className="audio-bars">
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <span className="status-dot" />
              )}
              {status}
            </span>
            <span>
              {position} / {words.length} words
              <span className="toolbar-separator">·</span>
              {percent}%
            </span>
          </div>
          <div className="progress-track">
            <div style={{ width: percent + "%" }} />
          </div>
        </section>
      </div>
      <footer className="transport">
        <div className="transport-left">
          <span className="mode-icon">
            {settings.mode === "voice" ? <Mic size={20} /> : <Play size={19} />}
          </span>
          <div>
            <strong>
              {settings.mode === "voice" ? "Voice follow" : "Auto-scroll"}
            </strong>
            <span>
              {playing
                ? settings.mode === "voice"
                  ? "Following your voice"
                  : "Keeping your pace"
                : "Ready for your next take"}
            </span>
          </div>
        </div>
        <div className="playback">
          <button onClick={() => act("reset")} aria-label="Reset to beginning">
            <RotateCcw size={18} />
          </button>
          <span className="divider" />
          <button
            onClick={() => act("previous")}
            aria-label="Previous sentence"
          >
            <SkipBack size={19} />
          </button>
          <button onClick={() => act("back")} aria-label="Previous word">
            <ArrowLeft size={19} />
          </button>
          <button
            className="play-button"
            disabled={!ready || !words.length}
            onClick={() => act(playing || count ? "pause" : "play")}
          >
            {playing || count ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
            {count ? "Cancel" : playing ? "Pause" : "Start"}
            <kbd>space</kbd>
          </button>
          <button onClick={() => act("forward")} aria-label="Next word">
            <ArrowRight size={19} />
          </button>
          <button onClick={() => act("next")} aria-label="Next sentence">
            <SkipForward size={19} />
          </button>
        </div>
        <div className="transport-right">
          <button
            aria-label="Decrease font size"
            onClick={() => change({ fontSize: settings.fontSize - 2 })}
          >
            A−
          </button>
          <span>{settings.fontSize}px</span>
          <button
            aria-label="Increase font size"
            onClick={() => change({ fontSize: settings.fontSize + 2 })}
          >
            A+
          </button>
        </div>
      </footer>
      {settings.showRecognizedSpeech && heard && playing && (
        <div className="heard-caption" title={heard}>
          Heard: {heard}
        </div>
      )}
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button
            className="icon-button"
            aria-label="Dismiss message"
            onClick={() => setError("")}
          >
            <X size={18} />
          </button>
        </div>
      )}
      {clean && (
        <button
          className="exit-clean"
          onClick={() => {
            setClean(false);
            if (document.fullscreenElement) void document.exitFullscreen();
          }}
        >
          <Minimize size={17} />
          Exit clean view
        </button>
      )}
      {modal && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
          >
            <button
              autoFocus
              className="modal-close icon-button"
              aria-label="Close dialog"
              onClick={() => setModal(null)}
            >
              <X size={20} />
            </button>
            {modal === "remote" ? (
              <>
                <div className="modal-icon">
                  <Smartphone size={25} />
                </div>
                <h2 id="modal-title">Your phone. Your remote.</h2>
                <p>Scan to control this teleprompter from your phone.</p>
                {qr ? (
                  // QR is an in-memory data URL; no image optimization or network request.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="qr"
                    src={qr}
                    width={228}
                    height={228}
                    alt="QR code for your Teleflow phone remote"
                  />
                ) : (
                  <div className="qr-placeholder">
                    {creating ? "Creating your session…" : "Unable to connect"}
                    {!creating && (
                      <button onClick={createRemote}>Try again</button>
                    )}
                  </div>
                )}
                <div className="remote-state">
                  <span className="local-dot" />
                  {remoteStatus}
                </div>
                {session && (
                  <>
                    <div className="copy-link">
                      <input
                        aria-label="Remote link"
                        readOnly
                        value={remoteUrl}
                      />
                      <button
                        aria-label="Copy remote link"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(remoteUrl);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 2000);
                          } catch {
                            setError("Select the link and copy it manually.");
                          }
                        }}
                      >
                        {copied ? <Check size={17} /> : <Copy size={17} />}
                      </button>
                    </div>
                    <p className="field-help">
                      Keep this tab open. Link expires in 12 hours. Anyone with
                      the link can control this session.
                    </p>
                    {typeof location !== "undefined" &&
                      /localhost|127\.0\.0\.1/.test(location.hostname) && (
                        <div className="lan-address">
                          <p className="compatibility">
                            For a phone on the same Wi-Fi, enter your computer’s
                            network address below. Keep this desktop tab on
                            localhost for microphone access.
                          </p>
                          <label className="field">
                            Phone-accessible address
                            <input
                              aria-label="Phone-accessible address"
                              value={phoneOrigin}
                              onChange={(e) => setPhoneOrigin(e.target.value)}
                              placeholder="http://192.168.1.10:5173"
                            />
                          </label>
                          <button
                            onClick={async () => {
                              try {
                                const origin = new URL(phoneOrigin);
                                if (
                                  !["http:", "https:"].includes(origin.protocol)
                                )
                                  throw new Error();
                                const url =
                                  origin.origin +
                                  "/remote#" +
                                  session.id +
                                  ":" +
                                  session.remote;
                                setRemoteUrl(url);
                                setQr(
                                  await QRCode.toDataURL(url, {
                                    width: 260,
                                    margin: 2,
                                  }),
                                );
                              } catch {
                                setError(
                                  "Enter a valid http or https address.",
                                );
                              }
                            }}
                          >
                            Update QR code
                          </button>
                        </div>
                      )}
                    <button className="text-button" onClick={endRemote}>
                      End remote session
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="modal-icon">
                  <Keyboard size={25} />
                </div>
                <h2 id="modal-title">Keep your hands in the flow.</h2>
                <p>Shortcuts work when you’re outside the editor.</p>
                <div className="shortcut-list">
                  {[
                    ["Space", "Play / pause"],
                    ["← / →", "Previous / next word"],
                    ["↑ / ↓", "Previous / next sentence"],
                    ["Home", "Restart script"],
                    ["M", "Mirror display"],
                    ["F", "Clean view"],
                    ["+ / −", "Adjust font size"],
                    ["Esc", "Close dialog / clean view"],
                  ].map(([key, label]) => (
                    <div key={key}>
                      <span>{label}</span>
                      <kbd>{key}</kbd>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
export function Range({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (n: number) => void;
}) {
  return (
    <label className="range-field">
      <span>
        {label}
        <output>
          {Number(value.toFixed(1))}
          <small>{unit}</small>
        </output>
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
    </label>
  );
}
