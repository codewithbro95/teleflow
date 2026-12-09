"use client";
/* Initial connection errors are derived from the browser URL on mount. */
/* eslint-disable react-hooks/set-state-in-effect */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  StepBack,
  StepForward,
  SkipBack,
  SkipForward,
  RotateCcw,
  FlipHorizontal2,
  Smartphone,
  Minus,
  Plus,
  Gauge,
  LockKeyhole,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { FieldGroup } from "@/components/ui/field";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyMedia,
  EmptyDescription,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { Brand, ModePicker, Range, Notice } from "../controls";
import { PhoneLink, isUpdate, pairingHelp } from "@/lib/phone";
import { PairCode } from "../pair-code";
import type { Action, Snapshot } from "@/lib/model";
export default function Remote() {
  const [offer, setOffer] = useState<string | null>(null);
  useEffect(() => {
    const readOffer = () => setOffer(location.hash.slice(1));
    readOffer();
    window.addEventListener("hashchange", readOffer);
    return () => window.removeEventListener("hashchange", readOffer);
  }, []);
  // Scanning a second code can reuse this tab. Tear down the old peer and
  // all its timers before processing the next invitation, without a reload.
  return <RemoteSession key={offer} offer={offer} />;
}

function RemoteSession({ offer }: { offer: string | null }) {
  const [state, setState] = useState<Snapshot | null>(null),
    [online, setOnline] = useState(false),
    [commandError, setCommandError] = useState(""),
    [error, setError] = useState(""),
    [reply, setReply] = useState(""),
    [pending, setPending] = useState(false),
    [speed, setSpeed] = useState(140);
  const link = useRef<PhoneLink | null>(null);
  const dragging = useRef(false);
  const last = useRef({ received: 0, at: 0, seq: 0, pending: 0 });
  useEffect(() => {
    if (offer === null) return;
    if (!offer.startsWith("tf1.o.")) {
      setError(
        "Open Phone remote in the studio and scan its QR code with this phone.",
      );
      return;
    }
    const sessionState = last.current;
    let active = true;
    let session: PhoneLink;
    function ended(message: string) {
      if (!active) return;
      setReply("");
      setOnline(false);
      setState(null);
      setError(message);
      sessionState.pending = 0;
      setPending(false);
      link.current = null;
    }
    try {
      session = new PhoneLink(
        (status) => {
          if (!active) return;
          if (status === "ended")
            ended(
              sessionState.received
                ? "Session ended. Scan a new code in the studio to reconnect."
                : pairingHelp,
            );
          if (status === "interrupted") setOnline(false);
        },
        (message) => {
          if (!active || !isUpdate(message)) return;
          sessionState.at = message.at;
          sessionState.received = Date.now();
          setState(message.state);
          setError("");
          setReply("");
          setOnline(true);
          if (message.ack >= sessionState.seq) {
            sessionState.pending = 0;
            setPending(false);
          }
          if (!sessionState.pending && !dragging.current)
            setSpeed(message.state.speed);
        },
      );
      link.current = session;
    } catch (e) {
      ended(e instanceof Error ? e.message : pairingHelp);
      return;
    }
    void session
      .reply(offer)
      .then((code) => {
        if (active && !sessionState.received) setReply(code);
      })
      .catch((e) => {
        if (!active) return;
        session.close();
        ended(e instanceof Error ? e.message : pairingHelp);
      });
    const timer = setInterval(() => {
      if (!link.current) return;
      const now = Date.now();
      if (sessionState.received && now - sessionState.received > 4500)
        setOnline(false);
      if (sessionState.pending && now - sessionState.pending > 5000) {
        sessionState.pending = 0;
        setPending(false);
        setCommandError(
          "The studio did not confirm this control. Check its position before trying again.",
        );
      }
    }, 500);
    const leave = () => {
      session.close();
      ended("Session closed. Scan a new studio code to reconnect.");
    };
    window.addEventListener("pagehide", leave);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("pagehide", leave);
      session.close();
      link.current = null;
    };
  }, [offer]);
  const send = useCallback(
    (action: Action, value?: unknown) => {
      const current = last.current;
      if (!online || current.pending) return;
      const now = Date.now();
      if (
        now - current.received > 4500 ||
        !link.current?.send({
          seq: ++current.seq,
          at: current.at,
          action,
          value,
        })
      ) {
        setOnline(false);
        return;
      }
      current.pending = now;
      setPending(true);
      setCommandError("");
      navigator.vibrate?.(12);
    },
    [online],
  );
  const loading = !error && !reply;
  const progress = state?.total
    ? Math.floor((state.position / state.total) * 100)
    : 0;
  const disabled = !online || pending;
  const running = state?.playing || !!state?.countdown;
  return (
    <main className="remote-page">
      <header>
        <Link href="/">
          <Brand />
        </Link>
        <Badge variant="outline">
          <Smartphone />
          Remote
        </Badge>
      </header>
      {reply && !state ? (
        <section className="remote-content remote-reply">
          <h1>Show this code to the studio</h1>
          <p>
            On your computer, choose <strong>Scan phone reply</strong> and hold
            this screen up to its camera. Keep both devices on the same Wi-Fi.
          </p>
          <PairCode key={reply} value={reply} label="Phone reply" />
          <p>
            No camera? Copy the reply to your computer and choose{" "}
            <strong>Paste reply</strong> in the studio.
          </p>
        </section>
      ) : !state ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              {loading ? <Spinner /> : <Smartphone />}
            </EmptyMedia>
            <EmptyTitle>
              {loading ? "Preparing reply…" : "Connect your phone"}
            </EmptyTitle>
            <EmptyDescription>
              {error || "Keep the studio open while connecting."}
            </EmptyDescription>
          </EmptyHeader>
          {!loading && (
            <Button asChild variant="outline">
              <Link href="/">Open studio</Link>
            </Button>
          )}
        </Empty>
      ) : (
        <section className="remote-content" aria-label="Remote controls">
          <div className="remote-readout">
            <div className="connection" data-connected={online} role="status">
              <i />
              {online ? "Connected" : "Studio offline"}
            </div>
            <div className="remote-status">
              <h1>
                {state.countdown
                  ? "Starting in " + state.countdown
                  : state.status}
              </h1>
              <output>{progress}%</output>
            </div>
            <Progress aria-label="Script progress" value={progress} />
            <div className="remote-meta">
              <span>
                {state.position} of {state.total} words
              </span>
              <span>
                {state.mode === "voice" ? "Voice follow" : state.speed + " wpm"}
              </span>
            </div>
          </div>
          {(error || commandError) && (
            <Notice dismiss={error ? undefined : () => setCommandError("")}>
              {error || commandError}
            </Notice>
          )}
          <Button
            className="remote-play"
            size="lg"
            disabled={disabled || !state.total}
            onClick={() => send(running ? "pause" : "play")}
          >
            {running ? (
              <Pause data-icon="inline-start" fill="currentColor" />
            ) : (
              <Play data-icon="inline-start" fill="currentColor" />
            )}
            {state.countdown
              ? "Cancel countdown"
              : state.playing
                ? "Pause"
                : state.position && state.position < state.total
                  ? "Resume"
                  : "Start"}
          </Button>
          <div className="remote-nav">
            <Button
              variant="outline"
              aria-label="Previous sentence"
              disabled={disabled}
              onClick={() => send("previous")}
            >
              <SkipBack data-icon="inline-start" />
              Sentence
            </Button>
            <Button
              variant="outline"
              aria-label="Previous word"
              disabled={disabled}
              onClick={() => send("back")}
            >
              <StepBack data-icon="inline-start" />
              Word
            </Button>
            <Button
              variant="outline"
              aria-label="Next word"
              disabled={disabled}
              onClick={() => send("forward")}
            >
              <StepForward data-icon="inline-start" />
              Word
            </Button>
            <Button
              variant="outline"
              aria-label="Next sentence"
              disabled={disabled}
              onClick={() => send("next")}
            >
              <SkipForward data-icon="inline-start" />
              Sentence
            </Button>
          </div>
          <div className="remote-options">
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() => send("reset")}
            >
              <RotateCcw data-icon="inline-start" />
              Reset
            </Button>
            <Button
              variant="outline"
              aria-pressed={state.mirror}
              disabled={disabled}
              onClick={() => send("mirror")}
            >
              <FlipHorizontal2 data-icon="inline-start" />
              Mirror
            </Button>
          </div>
          <FieldGroup className="remote-settings">
            <ModePicker
              mode={state.mode}
              disabled={disabled}
              onMode={(mode) => send("mode", mode)}
            />
            {state.mode === "auto" && (
              <div
                onPointerDown={() => {
                  dragging.current = true;
                }}
                onPointerUp={() => {
                  dragging.current = false;
                }}
                onPointerCancel={() => {
                  dragging.current = false;
                }}
              >
                <Range
                  label="Reading speed"
                  icon={<Gauge />}
                  value={speed}
                  unit="wpm"
                  min={30}
                  max={300}
                  disabled={disabled}
                  onChange={setSpeed}
                  onCommit={(n) => send("speed", n)}
                />
              </div>
            )}
            <div className="remote-type">
              <span>Font size</span>
              <Button
                size="icon-lg"
                variant="outline"
                aria-label="Smaller text"
                disabled={disabled || state.fontSize <= 24}
                onClick={() =>
                  send("fontSize", Math.max(24, state.fontSize - 2))
                }
              >
                <Minus data-icon="inline-start" />
              </Button>
              <output>{state.fontSize} px</output>
              <Button
                size="icon-lg"
                variant="outline"
                aria-label="Larger text"
                disabled={disabled || state.fontSize >= 96}
                onClick={() =>
                  send("fontSize", Math.min(96, state.fontSize + 2))
                }
              >
                <Plus data-icon="inline-start" />
              </Button>
            </div>
          </FieldGroup>
          <p className="remote-note">
            <LockKeyhole />
            Your script stays in the studio.
          </p>
        </section>
      )}
    </main>
  );
}
