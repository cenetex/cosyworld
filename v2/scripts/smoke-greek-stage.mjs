import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { createServer } from "../card-game/serve.mjs";
import {
  createWorld,
  holdChoice,
  play as playWorld,
  encodeSave,
  decodeSave,
  legalActions,
} from "../card-game/world.mjs";
import { DAYLIGHT_TURNS, nightTrailDarkness } from "../card-game/rules.mjs";
import { profiles } from "../card-game/memory.mjs";
import { availableCards } from "../card-game/cards.mjs";
import { sceneCast, sceneStaging, portrait } from "../card-game/scene.mjs";
import {
  openSettings,
  pressSetting,
  actionLabel,
  closeSettings,
  revealCard,
  selectCard,
  readyActionButton,
} from "./card-browser-helpers.mjs";
import { DEV_URL, devPasskeySession } from "./dev-test-passkey.mjs";
const env = process.env;
const development = env.COSYWORLD_STAGE_DEV === "1";
const width = +(env.WIDTH || 1440),
  height = +(env.HEIGHT || (width < 700 ? 844 : 900));
const out = resolve(env.OUTPUT || "output/greek-stage-" + width);
const key = "cosyworld.reflected-shore.v1.greekstage";
const cases = (
  env.CASES ||
  "pond,dark,porch,void,harbor,gate,sleep,fates,school,temple,clearing,oak,blind,nowebgl,missing,toggle,framing"
).split(",");

function voidEncounter() {
  let w = createWorld({ seed: 17 });
  w.turn = w.revision = DAYLIGHT_TURNS;
  w.actors.vale.place = "station";
  w.items["elysium-wayfinder"].holder = "station";
  for (const [kind, target] of [
    ["take", "elysium-wayfinder"],
    ["move", "elysium-void-001"],
    ["move", "elysium-void-002"],
  ]) {
    const action = legalActions(w).find(
      (a) => a.kind === kind && (a.target === target || a.item === target),
    );
    assert(action, target);
    const result = playWorld(w, action);
    assert(result.ok, result.error);
    w = result.state;
  }
  holdChoice(w, "vale", { item: null, revision: w.revision });
  return decodeSave(encodeSave(w));
}
const screenWait = Number(env.WAIT || 500);
const report = [];
function fixture(
  place = "greek-harbor",
  { sleep = false, blind = false, dark = false } = {},
) {
  if (place === "elysium-void-002") return voidEncounter();
  const world = createWorld({
    seed: 31,
    packScopes: { "greek-drama": "full" },
  });
  world.turn = world.revision = 4;
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = place;
  if (place === "clearing") world.crossings["pond-clearing"].discovered = true;
  if (place === "forest-oak") world.crossings["attic-forest-cottage"].discovered = true;
  if (place === "pond" && !dark) {
    world.actors.keeper.place = place;
    Object.assign(world.items.lamp, {
      holder: "vale",
      lit: true,
      fuelPlace: place,
    });
    holdChoice(world, "vale", { item: "lamp", revision: world.revision });
  }
  world.actors.vale.visited.push("pond", place);
  if (place === "greek-fates-terrace") {
    world.packs["shared-homes"].met = { "fate-blind": 0, "fate-death": 0 };
    world.actors["fate-death"].sleeping = { since: 4, place, until: 16 };
  }
  if (place === "ruby-high-library")
    world.crossings["station-ruby-high-courtyard"].discovered = true;
  if (sleep)
    world.actors["greek-shipmaster"].sleeping = { since: 4, place, until: 16 };
  if (blind) {
    world.actors.vale.curses = { blind: { by: "greek-tiresias", turn: 4 } };
    world.actors.vale.fateCards = { blind: 4 };
  }
  return decodeSave(encodeSave(world));
}

