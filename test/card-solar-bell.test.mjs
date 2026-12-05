import { expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { stagedNext, layMet } from "../v2/card-game/want.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { placeBackdrop } from "../v2/card-game/scene.mjs";

const bell = "solar-return-bell";
const court = "solar-bell-court";
const search = { kind: "place", target: court, step: { verb: "lay", items: [bell] } };

it("scatters one portable bell outside the temple and preserves its custody on reload", () => {
  const spots = [7, 10, 80].map((seed) => {
    const world = createWorld({ seed });
    const spot = world.items[bell].holder;
    expect(spot).not.toMatch(/^solar-/u);
    expect(createWorld({ seed }).items[bell].holder).toBe(spot);
    world.items[bell].holder = "vale";
    expect(decodeSave(encodeSave(world)).items[bell].holder).toBe("vale");
    return spot;
  });
  expect(new Set(spots).size).toBeGreaterThan(1);
  expect(createWorld().items[bell].holder).not.toMatch(/^solar-/u);
});

it("opens the bell search for the angel who has spoken and only restores the bell when set down", () => {
  const world = createWorld({ seed: 7 });
  for (const [id, target] of [
    ["solar-flit", "solar-jophiel"], ["solar-jophiel", "solar-chamuel"],
    ["solar-chamuel", "solar-samael"], ["solar-samael", "keeper"],
  ]) {
    expect(world.actors[id].want).toMatchObject({ kind: "person", target });
    world.conversations.push({ actors: [id, target].sort(), seq: world.eventSeq, turn: world.turn });
    expect(stagedNext(world, id, world.actors[id].want)).toMatchObject(search);
    world.conversations.pop();
  }
  world.items[bell].holder = "solar-samael";
  expect(placeBackdrop(world, court)).toContain("bell-court-home.webp");
  expect(layMet(world, search)).toBe(false);
  world.items[bell].holder = court;
  expect(layMet(world, search)).toBe(true);
  expect(placeBackdrop(world, court)).toContain("bell-court-returned-home.webp");
  world.actors["solar-samael"].place = packPeople["solar-chamuel"].home;
  expect(placeBackdrop(decodeSave(encodeSave(world)), court)).toContain("bell-court-returned.webp");
});
