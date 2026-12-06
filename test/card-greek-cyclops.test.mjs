import { expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { entityActive, packGiveChoice } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { encodeSave } from "../v2/card-game/world.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const pack = "greek-drama";
const cave = "greek-sicily";
const stem = "greek-story-euripides-cyclops";
const silenus = `${stem}-first`;
const polyphemus = `${stem}-second`;
const wine = "greek-wine-skin";

it("trades the Theban Wine for a public respite before any opener", () => {
  const t = traveler(greekStart()).take(wine);
  t.s.actors.vale.place = cave;
  expect(entityActive(t.s, polyphemus)).toBe(true);
  expect(t.s.packs[pack].receipts[`${stem}-hear`]).toBeUndefined();
  expect(t.s.packs[pack].choices[`${stem}-outcome`]).toBeUndefined();
  const action = cardPlay(t.s, [wine, polyphemus]).action;
  expect(action).toMatchObject({ kind: "give", item: wine, target: polyphemus });
  expect(packGiveChoice(t.s, action)?.choiceId).toBe(`${stem}-second-answer`);

  t.act("give", { item: wine, target: polyphemus });
  expect(t.s.packs[pack].receipts[`${stem}-hear`]).toBeUndefined();
  expect(t.s.packs[pack].receipts[`${stem}-second-answer`]).toBe(t.s.turn);
  expect(t.s.items[wine].holder).toBe("greek-courtyard");
  expect(t.s.gone ?? []).not.toContain(wine);

  const shared = dispatchShared({ op: "create", save: encodeSave(t.s) });
  expect(shared.ok, shared.error).toBe(true);
  let world = shared.world;
  const scylla = "greek-scylla";
  world.actors.mara.place = scylla;
  Object.assign(world.transports[scylla], {
    dock: cave,
    phase: "arrived",
    riders: ["mara"],
    since: world.turn,
  });
  const playAsMara = (kind, fields) => {
    const state = { world, actor: "mara", claimed: ["vale", "mara"], present: ["vale", "mara"] };
    const action = dispatchShared({ ...state, op: "view" }).actions.find((action) =>
      action.kind === kind && Object.entries(fields).every(([key, value]) => action[key] === value),
    );
    expect(action).toBeDefined();
    const result = dispatchShared({ ...state, op: "play", action });
    expect(result.ok, result.error).toBe(true);
    world = result.world;
  };
  playAsMara("move", { target: cave });
  expect(world.actors.mara.place).toBe(cave);
  expect(world.packs[pack].receipts[`${stem}-second-answer`]).toBe(t.s.turn);
});

it("pays Silenus with the one Wine, which is made again for the guards", () => {
  const t = traveler(greekStart()).take(wine);
  t.s.actors.vale.place = cave;
  t.talk(silenus);
  t.act("give", { item: wine, target: silenus });
  expect(t.s.packs[pack].receipts[`${stem}-first-answer`]).toBe(t.s.turn);
  expect(t.s.gone ?? []).not.toContain(wine);
  expect(t.s.usedUp).toContain(wine);
  expect(t.s.items[wine].holder).toBe("greek-courtyard");
});
