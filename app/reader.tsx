"use client";
import {
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
} from "react";
import { FileText } from "lucide-react";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyMedia,
} from "@/components/ui/empty";
import { tokenize, type Word } from "@/lib/tracking";
import { ScrollFollower } from "@/lib/scroll";
import { cn } from "@/lib/utils";
import type { Settings } from "@/lib/model";

const fonts: Record<string, string> = {
  sans: "Geist, system-ui, sans-serif",
  serif: "Georgia, serif",
  mono: "Geist Mono, ui-monospace, monospace",
  verdana: "Verdana, sans-serif",
};

const chunkSize = 128;
const trailingPunctuation = /^[.,!?;:…’”"。！？،؟।)\]]+/u;
// Only repaint chunks near the cue. Long scripts keep their line wrapping and
// native scrolling without recreating every word on each playback tick.
const WordChunk = memo(function WordChunk({
  script,
  words,
  start,
  focus,
}: {
  script: string;
  words: Word[];
  start: number;
  focus: number;
}) {
  return (
    <>
      {words.slice(start, start + chunkSize).map((w, offset) => {
        const i = start + offset;
        const distance = i - focus;
        const activeSentence = words[focus]?.sentence === w.sentence;
        const opacity = activeSentence
          ? Math.max(
              distance < 0 ? 0.34 : 0.55,
              1 - Math.max(0, Math.abs(distance) - 4) * 0.065,
            )
          : distance < 0
            ? 0.3
            : 0.54;
        const gap = script.slice(words[i - 1]?.end ?? 0, w.start);
        const rest = script.slice(w.end, words[i + 1]?.start ?? script.length);
        // Keep trailing punctuation at the brightness of the spoken word.
        const punctuation = words[i + 1]
          ? (rest.match(trailingPunctuation)?.[0] ?? "")
          : rest;
        const prefix = i ? gap.replace(trailingPunctuation, "") : gap;
        return (
          <span key={w.start} style={{ opacity }} className="word-wrap">
            {/\n\s*\n/.test(prefix) ? (
              <>
                <span className="paragraph-break" />
                {prefix.trimStart()}
              </>
            ) : (
              prefix
            )}
            <span
              data-word={i}
              data-current={i === focus || undefined}
              className="word"
            >
              {w.text}
              {punctuation}
            </span>
          </span>
        );
      })}
    </>
  );
});

export function Reader({
  script,
  settings,
  position,
  count = 0,
  onPosition,
  tokens,
}: {
  script: string;
  settings: Settings;
  position: number;
  count?: number;
  onPosition?: (p: number) => void;
  tokens?: Word[];
}) {
  const container = useRef<HTMLDivElement>(null);
  const follower = useRef<ScrollFollower | null>(null);
  const words = useMemo(
    () => tokens ?? tokenize(script, settings.language),
    [script, settings.language, tokens],
  );
  const hasWords = words.length > 0;
  const focus = Math.max(0, Math.min(position, words.length - 1));
  const move = useCallback(
    (instant = false) => {
      const el = container.current;
      if (!el) return;
      const target = el.querySelector<HTMLElement>("[data-current]");
      if (!target) return;
      if (!follower.current) follower.current = new ScrollFollower(el);
      const rect = target.getBoundingClientRect();
      const top =
        el.scrollTop +
        rect.top +
        rect.height / 2 -
        el.getBoundingClientRect().top -
        (el.clientHeight * settings.line) / 100;
      follower.current.move(
        top,
        instant ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    },
    [settings.line],
  );
  useLayoutEffect(() => {
    move();
  }, [
    move,
    focus,
    script,
    settings.fontSize,
    settings.width,
    settings.font,
    settings.lineHeight,
    settings.language,
  ]);
  useLayoutEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(() => move(true));
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      observer.disconnect();
      follower.current?.stop();
      follower.current = null;
    };
  }, [move, hasWords]);
  return (
    <div
      className="reader-shell"
      style={
        {
          background: settings.background,
          color: settings.color,
          "--highlight": settings.highlight,
          "--reading-line": settings.line + "%",
          "--cue-padding": settings.line + "cqh",
          "--prompt-size": settings.fontSize + "px",
          "--leading": settings.lineHeight,
        } as CSSProperties
      }
    >
      {words.length ? (
        <>
          <div className="reading-guide" aria-hidden="true" />
          <div
            className="reader-scroll"
            ref={container}
            data-testid="reader-scroll"
            onClick={
              onPosition
                ? (event) => {
                    const w = (event.target as Element).closest<HTMLElement>(
                      "[data-word]",
                    );
                    if (w) {
                      onPosition(Number(w.dataset.word));
                      move();
                    }
                  }
                : undefined
            }
          >
            <div
              className={cn(
                "reader-text",
                settings.mirror && "mirrored",
                onPosition && "seekable",
              )}
              style={{
                fontFamily: fonts[settings.font],
                width: settings.width + "%",
              }}
              dir="auto"
              data-testid="reader-text"
            >
              {Array.from(
                { length: Math.ceil(words.length / chunkSize) },
                (_, i) => {
                  const start = i * chunkSize;
                  const localFocus =
                    focus < start - 20
                      ? -1
                      : focus >= start + chunkSize + 20
                        ? Infinity
                        : focus;
                  return (
                    <WordChunk
                      key={start}
                      script={script}
                      words={words}
                      start={start}
                      focus={localFocus}
                    />
                  );
                },
              )}
            </div>
          </div>
        </>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FileText />
            </EmptyMedia>
            <EmptyTitle>No script loaded</EmptyTitle>
            <EmptyDescription>
              Add text or import a script in the studio.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {count > 0 && (
        <div className="countdown-overlay" role="status">
          <span>{count}</span>
          <small>
            Starting in {count} {count === 1 ? "second" : "seconds"}
          </small>
        </div>
      )}
    </div>
  );
}
