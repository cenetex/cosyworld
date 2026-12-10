#!/usr/bin/env node
// Procedurally composes the Deep Wilderness pack from the 4 inked-storybook
// sprite sheets in v2/content/wilderness/sprites/ using sharp.
//   node v2/scripts/build-wilderness.mjs
//   node v2/scripts/build-wilderness.mjs --check

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import {
  BIOMES,
  STAGE_H,
  STAGE_W,
  WILDERNESS_ITEMS,
  WILDERNESS_LOOT_TABLES,
  WILDERNESS_MONSTERS,
  WILDERNESS_ROOMS,
  WILDERNESS_SEED,
  hashText,
  rngFor,
  stageLightFor,
  stagingFor,
} from "./wilderness-recipes.mjs";

const v2 = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SPRITE_DIR = path.join(v2, "content/wilderness/sprites");
const OUT_ASSETS = path.join(v2, "card-game/assets/wilderness");
const PACK_FILE = path.join(v2, "content/wilderness/card-world.json");
const MANIFEST_FILE = path.join(v2, "content/wilderness/manifest.json");
const STAGE_LIGHT_FILE = path.join(v2, "card-game/stage-light.json");
const STAGING_FILE = path.join(v2, "card-game/assets/staging/worlds.json");

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (t) => t * t * (3 - 2 * t);

const metaCache = new Map();
async function spriteMeta(name) {
  if (!metaCache.has(name)) {
    const file = path.join(SPRITE_DIR, `${name}.png`);
    const meta = await sharp(file).metadata();
    metaCache.set(name, { file, width: meta.width, height: meta.height });
  }
  return metaCache.get(name);
}

function makeCanvas(biome, sun) {
  const buf = new Uint8ClampedArray(STAGE_W * STAGE_H * 4);
  const { skyTop, skyHor, gndTop, gndBot, sunRgb } = biome;
  const splitY = 0.54;
  const [sxN, syN, sunStr] = sun || [0.5, 0.26, 0.38];
  const sx = sxN * STAGE_W;
  const sy = syN * STAGE_H;

  for (let y = 0; y < STAGE_H; y++) {
    const yn = y / (STAGE_H - 1);
    const tSky = Math.pow(clamp(yn / splitY, 0, 1), 0.85);
    const sr = skyTop[0] + (skyHor[0] - skyTop[0]) * tSky;
    const sg = skyTop[1] + (skyHor[1] - skyTop[1]) * tSky;
    const sb = skyTop[2] + (skyHor[2] - skyTop[2]) * tSky;

    const tGnd = clamp((yn - splitY) / (1 - splitY), 0, 1);
    const gr = gndTop[0] + (gndBot[0] - gndTop[0]) * tGnd;
    const gg = gndTop[1] + (gndBot[1] - gndTop[1]) * tGnd;
    const gb = gndTop[2] + (gndBot[2] - gndTop[2]) * tGnd;

    const b = smoothstep(clamp((yn - (splitY - 0.06)) / 0.14, 0, 1));
    const br = sr * (1 - b) + gr * b;
    const bg = sg * (1 - b) + gg * b;
    const bb = sb * (1 - b) + gb * b;
    const dy = (y - sy) / (STAGE_H * 0.48);
    const dy2 = dy * dy;

    for (let x = 0; x < STAGE_W; x++) {
      const dx = (x - sx) / (STAGE_W * 0.42);
      const glow = Math.min(1, Math.exp(-(dx * dx + dy2) * 2.5) * sunStr);
      const off = (y * STAGE_W + x) * 4;
      buf[off] = clamp(br * (1 - glow * 0.42) + sunRgb[0] * glow * 0.9, 0, 255);
      buf[off + 1] = clamp(bg * (1 - glow * 0.42) + sunRgb[1] * glow * 0.9, 0, 255);
      buf[off + 2] = clamp(bb * (1 - glow * 0.42) + sunRgb[2] * glow * 0.9, 0, 255);
      buf[off + 3] = 255;
    }
  }
  return buf;
}

