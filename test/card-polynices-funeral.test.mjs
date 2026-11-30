import "./helpers/no-dwell.mjs";
import { expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const compiled = structuredClone((await importOriginal()).default);
  const greek = compiled.packs.find((p) => p.id === "greek-drama");
  greek.items["greek-oil-flask"].refuels = "lamp";
  return { default: compiled };
});

import { journeyWorlds } from "./helpers/journey.mjs";
import { greekGateOpen, greekGateOpenFull } from "./journeys/greek-before-funeral.mjs";
import { questCards, questVisible, questVerb } from "../v2/card-game/quest-card.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  itemPlace,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import { lifeIn } from "./helpers/play.mjs";

// The journeys play with the cast standing still (still-cast, imported by the
// journey module); this file's residents walk, so build first, then let them.
const gateOpen = { opening: journeyWorlds(greekGateOpen), full: journeyWorlds(greekGateOpenFull) };
lifeIn(true);

const pack = "greek-drama";
const hollow = "greek-polynices-hollow";
const antigone = "greek-antigone";
const oil = "greek-oil-flask";
const cloth = "cloth";
const shovel = "greek-shovel";
// The burial is the quest that has a rite (an art stage) to show.
const burialCard = (world) => questCards(world).find((quest) => quest.art) ?? null;
const rites = [
  "greek-anoint-polynices",
  "greek-shroud-polynices",
  "greek-bury-polynices",
];

it.each([false, true])("shows each rite with its remaining kit in the Hollow (shared: %s)", (shared) => {
  const states = funeralJourney();
  for (const [phase, given, used] of [
    ["beforeAnoint", oil, []],
    ["anointed", cloth, [oil]],
    ["veiled", shovel, [oil, cloth]],
  ]) {
    const world = decodeSave(encodeSave(states[phase]));
    if (shared) {
      world.sharedVersion = 1;
      world.controlledActors = ["vale"];
      world.presentActors = ["vale"];
    }
    const quest = burialCard(world);
    expect(questVerb(world, quest)).toBe("Give");
    expect(quest.goal).toMatchObject({ target: given, step: { verb: "give", to: antigone } });
    expect(quest.remaining[0]).toBe(given);
    expect(questVisible(world, quest)).toBe(true);
    for (const item of used) expect(itemPlace(world, item)).not.toBe(hollow);
    const saved = encodeSave(world);
    world.actors.vale.place = "greek-courtyard";
    expect(questVisible(world, quest)).toBe(false);
    world.actors.vale.place = hollow;
    world.actors[antigone].place = "greek-battlefield";
    expect(questVisible(world, quest)).toBe(false);
    world.actors[antigone].place = hollow;
    for (const item of quest.remaining) {
      const holder = world.items[item].holder;
      world.items[item].holder = "greek-courtyard";
      expect(questVisible(world, quest)).toBe(false);
      for (const present of ["vale", antigone, hollow]) {
        world.items[item].holder = present;
        expect(questVisible(world, quest)).toBe(true);
      }
      world.items[item].holder = holder;
    }
    expect(encodeSave(world)).toBe(saved);
    expect(questVisible(decodeSave(saved), quest)).toBe(true);
    expect(questCards(world).map((card) => card.index)).toEqual(
      questCards(world).map((_, index) => index),
    );
  }
});

