import { expect, it } from "vitest";
import { publishPipReply } from "./helpers/pip-clue.mjs";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { accomplishmentMemories } from "../v2/card-game/inner-life.mjs";
import { dreamAt } from "../v2/card-game/memory.mjs";
import { sleepWake } from "../v2/card-game/sleep-presentation.mjs";
import { heldOf, holdQuest, newWant } from "../v2/card-game/want.mjs";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import {
  arcanaLevel,
} from "../v2/card-game/world/arcana.mjs";
import {
  decodeSave,
  encodeSave,
  holdChoice,
  legalActions,
  placeText,
  play,
} from "../v2/card-game/world.mjs";

const VALE = "vale";
const context = { actor: VALE, claimed: [VALE], present: [VALE] };

function travelTable(shared) {
  let world = shared
    ? dispatchShared({ op: "create", seed: 1 }).world
    : createLandingWorld(null, 1);
  for (const [item, place] of [
    ["elysium-wayfinder", "station"],
    ["ratiradio-station-key", "pond"],
    ["ratiradio-red-beanie", "station"],
    ["ratiradio-thermos", "ratiradio-dispatch-window"],
    ["ratiradio-raven-figurine", "ratiradio-dispatch-window"],
    ["ratiradio-glass", "ratiradio-dispatch-window"],
  ])
    world.items[item].holder = place;
  for (const target of ["greek-harbor", "greek-well", "greek-sanctuary"])
    holdQuest(world, VALE, newWant("place", target, world.turn), `quest:home:${target}`);
  const request = (op, fields) =>
    dispatchShared({ world, op, ...context, ...fields });
  const actions = () =>
    shared ? request("view").actions : legalActions(world, VALE);
  const act = (kind, fields) => {
    const action = actions().find(
      (candidate) =>
        candidate.kind === kind &&
        Object.entries(fields).every(
          ([key, value]) => candidate[key] === value,
        ),
    );
    expect(
      action,
      `${world.actors.vale.place} turn ${world.turn}: ${kind} ${JSON.stringify(fields)}`,
    ).toBeDefined();
    const result = shared
      ? request("play", { action })
      : play(world, action, world.revision, VALE);
    expect(result.ok, result.error).toBe(true);
    world = shared ? result.world : result.state;
  };
  return {
    get world() {
      return world;
    },
    actions,
    act,
    hearPip() { world = publishPipReply(world); },
    move: (target) => act("move", { target, item: null }),
    take: (item) => act("take", { item }),
    talk: (target) => act("talk", { target }),
    drop: (item, target) => act("drop", { item, target }),
    hold(item) {
      const choice = { item, revision: world.revision };
      if (shared) world = request("hold", { choice }).world;
      else holdChoice(world, VALE, choice);
    },
    restore(snapshot) { world = decodeSave(snapshot); },
    reload() {
      world = decodeSave(encodeSave(world));
    },
  };
}

