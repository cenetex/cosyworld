import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { chromium } from "playwright";
import { withoutWebGL } from "./card-browser-helpers.mjs";
import { createServer } from "../card-game/serve.mjs";
import { createWorld, encodeSave } from "../card-game/world.mjs";
import { profiles } from "../card-game/memory.mjs";
import { availableCards } from "../card-game/cards.mjs";

const output = resolve(process.env.OUTPUT || "output/lamp-wick");
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const world = createWorld({ seed: 31, packScopes: { "greek-drama": "full" } });
world.turn = world.revision = 36;
world.actors.vale.place = world.actors.keeper.place = "pond";
Object.assign(world.items.lamp, { holder: "pond", lit: true, fuel: 12, fuelRooms: 3, fuelPlace: "pond" });
world.actors.vale.heldItem = null;

async function checkWeather(page) {
  const samples = await page.evaluate(async () => {
    const { createWeatherRenderer, weatherUniforms } = await import("/card-game/weather-shader.mjs");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 101;
    const renderer = createWeatherRenderer(canvas);
    const gl = canvas.getContext("webgl");
    const values = [];
    for (const [radius, power] of [[0, 1], [0.4, 0], [0.4, 1]]) {
      renderer.draw({
        ...weatherUniforms(null, false),
        lights: [{ at: [0.5, 0.5, radius, power], tint: [1.3, 1.02, 0.66] }],
      }, 0, true);
      for (const x of [50, 70, 93]) {
        const rgba = new Uint8Array(4);
        gl.readPixels(x, 50, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        values.push(rgba[0]);
      }
    }
    renderer.release();
    return values;
  });
  assert(samples.slice(0, 6).every(r => Math.abs(r - 128) < 2));
  const [center, middle, outside] = samples.slice(6);
  assert(center > middle && middle > outside && Math.abs(outside - 128) < 2);
  console.log("Weather pools, red channel", samples);
}

async function checkLamp(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.locator("#stage > canvas[data-ink-place=pond][data-floor-models]").waitFor();
  const result = await page.evaluate(async () => {
    const { stageLight } = await import("/card-game/stage-light-view.mjs");
    const { floorMarks, floorMesh } = await import("/card-game/black-pond/ink/stage-floor.mjs");
    const { project, fixedCamera } = await import("/card-game/black-pond/ink/pond-camera.mjs");
    const stage = document.querySelector("#stage");
    const lamp = stage.querySelector(".floor-item[data-item=lamp][data-ink-floor]");
    const canvas = stage.querySelector("canvas[data-ink-place]");
    let last, maxError = 0;
    const sampled = new Set();
    const end = performance.now() + 1250;
    do {
      await new Promise(requestAnimationFrame);
      if (Math.abs(canvas.width / canvas.height - stage.clientWidth / stage.clientHeight) > 0.003)
        continue;
      const camera = canvas.dataset.camera.split(",").map(Number);
      const aspect = stage.clientWidth / stage.clientHeight;
      const target = fixedCamera("stage", aspect);
      const [, foot] = JSON.parse(canvas.dataset.floorModels).find(([id]) => id === "lamp");
      const { wick } = floorMesh(floorMarks(stage, [lamp]), target, aspect, "pond", () => foot);
      const [u, v] = project(wick, camera, canvas.width / canvas.height);
      const frame = canvas.getBoundingClientRect();
      const x = frame.left + u * frame.width, y = frame.top + v * frame.height;
      const art = stage.querySelector(".stage-figures").getBoundingClientRect();
      const pool = stageLight(stage).pools.find(p => p.portable);
      const box = lamp.getBoundingClientRect();
      const error = Math.hypot(art.left + art.width * pool.x / 100 - x, art.top + art.height * pool.y / 100 - y);
      const fromBox = Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y);
      sampled.add(canvas.dataset.camera);
      maxError = Math.max(maxError, error);
      last = { x, y, fromBox, error, maxError, views: sampled.size };
    } while (performance.now() < end);
    return last;
  });
  console.log(width, result);
  const screenshot = await page.screenshot({ path: resolve(output, "pond-" + width + ".png") });
  assert(result?.maxError < 3, "Floor light must follow the projected wick");
  const { channels } = await sharp(screenshot)
    .extract({ left: Math.round(result.x) - 5, top: Math.round(result.y) - 9, width: 10, height: 10 })
    .raw().toBuffer({ resolveWithObject: true })
    .then(({ data, info }) => sharp(data, { raw: info }).stats());
  assert(channels[0].mean > 160 && channels[1].mean > 120 && channels[0].mean - channels[2].mean > 50,
    "Lamp glass hidden behind cast or parallax");
}

let browser;
try {
  browser = await chromium.launch({
    args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : ["--enable-unsafe-swiftshader"],
  });
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: width === 390 ? "reduce" : "no-preference" });
    const errors = [];
    page.setDefaultTimeout(15000);
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(({ save, seen }) => {
      const key = "cosyworld.reflected-shore.v1.lampwick";
      localStorage.setItem(key, save);
      localStorage.setItem(key + ".seen", JSON.stringify(seen));
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem("cosyworld.room-music", '{"enabled":false}');
    }, { save: encodeSave(world), seen: [...Object.keys(profiles), ...availableCards(world)] });
    await page.route("**/card-game/text", r => {
      const { revision, entities } = r.request().postDataJSON();
      return r.fulfill({ json: { revision, model: "lamp-test", entries: entities.map(({ id }) => ({ id, text: "The light rests on the bank." })) } });
    });
    await page.goto(origin + "/?table=lampwick&shore=painted", { waitUntil: "domcontentloaded" });
    await checkLamp(page, width, height);
    await checkLamp(page, width - 30, height);
    if (width === 1440) await checkWeather(page);
    await page.locator("#stage").evaluate(stage => stage.toggleAttribute("data-blind", true));
    await page.waitForSelector('#stage[data-portable-light="false"]', { state: "attached" });
    await page.locator("#stage").evaluate(stage => stage.removeAttribute("data-blind"));
    await page.waitForSelector('#stage[data-portable-light="true"]', { state: "attached" });
    await page.addInitScript(withoutWebGL);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("#stage .floor-item[data-item=lamp]").waitFor();
    await page.locator("#stage > canvas[data-ink-place]").waitFor({ state: "detached" });
    await page.waitForFunction(async () => {
      const { stageLight } = await import("/card-game/stage-light-view.mjs");
      const stage = document.querySelector("#stage");
      const pool = stageLight(stage).pools.find(p => p.portable);
      const art = stage.querySelector(".stage-figures").getBoundingClientRect();
      const box = stage.querySelector(".floor-item[data-item=lamp]").getBoundingClientRect();
      return pool && Math.abs(art.left + art.width * pool.x / 100 - box.left - box.width / 2) < 1 &&
        Math.abs(art.top + art.height * pool.y / 100 - box.top - box.height / 2) < 1;
    });
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
