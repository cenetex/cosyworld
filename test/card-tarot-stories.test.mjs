import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { nameOf } from "../v2/card-game/world/catalog.mjs";
import { stageCount, tarotInstruction, tarotStep, tarotStories } from "../v2/card-game/world/tarot-stories.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";
import { greekStart } from "./helpers/open-door.mjs";

const progress = (before, after, card, step = 0) =>
  tarotStep(before, after, "vale", card, step, after.log.filter(e => e.seq > before.eventSeq));
const wait = s => act(s, a => a.kind === "wait" && !a.sleep);

it("keeps each holder distinct and derives live stories without authored clues or endings", () => {
  const world = createWorld({ opening: true, seed: 17 });
  expect(new Set(tarotStories.map(t => t.owner))).toHaveLength(22);
  const names = new Set([...Object.keys(world.actors), ...Object.keys(world.items), ...Object.keys(world.locations)].map(nameOf));
  const stages = [1, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1, 3, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2];
  for (const [number, story] of tarotStories.entries()) {
    expect(world.actors[story.owner]).toBeDefined();
    expect(story.steps).toBeUndefined();
    expect(story.ending).toBeUndefined();
    expect(stageCount(number)).toBe(stages[number]);
    for (let step = 0; step < stages[number]; step++)
      for (const name of tarotInstruction(world, "vale", number, step).split(" · ")) expect(names.has(name)).toBe(true);
  }
  expect(tarotStories[10].keepOriginalHome).toBe(true);
});

it("requires the traveler to do the work and rejects a quest drop without an item", () => {
  lifeFor(false);
  const s = act(greekStart(), { kind: "take", item: "greek-oil-flask" });
  const after = act(s, { kind: "drop", item: "greek-oil-flask" });
  expect(progress(s, after, 3)).toBe(10);
  const hand = after.log.find(e => e.seq > s.eventSeq && e.actorId === "vale" && e.verb === "drop");
  for (const change of [{ actorId: "mara" }, { itemId: null }, { generated: true },
    { sleep: true }, { accepted: false }, { handover: {} }, { kind: "narration" }])
    expect(tarotStep(s, after, "vale", 3, 0, [{ ...hand, ...change }])).toBe(0);
});

it("lets the household respond when Linen is unavailable and rejects idle waiting", () => {
  lifeFor(false);
  const s = greekStart();
  s.actors.vale.place = "greek-pherae";
  s.actors.vale.visited.push("greek-pherae");
  expect(tarotInstruction(s, "vale", 13)).not.toContain(nameOf("greek-story-euripides-alcestis-second"));
  expect(progress(s, wait(s), 13)).toBe(0);
  s.items["greek-shelter-blanket"].holder = "greek-baker";
  s.items["greek-water-jar"].holder = "vale";
  const saved = reload(s);
  expect(progress(saved, wait(saved), 13)).toBe(0);
  const heard = act(saved, { kind: "give", item: "greek-water-jar", target: "greek-story-euripides-alcestis-first" });
  expect(progress(saved, heard, 13)).toBe(1);
  const answered = act(heard, { kind: "talk", target: "greek-story-euripides-alcestis-first" });
  expect(progress(heard, answered, 13, 1)).toBe(10);
});

it("follows Ismene into her next form without revealing it early", () => {
  const s = greekStart();
  s.actors.vale.talked.push("greek-ismene");
  expect(tarotInstruction(s, "vale", 8, 0)).toBe(nameOf("greek-ismene"));
  s.became = { "greek-ismene": "greek-tiresias" };
  expect(tarotInstruction(s, "vale", 8, 0)).not.toContain(nameOf("greek-tiresias"));
  s.actors.vale.talked.push("greek-tiresias");
  expect(tarotInstruction(s, "vale", 8, 0)).toBe(nameOf("greek-tiresias"));
});
