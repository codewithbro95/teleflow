// One request at a time, including after visibility/network recovery. Returning
// true publishes a command acknowledgement immediately instead of waiting a tick.
export function startPolling(
  run: (signal: AbortSignal) => Promise<boolean | void>,
  onError: (error: unknown) => void,
  interval: number,
) {
  const lifecycle = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let wakeRequested = false;
  let failures = 0;
  const poll = async () => {
    if (lifecycle.signal.aborted) return;
    if (running) {
      wakeRequested = true;
      return;
    }
    running = true;
    wakeRequested = false;
    let immediate = false;
    try {
      immediate = (await run(lifecycle.signal)) === true;
      failures = 0;
    } catch (error) {
      if (!lifecycle.signal.aborted) onError(error);
      failures++;
    } finally {
      running = false;
      if (!lifecycle.signal.aborted)
        timer = setTimeout(
          poll,
          immediate || wakeRequested
            ? 0
            : Math.min(interval * 2 ** Math.min(failures, 5), 5000),
        );
    }
  };
  void poll();
  return {
    wake() {
      clearTimeout(timer);
      void poll();
    },
    stop() {
      lifecycle.abort();
      clearTimeout(timer);
    },
  };
}
