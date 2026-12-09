import test from "node:test";
import assert from "node:assert/strict";
import { importScript } from "../lib/import-script.ts";
test("imports UTF-8 text locally using File.text", async () => {
  assert.deepEqual(
    await importScript(new File(["Olá, Teleflow."], "take.txt")),
    { text: "Olá, Teleflow.", title: "take" },
  );
});
test("subtitle import removes timestamps and tags", async () => {
  const r = await importScript(
    new File(
      ["WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n<b>Hello</b> there."],
      "take.vtt",
    ),
  );
  assert.equal(r.text, "Hello there.");
});
test("rejects unsupported, binary and oversized scripts", async () => {
  await assert.rejects(
    () => importScript(new File(["x"], "take.pdf")),
    /Choose/,
  );
  await assert.rejects(
    () => importScript(new File(["\0"], "take.txt")),
    /UTF-8/,
  );
  await assert.rejects(
    () => importScript(new File(["a".repeat(200001)], "take.txt")),
    /200,000/,
  );
});

test("subtitle cues preserve spoken numbers and drop metadata, labels and CRLFs", async () => {
  const vtt =
    "WEBVTT\r\nLanguage: en\r\n\r\nNOTE internal direction\r\n\r\nintro\r\n00:01.000 --> 00:04.000\r\n2026\r\n\r\nend\r\n00:04.000 --> 00:08.000\r\n<v Jane>Rain &amp; snow.";
  assert.equal(
    (await importScript(new File([vtt], "show.vtt"))).text,
    "2026\n\nRain & snow.",
  );
  const srt = "1\n00:00:00,000 --> 00:00:03,000\n5\n4\n3\n2\n1";
  assert.equal(
    (await importScript(new File([srt], "show.srt"))).text,
    "5\n4\n3\n2\n1",
  );
});
test("empty or malformed uploads cannot erase an open script", async () => {
  for (const name of ["show.txt", "show.vtt", "show.srt"]) {
    await assert.rejects(
      () => importScript(new File(["  "], name)),
      /No script/,
    );
  }
});