async function settle(page) {
  await page.locator("#hand [data-card=vale]").waitFor({ state: "attached" });
  for (let i = 0; i < 150; i++) {
    const advance = page.locator("#dialogue-advance");
    if (await advance.isVisible())
      await advance.click({ timeout: 750 }).catch(() => {});
    if (await page.locator("#hand[data-cooling=false]").count()) return;
    await page.waitForTimeout(80);
  }
  throw Error("Hand still cooling at " + page.url());
}
async function seed(
  page,
  origin,
  world,
  { hidden = [], noWebGL = false, enabled = true, travel = false } = {},
) {
  const seen = [
    ...new Set([...Object.keys(profiles), ...availableCards(world)]),
  ].filter((id) => !hidden.includes(id));
  await page.addInitScript(
    ({ key, save, seen, hidden, noWebGL, storage }) => {
      if (!localStorage.getItem(key)) {
        for (const [k, v] of Object.entries(storage))
          localStorage.setItem(k, String(v));
        localStorage.setItem(key, save);
        localStorage.setItem(key + ".seen", JSON.stringify(seen));
        localStorage.setItem(key + ".seen.covered", JSON.stringify(hidden));
      }
      localStorage.setItem("cosyworld.dialogue.sound", "off");
      localStorage.setItem(
        "cosyworld.room-music",
        JSON.stringify({ enabled: false }),
      );

      if (noWebGL) {
        const original = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (name, ...args) {
          return String(name).startsWith("webgl")
            ? null
            : original.call(this, name, ...args);
        };
      }
    },
    {
      key,
      save: encodeSave(world),
      seen,
      hidden,
      noWebGL,
      storage: enabled ? {} : { "cosyworld.greek-stage": "illustrated" },
    },
  );
  await page.route("**/card-game/text", (route) => {
    const body = route.request().postDataJSON();
    return route.fulfill({
      json: {
        revision: body.revision,
        model: "local-stage-fixture",
        entries: (body.entities || []).map(({ id }) => ({
          id,
          text: "The shore is quiet.",
        })),
      },
    });
  });
  await page.goto(origin + "/?table=greekstage&shore=" + (travel ? "3d" : "painted"));
  await settle(page);
}
async function inspect(page, name) {
  const anchor = { clearing: "badger", temple: "solar-chamuel", gift: "solar-chamuel" }[name];
  if (anchor) await page.locator('.stage-figures .greek-model[data-anchored="' + anchor + '"]').waitFor({state: "visible"});
  if (Object.hasOwn(atlas, name)) {
    const place = atlas[name][0];
    await page.locator(`#stage > canvas[data-ink-place="${place}"][data-scene-paths]`).waitFor({ state: "visible" });
  }
  const expected = {
    porch: ["greek-academy-socrates", "vale"],
    pond: ["moth", "keeper", "vale"],
    dark: [],
    void: ["elysium-claude", "vale"],
    "harbor-covered": ["greek-rhapsode"],
    harbor: ["greek-shipmaster", "greek-rhapsode"],
    sleep: ["greek-shipmaster", "greek-rhapsode"],
    fates: ["fate-blind", "fate-death"],
    school: ["ruby-high-indra", "ruby-high-professor-edward"],
    gate: ["greek-antigone"],
    courtyard: ["greek-baker"],
    blind: [],
    nowebgl: [],
    missing: [],
    off: [],
    toggle: [],
    on: ["greek-shipmaster", "greek-rhapsode"],
    reloaded: ["greek-shipmaster", "greek-rhapsode"],
  }[name];
  if (expected)
    for (const id of expected) {
      await page
        .locator(
          '#cast [data-avatar="' + id + '"] .portrait-body canvas.greek-model',
        )
        .waitFor({ state: "visible" });
    }
  await page.waitForTimeout(
    env.MOTION === "1" ? Math.max(1150, screenWait) : screenWait,
  );
  const result = await page.evaluate(
    ({ key, name }) => {
      const world = JSON.parse(localStorage.getItem(key));
      const figure = (f) => {
        const image = f.querySelector(".portrait-body img");
        return {
          id: f.dataset.avatar,
          label: f.getAttribute("aria-label"),
          pose: f.dataset.pose,
          cutout: image?.dataset.source,
          decoded: !!image?.naturalWidth,
          hidden: f.getAttribute("aria-hidden"),
          attributes: { ...f.dataset },
          held: f.querySelector(".portrait-held-item")?.getAttribute("alt"),
          imageOpacity: image && getComputedStyle(image).opacity,
          imageVisibility: image && getComputedStyle(image).visibility,
        };
      };
      return {
        name,
        turn: world.turn,
        place: world.actors.vale.place,
        blind: document.querySelector("#stage").hasAttribute("data-blind"),
        castHidden: document.querySelector("#cast").getAttribute("aria-hidden"),
        actors: [...document.querySelectorAll("#cast .portrait")].map(figure),
        canvases: [...document.querySelectorAll("#stage canvas")].map((c) => ({
          id: c.id,
          cls: c.className,
          avatar: c.closest("[data-avatar]")?.dataset.avatar,
          data: { ...c.dataset },
          size: [c.width, c.height],
          ink: c.classList.contains("greek-model")
            ? c
                .getContext("2d")
                ?.getImageData(0, 0, c.width, c.height)
                .data.reduce((n, a, i) => n + Number(i % 4 === 3 && a > 40), 0)
            : null,
          visible: c.checkVisibility({
            opacityProperty: true,
            visibilityProperty: true,
          }),
        })),
        covered: [...document.querySelectorAll("#hand [data-unrevealed=true]")]
          .map((e) => e.dataset.card)
          .filter(Boolean),
      };
    },
    { key, name },
  );
  report.push(result);
  const models = result.canvases.filter(
    (c) => c.cls.split(" ").includes("greek-model") && c.visible,
  );
  if (anchor) assert(models.some(c => c.data.anchored === anchor && c.ink > 100), "missing resident " + anchor);
  if (name === "sleep" || name === "fates") {
    const sleeper = name === "fates" ? "fate-death" : "greek-shipmaster";
    assert(models.some(c => c.avatar === sleeper && c.data.rest === "Sleep"), "missing sleep pose for " + sleeper);
  }
  if (expected) {
    for (const id of expected)
      assert(
        models.some(
          (c) =>
            c.avatar === id &&
            Number(c.data.paths) > 0 &&
            c.ink > 100 &&
            c.size.every((n) => n > 0),
        ),
        name + " should show 3D " + id,
      );
    for (const c of models)
      if (c.avatar?.startsWith("greek-"))
        assert(expected.includes(c.avatar), name + " leaked 3D " + c.avatar);
    if (["off", "toggle", "blind", "dark", "nowebgl"].includes(name)) {
      assert.equal(models.length, 0);
      assert(!result.canvases.some(c => c.data.inkProp || c.data.inkPlace));
    }
    for (const a of result.actors.filter(
      (a) =>
        a.id.startsWith("greek-") &&
        !expected.includes(a.id) &&
        a.hidden !== "true" &&
        !result.blind,
    )) {
      assert.notEqual(
        a.imageVisibility,
        "hidden",
        name + " hid fallback " + a.id,
      );
      assert.notEqual(
        a.imageOpacity,
        "0",
        name + " transparent fallback " + a.id,
      );
    }
  }
  console.log(
    name,
    result.place,
    result.turn,
    result.actors
      .map((a) => a.id + "=" + a.cutout?.split("/").at(-1))
      .join(", "),
    result.canvases.map((c) => c.cls || c.id),
    result.blind ? "blind" : "",
  );
  await mkdir(out, { recursive: true });
  await page.screenshot({ path: resolve(out, name + ".png"), timeout: 10000 });
  return result;
}

