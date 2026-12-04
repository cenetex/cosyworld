import sharp from "sharp";

sharp.cache({ memory: 16, files: 0 });

const WIDTH = 1200;
const MOST = 6;
const TIMEOUT_MS = 15000;
const KEPT = 32;
const TINT = 0.16;
const BOX = { side: 0.07, top: 0.08, floor: 0.05 };

function floorHash(text) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function floorSpots(ids, place, table) {
  const taken = new Set();
  const placed = {};
  for (const id of [...ids].sort()) {
    const hash = floorHash(`${place}:${id}`);
    let spot = hash % table.length;
    while (taken.has(spot)) spot = (spot + 1) % table.length;
    taken.add(spot);
    const [x, lift] = table[spot];
    placed[id] = { x: x + (((hash >>> 8) % 21) - 10) / 5, lift: lift + ((hash >>> 16) % 11) / 10 };
  }
  return placed;
}

function castSpots(count, cast, mark) {
  if (count === 1) return [[mark ?? cast.one[0][0], ...cast.one[0].slice(1)]];
  if (count === 2) return cast.two;
  if (count === 3) return cast.three;
  const { from, span, lead, rest } = cast.crowd;
  return Array.from({ length: count }, (_, i) => [from + (i * span) / (count - 1), ...(i === 0 ? lead : rest)]);
}

export function sceneOf(art, place, { standing, lying } = {}, portraitOf = () => null) {
  const backdrop = art?.places?.[place];
  const tables = art?.stage;
  if (!backdrop || !tables) return null;
  const stage = art.stages?.[place] ?? {};
  const at = (where) => Object.keys(where ?? {}).filter((id) => where[id] === place).sort();
  const cast = at(standing)
    .filter((id) => id !== stage.resident)
    .map((id) => ({ id, url: art.faces?.[id] ?? portraitOf(id) }))
    .filter(({ url }) => url)
    .slice(0, MOST);
  const things = at(lying)
    .map((id) => ({ id, url: art.items?.[id] }))
    .filter(({ url }) => url)
    .slice(0, tables.floorSpots.wide.length);
  if (!cast.length && !things.length) return null;
  const spots = castSpots(cast.length, tables.cast, typeof stage.mark === "number" ? stage.mark : undefined);
  const figures = cast.map(({ url }, i) => ({ url, x: spots[i][0], scale: spots[i][1], floor: spots[i][2] }));
  const floor = floorSpots(things.map(({ id }) => id), place, tables.floorSpots.wide);
  const items = things.map(({ id, url }) => ({ url, ...floor[id] }));
  const key = [place, ...cast.map(({ id }) => id), "|", ...things.map(({ id }) => id)].join(",");
  return { key, backdrop, figures, items };
}

async function bytes(fetch, url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status !== 200) throw new Error(`http-${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function shadow(width) {
  const w = Math.max(8, Math.round(width));
  const h = Math.max(4, Math.round(w * 0.18));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 3}"><defs><filter id="b"><feGaussianBlur stdDeviation="${h / 3}"/></filter></defs><ellipse cx="${w}" cy="${h * 1.5}" rx="${w / 2}" ry="${h / 2}" fill="#080913" fill-opacity="0.55" filter="url(#b)"/></svg>`;
  return { input: Buffer.from(svg), width: w * 2, height: h * 3 };
}

async function cutout(fetch, url, box, tint) {
  try {
    const fitted = await sharp(await bytes(fetch, url))
      .ensureAlpha()
      .resize(Math.max(1, Math.round(box.width)), Math.max(1, Math.round(box.height)), { fit: "contain", position: "bottom", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();
    const wash = { create: { width: Math.round(box.width), height: Math.round(box.height), channels: 4, background: { ...tint, alpha: TINT } } };
    return await sharp(fitted).composite([{ input: wash, blend: "atop" }]).png().toBuffer();
  } catch {
    return null;
  }
}

async function compose(scene, fetch) {
  const back = await sharp(await bytes(fetch, scene.backdrop)).resize({ width: WIDTH }).removeAlpha().png().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = back.info;
  const { dominant } = await sharp(back.data).stats();
  const tint = { r: dominant.r, g: dominant.g, b: dominant.b };
  const left = W * BOX.side;
  const wide = W - 2 * left;
  const tall = H * (1 - BOX.top - BOX.floor);
  const ground = H * BOX.floor;
  const placed = [];
  const prop = Math.min(104, Math.max(56, H * 0.1));
  let drawnCount = 0;
  let missed = 0;
  const lay = async (url, x, bottom, width, height) => {
    const frame = { left: Math.round(x - width / 2), top: Math.round(H - bottom - height), width, height };
    const drawn = await cutout(fetch, url, frame, tint);
    if (!drawn) {
      missed += 1;
      return [];
    }
    drawnCount += 1;
    const under = shadow(width * 0.8);
    return [
      { input: under.input, left: Math.round(x - under.width / 2), top: Math.round(H - bottom - under.height / 2) },
      { input: drawn, left: frame.left, top: frame.top },
    ];
  };
  for (const item of scene.items) {
    const size = prop * (1 - item.lift * 0.04);
    const x = Math.min(W - size / 2 - 4, Math.max(size / 2 + 4, (W * item.x) / 100));
    placed.push(await lay(item.url, x, ground + item.lift * 0.012 * H, size, size));
  }
  const figures = [...scene.figures].reverse();
  for (const figure of figures) {
    const height = figure.scale * tall;
    placed.push(await lay(figure.url, left + (wide * figure.x) / 100, ground + (figure.floor / 100) * tall, (height * 2) / 3, height));
  }
  if (!drawnCount) return null;
  const buffer = await sharp(back.data).composite(placed.flat()).webp({ quality: 82 }).toBuffer();
  return { buffer, complete: missed === 0 };
}

function cacheKey(scene) {
  return [
    scene.key,
    scene.backdrop,
    ...scene.figures.map((f) => f.url),
    "|",
    ...scene.items.map((i) => i.url),
  ].join("\n");
}

export function sceneDrawer(fetch, kept = new Map()) {
  const inflight = new Map();
  return async (scene) => {
    if (!scene) return null;
    const key = cacheKey(scene);
    if (kept.has(key)) {
      const hit = kept.get(key);
      kept.delete(key);
      kept.set(key, hit);
      return hit;
    }
    if (inflight.has(key)) return inflight.get(key);
    const job = (async () => {
      let result = null;
      try {
        result = await compose(scene, fetch);
      } catch {
        result = null;
      }
      if (result?.buffer && result.complete) {
        kept.set(key, result.buffer);
        if (kept.size > KEPT) kept.delete(kept.keys().next().value);
      }
      return result?.buffer ?? null;
    })().finally(() => inflight.delete(key));
    inflight.set(key, job);
    return job;
  };
}
