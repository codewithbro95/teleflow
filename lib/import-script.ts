export async function importScript(file: File) {
  if (!/\.(txt|md|srt|vtt)$/i.test(file.name))
    throw new Error("Choose a .txt, .md, .srt, or .vtt script file.");
  if (file.size > 800000)
    throw new Error("Choose a script smaller than 800 KB.");
  let text = await file.text();
  if (text.includes("\u0000"))
    throw new Error(
      "This file could not be read. Please use a UTF-8 text file.",
    );
  if (/\.(srt|vtt)$/i.test(file.name))
    text = text
      .replace(/^WEBVTT.*$/gm, "")
      .replace(/^\d+\s*$/gm, "")
      .replace(/^.*-->.*$/gm, "")
      .replace(/<[^>]*>/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  if (text.length > 200000)
    throw new Error(
      "This script exceeds 200,000 characters. Split it into smaller scripts.",
    );
  return { text, title: file.name.replace(/\.[^.]+$/, "").slice(0, 100) };
}
