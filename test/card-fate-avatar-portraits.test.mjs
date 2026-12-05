import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { expect, it } from "vitest";
import atlas from "../docs/design/assets/fates/fate-avatar-atlas-manifest.json" with { type: "json" };
import roster from "../v2/card-game/assets/fates/avatars/neutral.json" with { type: "json" };
import { publicAssets } from "../v2/card-game/public-assets.mjs";

const original = new URL("../docs/design/assets/fates/" + atlas.file, import.meta.url);
const root = new URL("../v2/card-game/", import.meta.url);
const published = new Map(publicAssets.map((asset) => [asset.file, asset.contentType]));

it("registers the six neutral Fate portraits at their approved scale", () => {
  expect(roster).toMatchObject({ pose: "neutral", width: 418, height: 627, scale: atlas.avatarScale });
  expect(Object.keys(roster.avatars)).toEqual(["fate-blind", "fate-death", "fate-mute", "fate-exile", "fate-raving", "fate-mad"]);
  expect(published.get("assets/fates/avatars/neutral.json")).toMatch(/^application\/json/);
});

it.each(atlas.cells)("preserves the exact RGBA cell for $id", async (cell) => {
  const id = cell.id === "fate-unbelieved" ? "fate-raving" : cell.id;
  const { name, portrait } = roster.avatars[id];
  expect(name).toBe(cell.id === "fate-unbelieved" ? "Raving" : cell.name);
  expect(published.get(portrait)).toBe("image/webp");
  const { x: left, y: top, width, height } = cell.rectPx;
  const expected = await sharp(await readFile(original)).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer();
  const actual = await sharp(await readFile(new URL(portrait, root))).raw().toBuffer({ resolveWithObject: true });
  expect(actual.info).toMatchObject({ width, height, channels: 4 });
  expect(actual.data.equals(expected)).toBe(true);
});