const atlas = {
  lamplight: ["forest-cottage", "lamp"],
  gift: ["solar-ledger-arcade", "bell"],
  carry: ["willows-landing", "willows-map"],
  river: ["willows-landing", "willows-map", "willows-camp"],
  school: ["ruby-high-library", "ruby-high-library-card", "ruby-high-homeroom"],
  archive: ["hoppycat-signal-jetty", "hoppycat-context-seed", "hoppycat-goldfish-tank"],
  radio: ["ratiradio-listening-room", "ratiradio-thermos", "ratiradio-dispatch-window"],
  temple: ["solar-ledger-arcade", "bell", "solar-bell-court"],
  clearing: ["clearing", "bell"],
  oak: ["forest-oak", "bell"],
  cottage: ["forest-cottage", "forest-wolfprint-charm", "forest-garden"],
  brook: ["wilderness-snow-brook", "wilderness-earth-orb", "wilderness-frostpine-ridge"],
  attic: ["attic", "lamp"],
  station: ["station", "lamp", "behind-station"],
};

async function checkFloor(page, item) {
  const prop = page.locator('#floor-items [data-ink-floor][data-item="' + item + '"]');
  await prop.waitFor({ state: "visible" });
  const result = await page.locator("#stage > [data-ink-place]").evaluate(async (stage, id) => {
    const { project } = await import("/card-game/black-pond/ink/pond-camera.mjs");
    const position = JSON.parse(stage.dataset.floorModels).find(([name]) => name === id)?.[1];
    if (!position) return null;
    const camera = stage.dataset.camera.split(",").map(Number);
    const [x, y] = project(position, camera, stage.width / stage.height);
    const pixels = stage.getContext("2d").getImageData(
      Math.floor(x * stage.width) - 8, Math.floor(y * stage.height) - 18, 16, 18,
    ).data;
    return {x, y, painted: pixels.some((v, i) => i % 4 !== 3 && v > 0)};
  }, item);
  assert(result?.painted && result.x > 0 && result.x < 1 && result.y > .58 && result.y < .92,
    "Missing projected floor mesh for " + item);
  assert.equal(await prop.locator("canvas").count(), 0, "Duplicate floor preview");
  assert.equal(await prop.locator("img").first().evaluate(el => getComputedStyle(el).opacity), "0");
}

