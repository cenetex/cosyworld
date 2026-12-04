import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { sceneDrawer, sceneOf } from "../src/scene.mjs";

const stage = JSON.parse(readFileSync(new URL("../../card-game/stage.json", import.meta.url)));
const art = {
  places: { pond: "https://x/pond.webp", clearing: "https://x/clearing.webp" },
  faces: { pip: "https://x/pip.webp", oak: "https://x/oak.webp", badger: "https://x/badger.webp" },
  items: { reed: "https://x/reed.png", stone: "https://x/stone.png" },
  stages: { clearing: { mark: 45, resident: "badger" } },
  stage,
};

test("a scene stands the avatars on the game's stage and lays the items on its floor spots", () => {
  const here = { standing: { pip: "pond", oak: "attic", vale: "pond", ghost: "pond" }, lying: { reed: "pond", stone: "vale", plain: "pond" } };
  const portraitOf = (id) => (id === "vale" ? "https://x/vale.png" : null);
  const scene = sceneOf(art, "pond", here, portraitOf);
  assert.equal(scene.key, "pond,pip,vale,|,reed");
  assert.deepEqual(scene.figures, [
    { url: "https://x/pip.webp", x: 24, scale: 1, floor: 0 },
    { url: "https://x/vale.png", x: 76, scale: 0.9, floor: 0 },
  ]);
  assert.equal(scene.items.length, 1);
  assert.equal(scene.items[0].url, "https://x/reed.png");
  assert.ok(stage.floorSpots.wide.some(([x, lift]) => Math.abs(scene.items[0].x - x) <= 2 && scene.items[0].lift >= lift && scene.items[0].lift <= lift + 1));
  assert.deepEqual(sceneOf(art, "pond", here, portraitOf), scene);
});

test("a lone avatar stands on the place's mark, a resident painted in is left out, and an empty or unstaged place is no scene", () => {
  const lone = sceneOf(art, "clearing", { standing: { pip: "clearing", badger: "clearing" } });
  assert.deepEqual(lone.figures, [{ url: "https://x/pip.webp", x: 45, scale: 1, floor: 0 }]);
  assert.equal(sceneOf(art, "pond", { standing: { badger: "clearing" } }), null);
  assert.equal(sceneOf({ ...art, stage: null }, "pond", { standing: { pip: "pond" } }), null);
  assert.equal(sceneOf(art, "attic", { standing: { pip: "attic" } }), null);
  const crowd = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`f${i}`, "pond"]));
  const faces = Object.fromEntries(Object.keys(crowd).map((id) => [id, `https://x/${id}`]));
  const many = sceneOf({ ...art, faces }, "pond", { standing: crowd });
  assert.deepEqual(many.figures.map(({ x, scale, floor }) => [x, scale, floor]), [
    [14, 0.85, 0],
    [28.4, 0.7, 5],
    [42.8, 0.7, 5],
    [57.2, 0.7, 5],
    [71.6, 0.7, 5],
    [86, 0.7, 5],
  ]);
});

const solid = (width, height, color, alpha = 1) => sharp({ create: { width, height, channels: 4, background: { ...color, alpha } } }).png().toBuffer();

async function files() {
  const figure = await sharp({ create: { width: 200, height: 300, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await solid(100, 300, { r: 255, g: 255, b: 255 }), left: 50, top: 0 }])
    .png()
    .toBuffer();
  return { "https://x/pond.webp": await solid(1600, 900, { r: 20, g: 120, b: 40 }), "https://x/pip.webp": figure };
}

test("the drawn scene is one webp: the place with the figure standing in it, a shadow at its feet and the place's tint on it", async () => {
  const served = await files();
  const asked = [];
  const fetch = async (url) => (asked.push(url), served[url] ? { status: 200, arrayBuffer: async () => served[url] } : { status: 404 });
  const draw = sceneDrawer(fetch);
  const scene = sceneOf(art, "pond", { standing: { pip: "pond" } });
  const drawn = await draw(scene);
  const { data, info } = await sharp(drawn).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [1200, 675]);
  const at = (x, y) => Array.from(data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3));
  const [r, g, b] = at(600, 450);
  assert.ok(r > 200 && g > 220 && b > 200 && g > r && g > b, `figure takes a little of the place's green: ${[r, g, b]}`);
  assert.ok(at(600, 25).every((value, i) => Math.abs(value - [20, 120, 40][i]) < 12), `place above the figure: ${at(600, 25)}`);
  assert.ok(at(600, 652)[1] < at(60, 652)[1] - 20, `shadow at the feet: ${at(600, 652)} ${at(60, 652)}`);
  assert.ok(at(600, 636)[0] > 200 && at(600, 646)[0] < 100, `feet on the floor line: ${at(600, 636)} ${at(600, 646)}`);
  const before = asked.length;
  assert.equal(await draw(scene), drawn);
  assert.equal(asked.length, before, "the same scene comes from the cache");
});

test("a scene that cannot be drawn is nothing and is tried again next time", async () => {
  const served = await files();
  let calls = 0;
  const fetch = async (url) => (calls += 1, served[url] ? { status: 200, arrayBuffer: async () => served[url] } : { status: 404 });
  const draw = sceneDrawer(fetch);
  const gone = sceneOf({ ...art, faces: { pip: "https://x/gone.png" } }, "pond", { standing: { pip: "pond" } });
  assert.equal(await draw(gone), null);
  assert.equal(await draw(gone), null);
  assert.equal(calls, 4);
  assert.equal(await draw(sceneOf({ ...art, places: { pond: "https://x/missing.webp" } }, "pond", { standing: { pip: "pond" } })), null);
  assert.equal(await draw(null), null);
});

test("partial cutout failures are not cached and distinct asset URLs do not collide", async () => {
  const served = await files();
  let calls = 0;
  const fetch = async (url) => (calls += 1, served[url] ? { status: 200, arrayBuffer: async () => served[url] } : { status: 404 });
  const draw = sceneDrawer(fetch);
  const partial = sceneOf({ ...art, faces: { ...art.faces, oak: "https://x/missing-oak.png" } }, "pond", { standing: { pip: "pond", oak: "pond" } });
  const first = await draw(partial);
  assert.ok(first);
  const afterFirst = calls;
  const second = await draw(partial);
  assert.ok(second);
  assert.ok(calls > afterFirst);
  const altUrl = sceneOf(art, "pond", { standing: { pip: "pond" } });
  const alt2 = sceneOf({ ...art, places: { pond: "https://x/pond.webp?v=2" } }, "pond", { standing: { pip: "pond" } });
  served["https://x/pond.webp?v=2"] = served["https://x/pond.webp"];
  const img1 = await draw(altUrl);
  const beforeAlt2 = calls;
  const img2 = await draw(alt2);
  assert.ok(img1 && img2);
  assert.ok(calls > beforeAlt2);
});
