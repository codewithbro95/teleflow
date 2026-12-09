"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { tokenize } from "@/lib/tracking";
import { ScrollFollower } from "@/lib/scroll";
import type { Settings } from "@/lib/model";
export function Reader({
  script,
  settings,
  position,
  count = 0,
  onPosition,
}: {
  script: string;
  settings: Settings;
  position: number;
  count?: number;
  onPosition?: (p: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null),
    active = useRef<HTMLSpanElement>(null),
    follower = useRef<ScrollFollower | null>(null);
  const words = useMemo(
    () => tokenize(script, settings.language),
    [script, settings.language],
  );
  const move = useCallback(() => {
    const el = container.current;
    if (!el) return;
    if (!follower.current) follower.current = new ScrollFollower(el);
    if (el.firstElementChild)
      (el.firstElementChild as HTMLElement).style.paddingTop =
        (el.clientHeight * settings.line) / 100 + "px";
    if (!active.current) {
      follower.current.move(0, true);
      return;
    }
    const rect = active.current.getBoundingClientRect(),
      outer = el.getBoundingClientRect();
    const target =
      el.scrollTop +
      rect.top -
      outer.top -
      (el.clientHeight * settings.line) / 100;
    follower.current.move(
      target,
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }, [settings.line]);
  useLayoutEffect(move, [
    move,
    position,
    script,
    settings.fontSize,
    settings.width,
    settings.font,
    settings.lineHeight,
    settings.language,
  ]);
  useEffect(() => {
    const observer = new ResizeObserver(move);
    if (container.current) observer.observe(container.current);
    return () => {
      observer.disconnect();
      follower.current?.stop();
    };
  }, [move]);
  const fonts: Record<string, string> = {
    sans: "Inter, ui-sans-serif, system-ui, sans-serif",
    serif: "Georgia, serif",
    mono: "ui-monospace, monospace",
    verdana: "Verdana, sans-serif",
  };
  const focus = Math.min(position, words.length - 1);
  const activeSentence = words[focus]?.sentence;
  const opacity = (index: number) => {
    const distance = index - focus;
    if (words[index].sentence !== activeSentence) return 0.16;
    // A soft phrase-sized pool of light follows the voice, fading at both edges.
    if (distance < -3) return Math.max(0.2, 1 - (-distance - 3) * 0.14);
    if (distance <= 3) return 1;
    return Math.max(0.26, 1 - (distance - 3) * 0.1);
  };
  return (
    <div
      className="reader-shell"
      style={
        {
          background: settings.background,
          color: settings.color,
          "--highlight": settings.highlight,
          "--reading-line": settings.line + "%",
        } as React.CSSProperties
      }
    >
      <div className="reading-guide" aria-hidden="true">
        <span />
      </div>
      <div
        className="reader-scroll"
        ref={container}
        data-testid="reader-scroll"
      >
        <div
          className={`reader-text ${settings.mirror ? "mirrored" : ""}`}
          style={{
            fontSize: settings.fontSize,
            fontFamily: fonts[settings.font],
            lineHeight: settings.lineHeight,
            width: settings.width + "%",
          }}
          dir="auto"
          data-testid="reader-text"
        >
          {words.length ? (
            words.map((w, i) => (
              <span key={w.start}>
                <span style={{ opacity: opacity(i) }}>
                  {script.slice(i === 0 ? 0 : words[i - 1].end, w.start)}
                </span>
                <span
                  ref={
                    i === Math.min(position, words.length - 1)
                      ? active
                      : undefined
                  }
                  data-word={i}
                  data-current={
                    i === Math.min(position, words.length - 1)
                      ? "true"
                      : undefined
                  }
                  className="word"
                  style={{ opacity: opacity(i) }}
                  onClick={() => onPosition?.(i)}
                >
                  {script.slice(w.start, w.end)}
                </span>
                <span style={{ opacity: opacity(i) }}>
                  {i === words.length - 1 ? script.slice(w.end) : ""}
                </span>
              </span>
            ))
          ) : (
            <div className="empty-script">
              Your next great take starts here.
              <small>Add a script to begin.</small>
            </div>
          )}
        </div>
      </div>
      {count > 0 && (
        <div className="countdown-overlay" role="status">
          <span>{count}</span>
          <small>Take a breath. You’ve got this.</small>
        </div>
      )}
    </div>
  );
}
