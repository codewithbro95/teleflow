function subtitleText(source: string) {
  // Cue IDs may be arbitrary strings. Numbers in the cue itself are dialogue.
  const cues: string[] = [];
  for (const block of source.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/)) {
    const lines = block.trim().split("\n");
    if (/^(NOTE(?:\s|$)|STYLE$|REGION$)/.test(lines[0])) continue;
    const time = lines.findIndex((line) =>
      /^\s*(?:\d+:)?\d{2}:\d{2}[.,]\d+\s*-->\s*(?:\d+:)?\d{2}:\d{2}[.,]\d+/.test(
        line,
      ),
    );
    if (time < 0) continue;
    const text = lines
      .slice(time + 1)
      .join("\n")
      .replace(/<\/?(?:[a-z][^>]*|\d+:\d+[^>]*)>/gi, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .trim();
    if (text) cues.push(text);
  }
  return cues.join("\n\n");
}

export async function importScript(file: File) {
  if (!/\.(txt|md|srt|vtt)$/i.test(file.name))
    throw new Error("Choose a .txt, .md, .srt, or .vtt script file.");
  if (file.size > 800000)
    throw new Error("Choose a script no larger than 800 KB.");
  let text = await file.text();
  if (text.includes("\u0000"))
    throw new Error(
      "This file could not be read. Please use a UTF-8 text file.",
    );
  if (/\.(srt|vtt)$/i.test(file.name)) text = subtitleText(text);
  if (!text.trim()) throw new Error("No script text was found in that file.");
  if (text.length > 200000)
    throw new Error(
      "This script exceeds 200,000 characters. Split it into smaller scripts.",
    );
  return { text, title: file.name.replace(/\.[^.]+$/, "").slice(0, 100) };
}
