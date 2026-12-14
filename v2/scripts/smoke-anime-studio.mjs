import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { chromium, webkit } from "playwright";
import { createServer } from "../card-game/serve.mjs";

async function check(engine, url, fallback = false) {
  const flags =
    process.platform === "darwin"
      ? ["--use-angle=metal", "--enable-gpu"]
      : ["--enable-unsafe-swiftshader"];
  const browser = await engine.launch({
    args: engine === chromium ? flags : [],
  });
  const errors = [];
  try {
    const offline = url.startsWith("file:");
    const page = await browser.newPage({
      viewport: { width: 1440, height: 950 },
      offline: offline && engine === chromium,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(14000);
    if (offline) await page.route(/^https?:/, (r) => r.abort());
    if (fallback)
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return String(type).includes("webgl")
            ? null
            : get.call(this, type, ...args);
        };
      });
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (r) => {
      if (offline && /^https?:/.test(r.url())) errors.push(r.url());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const el = (s) => page.locator(s);
    const click = (s) => el(s).click();
    const cut = (i) => el("#strip button").nth(i).click();
    const ready = () => el("#loading").waitFor({ state: "hidden" });
    const download = async (id) => {
      if (id !== "#save") await click("#export");
      const promise = page.waitForEvent("download");
      await click(id);
      return readFile(await (await promise).path());
    };
    await page.goto(url);
    await el("#strip canvas").first().waitFor();
    assert.equal(await el("#strip button").count(), 6);
    await cut(3);
    const backend = await el("#backend").textContent();
    if (fallback) assert.match(backend, /Drawn cast/);
    else if (engine === chromium) assert.match(backend, /WebGL 2/);
    const count = Number((await el("#stats").textContent()).replace(/\D/g, ""));
    assert.ok(count > 40);
    const savedFrame = await el("#scrub").inputValue();
    const svg = (await download("#vector")).toString();
    assert.equal(svg.split("<path ").length - 1, count);
    const png = await download("#still");
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.ok(png.length > 20000);
    await click("[data-page=trace]");
    await click("#study");
    assert.equal(await el("#scrub").inputValue(), "71");
    assert.ok(
      (await download("#vector")).toString() === svg,
      "Revealed contours must match the exact frame",
    );
    await click("#return");
    assert.equal(await el("#scrub").inputValue(), savedFrame);
    await el("#cue").fill(
      "At the harbor at night, fireflies.\nAda: Ready?\nOrin: Yes!",
    );
    await click("#generate");
    await el("#count").filter({ hasText: "4 shots" }).waitFor();
    await cut(1);
    assert.equal(await el("#line").inputValue(), "Ready?");
    assert.equal(await el("#speaker option:checked").textContent(), "Ada");
    await click("#play");
    await page.waitForFunction(
      (n) => Number(document.getElementById("scrub").value) > n,
      Number(await el("#scrub").inputValue()),
    );
    await click("#line");
    assert.equal(await el("#play").getAttribute("aria-label"), "Play");
    await el("#line").fill("Did you see it?");
    await el("#line").blur();
    for (const [key, value] of Object.entries({
      camera: "face",
      setting: "shrine",
      lighting: "dawn",
      move: "left",
      action: "lift",
    })) {
      await el("#" + key).selectOption(value);
      await ready();
    }
    await click("#duplicate");
    await click("#earlier");
    await click("#remove");
    await click("[data-page=scene]");
    await click("#undo");
    const data = await download("#save");
    const json = JSON.parse(data);
    assert.equal(json.cuts.length, 5);
    assert.equal(json.place, "harbor");
    assert.equal(json.light, "night");
    assert.equal(json.lead, "ada");
    assert.equal(json.partner, "orin");
    assert.equal(json.cuts[1].line, "Did you see it?");
    assert.deepEqual(json.cuts[1], json.cuts[2]);
    assert.equal(json.cuts[1].action, "lift");
    assert.equal(json.cuts[1].move, "left");
    assert.equal(json.cuts[1].lighting, "dawn");
    assert.equal(json.cuts[1].setting, "shrine");
    await click("#add");
    assert.equal(await el("#strip button").count(), 6);
    await click("[data-style=color]");
    await el("#project").setInputFiles({
      name: "film.json",
      mimeType: "application/json",
      buffer: data,
    });
    await page.waitForFunction(
      () => document.querySelectorAll("#strip button").length === 5,
    );
    assert.deepEqual(JSON.parse(await download("#save")), json);
    await cut(1);
    await click("[data-style=ink]");
    await click("[data-style=color]");
    assert.match(await el("#backend").textContent(), /Drawn cast/);
    const lines = await download("#vector");
    await click("[data-page=trace]");
    await click("#study");
    assert.ok((await download("#vector")).equals(lines));
    await click("#return");
    await el("#source").setInputFiles({
      name: "frame.png",
      mimeType: "image/png",
      buffer: png,
    });
    await el("#return:enabled").waitFor();
    assert.match(await el("#paperInfo").textContent(), /paths .*1280 × 720/);
    await click("#return");
    if (engine === chromium) {
      const preview = { ...json, cuts: [{ ...json.cuts[1], frames: 6 }] };
      await el("#project").setInputFiles({
        name: "clip.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(preview)),
      });
      await page.waitForFunction(
        () => document.querySelectorAll("#strip button").length === 1,
      );
      const clip = await download("#movie");
      assert.equal(clip.readUInt32BE(0), 0x1a45dfa3);
      assert.ok(clip.includes(Buffer.from("A_OPUS")));
      assert.ok(clip.includes(Buffer.from("V_VP8")));
      const metadata = await page.evaluate(async (bytes) => {
        const video = document.createElement("video");
        video.muted = true;
        const binary = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
        video.src = URL.createObjectURL(
          new Blob([binary], { type: "video/webm" }),
        );
        await new Promise((resolve, reject) => {
          video.onloadeddata = resolve;
          video.onerror = () =>
            reject(Error("Could not play the exported WebM"));
        });
        URL.revokeObjectURL(video.src);
        return [video.videoWidth, video.videoHeight, video.duration];
      }, clip.toString("base64"));
      assert.deepEqual(metadata, [1280, 720, 0.5]);
      assert.equal(await el("#scrub").inputValue(), "0");
      console.log("Decoded the 6-frame WebM with an Opus track.");
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const panel of ["scene", "shot", "trace"]) {
      await click("[data-page=" + panel + "]");
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      offline ? "offline" : "served",
      backend,
      count,
      "paths. Script, edit, undo, save, reload, SVG, PNG, trace, playback and mobile passed.",
    );
  } catch (err) {
    console.error(errors);
    throw err;
  } finally {
    await browser.close();
  }
}

let server;
try {
  let url;
  if (process.argv[2]) url = pathToFileURL(process.argv[2]).href;
  else {
    server = createServer().listen(0, "127.0.0.1");
    await once(server, "listening");
    url =
      "http://127.0.0.1:" +
      server.address().port +
      "/card-game/black-pond/ink/anime.html";
  }
  await check(chromium, url);
  await check(webkit, url, true);
} finally {
  server?.close();
}
