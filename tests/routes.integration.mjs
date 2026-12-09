// Verify the static export without relying on a development server.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../out/", import.meta.url);
const assets = new Set();
for (const [page, text] of [
  ["index.html", "Script position"],
  ["display/index.html", "Waiting for the studio"],
]) {
  const html = await readFile(new URL(page, root), "utf8");
  assert.ok(html.includes(text), page);
  const links = [
    ...html.matchAll(/(?:src|href)="\/(_next\/[^"]+\.(?:css|js))"/g),
  ];
  assert.ok(
    links.some(([, file]) => file.endsWith(".js")),
    page,
  );
  assert.ok(
    links.some(([, file]) => file.endsWith(".css")),
    page,
  );
  for (const [, file] of links) assets.add(file);
}
const fonts = new Set();
let hasReaderStyle = false;
for (const file of assets) {
  const url = new URL(file, root);
  const bundle = await readFile(url, "utf8");
  assert.ok(bundle.length, file);
  if (!file.endsWith(".css")) continue;
  hasReaderStyle ||= bundle.includes(".reader-text");
  for (const [, font] of bundle.matchAll(/url\(["']?([^"')]+\.woff2)/g)) {
    fonts.add(new URL(font, url).href);
  }
}
assert.ok(hasReaderStyle, "Missing reader styles");
assert.ok(fonts.size >= 2, "Missing local fonts");
for (const font of fonts) {
  const data = await readFile(new URL(font));
  assert.equal(data.toString("ascii", 0, 4), "wOF2", font);
}
console.log("PASS: studio, pop-out display, production bundles and fonts");
