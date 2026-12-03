import sharp from "sharp";

const WIDTH = 1200;
const CARD = 150;
const GAP = 14;
const MOST = 7;
const TIMEOUT_MS = 15000;

export function sceneOf(art, place, { standing, lying } = {}, faceOf = () => null) {
  const backdrop = art?.places?.[place];
  if (!backdrop) return null;
  const at = (where) => Object.keys(where ?? {}).filter((id) => where[id] === place);
  const faces = at(standing).map((id) => art.faces?.[id] ?? faceOf(id)).filter(Boolean);
  const items = at(lying).map((id) => art.items?.[id]).filter(Boolean);
  const cards = [...faces.slice(0, MOST - Math.min(items.length, 3)), ...items].slice(0, MOST);
  return { backdrop, cards };
}

async function bytes(fetch, url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status !== 200) throw new Error(`http-${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function card(fetch, url) {
  try {
    const face = await sharp(await bytes(fetch, url)).resize(CARD - 8, CARD - 8, { fit: "cover", position: "top" }).png().toBuffer();
    return await sharp(face).extend({ top: 4, bottom: 4, left: 4, right: 4, background: "#f4ecd8" }).png().toBuffer();
  } catch {
    return null;
  }
}

export async function drawScene(scene, fetch) {
  if (!scene?.cards.length) return null;
  try {
    const back = sharp(await bytes(fetch, scene.backdrop)).resize({ width: WIDTH });
    const { data, info } = await back.png().toBuffer({ resolveWithObject: true });
    const drawn = (await Promise.all(scene.cards.map((url) => card(fetch, url)))).filter(Boolean);
    if (!drawn.length) return null;
    const row = drawn.length * CARD + (drawn.length - 1) * GAP;
    const left = Math.max(0, Math.round((info.width - row) / 2));
    const top = Math.max(0, info.height - CARD - GAP);
    const placed = drawn.map((input, i) => ({ input, left: left + i * (CARD + GAP), top }));
    return await sharp(data).composite(placed).webp({ quality: 82 }).toBuffer();
  } catch {
    return null;
  }
}
