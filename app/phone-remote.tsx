"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, ClipboardPaste, Smartphone, Unplug, Wifi } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Notice } from "./controls";
import { PairCode } from "./pair-code";
import {
  isControl,
  PhoneLink,
  pairingHelp,
  type LinkStatus,
} from "@/lib/phone";
import type { Action, Snapshot } from "@/lib/model";

type Step = "creating" | "offer" | "scan" | "paste" | "connecting" | LinkStatus;
export function PhoneRemote({
  snapshot,
  act,
}: {
  snapshot: () => Snapshot;
  act: (action: Action, value?: unknown) => void;
}) {
  const link = useRef<PhoneLink | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("creating");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [reply, setReply] = useState("");
  const ack = useRef(0);
  const connected = step === "connected" || step === "interrupted";
  useEffect(() => {
    const end = () => {
      link.current?.close();
      link.current = null;
    };
    const leave = () => {
      end();
      setOpen(false);
      setStep("ended");
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      end();
    };
  }, []);
  useEffect(() => {
    if (step !== "connected") return;
    let last = "",
      sent = 0;
    const publish = () => {
      const state = snapshot();
      const next = JSON.stringify(state);
      const at = Date.now();
      if (last === next && at - sent < 1000) return;
      if (link.current?.send({ state, at, ack: ack.current })) {
        last = next;
        sent = at;
      }
    };
    publish();
    const timer = setInterval(publish, 80);
    return () => clearInterval(timer);
  }, [step, snapshot]);

  async function create() {
    link.current?.close();
    link.current = null;
    setStep("creating");
    setError("");
    setReply("");
    setUrl("");
    ack.current = 0;
    let session: PhoneLink | undefined;
    try {
      session = new PhoneLink(
        (status) => {
          if (link.current !== session) return;
          setStep(status);
          if (status === "ended") {
            setError(
              ack.current
                ? "Phone disconnected. Pair again to resume control."
                : pairingHelp,
            );
            link.current = null;
          }
        },
        (message) => {
          if (
            link.current !== session ||
            !isControl(message) ||
            message.seq <= ack.current
          )
            return;
          // The phone echoes the studio clock. Ignore stale controls after sleep.
          if (Math.abs(Date.now() - message.at) > 5000) return;
          ack.current = message.seq;
          act(message.action, message.value);
          session?.send({
            state: snapshot(),
            ack: ack.current,
            at: Date.now(),
          });
        },
      );
      link.current = session;
      const offer = await session.offer();
      if (link.current !== session) return;
      setUrl(location.origin + "/remote/#" + offer);
      setStep("offer");
    } catch (e) {
      if (session && link.current !== session) return;
      session?.close();
      link.current = null;
      setStep("ended");
      setError(e instanceof Error ? e.message : pairingHelp);
    }
  }
  function changeOpen(next: boolean) {
    setOpen(next);
    if (next && !link.current) void create();
    if (!next && !connected) {
      link.current?.close();
      link.current = null;
      setUrl("");
      setReply("");
    }
  }
  async function accept(value: string) {
    const session = link.current;
    if (!session) return;
    setStep("connecting");
    setError("");
    try {
      await session.accept(value);
    } catch (e) {
      if (link.current !== session) return;
      setError(
        e instanceof Error ? e.message : "Check the reply code and try again.",
      );
      setStep("paste");
    }
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" aria-label="Phone remote">
          <Smartphone data-icon="inline-start" />
          <span>Phone remote</span>
          {step === "connected" && <i className="led" aria-label="Connected" />}
        </Button>
      </DialogTrigger>
      <DialogContent className="phone-dialog">
        <DialogHeader>
          <DialogTitle>
            <Smartphone />
            Phone remote
          </DialogTitle>
          <DialogDescription>
            {connected
              ? "Keep both tabs open. Closing this dialog leaves the remote connected."
              : step === "scan"
                ? "Hold the reply QR code on your phone in front of this computer’s camera."
                : step === "paste"
                  ? "Copy the reply code from your phone and paste it here."
                  : step === "ended"
                    ? "Pair again to start a new connection."
                    : step === "connecting"
                      ? "Establishing a direct connection to your phone…"
                      : "Use the same Wi-Fi on both devices. Scan this code with your phone, then scan its reply here."}
          </DialogDescription>
        </DialogHeader>
        {step === "offer" && (
          <>
            <PairCode key={url} value={url} label="Remote link" />
            {["127.0.0.1", "localhost", "[::1]"].includes(
              location.hostname,
            ) && (
              <Notice>
                Local preview only. Open the deployed studio on this computer to
                pair a separate phone.
              </Notice>
            )}
            <div className="pair-actions">
              <Button size="lg" onClick={() => setStep("scan")}>
                <Camera data-icon="inline-start" />
                Scan phone reply
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => setStep("paste")}
              >
                <ClipboardPaste data-icon="inline-start" />
                Paste reply
              </Button>
            </div>
          </>
        )}
        {step === "scan" && (
          <Scanner
            onCode={accept}
            onError={(message) => {
              setError(message);
              setStep("paste");
            }}
          />
        )}
        {step === "paste" && (
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void accept(reply);
            }}
          >
            <Field>
              <FieldLabel htmlFor="phone-reply">Phone reply code</FieldLabel>
              <Input
                id="phone-reply"
                placeholder="tf1.a.…"
                autoComplete="off"
                spellCheck={false}
                maxLength={3000}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
            </Field>
            <Button type="submit" disabled={!reply.trim()}>
              Connect phone
            </Button>
          </form>
        )}
        {(step === "scan" || step === "paste") && (
          <div className="pair-actions">
            <Button
              variant="ghost"
              onClick={() => {
                setError("");
                setStep("offer");
              }}
            >
              Show studio code
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setError("");
                setStep(step === "scan" ? "paste" : "scan");
              }}
            >
              {step === "scan" ? "Paste reply" : "Scan phone reply"}
            </Button>
          </div>
        )}
        {(step === "creating" || step === "connecting") && (
          <div role="status" className="pair-status">
            <Spinner />
            {step === "creating" ? "Preparing studio code…" : "Connecting…"}
          </div>
        )}
        {connected && (
          <>
            <div className="pair-status" role="status">
              <Wifi />
              {step === "connected" ? "Phone connected" : "Reconnecting…"}
            </div>
            <div className="pair-actions">
              <Button onClick={() => changeOpen(false)}>Done</Button>
              <Button
                variant="outline"
                onClick={() => {
                  link.current?.close();
                  link.current = null;
                  setStep("ended");
                  setOpen(false);
                }}
              >
                <Unplug data-icon="inline-start" />
                Disconnect
              </Button>
            </div>
          </>
        )}
        {error && <Notice>{error}</Notice>}
        {step === "ended" && <Button onClick={create}>New pairing code</Button>}
      </DialogContent>
    </Dialog>
  );
}

