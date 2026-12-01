import "./helpers/no-dwell.mjs";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { gunzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const compiled = structuredClone((await importOriginal()).default);
  const greek = compiled.packs.find((p) => p.id === "greek-drama");
  greek.items["greek-oil-flask"].refuels = "lamp";
  greek.items["greek-test-oil"] = {
    name: "Test Oil",
    text: "A jar of oil for the test.",
    persona: "Describe the object, its actual holder, and recorded use.",
    holder: "greek-well",
    art: "assets/greek-drama/oil-lekythos.png",
    home: "greek-colonus",
    refuels: "lamp",
  };
  greek.release.items.push("greek-test-oil");
  return { default: compiled };
});

import {
  createWorld,
  encodeSave,
  holdChoice,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { usedUp } from "../v2/card-game/item-use.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { fuelItems } from "../v2/card-game/lamp-refuel.mjs";
import { lampDry } from "../v2/card-game/lamp-state.mjs";
import { lockedAt } from "../v2/card-game/pack-items.mjs";
import {
  hub,
  neverBack,
  packDefinition,
  packDefinitions,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { shining } from "../v2/card-game/world/items.mjs";
import { contentFor, PACK_ITEM_FIELD_SINCE } from "./fixtures/shared-engine.mjs";
import { questing } from "./helpers/first-quest.mjs";
import { act, reload, seeded } from "./helpers/play.mjs";

const dry = { fuel: 0, fuelRooms: 0, lit: false };
function dryLamp(place = "station") {
  const s = questing(createWorld());
  s.actors.vale.place = place;
  s.items.lamp.holder = "vale";
  Object.assign(s.items.lamp, dry, { fuelPlace: place });
  return s;
}
const refuels = (s) => s.log.filter((e) => e.verb === "refuel");
const noRefuelPlay = (s, actor = "vale") =>
  expect(legalActions(s, actor).filter((a) => a.kind === "refuel")).toEqual([]);
const hubPour = "Vale empties the Oil flask into the dry Lamp. The Lamp is full.";

describe("lamp oil pours by itself and is spent", () => {
  it("names every fuel from data", () => {
    expect(fuelItems).toEqual([
      "oil",
      "greek-acharnae-household-bond",
      "greek-acharnae-oil",
      "greek-oil-flask",
      "greek-test-oil",
    ]);
  });

  it("pours the hub flask taken beside a dry lamp, once and never again", () => {
    let s = dryLamp();
    s.items.oil.holder = "station";
    s = act(s, { kind: "take", item: "oil" });
    expect(lampDry(s)).toBe(false);
    expect(s.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(usedUp(s, "oil")).toBe(true);
    expect(neverBack(s, "oil")).toBe(true);
    expect(s.gone).toContain("oil");
    const [entry] = refuels(s);
    expect(entry).toMatchObject({
      kind: "narration",
      actorId: "vale",
      itemId: "oil",
      targetId: "lamp",
      itemIds: ["oil", "lamp"],
      locationId: "station",
      text: hubPour,
    });
    expect(entry).not.toHaveProperty("returnLocationId");
    expect(s.items.lamp.history.at(-1)).toBe(`Turn ${entry.turn}: ${hubPour}`);
    expect(reload(s)).toEqual(s);

    Object.assign(s.items.lamp, dry);
    for (const target of ["pond", "station", "pond", "station"])
      s = act(s, { kind: "move", target });
    expect(lampDry(s)).toBe(true);
    expect(shining(s)).toBe(false);
    expect(refuels(s)).toHaveLength(1);
    expect(
      legalActions(s).some((a) => [a.item, a.receive].includes("oil")),
    ).toBe(false);
  });

  it("spends the flask chosen as the held item", () => {
    const s = dryLamp();
    s.items.oil.holder = "vale";
    s.actors.vale.heldItem = "oil";
    const next = act(s, "wait");
    expect(usedUp(next, "oil")).toBe(true);
    expect(next.items.lamp.fuelRooms).toBe(3);
    expect(next.actors.vale.heldItem).not.toBe("oil");
    expect(reload(next)).toEqual(next);
  });

  it("pours when a hand choice settles the flask and the dry lamp together", () => {
    const s = dryLamp();
    s.items.oil.holder = "vale";
    holdChoice(s, "vale", { item: "oil", revision: s.revision });
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(usedUp(s, "oil")).toBe(true);
    expect(refuels(s)).toHaveLength(1);
  });

  it("never offers a refuel play, and refuses one sent anyway", () => {
    const s = dryLampWithOil();
    noRefuelPlay(s);
    expect(cardActions(s, ["oil", "lamp"]).actions).toEqual([]);
    expect(cardActions(s, ["lamp", "oil"]).actions).toEqual([]);
    const sent = {
      kind: "refuel",
      actor: "vale",
      item: "oil",
      target: "lamp",
      cards: ["oil", "lamp"],
      key: "refuel:vale:oil:lamp",
    };
    expect(play(s, sent, s.revision).ok).toBe(false);
    Object.assign(s.items.lamp, { fuel: 4, fuelRooms: 1 });
    noRefuelPlay(s);
    expect(cardActions(s, ["oil", "lamp"]).actions).toEqual([]);
  });

  it("pours for a resident by the same rule", () => {
    let s = dryLamp();
    s.actors.keeper.place = "station";
    s.items.lamp.holder = "keeper";
    s.items.oil.holder = "keeper";
    noRefuelPlay(s, "keeper");
    s = act(s, "wait");
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(usedUp(s, "oil")).toBe(true);
    expect(refuels(s)).toMatchObject([{ actorId: "keeper", locationId: "station" }]);
  });

  it("pours on the next play in a shared world, which offers no refuel play", () => {
    const request = (world, op, extra = {}) =>
      dispatchShared({ world, op, actor: "vale", claimed: ["vale"], present: ["vale"], ...extra });
    let world = dispatchShared({ op: "create", save: encodeSave(dryLampWithOil()) }).world;
    world = request(world, "join").world;
    const { actions } = request(world, "view");
    expect(actions.some((a) => a.kind === "refuel")).toBe(false);
    expect(request(world, "play", { selectedIds: ["lamp", "oil"] }).ok).toBe(false);
    const next = request(world, "play", { action: actions.find((a) => a.kind === "wait") });
    expect(next.ok, next.error).toBe(true);
    expect(next.world.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(next.world.gone).toContain("oil");
    expect(refuels(next.world).map((e) => e.text)).toEqual([hubPour]);
  });

  it("keeps the one refill of a save whose flask stood full at the station", () => {
    const old = dryLamp("pond");
    Object.assign(old.items.lamp, { fuel: 12, fuelRooms: 3 });
    old.items.oil.holder = "station";
    old.items.oil.history = [
      "Turn 3: Vale empties the Oil flask into the dry Lamp. The Lamp is full. Back at Station, the Oil flask stands full again.",
    ];
    if (old.eventSeq !== undefined) old.eventSeq += 1;
    old.log.push({
      ...old.log.at(-1),
      seq: old.log.at(-1).seq + 1,
      text: old.items.oil.history[0].slice(8),
      kind: "narration",
      verb: "refuel",
      actorId: "vale",
      itemId: "oil",
      targetId: "lamp",
      itemIds: ["oil", "lamp"],
      locationId: "pond",
      returnLocationId: "station",
    });
    let s = reload(old);
    expect(usedUp(s, "oil")).toBe(false);
    expect(s.items.oil.holder).toBe("station");
    Object.assign(s.items.lamp, dry);
    s = act(s, { kind: "move", target: "station" });
    expect(lampDry(s)).toBe(true);
    s = act(s, { kind: "take", item: "oil" });
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(usedUp(s, "oil")).toBe(true);
    expect(refuels(s)).toHaveLength(2);
    expect(reload(s)).toEqual(s);
  });

  it("stays a valid world through long play after the flask is poured", () => {
    let s = dryLamp();
    s.items.oil.holder = "station";
    s = act(s, { kind: "take", item: "oil" });
    const poured = new Map(refuels(s).map((e) => [e.seq, e.itemId]));
    const pick = seeded(7);
    for (let i = 0; i < 120; i++) {
      const actions = legalActions(s);
      if (!actions.length) break;
      expect(actions.some((a) => a.kind === "refuel")).toBe(false);
      const result = play(s, actions[pick(actions.length)], s.revision);
      if (result.ok) s = result.state;
      for (const e of refuels(s)) poured.set(e.seq, e.itemId);
    }
    validateWorld(s);
    expect([...poured.values()]).toEqual(["oil"]);
    expect(usedUp(s, "oil")).toBe(true);
    expect(reload(s)).toEqual(s);
  });
});
function dryLampWithOil() {
  const s = dryLamp();
  s.items.oil.holder = "vale";
  return s;
}

describe("a pack item that refuels the lamp", () => {
  function atGreece(place, item) {
    const s = dryLamp();
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = place;
    s.actors.vale.visited.push("pond", place);
    s.items.lamp.fuelPlace = place;
    s.usedUp = s.usedUp.filter((id) => id !== item);
    s.items[item].holder = place;
    return reload(s);
  }

  it("fills the dry lamp when taken and goes back home to Colonus", () => {
    let s = atGreece("greek-courtyard", "greek-oil-flask");
    s = act(s, { kind: "take", item: "greek-oil-flask" });
    expect(s.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(refuels(s)).toMatchObject([{
      kind: "narration",
      actorId: "vale",
      itemId: "greek-oil-flask",
      targetId: "lamp",
      locationId: "greek-courtyard",
      text: "Vale empties the Olive Oil into the dry Lamp. The Lamp is full.",
    }]);
    expect(s.items["greek-oil-flask"].holder).toBe("greek-colonus");
    expect(usedUp(s, "greek-oil-flask")).toBe(false);
    expect(usedUp(s, "oil")).toBe(false);
    expect(reload(s)).toEqual(s);
  });

  it("leaves the pressed Oil waiting with its maker", () => {
    const market = "greek-acharnae";
    let s = atGreece(market, "greek-acharnae-oil");
    expect(lockedAt(s, market)).not.toContain("greek-acharnae-oil");
    s = act(s, { kind: "take", item: "greek-acharnae-oil" });
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(refuels(s)).toMatchObject([{ itemId: "greek-acharnae-oil", actorId: "vale" }]);
    expect(usedUp(s, "greek-acharnae-oil")).toBe(true);
    expect(neverBack(s, "greek-acharnae-oil")).toBe(false);
    expect(s.items["greek-acharnae-oil"].holder).toBe(market);
    expect(lockedAt(s, market)).toContain("greek-acharnae-oil");
    expect(reload(s)).toEqual(s);
  });

  it("pours one fuel into one dry lamp and leaves the other in hand", () => {
    const s = atGreece("greek-courtyard", "greek-test-oil");
    s.items["greek-test-oil"].holder = "vale";
    s.items.oil.holder = "vale";
    const next = act(s, "wait");
    expect(refuels(next).map((e) => e.itemId)).toEqual(["oil"]);
    expect(usedUp(next, "oil")).toBe(true);
    expect(next.items["greek-test-oil"].holder).toBe("vale");
    expect(usedUp(next, "greek-test-oil")).toBe(false);
  });

  it("does not pour into a lamp that still has oil", () => {
    const s = atGreece("greek-courtyard", "greek-oil-flask");
    Object.assign(s.items.lamp, { fuel: 4, fuelRooms: 1 });
    s.items["greek-oil-flask"].holder = "vale";
    holdChoice(s, "vale", { item: "greek-oil-flask", revision: s.revision });
    expect(refuels(s)).toEqual([]);
    expect(s.items["greek-oil-flask"].holder).toBe("vale");
  });

  it("is checked by the pack schema", () => {
    const problems = (change) => {
      const pack = structuredClone(packDefinition("greek-drama"));
      change(pack.items["greek-test-oil"]);
      const places = packDefinitions.flatMap((d) => Object.keys(d.places));
      return packProblems(pack, hub, places).join(" ");
    };
    expect(problems(() => {})).toBe("");
    expect(problems((i) => (i.refuels = "bell"))).toMatch(/greek-test-oil refuels/);
    expect(problems((i) => (i.type = "greek-oil-flask"))).toMatch(/greek-test-oil refuels/);
    expect(problems((i) => delete i.home)).toMatch(/greek-test-oil refuels/);
  });
});

describe("engine bundles from before fuel items", () => {
  const dir = new URL("../v2/orchestrator-rust/src/card_shared/", import.meta.url);
  const fuelled = () => {
    const snapshot = new URL("./fixtures/card-content-rules-250.json.gz", import.meta.url);
    const content = JSON.parse(gunzipSync(readFileSync(snapshot)));
    content.files["v2/card-game/packs.json"].packs.find(
      (p) => p.id === "greek-drama",
    ).items["greek-oil-flask"].refuels = "lamp";
    return content;
  };
  const load = (version, cardContent) =>
    vm.runInContext(
      readFileSync(new URL(`engine-v${version}.js`, dir), "utf8"),
      vm.createContext({ structuredClone, cardContent }),
    );
  const flask = (content) =>
    content.files["v2/card-game/packs.json"].packs.find((p) => p.id === "greek-drama")
      .items["greek-oil-flask"];

  it("load current content once the fixture drops the field they never knew", () => {
    const since = PACK_ITEM_FIELD_SINCE.refuels;
    expect(() => load(since - 1, fuelled())).toThrow(/greek-oil-flask is invalid/);
    const old = contentFor(since - 1, fuelled());
    expect(flask(old)).not.toHaveProperty("refuels");
    expect(() => load(since - 1, old)).not.toThrow();
    const now = contentFor(since, fuelled());
    expect(flask(now).refuels).toBe("lamp");
    const current = JSON.parse(readFileSync(new URL("content.json", dir), "utf8"));
    expect(() => load(since, contentFor(since, current))).not.toThrow();
  });
});
