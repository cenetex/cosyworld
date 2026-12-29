import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import {
  createWorld,
  encodeSave,
  places,
  people,
  things,
} from "../card-game/world.mjs";
import { locationWeather } from "../card-game/weather.mjs";
import { locationDaylight, sceneLightPhase } from "../card-game/daylight.mjs";
import { hourOf } from "../card-game/stage-light.mjs";
import { selectCard, readyActionButton } from "./card-browser-helpers.mjs";
import { enableMotives } from "../card-game/motives.mjs";

async function checkRainPerspective(page) {
  const result = await page.evaluate(async () => {
    const { createShoreRain } = await import("/card-game/shore-rain.mjs");
    const canvas = document.createElement("canvas");
    const w = canvas.width = 384, h = canvas.height = 256;
    const gl = canvas.getContext("webgl2", { antialias: false });
    const rain = createShoreRain(gl, false);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    const view = { rain: [1, .32, 0, 0], lens: [h/w, 1, .5], fog: [0, 17, 1, 0] };
    function frame(x, distance, origin = 0) {
      const z = new Float32Array(w*h).fill(1 - .1/distance);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, z);
      gl.clear(gl.COLOR_BUFFER_BIT);
      rain.draw({ ...view, eye: [x, 2, 0, 0], origin: [origin, 0, 0] }, w, h, 2);
      const pixels = new Uint8Array(w*h*4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels.filter((_, i) => i%4 === 2);
    }
    // Isolate a band of drops between two depth planes. A 1/8 m camera
    // move at a focal length of 256 px shifts each drop by 32 / depth px.
    function shift(front, back) {
      function band(x) {
        const a = frame(x, front), b = frame(x, back);
        return b.map((v, i) => Math.max(0, v - a[i]));
      }
      const before = band(0), after = band(.125);
      const score = Array.from({ length: 18 }, (_, dx) => {
        let sum = 0;
        for (let y = 0; y < h; y++) for (let x = 18; x < w; x++)
          sum += before[y*w+x] * after[y*w+x-dx];
        return sum;
      });
      return score.indexOf(Math.max(...score));
    }
    const sky = frame(0, 15), rebased = frame(-5, 15, 5);
    const result = {
      stable: sky.every((v, i) => v === rebased[i]),
      blocked: frame(0, .2).every(v => !v),
      near: shift(2.5, 3.5), far: shift(6, 9), error: gl.getError(),
    };
    rain.dispose();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return result;
  });
  assert(result.stable && result.blocked && !result.error, JSON.stringify(result));
  assert(result.near >= 9 && result.near <= 13, JSON.stringify(result));
  assert(result.far >= 3 && result.far <= 6, JSON.stringify(result));
}

