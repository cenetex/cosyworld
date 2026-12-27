import { expect, it } from "vitest";
import forest from "../v2/card-game/forest.json" with { type: "json" };
import { cardPlay } from "../v2/card-game/cards.mjs";
import { knowsFact } from "../v2/card-game/knowledge.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { shipDock } from "../v2/card-game/pack-transport.mjs";
import { pondSignalBeat } from "../v2/card-game/pond-signal-view.mjs";
import { sharedContext } from "../v2/card-game/shared-narrator.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  decodeSave,
  encodeSave,
  holdChoice,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";

const vale = "vale",
  rue = "rue",
  seed = 17;
const crossing = "pond-greek-harbor",
  fact = "quest:keeper:pond";
const borrowLamp = {
    kind: "ask",
    item: "lamp",
    target: "moth",
    text: "Vale asks to borrow the Lamp from Pip.",
  },
  returnLamp = {
    kind: "give",
    item: "lamp",
    target: "moth",
    text: "Vale returns the Lamp to Pip.",
  };

function table(shared = false) {
  let world = shared
    ? dispatchShared({ op: "create", seed }).world
    : createLandingWorld(null, seed);
  const request = (actor, op, fields) =>
    dispatchShared({
      world,
      op,
      actor,
      claimed: [vale, rue],
      present: [vale, rue],
      ...fields,
    });
  const actions = (actor) =>
    shared ? request(actor, "view").actions : legalActions(world, actor);
  const find = (actor, fields) => {
    const action = actions(actor).find((candidate) =>
      Object.entries(fields).every(([key, value]) => candidate[key] === value),
    );
    expect(
      action,
      `${actor} at ${world.actors[actor].place}, turn ${world.turn}: ${JSON.stringify(fields)}`,
    ).toBeDefined();
    return action;
  };
  const act = (actor, fields, cards) => {
    const action = find(actor, fields);
    if (cards) {
      const view = shared ? request(actor, "view").world : world;
      expect(cardPlay(view, cards).action?.key, cards.join(" + ")).toBe(
        action.key,
      );
    }
    const result = shared
      ? request(actor, "play", { action })
      : play(world, action, world.revision, actor);
    expect(result.ok, result.error).toBe(true);
    world = shared ? result.world : result.state;
    return action;
  };
  return {
    get world() {
      return world;
    },
    get signal() {
      return world.crossings[crossing];
    },
    actions,
    find,
    act,
    request,
    checkPipCard(action) {
      const context = shared
        ? sharedContext({
            world,
            actor: vale,
            claimed: [vale, rue],
            present: [vale, rue],
            action,
          })
        : narrativeContext(world, action);
      expect(context.disclosures?.some(d => d.factId === fact)).toBeFalsy();
      expect(context.speakers).toEqual([vale, "moth"]);
      expect(context.focus).toBeNull();
      expect(context.cardExchange).toEqual([{
        from: "moth", to: vale, kind: "want", owner: "keeper", id: "pond", targetKind: "place",
      }]);
      if (shared) {
        expect(() => request(vale, "speech", {
          room: context.location,
          lines: [{ actorId: "keeper", text: "The air has turned cool." }],
        })).toThrow("Each voice the play named speaks once.");
      }
    },
    join() {
      world = request(rue, "join").world;
    },
    hold(item) {
      const choice = { item, revision: world.revision };
      if (shared) world = request(vale, "hold", { choice }).world;
      else holdChoice(world, vale, choice);
    },
    reload() {
      world = decodeSave(encodeSave(world));
    },
  };
}

const move = (t, actor, target, item = null) =>
  t.act(actor, { kind: "move", target, item });
const take = (t, actor, item) => t.act(actor, { kind: "take", item });
const drop = (t, actor, item, target) =>
  t.act(actor, { kind: "drop", item, target });
const give = (t, item) => t.act(vale, { kind: "give", item, target: "moth" });
const ask = (t, item) => t.act(vale, { kind: "ask", item, target: "moth" });
const enterPond = (t) => {
  t.hold(null);
  move(t, vale, "pond", "lamp");
};
function preparePipSignal(t) {
  enterPond(t);
  const talk = () => t.act(vale, { kind: "talk", target: "moth" });
  talk();
  expect(knowsFact(t.world, vale, fact)).toBe(false);
  const second = talk();
  expect(knowsFact(t.world, vale, fact)).toBe(true);
  t.checkPipCard(second);
  expect(knowsFact(t.world, vale, fact)).toBe(true);
  t.hold("lamp");
  give(t, "lamp");
  ask(t, "cloth");
  expect(
    t.actions(vale).some((action) => action.text === borrowLamp.text),
  ).toBe(true);
  expect(t.world.knowledge.known.vale[fact]).toMatchObject({
    kind: "heard",
    teller: "moth",
  });
  t.act(vale, borrowLamp, ["lamp", "moth"]);
  t.hold("cloth");
  expect(t.world.items.lamp.holder).toBe(vale);
  expect(t.world.pondLampLoan).toEqual({
    borrower: vale,
    borrowedTurn: t.world.turn,
  });
  expect(t.signal.discovered).toBe(false);
}

