import { expect, it } from "vitest";
import { createWorld, nameOf, plan, wantAPI } from "../v2/card-game/world.mjs";
import { homeOf, wanders } from "../v2/card-game/resident-home.mjs";
import { questFor } from "../v2/card-game/talk-quest.mjs";
import { wantFact } from "../v2/card-game/want-talk.mjs";
import { newWant, settleWants, wantCandidates, wantMet } from "../v2/card-game/want.mjs";
import { reload } from "./helpers/play.mjs";

const cast = [
  ["solar-flit", "solar-jophiel", "solar-cloud-landing"],
  ["solar-jophiel", "solar-chamuel", "solar-practice-court"],
  ["solar-chamuel", "solar-samael", "solar-ledger-arcade"],
  ["solar-samael", "keeper", "solar-bell-court"],
];

it("starts four free-roaming angels with a named conversation and an ordinary introduction quest", () => {
  const world = reload(createWorld());
  for (const [id, target, home] of cast) {
    const angel = world.actors[id];
    expect(homeOf(id, world)).toBe(home);
    expect(angel.place).toBe(home);
    expect(wanders(world, id)).toBe(true);
    expect(angel.want).toMatchObject({ kind: "person", target, step: { verb: "talk" } });
    expect(questFor(world, id, angel.want)).toMatchObject({
      kind: "person", target: id, step: { verb: "bring", to: target },
    });
  }
  expect(plan(world, "solar-flit").action).toMatchObject({ kind: "move", target: "solar-practice-court" });
});

it.each(["solar-flit", "solar-jophiel"])("settles the desire when %s speaks, through a save and reload", (speaker) => {
  const world = createWorld();
  const owner = "solar-flit", target = "solar-jophiel", at = "solar-practice-court";
  world.actors[owner].place = at;
  const led = { kind: "move", actor: "vale", led: [owner] };
  expect(wantMet(world, owner, null, led)).toBe(false);
  expect(wantMet(world, owner, { actor: owner, target: "vale" })).toBe(false);
  expect(wantFact(world, owner, nameOf)).toBe("I want to talk with Jophiel.");
  const conversation = { kind: "talk", actor: speaker, target: speaker === owner ? target : owner };
  world.turn = world.revision = 1;
  settleWants(world, [owner], wantAPI(world), conversation);
  const restored = reload(world);
  expect(restored.actors[owner]).toMatchObject({ xp: 1, talked: [target] });
  expect(restored.actors[owner].want?.target).not.toBe(target);
  // Existing social desires still accept the traveler's escort.
  restored.actors[owner].want = newWant("person", target, 1);
  expect(wantMet(restored, owner, null, led)).toBe(true);
});

it("draws mysterious strangers from a gated world after a public introduction", () => {
  const world = createWorld();
  const owner = "greek-story-euripides-ion-first", guide = "solar-flit";
  const mysteries = () => wantCandidates(world, owner, wantAPI(world), null, true, true);
  expect(mysteries()).not.toContain(`person:${guide}`);
  world.packs["solar-temple"].met[guide] = world.turn;
  expect(mysteries()).toContain(`person:${guide}`);
});