function blendOver(dst, src, sw, sh, x0, y0) {
  const sxStart = x0 < 0 ? -x0 : 0;
  const syStart = y0 < 0 ? -y0 : 0;
  const sxEnd = Math.min(sw, STAGE_W - x0);
  const syEnd = Math.min(sh, STAGE_H - y0);
  for (let sy = syStart; sy < syEnd; sy++) {
    const dy = y0 + sy;
    let sOff = (sy * sw + sxStart) * 4;
    let dOff = (dy * STAGE_W + x0 + sxStart) * 4;
    for (let sx = sxStart; sx < sxEnd; sx++, sOff += 4, dOff += 4) {
      const a = src[sOff + 3] / 255;
      if (a <= 0.002) continue;
      if (a >= 0.996) {
        dst[dOff] = src[sOff];
        dst[dOff + 1] = src[sOff + 1];
        dst[dOff + 2] = src[sOff + 2];
        dst[dOff + 3] = 255;
      } else {
        const inv = 1 - a;
        dst[dOff] = src[sOff] * a + dst[dOff] * inv;
        dst[dOff + 1] = src[sOff + 1] * a + dst[dOff + 1] * inv;
        dst[dOff + 2] = src[sOff + 2] * a + dst[dOff + 2] * inv;
        dst[dOff + 3] = 255;
      }
    }
  }
}

function drawGroundWash(buf, biome, yTop = 450, seed = 7) {
  const rng = rngFor(seed);
  const { gndTop, gndBot } = biome;
  for (let y = yTop; y < STAGE_H; y++) {
    const t = clamp((y - yTop) / Math.max(1, STAGE_H - yTop), 0, 1);
    const a = smoothstep(t) * 0.94;
    const inv = 1 - a;
    const yn = (y / STAGE_H) * 8;
    const br = gndTop[0] + (gndBot[0] - gndTop[0]) * t;
    const bg = gndTop[1] + (gndBot[1] - gndTop[1]) * t;
    const bb = gndTop[2] + (gndBot[2] - gndTop[2]) * t;
    for (let x = 0; x < STAGE_W; x++) {
      const xn = (x / STAGE_W) * 14;
      const wave =
        Math.sin(xn * 1.7 + Math.cos(yn * 2.1)) *
        Math.cos(yn * 2.7 - xn * 0.9) *
        7.5;
      const grain = (rng() - 0.5) * 4.2 + wave;
      const off = (y * STAGE_W + x) * 4;
      buf[off] = clamp(br + grain, 0, 255) * a + buf[off] * inv;
      buf[off + 1] = clamp(bg + grain, 0, 255) * a + buf[off + 1] * inv;
      buf[off + 2] = clamp(bb + grain, 0, 255) * a + buf[off + 2] * inv;
    }
  }
}

function drawMist(buf, mist, rgb) {
  const { cx, cy, rw, rh, str } = mist;
  const x0 = Math.max(0, Math.floor(cx - rw * 2));
  const x1 = Math.min(STAGE_W, Math.ceil(cx + rw * 2));
  const y0 = Math.max(0, Math.floor(cy - rh * 2));
  const y1 = Math.min(STAGE_H, Math.ceil(cy + rh * 2));
  for (let y = y0; y < y1; y++) {
    const dy = (y - cy) / rh;
    const dy2 = dy * dy;
    for (let x = x0; x < x1; x++) {
      const dx = (x - cx) / rw;
      const a = Math.exp(-(dx * dx + dy2) * 1.8) * str;
      if (a <= 0.003) continue;
      const inv = 1 - a;
      const off = (y * STAGE_W + x) * 4;
      buf[off] = rgb[0] * a + buf[off] * inv;
      buf[off + 1] = rgb[1] * a + buf[off + 1] * inv;
      buf[off + 2] = rgb[2] * a + buf[off + 2] * inv;
    }
  }
}

function drawContactShadow(buf, cx, by, nw, shadow, hazeAmt = 0) {
  if (shadow <= 0.01) return;
  const rx = Math.max(10, nw * 0.34);
  const ry = Math.max(6, rx * 0.16);
  const maxA = shadow * (1 - hazeAmt * 0.65);
  const x0 = Math.max(0, Math.floor(cx - rx * 1.8));
  const x1 = Math.min(STAGE_W, Math.ceil(cx + rx * 1.8));
  const y0 = Math.max(0, Math.floor(by - ry * 1.8));
  const y1 = Math.min(STAGE_H, Math.ceil(by + ry * 1.8));
  for (let y = y0; y < y1; y++) {
    const dy = (y - by) / ry;
    const dy2 = dy * dy;
    for (let x = x0; x < x1; x++) {
      const dx = (x - cx) / rx;
      const a = Math.exp(-(dx * dx + dy2) * 1.9) * maxA;
      if (a <= 0.003) continue;
      const inv = 1 - a;
      const off = (y * STAGE_W + x) * 4;
      buf[off] = 22 * a + buf[off] * inv;
      buf[off + 1] = 28 * a + buf[off + 1] * inv;
      buf[off + 2] = 20 * a + buf[off + 2] * inv;
    }
  }
}

