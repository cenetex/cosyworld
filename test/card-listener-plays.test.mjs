import { describe, expect, it } from "vitest";
import {
  entityEnabled,
  packDefinitions,
} from "../v2/card-game/pack-registry.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { createPipWorld } from "../v2/card-game/pip-landing.mjs";
import { attemptPlay } from "../v2/card-game/save-guard.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
  wantAPI,
} from "../v2/card-game/world.mjs";
import { closedKey } from "../v2/card-game/want.mjs";

const codec = { encode: encodeSave, read: decodeSave };
const reload = (world) => decodeSave(encodeSave(world));
const BRANCH = "greek-olive-branch";
const playOf = (world, test) => legalActions(world, "vale").find(test);
const waitOf = (world) => playOf(world, (a) => a.kind === "wait" && !a.sleep);
const tryPlay = (world, action) =>
  attemptPlay(() => play(world, action, world.revision, "vale"), codec);

function act(world, test) {
  const result = play(world, playOf(world, test), world.revision, "vale");
  expect(result.ok, result.error).toBe(true);
  return result.state;
}
const talk = (world) =>
  act(world, (a) => a.kind === "talk" && a.target === "listener");

function states(seed) {
  let world = createPipWorld(seed);
  world.actors.vale.arcana = { proved: [], did: [], calls: 3, dreamt: true };
  world.actors.vale.place = world.actors.listener.place;
  const out = { called: (world = reload(world)) };
  out.offered = world = talk(world);
  out.fool = world = act(world, (a) => a.label === "Accept card");
  for (const item of Object.values(world.items))
    if (item.holder === "vale") item.holder = world.actors.vale.place;
  out.reward = world = act(
    reload(world),
    (a) => a.kind === "accept" && a.tarot === 0 && a.label === "Turn over",
  );
  out.collected = world = act(
    world,
    (a) =>
      a.kind === "accept" && a.tarot !== undefined && a.label === "Collect",
  );
  out.crossed = world = act(world, (a) => a.kind === "move" && a.target === "station");
  expect(world.actors.listener.place).toBe("pond");
  world.actors.moth.trust.vale = 2;
  world.actors.vale.closed = { "quest:from:moth": [0, closedKey(wantAPI(world).card("moth", world.actors.moth.want))] };
  world.actors.vale.arcana.dreamt = true;
  out.met = world = act(world, (a) => a.kind === "accompany" && a.target === "moth" && a.destination === "pond");
  expect(world.actors.vale.place).toBe("pond");
  out.spread = world = talk(world);
  out.chosen = world = act(world, (a) => a.take && a.label === "Take The Magician");
  out.selling = world = act(world, (a) => a.kind === "drop" && a.tarot === 0);
  out.sellingReloaded = reload(world);
  world = structuredClone(world);
  world.actors.vale.arcana.dreamt = true;
  world.items["willows-pipe"].holder = "vale";
  out.paid = world = act(
    reload(world),
    (a) =>
      a.kind === "give" && a.item === "willows-pipe" && a.target === "listener",
  );
  out.bought = world = act(
    world,
    (a) => a.kind === "accept" && a.tarot === "offer",
  );
  out.boughtReloaded = reload(world);
  return out;
}

function leftAt(world, id = BRANCH, spot = "greek-athens") {
  world = structuredClone(world);
  const dawn = 2 * DAYLIGHT_TURNS;
  world.turn = Math.ceil((world.turn + 1) / dawn) * dawn - 1;
  world.revision = Math.max(world.revision, world.turn);
  for (const crossing of Object.values(world.crossings))
    crossing.discovered = true;
  world.items[id].holder = spot;
  world.items[id].history = ["Turn 3: It is left here."];
  return reload(world);
}

describe("every play beside the Listener", () => {
  it.each([3, 5, 8])("is made or refused before sending, never after, in seed %i", (seed) => {
    for (const [name, world] of Object.entries(states(seed)))
      for (const action of legalActions(world, "vale")) {
        const result = tryPlay(world, action);
        expect(
          result.fault?.cause?.check ?? result.fault?.cause,
          `${seed} ${name} ${action.key}`,
        ).toBeUndefined();
        expect(result.ok, `${name} ${action.key}: ${result.error}`).toBe(
          true,
        );
      }
  });
});

describe("a thing left lying through a dawn", () => {
  it("lets every play go on beside the selling Listener", () => {
    const world = leftAt(states(5).selling);
    expect(entityEnabled(world, BRANCH, true)).toBe(true);
    for (const action of legalActions(world, "vale"))
      expect(tryPlay(world, action).ok, action.key).toBe(true);
  });

  it("stays where it lies, and a reload keeps it there", () => {
    const world = leftAt(createWorld({ seed: 5 }));
    const result = play(world, waitOf(world), world.revision, "vale");
    expect(result.ok, result.error).toBe(true);
    expect(reload(result.state).items[BRANCH].holder).toBe("greek-athens");
  });

  it("never stops the world for a homed thing left away from home", () => {
    const base = createWorld({ seed: 5 });
    for (const pack of packDefinitions)
      for (const [id, item] of Object.entries(pack.items || {})) {
        if (!item.home) continue;
        const away = Object.keys(pack.places).filter((p) => p !== item.home).sort();
        for (const spot of ["pond", away[0], away.at(-1)].filter(Boolean)) {
          let world;
          try {
            world = leftAt(base, id, spot);
          } catch {
            continue;
          }
          expect(
            tryPlay(world, waitOf(world)).fault?.cause?.check,
            `${id} at ${spot}`,
          ).toBeUndefined();
        }
      }
  }, 120_000);
});
