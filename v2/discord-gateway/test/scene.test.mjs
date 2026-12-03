import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { drawScene, sceneOf } from "../src/scene.mjs";

const art = {
  places: { pond: "https://x/pond.webp" },
  faces: { pip: "https://x/pip.webp", oak: "https://x/oak.webp" },
  items: { reed: "https://x/reed.png", stone: "https://x/stone.png" },
};

test("a scene is the place's picture with cards for the avatars and items there", () => {
  const here = { standing: { pip: "pond", oak: "attic", vale: "pond", ghost: "pond" }, lying: { reed: "pond", stone: "vale", plain: "pond" } };
  const faceOf = (id) => (id === "vale" ? "https://x/vale.webp" : null);
  assert.deepEqual(sceneOf(art, "pond", here, faceOf), { backdrop: "https://x/pond.webp", cards: ["https://x/pip.webp", "https://x/vale.webp", "https://x/reed.png"] });
  assert.deepEqual(sceneOf(art, "pond", {}), { backdrop: "https://x/pond.webp", cards: [] });
  assert.equal(sceneOf(art, "attic", here), null);
  const crowd = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`f${i}`, "pond"]));
  const many = { faces: Object.fromEntries(Object.keys(crowd).map((id) => [id, `https://x/${id}`])), places: art.places, items: { a: "https://x/a", b: "https://x/b", c: "https://x/c", d: "https://x/d" } };
  const cards = sceneOf(many, "pond", { standing: crowd, lying: { a: "pond", b: "pond", c: "pond", d: "pond" } }).cards;
  assert.deepEqual(cards, ["https://x/f0", "https://x/f1", "https://x/f2", "https://x/f3", "https://x/a", "https://x/b", "https://x/c"]);
});

test("the drawn scene is a webp of the place with the cards along the bottom, and a missing picture draws nothing", async () => {
  const solid = (width, height, r) => sharp({ create: { width, height, channels: 3, background: { r, g: 0, b: 0 } } }).png().toBuffer();
  const files = { "https://x/pond.webp": await solid(1600, 900, 10), "https://x/pip.webp": await solid(256, 256, 250) };
  const fetch = async (url) => (files[url] ? { status: 200, arrayBuffer: async () => files[url] } : { status: 404 });
  const drawn = await drawScene({ backdrop: "https://x/pond.webp", cards: ["https://x/pip.webp", "https://x/gone.png"] }, fetch);
  const meta = await sharp(drawn).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ["webp", 1200, 675]);
  const { data, info } = await sharp(drawn).raw().toBuffer({ resolveWithObject: true });
  const red = (x, y) => data[(y * info.width + x) * info.channels];
  assert.ok(red(600, 590) > 200, "card in the middle of the bottom row");
  assert.ok(red(600, 100) < 40, "place above it");
  assert.equal(await drawScene({ backdrop: "https://x/gone.webp", cards: ["https://x/pip.webp"] }, fetch), null);
  assert.equal(await drawScene({ backdrop: "https://x/pond.webp", cards: [] }, fetch), null);
  assert.equal(await drawScene({ backdrop: "https://x/pond.webp", cards: ["https://x/gone.png"] }, fetch), null);
});
