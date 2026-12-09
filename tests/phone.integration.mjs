// Exercise the static export in two independent browser processes. No shared
// cookies, storage or BroadcastChannel. The webcam input is a real reply QR
// rendered into a synthetic video stream, never the machine's camera.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import jsQR from "jsqr";

const base = new URL(process.env.TELEFLOW_TEST_URL || "http://127.0.0.1:5189/");
const options = {
  channel: process.env.CHROME_CHANNEL || "chrome",
  headless: true,
};
const browsers = [];
const requests = [];
const errors = [];
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function open(viewport) {
  const browser = await chromium.launch(options);
  browsers.push(browser);
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(12000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      url.protocol.startsWith("http") &&
      (url.origin !== base.origin || url.pathname.startsWith("/api/"))
    )
      requests.push(url.origin + url.pathname);
  });
  return page;
}
async function readCode(page, label) {
  const image = page.getByRole("img", { name: label + " QR code" });
  await image.waitFor().catch(async (error) => {
    console.error(
      "Pairing screen:",
      (await page.locator("body").innerText()).slice(-400),
      errors,
    );
    throw error;
  });
  const { pixels, width } = await image.evaluate(async (img) => {
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = img.width;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
      pixels: Array.from(
        ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      ).filter((_, i) => i % 4 === 0),
      width: canvas.width,
    };
  });
  const result = jsQR(
    Uint8ClampedArray.from(pixels.flatMap((p) => [p, p, p, 255])),
    width,
    width,
  );
  assert.ok(result, label + " should scan at its displayed size");
  assert.equal(
    result.data,
    await page.getByLabel(label, { exact: true }).inputValue(),
  );
  return result.data;
}
try {
  const studio = await open({ width: 1366, height: 850 });
  const phone = await open({ width: 390, height: 844 });
  await studio.goto(base.href);
  await studio
    .getByLabel("Your script", { exact: true })
    .fill("One small step. Two more words. Three and four.");
  for (const method of ["scan", "paste"]) {
    await button(studio, "Phone remote").click();
    const offer = await readCode(studio, "Remote link");
    assert.equal(new URL(offer).origin, base.origin);
    assert.equal(new URL(offer).pathname, "/remote/");
    await phone.goto(offer);
    const reply = await readCode(phone, "Phone reply");
    assert.equal(
      await phone
        .locator("body")
        .innerText()
        .then((s) => s.includes("One small step")),
      false,
    );
    if (method === "scan") {
      if (process.env.PAIRING_DELAY_MS) {
        await new Promise((resolve) =>
          setTimeout(resolve, Number(process.env.PAIRING_DELAY_MS)),
        );
      }
      const src = await phone
        .getByRole("img", { name: "Phone reply QR code" })
        .getAttribute("src");
      await studio.evaluate(async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 1280;
        canvas.height = 720;
        const ctx = canvas.getContext("2d");
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          if (constraints.audio) throw Error("Scanner requested audio");
          const stream = canvas.captureStream(10);
          const timer = setInterval(() => {
            ctx.fillStyle = "#aaa";
            ctx.fillRect(0, 0, 1280, 720);
            ctx.drawImage(img, 398, 118, 484, 484);
            if (!stream.active) clearInterval(timer);
          }, 80);
          return stream;
        };
      }, src);
      await button(studio, "Scan phone reply").click();
    } else {
      await button(studio, "Paste reply").click();
      const field = studio.getByLabel("Phone reply code");
      await field.fill("bogus");
      await button(studio, "Connect phone").click();
      await studio.getByText(/Invalid pairing code/).waitFor();
      await field.fill(reply);
      await button(studio, "Connect phone").click();
    }
    await studio.getByText("Phone connected", { exact: true }).waitFor();
    await button(studio, "Done").click();
    await phone.getByText("Connected", { exact: true }).waitFor();
    await button(phone, "Larger text").click();
    await phone.getByText("50 px", { exact: true }).waitFor();
    await button(phone, "Smaller text").click();
    await phone.getByText("48 px", { exact: true }).waitFor();
    await button(phone, "Next sentence").click();
    await phone.getByText("3 of 9 words").waitFor();
    await studio
      .locator(
        '[role="slider"][aria-label="Script position"][aria-valuenow="3"]',
      )
      .waitFor();
    await button(phone, "Mirror").click();
    await studio
      .locator('[aria-label="Mirror display"][aria-pressed="true"]')
      .waitFor();
    await button(phone, "Mirror").click();
    await button(phone, "Resume").click();
    await button(phone, "Cancel countdown").waitFor();
    await button(phone, "Pause").click();
    await button(phone, "Resume").waitFor();
    await button(phone, "Reset").click();
    await phone.getByText("0 of 9 words").waitFor();
    await button(studio, "Phone remote").click();
    await button(studio, "Disconnect").click();
    await phone.getByText(/Session ended/).waitFor();
    console.log(
      "PASS",
      method,
      "pairing, navigation, mirror, countdown, play, pause, reset and disconnect",
    );
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log("PASS no external or API requests");
} finally {
  await Promise.all(browsers.map((b) => b.close()));
}