function hearKeeper(t, actor) {
  expect(knowsFact(t.world, actor, fact)).toBe(false);
  expect(cardPlay(t.world, ["keeper"]).action).toBeUndefined();
  t.act(actor, { kind: "talk", target: "keeper" });
  expect(t.world.knowledge.known[actor][fact]).toMatchObject({
    kind: "heard",
    teller: "keeper",
  });
  expect(t.signal.discovered).toBe(false);
}

function checkReturn(t, method, consequence) {
  const receipt = t.world.actors.keeper.completedQuest;
  // Pip holds the burning lamp on shore, so Vale can return through the mirror.
  move(t, vale, "attic");
  t.reload();
  move(t, vale, "pond");
  expect(t.signal).toMatchObject({ discovered: true, method });
  expect(t.world.actors.keeper.completedQuest).toEqual(receipt);
  const boardable = t.actions(vale).some((a) => a.kind === "move" && a.target === "greek-ship");
  expect(boardable).toBe(shipDock(t.world, "greek-ship") === "pond");
  const beat = { turn: t.world.turn, actions: [] };
  const aftermath = pondSignalBeat(t.world, beat, () => true);
  if (consequence) {
    expect(aftermath.actions).toContainEqual(
      expect.objectContaining({ text: consequence }),
    );
  } else expect(aftermath).toBe(beat);
}

it("gives Pip the authored follow-on, which waits for a player at the pond", () => {
  const { before: _, ...then } = forest.people.moth.want.then;
  const [item] = then.step.items;
  const t = table();
  enterPond(t);
  t.hold(item);
  give(t, item);
  expect(t.world.actors.moth.want).toMatchObject(then);
  for (let i = 0; i < 12; i++) t.act(vale, { kind: "wait" });
  expect(t.world.actors.moth.want).toMatchObject(then);
  expect(t.world.items[item].holder).toBe("moth");
  t.reload();
  ask(t, item);
  drop(t, vale, item, then.target);
  expect(t.signal.discovered).toBe(true);
  expect(t.world.actors.moth.want).toBeFalsy();
  take(t, vale, item);
  give(t, item);
  expect(t.world.items[item].holder).toBe("moth");
});

it("borrows Pip's Lamp and calls the ship by the original signal", () => {
  const t = table();
  preparePipSignal(t);
  t.reload();
  drop(t, vale, "lamp", "pond");
  expect(t.signal.method).toBe("pond-lamp");
  take(t, vale, "lamp");
  t.act(vale, returnLamp, ["lamp", "moth"]);
  expect(t.world.items.lamp.holder).toBe("moth");
  expect(t.world.pondLampLoan.returnedTurn).toBe(t.world.turn);
  expect(t.world.actors.keeper.completedQuest.by).toBe(vale);
  checkReturn(t, "pond-lamp", "Pip has the Lamp back.");
});

it("hears the keeper at Empty Station without making it a ship signal", () => {
  const t = table();
  enterPond(t);
  move(t, vale, "station", "lamp");
  hearKeeper(t, vale);
  if (t.world.items.lamp.holder === "moth") t.world.items.lamp.holder = vale;
  t.world.actors.moth.place = "attic";
  t.world.items.cloth.holder = vale;
  t.hold("cloth");
  drop(t, vale, "lamp", "station");
  expect(t.world.items.lamp).toMatchObject({ holder: "station", lit: false });
  expect(t.signal).toEqual({ discovered: false });
  expect(t.world.actors.keeper.completedQuest).toBeUndefined();
});

it("settles the portable signal once after another traveler advances the shared revision", () => {
  const t = table(true);
  t.join();
  preparePipSignal(t);
  const revision = t.world.revision;
  const dropLamp = { kind: "drop", item: "lamp", target: "pond" };
  const action = t.find(vale, dropLamp);
  t.act(rue, { kind: "wait" });
  const stale = t.request(vale, "play", { action, revision });
  expect(stale.ok).toBe(false);
  t.act(vale, dropLamp);
  expect(t.world.actors.keeper.completedQuest.by).toBe(vale);
  take(t, vale, "lamp");
  t.act(vale, returnLamp, ["lamp", "moth"]);
  checkReturn(t, "pond-lamp", "Pip has the Lamp back.");
  expect(
    t.world.log.filter(
      (entry) => entry.verb === "want_met" && entry.ownerId === "keeper",
    ),
  ).toHaveLength(1);
});