async function drawSprite(buf, item, biome, mode = "grounded") {
  const meta = await spriteMeta(item.n);
  const sx = item.w ? item.w / meta.width : (item.sc ?? 1);
  const sy = sx * (item.asp ?? 1);
  const nw = Math.max(2, Math.round(meta.width * sx));
  const nh = Math.max(2, Math.round(meta.height * sy));

  let pipe = sharp(meta.file).ensureAlpha();
  if (item.fl) pipe = pipe.flop();
  pipe = pipe.resize(nw, nh, { fit: "fill", kernel: sharp.kernel.lanczos3 });
  const { data } = await pipe.raw().toBuffer({ resolveWithObject: true });

  const hz = item.hz ?? 0;
  const bf = item.bf ?? 0;
  const sf = item.sf ?? 0;
  const br = item.br ?? 1;
  const al = item.al ?? 1;
  const [hr, hg, hb] = biome.haze;

  if (hz > 0.001 || bf > 0.001 || sf > 0.001 || br !== 1 || al < 0.999) {
    for (let y = 0; y < nh; y++) {
      const rowFade =
        bf > 0.001 ? smoothstep(clamp((1 - y / Math.max(1, nh - 1)) / bf, 0, 1)) : 1;
      for (let x = 0; x < nw; x++) {
        const off = (y * nw + x) * 4;
        if (data[off + 3] === 0) continue;
        let colFade = 1;
        if (sf > 0.001) {
          const xn = x / Math.max(1, nw - 1);
          colFade = smoothstep(Math.min(clamp(xn / sf, 0, 1), clamp((1 - xn) / sf, 0, 1)));
        }
        let r = data[off] * br;
        let g = data[off + 1] * br;
        let b = data[off + 2] * br;
        if (hz > 0.001) {
          r = r * (1 - hz) + hr * hz;
          g = g * (1 - hz) + hg * hz;
          b = b * (1 - hz) + hb * hz;
        }
        data[off] = clamp(r, 0, 255);
        data[off + 1] = clamp(g, 0, 255);
        data[off + 2] = clamp(b, 0, 255);
        data[off + 3] = Math.round(data[off + 3] * rowFade * colFade * al);
      }
    }
  }

  if (mode === "top") {
    const x0 = item.side === "right" ? Math.round(STAGE_W - nw + item.x) : Math.round(item.x);
    blendOver(buf, data, nw, nh, x0, Math.round(item.y));
  } else {
    if (item.sh) drawContactShadow(buf, item.cx, item.by, nw, item.sh, hz);
    blendOver(buf, data, nw, nh, Math.round(item.cx - nw / 2), Math.round(item.by - nh));
  }
}

function finishGrade(buf, biome, vignette = 0.15) {
  const [wr, wg, wb, wAmt] = biome.warmTint;
  for (let y = 0; y < STAGE_H; y++) {
    const ny = (y / (STAGE_H - 1)) * 2 - 1;
    const ny2 = (ny * 1.05) ** 2;
    for (let x = 0; x < STAGE_W; x++) {
      const nx = (x / (STAGE_W - 1)) * 2 - 1;
      const r2 = (nx * 0.92) ** 2 + ny2;
      const v = 1 - clamp((r2 - 0.5) * vignette, 0, 0.34);
      const off = (y * STAGE_W + x) * 4;
      let r = buf[off];
      let g = buf[off + 1];
      let b = buf[off + 2];
      r = r * (1 - wAmt) + ((r * wr) / 255) * wAmt * 1.08 + wr * wAmt * 0.08;
      g = g * (1 - wAmt) + ((g * wg) / 255) * wAmt * 1.08 + wg * wAmt * 0.08;
      b = b * (1 - wAmt) + ((b * wb) / 255) * wAmt * 1.08 + wb * wAmt * 0.08;
      buf[off] = clamp(r * v, 0, 255);
      buf[off + 1] = clamp(g * v, 0, 255);
      buf[off + 2] = clamp(b * v, 0, 255);
    }
  }
}

