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