async function checkFixtureLight(page) {
  const [before, lit, after] = await page.evaluate(async () => {
    const { geometry } = await import("/card-game/black-pond/ink/pond-world.mjs");
    const { painter } = await import("/card-game/black-pond/ink/pond-paint.mjs");
    const gl = document.createElement("canvas").getContext("webgl2");
    const paint = painter(gl);
    const wall = geometry();
    wall.triangle([-2, 0, 0], [2, 0, 0], [0, 3, 0], "#704732");
    const unlit = paint.mount(wall.pack());
    wall.light(0, 1, 0.55, 0.83);
    const bright = paint.mount(wall.pack());
    try {
      return [unlit, bright, unlit].map(part => {
        paint.render([part], [0, 1, 2, 0, 1, 0.5, 0.5], 96, 96, { realm: 4, wick: null });
        const rgb = new Uint8Array(4);
        gl.readPixels(48, 48, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgb);
        if (gl.getError() !== gl.NO_ERROR) throw Error("Stage WebGL error");
        return [...rgb];
      });
    } finally {
      unlit.dispose();
      bright.dispose();
      paint.dispose();
    }
  });
  assert(lit[0] > before[0] + 20 && lit[0] - before[0] > lit[2] - before[2], "warm fixture spill");
  assert.deepEqual(after, before, "fixture light must clear when changing sets");
}