async function composeRoom(room, seed) {
  const biome = BIOMES[room.biome];
  const roomSeed = (seed ^ hashText(room.id)) >>> 0;
  const buf = makeCanvas(biome, room.sun);

  for (const h of room.horizons) await drawSprite(buf, h, biome);
  for (const m of room.mist || []) drawMist(buf, m, biome.mistRgb);
  drawGroundWash(buf, biome, 455, roomSeed);
  for (const g of room.ground) await drawSprite(buf, g, biome);
  const sortedProps = [...room.props].sort((a, b) => a.by - b.by);
  for (const p of sortedProps) await drawSprite(buf, p, biome);
  for (const t of room.top || []) await drawSprite(buf, t, biome, "top");

  finishGrade(buf, biome, 0.15);
  return sharp(Buffer.from(buf), { raw: { width: STAGE_W, height: STAGE_H, channels: 4 } })
    .removeAlpha()
    .webp({ quality: 90, effort: 5 })
    .toBuffer();
}

function buildPackDoc() {
  const places = {};
  for (const room of WILDERNESS_ROOMS) {
    places[room.id] = {
      biome: room.biome,
      name: room.name,
      text: room.text,
      persona: room.persona,
      exits: room.exits,
      backdrop: `assets/wilderness/${room.file}`,
      stage: { focus: { x: 50, y: 58 } },
      ...(room.shrine ? { shrine: true } : {}),
    };
  }
  return {
    schemaVersion: 1,
    id: "wilderness",
    packId: "cosyworld.wilderness",
    revision: 6,
    name: "The Deep Wilderness",
    description:
      "Twelve interconnected woodland trails, wildflower meadows, mountain lakes and snowy ridges beyond the elemental doors. The orbs laid at a carving shape the trails behind it.",
    tone: "Quiet mountain air, weathered wood and moss, wide horizons and unhurried travel along old footpaths.",
    entry: WILDERNESS_ROOMS[0].id,
    itemTags: ["gem", "gem-fragment", "treasure"],
    places,
    avatars: WILDERNESS_MONSTERS,
    items: WILDERNESS_ITEMS,
    lootTables: WILDERNESS_LOOT_TABLES,
  };
}

async function writeJson(file, doc, check) {
  const next = `${JSON.stringify(doc, null, 2)}\n`;
  if (check) {
    const prev = await readFile(file, "utf8").catch(() => null);
    if (prev !== next) throw new Error(`${path.relative(v2, file)} is out of date`);
    return;
  }
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, next);
}

async function main() {
  const check = process.argv.includes("--check");
  const seed = Number(process.env.WILDERNESS_SEED || WILDERNESS_SEED);
  if (!check) await mkdir(OUT_ASSETS, { recursive: true });

  const manifestRooms = [];
  for (const room of WILDERNESS_ROOMS) {
    const target = path.join(OUT_ASSETS, room.file);
    const webp = await composeRoom(room, seed);
    if (check) {
      const prev = await readFile(target).catch(() => null);
      if (!prev || !prev.equals(webp))
        throw new Error(`assets/wilderness/${room.file} is out of date`);
    } else {
      await writeFile(target, webp);
    }
    manifestRooms.push({
      id: room.id,
      biome: room.biome,
      backdrop: `assets/wilderness/${room.file}`,
      light: stageLightFor(room),
    });
  }

  await writeJson(PACK_FILE, buildPackDoc(), check);
  await writeJson(
    MANIFEST_FILE,
    { schemaVersion: 1, seed, generator: "v2/scripts/build-wilderness.mjs", rooms: manifestRooms },
    check,
  );

  // Sync wilderness lighting entries into stage-light.json
  const stageLight = JSON.parse(await readFile(STAGE_LIGHT_FILE, "utf8"));
  for (const room of WILDERNESS_ROOMS) stageLight.places[room.id] = stageLightFor(room);
  await writeJson(STAGE_LIGHT_FILE, stageLight, check);

  // Sync wilderness cast floor spots into assets/staging/worlds.json
  const staging = JSON.parse(await readFile(STAGING_FILE, "utf8"));
  for (const room of WILDERNESS_ROOMS) staging.places[room.id] = stagingFor(room);
  await writeJson(STAGING_FILE, staging, check);

  console.log(
    `${check ? "Verified" : "Built"} ${WILDERNESS_ROOMS.length} procedural wilderness scenes (seed ${seed}).`,
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
