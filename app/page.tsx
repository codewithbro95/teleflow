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
  Check,
  CloudOff,
  ExternalLink,
  FlipHorizontal2,
  Keyboard,
  Maximize,
  Minimize,
  Minus,
  PanelLeft,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  StepBack,
  StepForward,
  Type,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Brand, Notice, Tool, timecode } from "./controls";
import { Inspector } from "./inspector";
import { PhoneRemote } from "./phone-remote";
import { Shortcuts } from "./studio-dialogs";
import { cn } from "@/lib/utils";
import { queueSave, restoreWorkspace, workspaceKey } from "@/lib/workspace";
import {
  defaults,
  SAMPLE,
  safeSettings,
  SAMPLE_TITLE,
  type Settings,
  type Snapshot,
  type Action,
} from "@/lib/model";
import { tokenize, matchTranscript, sentencePosition } from "@/lib/tracking";
import { SpeechController, speechConstructor } from "@/lib/speech";
import { Reader } from "./reader";
import { randomId } from "@/lib/id";

export default function Teleflow() {
  const [script, setScript] = useState(SAMPLE),
    [title, setTitle] = useState(SAMPLE_TITLE);
  const [settings, setSettings] = useState<Settings>(defaults),
    [position, setPosition] = useState(0),
    [playing, setPlaying] = useState(false),
    [count, setCount] = useState(0);
  const [ready, setReady] = useState(false),
    [status, setStatus] = useState("Ready"),
    [error, setError] = useState(""),
    [heard, setHeard] = useState("");
  const [collapsed, setCollapsed] = useState(false),
    [mobilePanel, setMobilePanel] = useState(false),
    [renaming, setRenaming] = useState(false),
    [saved, setSaved] = useState<"Saved" | "Saving…" | "Unsaved">("Saved"),
    [visibleControls, setVisibleControls] = useState(true),
    [clean, setClean] = useState(false),
    [showShortcuts, setShowShortcuts] = useState(false);
  const [supported, setSupported] = useState(true);
  const restored = useRef(false),
    hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    dialogTrigger = useRef<HTMLElement | null>(null),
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
  const [displayLink, setDisplayLink] = useState("");
  const words = useMemo(
    () => tokenize(script, settings.language),
    [script, settings.language],
  );
  const wordsRef = useRef(words);
  useLayoutEffect(() => {
    wordsRef.current = words;
  }, [words]);
  const setPlaybackStatus = useCallback((next: string) => {
    current.current.status = next;
    setStatus(next);
  }, []);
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
    setPlaybackStatus("Paused");
  }, [setPlaybackStatus]);
  const change = useCallback(
    (patch: Partial<Settings>) => {
      const next = safeSettings({ ...current.current.settings, ...patch });
      if (next.language !== current.current.settings.language) {
        // The token indices may change even if the script did not.
        const offset =
          wordsRef.current[current.current.position]?.start ??
          current.current.script.length;
        const nextWords = tokenize(current.current.script, next.language);
        wordsRef.current = nextWords;
        const index = nextWords.findIndex((w) => w.end > offset);
        setPositionNow(index < 0 ? nextWords.length : index);
        setHeard("");
      }
      current.current.settings = next;
      setSettings(next);
    },
    [setPositionNow],
  );
  const beginPlayback = useCallback(() => {
    current.current.count = 0;
    current.current.playing = true;
    setCount(0);
    setPlaying(true);
    if (current.current.settings.mode === "voice")
      speech.current?.resume(current.current.settings.language);
    else setPlaybackStatus("Auto-scrolling");
  }, [setPlaybackStatus]);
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
      setPlaybackStatus("Get ready");
    } else {
      beginPlayback();
    }
  }, [setPositionNow, beginPlayback, setPlaybackStatus]);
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
        setPlaybackStatus("Ready");
      } else if (
        action === "back" ||
        action === "forward" ||
        action === "previous" ||
        action === "next"
      ) {
        const target =
          action === "back"
            ? c.position - 1
            : action === "forward"
              ? c.position + 1
              : sentencePosition(
                  wordsRef.current,
                  c.position,
                  action === "next" ? 1 : -1,
                );
        setPositionNow(target);
        if (!c.playing && !c.count && wordsRef.current.length)
          setPlaybackStatus(
            c.position === wordsRef.current.length
              ? "Script complete"
              : c.position
                ? "Paused"
                : "Ready",
          );
        // Navigation invalidates the recognizer's interim-result anchor.
        if (
          c.playing &&
          c.position < wordsRef.current.length &&
          c.settings.mode === "voice"
        )
          speech.current?.start(c.settings.language);
      } else if (action === "mirror") change({ mirror: !c.settings.mirror });
      else if (action === "speed") change({ speed: Number(value) });
      else if (action === "fontSize") change({ fontSize: Number(value) });
      else if (action === "mode" && (value === "voice" || value === "auto")) {
        if (value === c.settings.mode) return;
        stop();
        setError("");
        setHeard("");
        setPlaybackStatus("Ready");
        change({ mode: value });
      }
    },
    [change, start, stop, setPositionNow, setPlaybackStatus],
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
      const saved = restoreWorkspace(localStorage.getItem(workspaceKey));
      if (saved) {
        setScript(saved.script);
        setTitle(saved.title);
        setSettings(saved.settings);
      }
    } catch {
      setSaved("Unsaved");
      setError(
        "Your saved workspace could not be restored. You can still start a new script.",
      );
    }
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
        status: setPlaybackStatus,
        fatal: (message) => {
          stop();
          setError(message);
        },
      });
    return () => speech.current?.stop();
  }, [setPositionNow, stop, setPlaybackStatus]);
  useEffect(() => {
    if (!ready) return;
    if (!restored.current) {
      restored.current = true;
      return;
    }
    setSaved("Saving…");
    const save = queueSave(
      { script, title, settings },
      (key, value) => localStorage.setItem(key, value),
      (ok) => {
        setSaved(ok ? "Saved" : "Unsaved");
        if (!ok)
          setError(
            "Browser storage is full or unavailable. Export your script before closing.",
          );
      },
    );
    const onHidden = () => {
      if (document.visibilityState === "hidden") save.flush();
    };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", save.flush);
    return () => {
      save.cancel();
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", save.flush);
    };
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
    if ((playing || count) && position >= words.length) {
      stop();
      setStatus("Script complete");
    }
  }, [position, playing, count, words.length, stop]);
  useEffect(() => {
    if (!playing || settings.mode !== "auto") return;
    let previous = performance.now(),
      credit = 0;
    const timer = setInterval(() => {
      if (!current.current.playing || current.current.settings.mode !== "auto")
        return;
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
  const fullscreen = useCallback(async () => {
    if (clean) {
      setClean(false);
      if (document.fullscreenElement)
        await document.exitFullscreen().catch(() => {});
    } else {
      setClean(true);
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        /* Inline presentation is available on mobile. */
      }
    }
  }, [clean]);
  const revealControls = useCallback(() => {
    clearTimeout(hideTimer.current);
    setVisibleControls(true);
    hideTimer.current = setTimeout(() => setVisibleControls(false), 2200);
  }, []);
  useEffect(() => {
    if (clean) revealControls();
    return () => clearTimeout(hideTimer.current);
  }, [clean, revealControls]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.isComposing ||
        showShortcuts ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (e.key === "Escape") {
        if (clean) void fullscreen();
        else setMobilePanel(false);
        return;
      }
      const target = e.target as HTMLElement;
      if (
        target.closest(
          'input,textarea,select,[contenteditable="true"],[role="slider"],[role="combobox"],[role="dialog"],[role="listbox"],[role="tablist"],[role="radiogroup"]',
        )
      )
        return;
      if (
        e.code === "Space" &&
        target.closest("button,a") &&
        target.matches(":focus-visible")
      )
        return;
      if (
        e.repeat &&
        (e.code === "Space" || ["m", "f"].includes(e.key.toLowerCase()))
      )
        return;
      const mapping: Record<string, Action> = {
        ArrowLeft: "back",
        ArrowRight: "forward",
        ArrowUp: "previous",
        ArrowDown: "next",
        Home: "reset",
      };
      if (e.code === "Space") {
        e.preventDefault();
        act(
          current.current.playing || current.current.count ? "pause" : "play",
        );
      } else if (mapping[e.key]) {
        e.preventDefault();
        act(mapping[e.key]);
      } else if (e.key.toLowerCase() === "m") act("mirror");
      else if (e.key.toLowerCase() === "f") void fullscreen();
      else if (e.key === "+" || e.key === "=")
        change({ fontSize: current.current.settings.fontSize + 2 });
      else if (e.key === "-")
        change({ fontSize: current.current.settings.fontSize - 2 });
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [act, change, showShortcuts, fullscreen, clean]);
  useEffect(() => {
    if (!playing) return;
    let lock: WakeLockSentinel | undefined;
    let disposed = false;
    const request = () => {
      if (document.visibilityState === "visible")
        navigator.wakeLock
          ?.request("screen")
          .then((l) => {
            if (!disposed && current.current.playing) lock = l;
            else void l.release();
          })
          .catch(() => {});
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      disposed = true;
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
    if (typeof BroadcastChannel === "undefined") return;
    displayId.current = randomId();
    // Refresh reconnects an existing display. A newly opened studio gets
    // its own channel even when the browser copied the opener's session.
    try {
      const previous = sessionStorage.getItem("teleflow.display");
      const nav = performance.getEntriesByType("navigation")[0] as
        PerformanceNavigationTiming | undefined;
      if (
        previous &&
        nav?.type === "reload" &&
        /^[a-f0-9-]{36}$/.test(previous)
      )
        displayId.current = previous;
      sessionStorage.setItem("teleflow.display", displayId.current);
    } catch {}
    setDisplayLink("/display/#" + displayId.current);
    const bc = new BroadcastChannel("teleflow-display-" + displayId.current);
    channel.current = bc;
    const send = () => bc.postMessage({ type: "state", ...current.current });
    bc.onmessage = (e) => {
      if (e.data?.type === "ready") send();
      if (e.data?.type === "action")
        actionRef.current(e.data.action, e.data.value);
    };
    const timer = setInterval(
      () =>
        bc.postMessage({
          type: "tick",
          position: current.current.position,
          playing: current.current.playing,
          count: current.current.count,
        }),
      1000,
    );
    return () => {
      clearInterval(timer);
      channel.current = null;
      bc.close();
    };
  }, []);
  useEffect(() => {
    channel.current?.postMessage({ type: "state", ...current.current });
  }, [script, settings]);
  useEffect(() => {
    channel.current?.postMessage({ type: "tick", position, playing, count });
  }, [position, playing, count]);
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
  const edit = (value: string, nextTitle?: string) => {
    stop();
    setScript(value);
    if (nextTitle !== undefined) setTitle(nextTitle);
    setHeard("");
    setPositionNow(0);
    setStatus("Ready");
  };
  const openShortcuts = () => {
    dialogTrigger.current = document.activeElement as HTMLElement;
    setShowShortcuts(true);
  };
  const popout = () => {
    popup.current = window.open(
      "/display/#" + displayId.current,
      "teleflow-" + displayId.current,
      "popup,width=1100,height=760",
    );
    if (!popup.current)
      setError(
        "Your browser blocked the pop-out. Allow pop-ups for Teleflow and try again.",
      );
  };
  const seek = (n: number) => {
    setPositionNow(n);
    if (playing && settings.mode === "voice" && n < words.length)
      speech.current?.start(settings.language);
    if (!playing && !count)
      setStatus(n >= words.length ? "Script complete" : n ? "Paused" : "Ready");
  };
  const running = playing || count > 0;
  const togglePlay = () => act(running ? "pause" : "play");
  const playLabel = count
    ? "Cancel countdown"
    : playing
      ? "Pause"
      : position && position < words.length
        ? "Resume"
        : "Start";
  const progress = words.length
    ? Math.floor((position / words.length) * 100)
    : 0;
  const message = error ? (
    <Notice dismiss={() => setError("")}>{error}</Notice>
  ) : null;
  const playButton = (
    <Tool
      variant="default"
      size="icon-lg"
      className="play-button"
      label={playLabel}
      shortcut="Space"
      disabled={!ready || !words.length}
      onClick={togglePlay}
    >
      {running ? (
        <Pause data-icon="inline-start" fill="currentColor" />
      ) : (
        <Play data-icon="inline-start" fill="currentColor" />
      )}
    </Tool>
  );

  return (
    <TooltipProvider delayDuration={350}>
      <main
        className={cn(
          "studio",
          clean && "clean",
          collapsed && "collapsed",
          mobilePanel && "panel-open",
        )}
      >
        <header className="topbar">
          <Brand />
          <Separator orientation="vertical" />
          <div className="project-name">
            {renaming ? (
              <Input
                aria-label="Script title"
                autoFocus
                maxLength={100}
                value={title}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setRenaming(false)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === "Escape")
                    e.currentTarget.blur();
                }}
              />
            ) : (
              <Button
                variant="ghost"
                size="sm"
                aria-label="Rename script"
                onClick={() => setRenaming(true)}
              >
                <span className="truncate">
                  {title.trim() || "Untitled script"}
                </span>
                <Pencil data-icon="inline-end" />
              </Button>
            )}
            <span
              className="save-state"
              title={saved === "Saved" ? "Saved on this device" : saved}
            >
              {saved === "Unsaved" ? (
                <CloudOff />
              ) : saved === "Saved" ? (
                <Check />
              ) : null}
              {saved}
            </span>
          </div>
          <div className="top-actions">
            <Tool
              className="keys"
              label="Keyboard shortcuts"
              onClick={openShortcuts}
            >
              <Keyboard data-icon="inline-start" />
            </Tool>
            <Separator orientation="vertical" />
            <PhoneRemote snapshot={snapshot} act={act} />
            <Button aria-label="Present" onClick={fullscreen}>
              <Maximize data-icon="inline-start" />
              <span>Present</span>
            </Button>
          </div>
        </header>
        <aside className="sidebar" aria-label="Script and display settings">
          <Button
            className="close-panel"
            size="icon-sm"
            variant="ghost"
            aria-label="Close settings"
            onClick={() => setMobilePanel(false)}
          >
            <X data-icon="inline-start" />
          </Button>
          <Inspector
            {...{ script, title, settings, supported, edit, change }}
            words={words.length}
            error={setError}
            setMode={(mode) => act("mode", mode)}
            restore={() => {
              stop();
              change(defaults);
              setStatus("Ready");
              setError("");
            }}
          />
        </aside>
        <section
          className="prompter"
          aria-label="Teleprompter"
          onPointerMove={clean ? revealControls : undefined}
          onPointerDown={clean ? revealControls : undefined}
        >
          <div className="reader-toolbar">
            <div className="tool-cluster">
              <Tool
                label={collapsed ? "Show sidebar" : "Hide sidebar"}
                className="desktop-panel"
                onClick={() => setCollapsed((v) => !v)}
              >
                <PanelLeft data-icon="inline-start" />
              </Tool>
              <Button
                variant="ghost"
                size="sm"
                className="mobile-panel"
                onClick={() => setMobilePanel(true)}
              >
                <PanelLeft data-icon="inline-start" />
                Script
              </Button>
              <Separator orientation="vertical" />
              <Badge
                variant="ghost"
                className="status"
                data-active={running}
                role="status"
              >
                <i className="led" />
                {!words.length ? "No script" : status}
              </Badge>
            </div>
            <div className="tool-cluster">
              <Button
                size="sm"
                variant="ghost"
                aria-label="Mirror display"
                aria-pressed={settings.mirror}
                onClick={() => act("mirror")}
              >
                <FlipHorizontal2 data-icon="inline-start" />
                <span>Mirror</span>
              </Button>
              <Separator orientation="vertical" />
              <Button size="sm" variant="ghost" asChild>
                <a
                  href={displayLink || undefined}
                  aria-label="Pop out"
                  target="_blank"
                  rel="noopener"
                  onClick={(e) => {
                    e.preventDefault();
                    if (!displayLink)
                      setError(
                        "This browser cannot connect to a second display.",
                      );
                    else popout();
                  }}
                >
                  <ExternalLink data-icon="inline-start" />
                  <span>Pop out</span>
                </a>
              </Button>
            </div>
          </div>
          <Reader
            {...{ script, settings, position, count }}
            tokens={words}
            onPosition={seek}
          />
          {settings.showRecognizedSpeech &&
            heard &&
            playing &&
            settings.mode === "voice" && (
              <div className="heard-caption" title={heard}>
                {heard}
              </div>
            )}
          <div className="timeline">
            <div className="timecode">
              <span>{timecode(position, settings.speed)}</span>
              <b>/</b>
              {timecode(words.length, settings.speed)}
            </div>
            <Slider
              aria-label="Script position"
              aria-valuetext={position + " of " + words.length + " words"}
              value={[position]}
              min={0}
              max={Math.max(1, words.length)}
              disabled={!words.length}
              onValueChange={([n]) => seek(n)}
            />
            <output>{progress}%</output>
          </div>
          <footer className="transport">
            <Button
              size="sm"
              variant="ghost"
              className="reset"
              aria-label="Reset to beginning"
              onClick={() => act("reset")}
            >
              <RotateCcw data-icon="inline-start" />
              <span>Reset</span>
            </Button>
            <div className="playback">
              <Tool
                label="Previous sentence"
                shortcut="↑"
                onClick={() => act("previous")}
              >
                <SkipBack data-icon="inline-start" fill="currentColor" />
              </Tool>
              <Tool
                label="Previous word"
                shortcut="←"
                onClick={() => act("back")}
              >
                <StepBack data-icon="inline-start" />
              </Tool>
              {playButton}
              <Tool
                label="Next word"
                shortcut="→"
                onClick={() => act("forward")}
              >
                <StepForward data-icon="inline-start" />
              </Tool>
              <Tool
                label="Next sentence"
                shortcut="↓"
                onClick={() => act("next")}
              >
                <SkipForward data-icon="inline-start" fill="currentColor" />
              </Tool>
            </div>
            <div className="font-stepper">
              <Type aria-hidden="true" />
              <Tool
                label="Decrease font size"
                shortcut="−"
                size="icon-sm"
                disabled={settings.fontSize <= 24}
                onClick={() => change({ fontSize: settings.fontSize - 2 })}
              >
                <Minus data-icon="inline-start" />
              </Tool>
              <output>
                {settings.fontSize}
                <small>px</small>
              </output>
              <Tool
                label="Increase font size"
                shortcut="+"
                size="icon-sm"
                disabled={settings.fontSize >= 96}
                onClick={() => change({ fontSize: settings.fontSize + 2 })}
              >
                <Plus data-icon="inline-start" />
              </Tool>
            </div>
          </footer>
          {clean && (
            <div
              className="presentation-controls"
              data-visible={visibleControls || !running}
            >
              {playButton}
              <Button
                variant="secondary"
                aria-label="Exit presentation"
                onClick={fullscreen}
              >
                <Minimize data-icon="inline-start" />
                Exit
              </Button>
            </div>
          )}
        </section>
        {error && !showShortcuts && (
          <div className="studio-message">{message}</div>
        )}
        <Dialog open={showShortcuts} onOpenChange={setShowShortcuts}>
          <DialogContent
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              dialogTrigger.current?.focus();
            }}
          >
            <Shortcuts />
            {message}
          </DialogContent>
        </Dialog>
      </main>
    </TooltipProvider>
  );
}