const section = process.argv[2];
const sections = { desktopSky: 1440, desktopPlaces: 1440, phoneSky: 390, desktopLamp: 1440, phoneLamp: 390 };
if (section) assert(Object.hasOwn(sections, section), section);
const output = new URL("../../output/card-weather/", import.meta.url);
await mkdir(output, { recursive: true });
const server = createServer();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const softwareGpu = process.platform !== "darwin" || Boolean(process.env.SHORE_SOFTWARE_GPU);
const browser = await chromium.launch({
  headless: true,
  args: softwareGpu ? ["--enable-unsafe-swiftshader"] : ["--use-angle=metal", "--enable-gpu"],
});
const report = [];
try {
  for (const width of section ? [sections[section]] : [1440, 390]) {
    const weather = section ? !section.endsWith("Lamp") : !process.env.LAMP_ONLY;
    const lamps = !section || section.endsWith("Lamp");
    const sky = weather && section !== "desktopPlaces";
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 900 },
      reducedMotion: width === 390 ? "reduce" : "no-preference",
      hasTouch: width === 390,
    });
    page.setDefaultTimeout(softwareGpu ? 90000 : 15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400 && response.url().includes("/assets/"))
        errors.push(`${response.status()} ${response.url()}`);
    });
    await page.route("**/card-game/text", (route) => {
      const context = route.request().postDataJSON();
      return route.fulfill({
        json: {
          revision: context.revision,
          model: "weather-fixture",
          entries: context.entities.map(({ id }) => ({
            id,
            text: "We have time to watch the sky.",
          })),
        },
      });
    });
    const table = `weather-${width}`;
    const key = `cosyworld.reflected-shore.v1.${table}`;
    await page.addInitScript(() => {
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        return context.call(this, type, type === "webgl" ? { ...options, preserveDrawingBuffer: true } : options);
      };
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem(
        "cosyworld.room-music",
        JSON.stringify({ enabled: false, volume: 0 }),
      );
    });
    await page.goto(`${origin}/?table=${table}`);
    if (width === 1440 && sky) await checkRainPerspective(page);
    async function load(place, turn, shipAtHarbor = false, lamp = "off") {
      const world = createWorld({ packScopes: { "greek-drama": "full" } });
      world.actors.vale.place = place;
      Object.assign(world.items.lamp, {
        holder:
          lamp === "held" ? "vale" : lamp === "placed" ? place : "station",
        fuel: lamp === "off" ? 0 : 12,
        fuelRooms: lamp === "off" ? 0 : 3,
        fuelPlace: place,
        lit: lamp !== "off",
      });
      world.actors.vale.heldItem = lamp === "held" ? "lamp" : null;
      world.turn = world.revision = turn;
      if (shipAtHarbor) {
        world.crossings["pond-greek-harbor"].discovered = true;
        world.transports["greek-ship"].dock = place;
      }
      enableMotives(world);
      await page.evaluate(
        ({ key, save, seen }) => {
          localStorage.setItem(key, save);
          localStorage.setItem(`${key}.seen`, JSON.stringify(seen));
        },
        {
          key,
          save: encodeSave(world),
          seen: [
            ...Object.keys(places),
            ...Object.keys(people),
            ...Object.keys(things),
          ],
        },
      );
      await page.reload();
      await page.waitForFunction(
        (place) =>
          document.body.dataset.place === place && !document.body.inert,
        place,
      );
      return world;
    }
    async function check(place, turn, name) {
      const weather = locationWeather({ turn }, place);
      const daylight = locationDaylight({ turn }, place);
      const phase = sceneLightPhase(place, turn);
      const stage = page.locator("#stage");
      assert.equal(
        await stage.getAttribute("data-time-of-day"),
        phase,
      );
      // The stage's time of day eases to the committed turn's game hour.
      await page.waitForFunction(
        (hour) => document.querySelector("#stage").dataset.hour === hour,
        String(Math.floor(hourOf(turn))),
      );
      const night = daylight?.phase === "night";
      assert.equal(
        new URL(
          await page.locator("#backdrop").getAttribute("src"),
          origin,
        ).pathname.endsWith("-night.webp"),
        night,
      );
      assert.equal(
        await stage.getAttribute("data-weather"),
        weather?.condition || null,
      );
      assert.equal(
        await stage.getAttribute("data-weather-variant"),
        weather?.variant || null,
      );
      if (weather) {
        const currentArt = page.locator(`#hand [data-card="${place}"] .art`);
        assert.equal(
          await currentArt.getAttribute("data-weather"),
          weather.condition,
        );
        assert.equal(
          await currentArt.getAttribute("data-time-of-day"),
          phase,
        );
        if (weather.condition === "rain")
          assert(
            (
              await currentArt
                .locator("img")
                .first()
                .evaluate((img) => getComputedStyle(img).filter)
            ).includes(
              `brightness(${phase === "night" ? "0.9" : weather.exposure === "shelter" ? "0.92" : "0.68"})`,
            ),
          );
      }
      for (const art of await page
        .locator("#hand .location .art[data-weather]")
        .all()) {
        const id = await art.locator("..").getAttribute("data-card");
        const expected = locationWeather({ turn }, id);
        assert.equal(
          await art.getAttribute("data-weather-region"),
          expected.region,
        );
        assert.equal(
          await art.getAttribute("data-weather"),
          expected.condition,
        );
      }
      if (weather) {
        // The stage paints weather with a WebGL shader; cards reuse stills.
        const shader = await stage
          .locator(":scope > .weather-layer")
          .evaluate((layer) => {
            const canvas = layer.querySelector("canvas");
            const gl = canvas?.getContext("webgl");
            const pixels = new Uint8Array(4 * 64);
            gl?.readPixels(0, 0, 8, 8, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            return {
              shader: layer.dataset.shader,
              size: canvas ? [canvas.width, canvas.height] : null,
              painted: pixels.some((value) => value > 0),
            };
          });
        assert.equal(shader.shader, "webgl");
        assert(shader.size[0] > 0 && shader.size[1] > 0);
        if (weather.condition !== "clear") assert(shader.painted);
        if (weather.condition !== "clear")
          assert.match(
            await page
              .locator(`#hand [data-card="${place}"] .art > .weather-layer`)
              .evaluate((layer) => layer.style.backgroundImage),
            /^url\("data:image\/png/,
          );
      }
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await page.waitForFunction(() =>
        [...document.querySelectorAll("#backdrop,#hand img")].every(
          (img) => img.complete && img.naturalWidth,
        ),
      );
      await page.evaluate(async () => {
        await Promise.all(
          [...document.querySelectorAll("#backdrop,#cast img,#hand img")].map(
            (img) => img.decode(),
          ),
        );
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        await Promise.allSettled(
          document
            .getAnimations()
            .filter(
              (animation) =>
                animation.effect.getTiming().iterations !== Infinity,
            )
            .map((animation) => animation.finished),
        );
      });
      await page.keyboard.press("Escape");
      await page.screenshot({
        path: new URL(`${name}-${width}.png`, output).pathname,
      });
      report.push({ width, place, turn, weather, daylight, passed: true });
    }
    if (sky) {
    await load("greek-courtyard", 11);
    await check("greek-courtyard", 11, "clear-courtyard");
    await selectCard(page, "vale", { touch: width === 390 });
    await readyActionButton(page, "wait").click();
    await page.waitForFunction(
      ({ key }) => JSON.parse(localStorage.getItem(key)).turn === 12,
      { key },
    );
    await check("greek-courtyard", 12, "cloud-after-play");
    await load("greek-courtyard", 23);
    await check("greek-courtyard", 23, "before-night");
    await selectCard(page, "vale", { touch: width === 390 });
    await readyActionButton(page, "wait").click();
    await page.waitForFunction(
      ({ key }) => JSON.parse(localStorage.getItem(key)).turn === 24,
      { key },
    );
    await check("greek-courtyard", 24, "night-after-play");
    // From the courtyard the way to the harbor is the Theban Harbor Road.
    assert(
      new URL(
        await page
          .locator('#hand [data-card="greek-road-thebes"] .art img')
          .getAttribute("src"),
        origin,
      ).pathname.endsWith("theban-harbor-road-night.webp"),
    );
    await load("greek-harbor", 24, true);
    await check("greek-harbor", 24, "night-harbor-ship");
    assert(
      new URL(
        await page.locator("#backdrop").getAttribute("src"),
        origin,
      ).pathname.endsWith("harbor-ship-at-berth-night.webp"),
    );
    }
    if (weather && section !== "desktopSky") {
    // Desktop checks every place's art; the phone checks the played turns
    // and one scene for each kind of sky. test/card-weather.test.mjs and
    // test/card-daylight.test.mjs check each place's weather and daylight.
    const phone = width === 390;
    const phoneScenes = ["rain-coast", "rain-shelter", "mist-grove"];
    for (const [place, day, night] of phone
      ? []
      : [
          [
            "greek-piraeus",
            "open-door-piraeus.webp",
            "piraeus-ship-at-berth-night.webp",
          ],
        ]) {
      for (const turn of [0, 24]) {
        await load(place, turn, true);
        await check(
          place,
          turn,
          `${place}-ship-${turn === 24 ? "night" : "day"}`,
        );
        assert(
          new URL(
            await page.locator("#backdrop").getAttribute("src"),
            origin,
          ).pathname.endsWith(turn === 24 ? night : day),
        );
      }
    }
    for (const [place, turn, name] of [
      ["greek-harbor", 24, "rain-coast"],
      ["greek-courtyard", 24, "rain-courtyard"],
      ["greek-sanctuary", 24, "rain-grove"],
      ["greek-well", 24, "night-well"],
      ["greek-gate", 24, "night-gate"],
      ["greek-palace", 24, "night-palace"],
      ["greek-battlefield", 24, "night-battlefield"],
      ["greek-piraeus", 0, "piraeus-open-day"],
      ["greek-piraeus", 24, "piraeus-open-night"],
      ["greek-colonus", 60, "mist-grove"],
      ["greek-thinkery", 36, "rain-shelter"],
    ].filter(([, , name]) => !phone || phoneScenes.includes(name))) {
      await load(place, turn);
      await check(place, turn, name);
      await page.reload();
      await page.waitForFunction(
        (place) =>
          document.body.dataset.place === place && !document.body.inert,
        place,
      );
      assert.equal(
        await page.locator("#stage").getAttribute("data-weather"),
        locationWeather({ turn }, place).condition,
      );
    }
    }
    if (sky) {
    await load("pond", 24);
    await check("pond", 24, "shore");
    // Midnight: a place without night paintings takes the full grade, a
    // painted night only a gentle share, and noon none. The stage shader
    // draws it, its canvas hidden while there is nothing to draw.
    const shading = () =>
      page.locator("#stage").evaluate((stage) => ({
        shader: stage.dataset.stageShader,
        canvas: getComputedStyle(stage.querySelector(".weather-layer canvas"))
          .visibility,
        css: getComputedStyle(stage.querySelector(".stage-grade"), "::after")
          .display,
      }));
    const figureLight = () =>
      page
        .locator("#stage")
        .evaluate((stage) =>
          Number(
            /brightness\(([\d.]+)\)/.exec(
              stage.style.getPropertyValue("--tod-figure"),
            )[1],
          ),
        );
    for (const [place, turn, name, graded, below, above] of [
      ["forest-garden", 36, "midnight-forest", "true", 0.7, 0],
      ["greek-courtyard", 36, "midnight-painted", "true", 1, 0.85],
      ["forest-garden", 12, "noon-forest", "false", 1.01, 0.99],
    ]) {
      await load(place, turn);
      await check(place, turn, name);
      assert.equal(
        await page.locator("#stage").getAttribute("data-graded"),
        graded,
      );
      const light = await figureLight();
      assert(light < below && light > above, `${name}: figure light ${light}`);
      assert.deepEqual(await shading(), {
        shader: "webgl",
        canvas: graded === "true" ? "visible" : "hidden",
        css: "none",
      });
    }
    }
    async function checkLamp(kind, suffix) {
      await load("pond", 36, false, kind);
      await page.waitForFunction(async () => {
        const { stageLight } = await import("/card-game/stage-light-view.mjs");
        return stageLight(document.querySelector("#stage"))?.pools.some(
          (p) => p.portable,
        );
      });
      const waitForAlignment = () => page.waitForFunction(async (kind) => {
        const { stageLight } = await import("/card-game/stage-light-view.mjs");
        const stage = document.querySelector("#stage");
        const pool = stageLight(stage).pools.find((p) => p.portable);
        if (!pool) return false;
        const art = stage
          .querySelector(".stage-figures")
          .getBoundingClientRect();
        const selector =
          kind === "held" ? ".portrait-held-item" : ".floor-item";
        const prop = stage
          .querySelector(`${selector}[data-item="lamp"]`)
          .getBoundingClientRect();
        return (
          Math.abs(
            art.left + (art.width * pool.x) / 100 - prop.left - prop.width / 2,
          ) < 1 &&
          Math.abs(
            art.top + (art.height * pool.y) / 100 - prop.top - prop.height / 2,
          ) < 1 &&
          Number(stage.style.getPropertyValue("--light-on")) > 0
        );
      }, kind);
      await page.waitForFunction(() => {
        const stage = document.querySelector("#stage");
        const lit = stage.querySelector(".portrait[data-lit-edge] .portrait-body");
        return lit && getComputedStyle(lit, "::after").maskImage.includes("url(") &&
          getComputedStyle(stage.querySelector(".scene-shade"), "::after").backgroundImage.includes("image/svg");
      });
      const world = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
      const sighted = world.actors.vale;
      for (const blind of [true, false]) {
        world.actors.vale = blind ? {
          ...sighted,
          curses: { blind: { by: "greek-tiresias", turn: world.turn } },
          fateCards: { blind: world.turn },
        } : sighted;
        world.revision++;
        await page.evaluate(({ key, newValue }) => {
          const oldValue = localStorage.getItem(key);
          localStorage.setItem(key, newValue);
          window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue }));
        }, { key, newValue: encodeSave(world) });
        await page.waitForFunction(({ revision, blind }) => {
          const stage = document.querySelector("#stage");
          return stage.dataset.presentedRevision === String(revision) &&
            stage.hasAttribute("data-blind") === blind &&
            document.querySelector("#cast").getAttribute("aria-hidden") === String(blind) &&
            stage.dataset.portableLight === String(!blind) &&
            Boolean(stage.querySelector("[data-lit-edge]")) === !blind;
        }, { revision: world.revision, blind });
      }
      await waitForAlignment();
      report.push({ width, lamp: kind, renderer: suffix, passed: true });
      await page.waitForTimeout(1200); // Let the entrance fade settle for visual evidence.
      await page.screenshot({
        path: new URL(`lamp-${width}-${kind}-${suffix}.png`, output).pathname,
      });
      await page.setViewportSize({ width: width - 20, height: width === 390 ? 844 : 900 });
      await waitForAlignment();
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await waitForAlignment();
      if (kind === "held") await page.evaluate(async () => {
        const { stageLight, renderStageLight, portableLampPool } = await import("/card-game/stage-light-view.mjs");
        const stage = document.querySelector("#stage"), figure = stage.querySelector('[data-avatar="vale"]');
        const body = figure.querySelector(".portrait-body");
        const check = () => {
          const expected = portableLampPool(stage), pool = stageLight(stage).pools.find(p => p.portable);
          if (Boolean(expected) !== Boolean(pool) || (pool && (Math.abs(pool.x - expected.x) > 0.4 || Math.abs(pool.y - expected.y) > 0.4))) throw Error(`Moving lamp detached from prop: ${JSON.stringify({expected,pool})}`);
        };
        for (const interrupt of [false, true]) {
          const motion = body.animate([{ translate: "-24px 0" }, { translate: "0 0" }], { duration: 850 });
          figure.classList.toggle("entering", false);
          renderStageLight(stage, { turn: 36, lamp: true, ease: false });
          for (let i = 0; i < 35; i++) {
            await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
            check();
            if (interrupt && i === 10) motion.cancel();
          }
          motion.cancel();
        }
        figure.dataset.combatArt = "attack";
        await new Promise(r => setTimeout(r, 50));
        check();
        delete figure.dataset.combatArt;
        await new Promise(r => setTimeout(r, 50));
        check();
      });

    }
    async function checkStation() {
      await load("station", 36);
      const light = await page.locator("#stage").evaluate(async (stage) => {
        const { stageLight } = await import("/card-game/stage-light-view.mjs");
        const { light, pools, vignette } = stageLight(stage);
        return {
          brightness: light,
          fixtures: pools.filter(pool => pool.on > 0).length,
          vignette,
          cssVignette: stage.style.getPropertyValue("--tod-vignette"),
          trail: stage.style.getPropertyValue("--trail-darkness"),
        };
      });
      assert(light.brightness > 0.8 && light.brightness < 1);
      assert.equal(light.fixtures, 2);
      assert.equal(light.vignette, 0);
      assert.equal(light.cssVignette, "0");
      assert.equal(light.trail, "0");
    }
    if (lamps) {
    await checkStation();
    await checkLamp("held", "shader");
    await checkLamp("placed", "shader");
    {
      // Without WebGL the CSS multiply carries the same grade.
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return type === "webgl" ? null : get.call(this, type, ...rest);
        };
      });
      await load("forest-garden", 36);
      assert.equal(
        await page.locator("#stage").getAttribute("data-stage-shader"),
        null,
      );
      assert.equal(
        await page
          .locator(".stage-grade")
          .evaluate((el) => getComputedStyle(el, "::after").display),
        "block",
      );

      assert(await page.locator("#stage").evaluate(stage => Number(/brightness\(([\d.]+)\)/.exec(stage.style.getPropertyValue("--tod-figure"))[1]) < 0.7));
      await checkStation();
      await checkLamp("held", "fallback");
      await checkLamp("placed", "fallback");
    }
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  await writeFile(
    new URL("report.json", output),
    JSON.stringify(report, null, 2),
  );
  console.log(
    `${process.env.LAMP_ONLY ? "Lamp" : "Weather"} browser checks passed: ${report.length} cases at desktop and phone widths.`,
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