it.each(["solo", "shared"])(
  "earns the first Listener reading from a fresh %s attic",
  (mode) => {
    const table = travelTable(mode === "shared");
    const { actions, act, move, take, talk, drop, hold, reload } = table;
    const level = () => arcanaLevel(table.world, VALE);
    const quest = () => levelQuest(table.world, VALE);
    const otherView = () => dispatchShared({
      op: "view", world: table.world, actor: "mara", claimed: ["vale", "mara"], present: ["vale", "mara"],
    }).world;
    const active = structuredClone(heldOf(table.world.actors.vale));
    expect(active).toHaveLength(3);

    expect(table.world.actors.vale.place).toBe("attic");
    expect(level()).toBe(0);
    hold(null);
    act("move", { item: "lamp", target: "pond" });
    talk("moth");
    table.hearPip();
    hold("lamp");
    act("give", { item: "lamp", target: "moth" });
    expect(level()).toBe(0);
    if (mode === "shared") expect(otherView().actors.vale.levelQuest.receipts).toBeUndefined();
    move("attic");
    act("wait", { sleep: undefined });
    act("wait", { sleep: true });
    move("pond");
    expect(level()).toBe(1);
    expect(table.world.actors.vale.arcana.readings).toBe(0);

    act("ask", { item: "lamp", target: "moth" });
    take("ratiradio-station-key");
    move("station");
    drop("ratiradio-station-key", "station");
    drop("lamp", "station");
    act("assist", { target: "station" });
    move("behind-station");
    move("station");
    expect(quest()).toMatchObject({ level: 2, required: 2, seals: 1, locked: true });
    if (mode === "shared") {
      expect(otherView().actors.vale.levelQuest.receipts[0].seq).toBeUndefined();
      expect(quest().receipts[0].seq).toBeGreaterThan(0);
    }

    const wayfinder = "elysium-wayfinder";
    const { holder } = table.world.items[wayfinder];
    if (holder === "behind-station") move("station");
    if (holder !== table.world.actors.vale.place) move(holder);
    take(wayfinder);
    while (table.world.turn < DAYLIGHT_TURNS) act("wait", { label: undefined });
    hold(wayfinder);
    move("elysium-void-001");
    talk("elysium-resident");
    move("elysium-keystone-ledge");
    take("elysium-keystone");
    expect(actions().filter(a => a.kind === "assist").map(a => a.target)).toEqual([wayfinder]);
    act("assist", { target: wayfinder });
    move("elysium-void-001");
    drop("elysium-keystone", "elysium-void-001");
    reload();
    expect(level()).toBe(1);
    expect(table.world.actors.vale.arcana.questCount).toBe(2);

    move("elysium-void-002");
    move("station");
    take("ratiradio-red-beanie");
    take("ratiradio-station-key");
    move("behind-station");
    expect(table.world.actors.vale.arcana.questCount).toBe(3);
    expect(quest()).toMatchObject({
      phase: "personal", seals: 2, personal: { source: "station", want: { kind: "place", target: "station" } },
    });
    drop(wayfinder, "behind-station");
    act("wait", { sleep: undefined });
    expect(level()).toBe(1);
    move("station");
    expect(quest()).toMatchObject({ pendingRest: true, seals: 2 });
    move("behind-station");
    move("ratiradio-staff-kitchen");
    move("ratiradio-dispatch-window");
    move("ratiradio-listening-room");
    act("wait", { sleep: undefined });
    act("wait", { sleep: true });
    move("ratiradio-dispatch-window");
    take("ratiradio-thermos");
    move("ratiradio-staff-kitchen");
    move("behind-station");
    expect(level()).toBe(2);
    const postcards = () => accomplishmentMemories(characterSheet(table.world, { known: () => true }));
    const second = postcards().filter(card => card.level === 2);
    expect(second).toHaveLength(2);
    act("assist", { target: "ratiradio-station-key" });
    move("ratiradio-staff-kitchen");
    expect(placeText(table.world, "ratiradio-staff-kitchen")).toMatch(/keep the Station Key inside/u);
    drop("ratiradio-station-key", "ratiradio-staff-kitchen");
    expect(level()).toBe(2);
    expect(actions().some(a => a.kind === "assist" && a.target === "ratiradio-staff-kitchen")).toBe(false);
    act("assist", { target: "ratiradio-thermos" });
    expect(table.world.actors.vale.arcana.spread).toBeUndefined();
    move("ratiradio-dispatch-window");
    expect(table.world.actors.vale.arcana.questCount).toBe(5);
    act("wait", { sleep: undefined });
    expect(quest()).toMatchObject({ level: 3, required: 3, seals: 2, locked: true });
    drop("ratiradio-thermos", "ratiradio-dispatch-window");
    act("assist", { target: "ratiradio-red-beanie" });
    move("ratiradio-staff-kitchen");
    reload();
    expect(table.world.actors.vale.arcana.questCount).toBe(6);
    expect(quest()).toMatchObject({
      phase: "personal", seals: 3,
      personal: { source: "ratiradio-station-key", want: { kind: "place", target: "behind-station" } },
    });
    move("behind-station");
    expect(quest()).toMatchObject({ pendingRest: true, seals: 3 });
    move("ratiradio-staff-kitchen");
    move("ratiradio-dispatch-window");
    expect(level()).toBe(2);
    expect(actions().some(a => a.kind === "assist")).toBe(false);
    move("ratiradio-listening-room");
    expect(table.world.actors.vale.levelQuest.target).toBe("ratiradio-listening-room");
    talk("ratiradio-rati");
    drop("ratiradio-red-beanie", "ratiradio-listening-room");
    expect(table.world.actors.vale.arcana.questCount).toBe(6);
    expect(heldOf(table.world.actors.vale)).toEqual(active);
    act("wait", { sleep: undefined });
    act("wait", { sleep: true });
    reload();
    expect(heldOf(table.world.actors.vale)).toEqual(active);
    const record = () => table.world.actors.vale.arcana;
    expect(level()).toBe(3);
    expect(record().questCount).toBe(6);
    expect(postcards().filter(card => card.level === 1)).toMatchObject([{ itemId: "lamp", id: "pond" }]);
    expect(postcards().filter(card => card.level === 2)).toEqual(second);
    expect(postcards().filter(card => card.level === 3)).toHaveLength(3);
    if (mode === "shared") {
      const view = otherView();
      expect(view.actors.vale.pastArcs).toBeUndefined();
      expect(view.actors.vale.lastArc).toBeUndefined();
      expect(arcanaLevel(view, "vale")).toBe(3);
      expect(table.world.actors.vale.pastArcs).toHaveLength(2);
    }
    const forged = structuredClone(table.world);
    forged.actors.vale.pastArcs.push(forged.actors.vale.lastArc);
    expect(() => decodeSave(JSON.stringify(forged))).toThrow();
    expect(actions().some(a => a.kind === "assist")).toBe(false);
    expect(record().spread.map((slot) => slot.face)).toEqual(["up", "down", "locked"]);
    expect(record().spread[0].card).toBe("arcanum-0");
    const offered = structuredClone(record().spread);
    act("wait", { sleep: undefined });
    expect(actions().some(a => a.kind === "assist")).toBe(false);
    expect(actions().some((action) => action.take && action.tarot !== undefined)).toBe(false);
    act("wait", { sleep: true });
    expect(record().spread).toEqual(offered);
    const save = encodeSave(table.world);
    for (const [tarot, slot] of record().spread.entries()) {
      table.restore(save);
      const turn = table.world.turn;
      const choice = actions().find((a) => a.tarot === tarot && a.take);
      expect(choice?.label).toMatch(/^Dream /u);
      act("accept", { tarot, take: true });
      reload();
      expect(table.world.turn).toBe(turn);
      expect(table.world.actors.vale.sleeping).toBeTruthy();
      expect(level()).toBe(3);
      expect(record().readings).toBe(1);
      expect(heldOf(table.world.actors.vale)).toEqual(active);
      expect(dreamAt(table.world, VALE, turn)).toMatchObject({
        card: slot.card, text: expect.any(String),
        ...(slot.face === "locked" ? { locked: true } : {}),
      });
      expect(sleepWake(table.world, VALE)).toMatchObject({ reading: true, dream: true });
    }
    act("wait", { sleep: undefined });
    act("wait", { sleep: true });
    expect(record().spread.filter((slot) => slot.choice)).toHaveLength(0);
    expect(record().readings).toBe(1);
  },
  90000,
);
