export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<{
          isFinal: boolean;
          [index: number]: { transcript: string };
        }>;
      }) => void)
    | null;
  start(): void;
  abort(): void;
}
export type RecognitionConstructor = new () => Recognition;
export function speechConstructor(): RecognitionConstructor | undefined {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}
export class SpeechController {
  private recognition: Recognition | null = null;
  private wanted = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private language = "";
  private anchors = new Map<number, number>();
  constructor(
    private Constructor: RecognitionConstructor,
    private callbacks: {
      position(): number;
      transcript(text: string, anchor: number): void;
      status(status: string): void;
      fatal(message: string): void;
    },
  ) {}
  // Starting playback must work even if React batches pause and play together.
  // Repeated synchronization with the same active session is harmless.
  resume(language: string) {
    if (!this.wanted || this.language !== language) this.start(language);
  }
  start(language: string) {
    this.stop();
    this.language = language;
    this.wanted = true;
    this.failures = 0;
    const launch = () => {
      if (!this.wanted) return;
      this.anchors.clear();
      let r: Recognition;
      try {
        r = new this.Constructor();
      } catch {
        this.stop();
        this.callbacks.fatal(
          "Voice recognition is unavailable. Try auto-scroll or another browser.",
        );
        return;
      }
      this.recognition = r;
      r.lang = language;
      r.continuous = true;
      r.interimResults = true;
      r.maxAlternatives = 1;
      const alive = () => this.wanted && this.recognition === r;
      const arm = () => {
        clearTimeout(this.watchdog);
        this.watchdog = setTimeout(() => {
          if (alive()) {
            restart();
          }
        }, 65000);
      };
      const restart = () => {
        if (!alive()) return;
        this.recognition = null;
        // An abort may synchronously emit error/end or throw on an ended session.
        try {
          r.abort();
        } catch {}
        clearTimeout(this.watchdog);
        this.callbacks.status("Reconnecting microphone…");
        this.timer = setTimeout(
          launch,
          Math.min(500 * 2 ** this.failures, 8000),
        );
      };
      let started = false;
      r.onstart = () => {
        started = true;
        if (alive()) {
          this.callbacks.status("Listening");
          arm();
        }
      };
      r.onresult = (e) => {
        if (!alive()) return;
        this.failures = 0;
        arm();
        this.callbacks.status("Listening");
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (!this.anchors.has(i))
            this.anchors.set(i, this.callbacks.position());
          this.callbacks.transcript(
            e.results[i][0].transcript,
            this.anchors.get(i)!,
          );
        }
      };
      r.onerror = (e) => {
        if (!alive()) return;
        const fatal: Record<string, string> = {
          "not-allowed":
            "Microphone access was denied. Allow the microphone in your browser’s site settings, then try again.",
          "service-not-allowed":
            "Voice recognition is unavailable in this browser. Try desktop Chrome, or use auto-scroll.",
          "audio-capture":
            "No microphone is available. Connect a microphone and try again.",
          "language-not-supported":
            "This recognition language is unavailable. Choose another language.",
        };
        if (fatal[e.error]) {
          this.stop();
          this.callbacks.fatal(fatal[e.error]);
          return;
        }
        if (e.error !== "no-speech" && e.error !== "aborted") this.failures++;
        if (this.failures >= 6) {
          this.stop();
          this.callbacks.fatal(
            "Voice recognition could not connect. Check your internet connection and try again.",
          );
          return;
        }
        restart();
      };
      r.onend = restart;
      try {
        this.callbacks.status("Connecting microphone…");
        r.start();
        if (!alive()) return;
        clearTimeout(this.watchdog);
        this.watchdog = setTimeout(
          () => {
            if (!alive()) return;
            if (started) {
              restart();
              return;
            }
            this.failures++;
            if (this.failures >= 6) {
              this.stop();
              this.callbacks.fatal(
                "The speech service did not respond. Try desktop Chrome and check microphone permissions.",
              );
            } else {
              restart();
            }
          },
          started ? 65000 : 10000,
        );
      } catch {
        this.failures++;
        if (this.failures >= 6) {
          this.stop();
          this.callbacks.fatal(
            "Could not start voice recognition. Try desktop Chrome.",
          );
        } else restart();
      }
    };
    launch();
  }
  stop() {
    this.wanted = false;
    clearTimeout(this.timer);
    clearTimeout(this.watchdog);
    const r = this.recognition;
    this.recognition = null;
    if (r) {
      r.onend = null;
      r.onerror = null;
      r.onresult = null;
      r.onstart = null;
      try {
        r.abort();
      } catch {}
    }
  }
}
