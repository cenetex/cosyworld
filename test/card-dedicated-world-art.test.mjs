import { expect, it } from "vitest";
import { imageUrl } from "../v2/card-game/images.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { backdrop, placeCardArt, portrait, sceneStaging } from "../v2/card-game/scene.mjs";
import { createWorld } from "../v2/card-game/world.mjs";

const published = new Set(publicAssets.map(({ file }) => file));
function expectPublished(source) {
  expect(published.has(source.slice(2))).toBe(true);
  for (const size of ["stage", "card", "phone"]) {
    const url = new URL(imageUrl(source, size));
    const file = url.pathname.split("/card-game/").at(-1);
    expect(published.has(file), `${size}: ${file}`).toBe(true);
    if (size !== "stage") expect(file).toContain(`/optimized/${size}/`);
  }
}

it.each(["008", "013", "019", "021"])("publishes dedicated room and stage cast art in Void %s", (number) => {
  const room = `elysium-void-${number}`, resident = `elysium-coordinate-${number}`;
  const backdropArt = `./assets/elysium/void-${number}.png`;
  const residentArt = `./assets/elysium/coordinate-${number}.webp`;
  const world = createWorld();
  world.actors.vale.place = room;
  expect(backdrop(room, world)).toBe(backdropArt);
  expect(placeCardArt(world, room)).toBe(backdropArt);
  expect(portrait(resident, null, world)).toBe(residentArt);
  const staged = sceneStaging(world, { cast: ["vale", resident] });
  expect(staged.actors.find(({ id }) => id === resident)?.cutout).toBe(residentArt);
  expectPublished(backdropArt);
  expectPublished(residentArt);
});

it.each([
  ["claude", "002"],
  ["gemini", "003"],
  ["chatgpt", "004"],
  ["grok", "005"],
  ["deepseek", "006"],
  ["qwen", "007"],
])("publishes the faceless %s resident before the generated portrait reveal", (id, number) => {
  const source = `./assets/elysium/resident-${number}.webp`;
  expect(portrait(`elysium-${id}`, null, createWorld())).toBe(source);
  expectPublished(source);
});

it.each([
  ["greek-road-cithaeron-eleusis", "eleusis-pass"],
  ["greek-road-saronic", "saronic-road"],
])("publishes a distinct painting for %s", (place, stem) => {
  const source = `./assets/greek-drama/${stem}.webp`;
  expect(backdrop(place, createWorld())).toBe(source);
  expectPublished(source);
});