function Scanner({
  onCode,
  onError,
}: {
  onCode: (value: string) => void;
  onError: (message: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  // Keep the camera running through studio re-renders during playback.
  const handlers = useRef({ onCode, onError });
  useEffect(() => {
    handlers.current = { onCode, onError };
  });
  useEffect(() => {
    let disposed = false,
      stream: MediaStream | undefined,
      timer: ReturnType<typeof setTimeout>;
    const stop = () => {
      disposed = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
    async function scan() {
      const player = video.current;
      if (!player) return;
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (disposed) {
        stop();
        return;
      }
      player.srcObject = stream;
      await player.play();
      const { default: read } = await import("jsqr");
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw Error();
      const poll = () => {
        if (disposed) return;
        if (player.readyState >= 2 && player.videoWidth && player.videoHeight) {
          const side = Math.min(player.videoWidth, player.videoHeight);
          canvas.width = canvas.height = Math.min(900, side);
          context.drawImage(
            player,
            (player.videoWidth - side) / 2,
            (player.videoHeight - side) / 2,
            side,
            side,
            0,
            0,
            canvas.width,
            canvas.height,
          );
          const frame = context.getImageData(0, 0, canvas.width, canvas.height);
          const result = read(frame.data, frame.width, frame.height, {
            inversionAttempts: "dontInvert",
          });
          if (result?.data.startsWith("tf1.a.")) {
            stop();
            handlers.current.onCode(result.data);
            return;
          }
        }
        timer = setTimeout(poll, 160);
      };
      poll();
    }
    void scan().catch(() => {
      if (!disposed) {
        stop();
        handlers.current.onError(
          "Camera unavailable. Allow camera access or paste the phone’s reply code.",
        );
      }
    });
    return stop;
  }, []);
  return (
    <video
      className="reply-camera"
      ref={video}
      aria-label="Scan reply code"
      muted
      playsInline
      autoPlay
    />
  );
}