async function run(page, origin, mode) {
  if (mode === "framing") {
    await page.route("**/card-game/framing.html", r => r.fulfill({ contentType: "text/html", body: "<main></main>" }));
    await page.goto(new URL("/card-game/framing.html", origin).href);
    return page.evaluate(async () => {
      const { createGreekRenderer } = await import("./greek-render.mjs");
      const { pond } = await import("./black-pond/ink/cast.mjs");
      const stage = document.querySelector("main");
      const cast = createGreekRenderer(stage, Object.assign(new EventTarget(), { matches: true }));
      const entries = pond.map(({ id }) => {
        const figure = document.createElement("figure"), image = new Image();
        stage.append(figure);
        figure.append(image);
        image.dataset.source = figure.dataset.avatar = id;
        return { figure, image, actor: { id, pose: "listen", cutout: id } };
      });
      for (const facing of ["left", "right"]) for (const prop of [null, "lamp"]) {
        cast.show(entries.map(e => ({ ...e, actor: { ...e.actor, facing }, state: { prop, lit: !!prop } })));
        const end = performance.now() + 12000;
        while (stage.querySelectorAll("canvas.greek-model").length < pond.length && performance.now() < end)
          await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        for (const { figure, actor } of entries) {
          const canvas = figure.querySelector("canvas.greek-model");
          if (canvas?.hasAttribute("data-lamp") !== !!prop) throw Error("Missing pose for " + actor.id);
          const { width: w, height: h } = canvas;
          const pixels = canvas.getContext("2d").getImageData(0, 0, w, h).data;
          let visible = false;
          for (let i = 0; i < w * h; i++) if (pixels[i * 4 + 3] >= 100) {
            if (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1)
              throw Error([actor.id, facing, prop, "touches frame"].join(" "));
            visible = true;
          }
          if (!visible) throw Error("Empty pose for " + actor.id);
        }
      }
      cast.show([]);
    });
  }
  const gate = mode === "gate",
    ship = "greek-shipmaster",
    place =
      {
        fates: "greek-fates-terrace",
        gate: "greek-gate",
        porch: "greek-academy-porch",
        void: "elysium-void-002",
        pond: "pond",
        dark: "pond",
      }[mode] ?? atlas[mode]?.[0] ?? "greek-harbor";
  const world = fixture(place, {
    sleep: mode === "sleep",
    blind: mode === "blind",
    dark: mode === "dark",
  });
  if (atlas[mode]) {
    const item = atlas[mode][1];
    const holder = mode === "carry" || mode === "lamplight" ? "vale" : mode === "gift" ? "solar-chamuel" : place;
    world.items[item].holder = holder;
    if (holder !== place) holdChoice(world, holder, { item, revision: world.revision });
    if (mode === "temple" || mode === "gift") world.packs["solar-temple"].met["solar-chamuel"] = 0;
    decodeSave(encodeSave(world));
  }
  if (mode === "dark") assert.equal(nightTrailDarkness(world), 1);
  const seen = mode === "harbor" ? [ship] : [];
  let blockedLibrary = 0;
  if (mode === "missing")
    await page.route("**/assets/greek-stage/shared.bin*", (route) => {
      blockedLibrary++;
      return route.abort();
    });
  await seed(page, origin, world, {
    hidden: seen,
    noWebGL: mode === "nowebgl",
    travel: mode === "lamplight",
    enabled: mode !== "toggle" && mode !== "off",
  });
  const actor = (id) =>
    page.locator('#cast .portrait[data-avatar="' + id + '"]');
  if (seen.length) {
    const before = await inspect(page, "harbor-covered");
    assert(before.covered.includes(ship));
    assert.equal(await actor(ship).count(), 0);
    await revealCard(page, ship);
    await actor(ship).waitFor({ state: "attached" });
    await page.keyboard.press("Escape");
    await settle(page);
  }
  const at = await inspect(page, mode);
  if (mode === "harbor" && !development) {
    // A stationary camera must repaint as the clock advances, even with reduced motion.
    const [noon, dusk, midnight] = await page.locator("#stage > [data-ink-place]").evaluate(async canvas => {
      const { renderStageLight } = await import("/card-game/stage-light-view.mjs");
      const samples = [];
      for (const turn of [12, 23, 36]) {
        renderStageLight(canvas.parentElement, { turn, place: canvas.dataset.inkPlace, ease: false });
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
        const { width, height } = canvas;
        const pixels = canvas.getContext("2d").getImageData(0, 0, width, height).data;
        let sum = 0;
        for (let i = 0; i < pixels.length; i += 4 * 97)
          sum += pixels[i] + pixels[i + 1] + pixels[i + 2];
        samples.push(sum / pixels.length);
      }
      return samples;
    });
    assert(noon > dusk && dusk > midnight, "The harbor should fade through dusk");
  }
  if (mode === "cottage") await checkFixtureLight(page);
  if (mode === "dark")
    assert.equal(
      await page.locator("[data-ink-pond], [data-ink-prop]").count(),
      0,
    );
  if (mode === "pond") {
    const shore = page.locator("#stage > [data-ink-pond]");
    await shore.waitFor({ state: "visible" });
    assert(Number(await shore.getAttribute("data-scene-paths")) > 1000);
    assert.equal(
      await page.locator("#stage-figures").evaluate(
        (el) => getComputedStyle(el, "::after").backgroundImage,
      ),
      "none",
      "The traced reeds replace the painted bank",
    );
    for (const id of ["oil", "cloth"]) {
      const prop = page.locator(
        '#cast [data-item="' + id + '"] > canvas[data-ink-prop]',
      );
      await prop.waitFor({ state: "visible" });
      assert(
        await prop.evaluate((el) => {
          const held = el.parentElement;
          const body = held.parentElement;
          const [x, y] = held.style
            .getPropertyValue("--ink-grip")
            .split(",")
            .map(parseFloat);
          const matrix = new DOMMatrixReadOnly(
            getComputedStyle(held).transform,
          );
          const side = parseFloat(getComputedStyle(held).width);
          return (
            body.querySelector(".greek-model") &&
            Math.abs(matrix.e - (x * side) / 100) < 1 &&
            Math.abs(matrix.f - (y * side) / 100) < 1
          );
        }),
      );
      assert(
        await prop.evaluate((el) =>
          el
            .getContext("2d")
            .getImageData(0, 0, 256, 256)
            .data.some((n) => n),
        ),
      );
    }
    await page.waitForFunction(async () => {
      const { stageLight } = await import("/card-game/stage-light-view.mjs");
      const stage = document.querySelector("#stage");
      const pool = stageLight(stage)?.pools.find((p) => p.portable);
      const body = stage.querySelector('[data-avatar="vale"] .portrait-body');
      if (!pool || !body?.querySelector("canvas[data-lamp]")) return false;
      const art = stage.querySelector(".stage-figures").getBoundingClientRect();
      const box = body.getBoundingClientRect();
      const style = getComputedStyle(body);
      const expected = (axis) =>
        parseFloat(style.getPropertyValue("--ink-" + axis)) / 100;
      return (
        Math.abs(
          art.left +
            (pool.x * art.width) / 100 -
            box.left -
            expected("x") * box.width,
        ) < 3 &&
        Math.abs(
          art.top +
            (pool.y * art.height) / 100 -
            box.top -
            expected("y") * box.height,
        ) < 3
      );
    });
  }
  if (mode === "missing") assert(blockedLibrary > 0);
  assert.equal(at.place, place);
  assert.equal(at.blind, mode === "blind");
  assert.equal(at.castHidden, mode === "blind" ? "true" : "false");
  if (mode === "blind") return;
  const cast = atlas[mode] ? sceneStaging(world).actors.map(a => a.id) : sceneCast(world).filter(Boolean);
  for (const id of cast) {
    const who = at.actors.find((a) => a.id === id);
    assert(who, "Missing " + id + " at " + mode);
    assert.equal(who.cutout, portrait(id, who.attributes.facing, world));
    assert(who.decoded, "Undecoded image for " + id);
  }
  if (mode === "toggle") {
    for (const on of [true, false]) {
      await openSettings(page);
      const button = page.locator("#greek-stage-toggle");
      assert.equal(await button.getAttribute("aria-pressed"), String(!on));
      await pressSetting(page, "greek-stage", 0);
      const action = page.locator("#setting-greek-stage");
      assert.equal(
        await actionLabel(action),
        on ? "Use Painted + Ink" : "Use illustrated cast",
      );
      await action.click();
      await page.waitForFunction(
        (on) => (localStorage.getItem("cosyworld.greek-stage") === "3d") === on,
        on,
      );
      await closeSettings(page);
      await settle(page);
      const updated = await inspect(page, on ? "on" : "off");
      assert.equal(updated.turn, at.turn);
      if (on) {
        await page.reload();
        await settle(page);
        await inspect(page, "reloaded");
      }
    }
  }
  if (atlas[mode]) {
    const [, item] = atlas[mode];
    const container = mode === "carry" || mode === "lamplight" ? '#cast [data-avatar="vale"]'
      : mode === "gift" ? ".stage-figures[data-ink-home]" : "#floor-items";
    const prop = page.locator(container + ' [data-item="' + item + '"]');
    if (container === "#floor-items") await checkFloor(page, item);
    else {
      await prop.locator("[data-ink-prop]").waitFor({ state: "visible" });
      assert.equal(await prop.locator("img").first().evaluate(el => getComputedStyle(el).opacity), "0");
    }
    if (mode === "temple" || mode === "gift") {
      await page.waitForFunction(() => document.querySelector(".stage-figures[data-ink-home] .stage-figure")?.naturalWidth > 0);
      assert.equal(await page.locator(".stage-figures[data-ink-home] .stage-figure").isVisible(), true);
    }
  }
  if (mode === "porch" || mode === "void" || atlas[mode]) {
    const target = atlas[mode] ? atlas[mode][2] : mode === "porch" ? "greek-academy" : "elysium-void-003";
    const plate = at.canvases.find(c => c.visible && c.data.inkPlace === place);
    assert(Number(plate?.data.scenePaths) > 100, "missing ink landscape at " + place);
    if (!target) return;
    assert(legalActions(world).some(a => a.kind === "move" && a.target === target), target);
    if (mode === "void") await checkFloor(page, "elysium-ring-outer");
    await page.evaluate((target) => {
      const cameras = new Set();
      const tracker = new MutationObserver(() => {
        const stage = document.querySelector("[data-ink-place]");
        if (stage?.dataset.inkPlace === target) cameras.add(stage.dataset.camera);
      });
      tracker.observe(document.querySelector("#stage"), {
        subtree: true, attributes: true, attributeFilter: ["data-camera", "data-ink-place"],
      });
      window.finishMove = () => {
        tracker.disconnect();
        return [...cameras];
      };
    }, target);
    await page.keyboard.press("Escape");
    await selectCard(page, target, { touch: width < 700 });
    await readyActionButton(page, "move").first().click();
    await page.locator('[data-ink-place="' + target + '"]').waitFor({ state: "visible" });
    await settle(page);
    const next = await inspect(page, target);
    assert.equal(next.turn, world.turn + 1);
    assert.equal(next.place, target);
    const cameras = await page.evaluate(() => window.finishMove());
    if (env.MOTION === "1") assert(cameras.length >= 2, "the camera must move");
    else assert.equal(cameras.length, 1, "reduced motion should cut directly");
    assert.equal(next.canvases.filter(c => c.visible && c.data.inkPlace).length, 1);
  }
  if (gate) {
    const target = "greek-courtyard";
    assert(
      legalActions(world).some((a) => a.kind === "move" && a.target === target),
    );
    await page.keyboard.press("Escape");
    await selectCard(page, target, { touch: width < 700 });
    await readyActionButton(page, "move").first().click();
    await page.waitForFunction(
      ({ key, target }) =>
        JSON.parse(localStorage.getItem(key)).actors.vale.place === target,
      { key, target },
    );
    await settle(page);
    const next = await inspect(page, "courtyard");
    assert.equal(next.turn, world.turn + 1);
    assert.equal(next.place, target);
    assert(next.actors.some((a) => a.id === "greek-baker"));
    const token = next.canvases.find(c => c.data.inkProp?.startsWith("greek-household-token"));
    assert.equal(token?.avatar, "greek-baker");
    for (const item of ["greek-wine-skin", "greek-oil-flask"]) await checkFloor(page, item);
    assert(
      next.actors
        .find((a) => a.id === "greek-baker")
        .label.includes("Household Token"),
    );
    assert(
      !next.actors.some((a) => a.id === "greek-guard" && a.hidden !== "true"),
    );
  }
}

