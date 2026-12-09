export type Word = {
  text: string;
  normal: string;
  start: number;
  end: number;
  sentence: number;
  paragraph: boolean;
};
export const normalize = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
export function tokenize(script: string, language = "en-US"): Word[] {
  const segments = new Intl.Segmenter(language, {
    granularity: "word",
  }).segment(script);
  const words: Word[] = [];
  let sentence = 0;
  let lastEnd = 0;
  for (const item of segments) {
    if (!item.isWordLike) continue;
    const between = script.slice(lastEnd, item.index);
    if (words.length && /[.!?。！？؟।\r\n]/u.test(between)) sentence++;
    words.push({
      text: item.segment,
      normal: normalize(item.segment),
      start: item.index,
      end: item.index + item.segment.length,
      sentence,
      paragraph: /[\r\n]/.test(between),
    });
    lastEnd = item.index + item.segment.length;
  }
  return words;
}
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 3)
    return 0;
  // Bound edit-distance work for pasted URLs and very long unbroken tokens.
  if (a.length > 128 || b.length > 128) return 0;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        next[j - 1] + 1,
        row[j] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  const score = 1 - row[b.length] / Math.max(a.length, b.length);
  return score >= 0.72 ? score : 0;
}
// Cursor denotes the next unread word. Alignment may start only beside the
// cursor, then follow a continuous phrase with at most two omitted script words
// between matches (three total in the recent phrase). A strong match elsewhere
// in the script cannot relocate it.
export function matchTranscript(
  words: Word[],
  transcript: string,
  anchor: number,
  language = "en-US",
  cursor = anchor,
): number {
  const heard = tokenize(transcript, language)
    .map((w) => w.normal)
    .slice(-48);
  if (!heard.length || !words.length) return cursor;
  const start = Math.max(0, anchor - 10, cursor - 48),
    end = Math.min(words.length, cursor + heard.length + 3);
  const n = end - start;
  let previous = new Float64Array(n + 1);
  let counts = new Int16Array(n + 1);
  let gaps = new Int8Array(n + 1);
  let omissions = new Int8Array(n + 1);
  let best = 0,
    bestEnd = cursor;
  for (let i = 0; i < heard.length; i++) {
    const current = new Float64Array(n + 1),
      matches = new Int16Array(n + 1),
      skipped = new Int8Array(n + 1),
      omitted = new Int8Array(n + 1);
    for (let j = 1; j <= n; j++) {
      const sim = similarity(heard[i], words[start + j - 1].normal);
      const canStart = start + j - 1 <= cursor + 2;
      const diagonalOmissions =
        (previous[j - 1] > 0
          ? omissions[j - 1]
          : Math.max(0, start + j - 1 - cursor)) + (sim ? 0 : 1);
      const diagonal =
        (previous[j - 1] > 0 || canStart) &&
        (sim || gaps[j - 1] < 2) &&
        diagonalOmissions <= 3
          ? previous[j - 1] + (sim ? sim * 3 : -1.8)
          : -Infinity;
      const omit =
          skipped[j - 1] < 2 && omitted[j - 1] < 3
            ? current[j - 1] - 0.75
            : -Infinity,
        extra = previous[j] - 1.2;
      const score = Math.max(0, diagonal, omit, extra);
      current[j] = score;
      omitted[j] =
        score === 0
          ? 0
          : score === diagonal
            ? diagonalOmissions
            : score === omit
              ? omitted[j - 1] + 1
              : omissions[j];
      skipped[j] =
        score === 0
          ? 0
          : score === diagonal
            ? sim
              ? 0
              : gaps[j - 1] + 1
            : score === omit
              ? skipped[j - 1] + 1
              : gaps[j];
      matches[j] =
        score === 0
          ? 0
          : score === diagonal
            ? counts[j - 1] + (sim ? 1 : 0)
            : score === omit
              ? matches[j - 1]
              : counts[j];
      const position = start + j;
      const distance = Math.max(0, position - anchor - heard.length);
      const rank =
        score - distance * 0.065 - Math.max(0, anchor - position) * 0.15;
      const required =
        position > anchor + 18 ? 3 : position > anchor + 5 ? 2 : 1;
      if (
        sim &&
        i === heard.length - 1 &&
        confirmsReturn(words, heard, position, cursor) &&
        score === diagonal &&
        matches[j] >= required &&
        position > anchor &&
        rank > best
      ) {
        best = rank;
        bestEnd = position;
      }
    }
    previous = current;
    counts = matches;
    gaps = skipped;
    omissions = omitted;
  }
  return Math.max(cursor, bestEnd);
}

// Only recent spoken words can unlock movement. Old matches in a cumulative
// interim transcript must never pull the cursor forward during an aside.
function confirmsReturn(
  words: Word[],
  heard: string[],
  end: number,
  cursor: number,
) {
  if (heard.length === 1)
    return end <= cursor + 1 && heard[0] === words[end - 1]?.normal;
  let scriptIndex = end - 1,
    matched = 0,
    examined = 0;
  const suffix = heard.slice(-5);
  for (let h = suffix.length - 1; h >= 0; h--) {
    examined++;
    let found = -1;
    for (let j = scriptIndex; j >= Math.max(0, scriptIndex - 3); j--) {
      if (similarity(suffix[h], words[j].normal)) {
        found = j;
        break;
      }
    }
    if (found >= 0) {
      matched++;
      scriptIndex = found - 1;
    }
  }
  // A two-word return is enough near the cursor. Longer jumps need a phrase.
  const required = end > cursor + 18 ? 3 : 2;
  return matched >= required && matched / examined >= 0.6;
}

export function sentencePosition(
  words: Word[],
  cursor: number,
  direction: number,
) {
  if (!words.length) return 0;
  // The completion cursor is one past the last sentence.
  const current =
    cursor >= words.length
      ? words[words.length - 1].sentence + 1
      : words[Math.max(0, cursor)].sentence;
  const target = current + direction;
  const index = words.findIndex((w) => w.sentence >= target);
  return target < 0 ? 0 : index < 0 ? words.length : index;
}