it.each([
  ["opening", false],
  ["full", false],
  ["opening", true],
  ["full", true],
])(
  "plays one burial quest through the three ordered rites in %s (carrying a dry lamp: %s)",
  (scope, dryLamp) => {
    // The gate opened by the errands (the writ with the guard), at the gate.
    let world = structuredClone(gateOpen[scope].opened);
    const actions = () => legalActions(world);
    const act = (match) => {
      const action = actions().find((a) =>
        Object.entries(match).every(([key, value]) => a[key] === value),
      );
      expect(action, JSON.stringify(match)).toBeTruthy();
      const result = play(world, action);
      expect(result.ok, result.error).toBe(true);
      world = result.state;
    };
    act({ kind: "talk", target: antigone });
    if (actions().some((a) => a.kind === "accept")) act({ kind: "accept", target: antigone });
    expect(burialCard(world)?.art).toContain("polynices-fallen");
    act({ kind: "move", target: "greek-battlefield" });
    world.turn = world.revision = 36;
    act({ kind: "talk", target: "greek-polynices-shade" });
    if (actions().some((a) => a.kind === "accept"))
      act({ kind: "accept", target: "greek-polynices-shade" });
    act({ kind: "move", target: hollow });
    expect(world.actors[antigone].place).toBe(hollow);
    expect(actions().filter((a) => a.kind === "choose")).toEqual([]);
    // Old saves can have the whole kit laid out on the floor.
    for (const item of [oil, cloth, shovel]) world.items[item].holder = hollow;
    const dry = { fuel: 0, fuelRooms: 0, lit: false };
    if (dryLamp) {
      world.items.lamp.holder = "vale";
      Object.assign(world.items.lamp, dry);
      act({ kind: "take", item: oil });
      expect(world.items[oil].holder).toBe("vale");
      expect(world.items.lamp).toMatchObject(dry);
      expect(actions().filter((a) => a.kind === "refuel").map((a) => a.item)).toEqual([oil]);
    }
    act({ kind: "take", item: shovel });
    act({ kind: "give", item: shovel, target: antigone });
    expect(world.items[shovel].holder).toBe("vale");
    expect(world.packs[pack].receipts[rites[2]]).toBeUndefined();
    for (const [i, [item, art]] of [
      [oil, "anointed"],
      [cloth, "veiled"],
      [shovel, null],
    ].entries()) {
      if (world.items[item].holder === hollow) act({ kind: "take", item });
      act({ kind: "give", item, target: antigone });
      expect(world.packs[pack].receipts[rites[i]]).toBe(world.turn);
      if (dryLamp) expect(world.items.lamp).toMatchObject(dry);
      if (art) expect(burialCard(world)?.art).toContain(`polynices-${art}`);
    }
    expect(burialCard(world)?.target).not.toBe(hollow);
    expect(world.items[oil].holder).toBe("greek-colonus");
    expect(world.log.some((e) => e.verb === "refuel")).toBe(false);
    expect(world.gone).toEqual([cloth]);
    expect(world.items[shovel].holder).toBe(hollow);
    const saved = decodeSave(encodeSave(world)).packs[pack].flags;
    expect(saved).toMatchObject({ "greek-burial-performed": true });
    // The burial opens nothing else.
    expect(saved["greek-open-door-open"]).toBeUndefined();
  },
);

it("keeps a meeting with the shade after dawn", () => {
  const shade = "greek-polynices-shade";
  const battlefield = "greek-battlefield";
  // Gate open, Vale on the battlefield. The shade keeps its hours by the
  // clock, so the test sets the turn; the journey's turn is incidental.
  const world = structuredClone(gateOpen.opening.battlefield);
  const talk = (state) =>
    legalActions(state).find((a) => a.kind === "talk" && a.target === shade);
  world.turn = world.revision = 35;
  expect(talk(world)).toBeUndefined();
  world.turn = world.revision = 36;
  world.actors[shade].trust.vale = 1;
  const result = play(world, talk(world));
  expect(result.ok, result.error).toBe(true);
  const accepted = play(
    result.state,
    legalActions(result.state).find((a) => a.kind === "accept" && a.target === shade),
  );
  expect(accepted.ok, accepted.error).toBe(true);
  accepted.state.turn = accepted.state.revision = 48;
  const dawn = decodeSave(encodeSave(accepted.state));
  expect(talk(dawn)).toBeUndefined();
  expect(burialCard(dawn)?.target).toBe(hollow);
});
