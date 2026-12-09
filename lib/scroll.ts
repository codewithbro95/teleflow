type FrameClock = {
  now(): number;
  request(callback: (time: number) => void): number;
  cancel(id: number): void;
};

// Native smooth scroll restarts its easing on every word, even within the same
// line. Keep one target per line and finish catching up within 120 ms.
export class ScrollFollower {
  private frame: number | undefined;
  private target = NaN;
  constructor(
    private viewport: { scrollTop: number },
    private clock: FrameClock = {
      now: () => performance.now(),
      request: (callback) => requestAnimationFrame(callback),
      cancel: (id) => cancelAnimationFrame(id),
    },
  ) {}
  move(top: number, instant = false) {
    const target = Math.max(0, top);
    if (
      !instant &&
      Math.abs(target - this.target) < 0.5 &&
      (this.frame !== undefined ||
        Math.abs(this.viewport.scrollTop - target) < 0.5)
    )
      return;
    this.stop();
    this.target = target;
    const from = this.viewport.scrollTop;
    if (instant || Math.abs(target - from) < 0.5) {
      this.viewport.scrollTop = target;
      return;
    }
    const started = this.clock.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / 120);
      this.viewport.scrollTop =
        from + (target - from) * (1 - (1 - progress) ** 3);
      this.frame = progress < 1 ? this.clock.request(tick) : undefined;
    };
    this.frame = this.clock.request(tick);
  }
  stop() {
    if (this.frame !== undefined) this.clock.cancel(this.frame);
    this.frame = undefined;
  }
}