async function main() {
  await mkdir(out, { recursive: true });
  const server = createServer();
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(0, "127.0.0.1", ok),
  );
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: process.platform === "darwin" ? ["--use-angle=metal", "--enable-gpu"] : [
        "--enable-unsafe-swiftshader",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
      ],
    });
    for (const mode of cases) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: width < 700,
        reducedMotion: env.MOTION === "1" ? "no-preference" : "reduce",
      });
      page.setDefaultTimeout(development ? 45000 : 13000);
      if (development) {
        await devPasskeySession(page, { baseUrl: DEV_URL });
        await page.route("**/*", (route) =>
          route.request().method() === "GET" ? route.continue() : route.abort(),
        );
      }
      const errors = [],
        requests = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("response", (res) => {
        const path = new URL(res.url()).pathname;
        if (/\.(glb|bin)$/.test(path)) requests.push([res.status(), path]);
        if (res.status() >= 400 && /\.(glb|bin|webp|png|mjs)$/.test(path))
          errors.push(res.status() + " " + path);
      });
      try {
        await run(
          page,
          development ? DEV_URL : "http://127.0.0.1:" + server.address().port,
          mode,
        );
        assert.deepEqual(errors, []);
        if (mode === "blind" || mode === "dark" || mode === "nowebgl")
          assert.deepEqual(requests, []);
        if (mode === "toggle") assert(requests.length > 0);
      } catch (e) {
        console.error(
          mode,
          errors,
          requests,
          await page
            .locator("#cast .portrait")
            .evaluateAll((nodes) =>
              nodes.map((n) => [
                n.dataset.avatar,
                n.dataset.pose,
                n.querySelector("img")?.dataset.source,
                n.querySelector("canvas.greek-model")?.dataset.kind,
                n.querySelector("canvas.greek-model")?.getBoundingClientRect()
                  .width,
                n.querySelector(".portrait-held-item")?.dataset.item,
              ]),
            ),
        );
        await page
          .screenshot({ path: resolve(out, mode + "-failure.png") })
          .catch(() => {});
        throw e;
      } finally {
        report.push({ mode, errors, requests });
        await page.close();
      }
    }
    console.log("Passed", cases, "Evidence", out);
  } finally {
    await writeFile(
      resolve(out, "results.json"),
      JSON.stringify(report, null, 2),
    );
    await browser?.close();
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}
await main();
