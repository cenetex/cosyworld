import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { tarotEnding, tarotInstruction, tarotStep, tarotStories } from "../v2/card-game/world/tarot-stories.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";
import { greekStart } from "./helpers/open-door.mjs";

const progress = (before, after, card, step = 0) =>
  tarotStep(before, after, "vale", card, step, after.log.filter(e => e.seq > before.eventSeq));
const wait = s => act(s, a => a.kind === "wait" && !a.sleep);

it("assigns a different person and a closing line to every number", () => {
  const world = createWorld({ opening: true, seed: 17 });
  expect(new Set(tarotStories.map(t => t.owner))).toHaveLength(22);
  for (const [number, { owner, steps }] of tarotStories.entries()) {
    expect(world.actors[owner]).toBeDefined();
    for (const step of steps.keys()) expect(tarotInstruction(world, "vale", number, step)).toBeTruthy();
    expect(tarotEnding(number)).toBeTruthy();
  }
  expect(tarotEnding(13)).not.toMatch(/death/i);
});

it("requires the traveler to do the work and rejects a quest drop without an item", () => {
  lifeFor(false);
  const s = act(greekStart(), { kind: "take", item: "greek-oil-flask" });
  const after = act(s, { kind: "drop", item: "greek-oil-flask" });
  expect(progress(s, after, 3)).toBe(10);
  const hand = after.log.find(e => e.seq > s.eventSeq && e.actorId === "vale" && e.verb === "drop");
  for (const change of [{ actorId: "mara" }, { itemId: null }, { generated: true },
    { accepted: false }, { handover: {} }, { kind: "narration" }])
    expect(tarotStep(s, after, "vale", 3, 0, [{ ...hand, ...change }])).toBe(0);
});

it("requires Linen when available and accepts a night vigil when another person holds the shroud", () => {
  lifeFor(false);
  const s = greekStart();
  s.actors.vale.place = "greek-pherae";
  s.actors.vale.visited.push("greek-pherae");
  s.turn = s.revision = DAYLIGHT_TURNS;
  expect(tarotInstruction(s, "vale", 13, 0)).toContain("Linen");
  expect(progress(s, wait(s), 13)).toBe(0);
  s.items["greek-shelter-blanket"].holder = "greek-baker";
  const saved = reload(s);
  expect(tarotInstruction(saved, "vale", 13, 0)).toContain("vigil");
  const vigil = wait(saved);
  expect(progress(saved, vigil, 13)).toBe(1);
  expect(progress(vigil, wait(vigil), 13, 1)).toBe(10);
});

it("follows Ismene into her next form without revealing it early", () => {
  const s = greekStart();
  expect(tarotInstruction(s, "vale", 8, 0)).toBe("Talk to Ismene.");
  s.became = { "greek-ismene": "greek-tiresias" };
  expect(tarotInstruction(s, "vale", 8, 0)).toBe("Talk to Tiresias.");
});
