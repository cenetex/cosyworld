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
  plan,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { usedUp } from "../v2/card-game/item-use.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { cardActions, playLabel } from "../v2/card-game/cards.mjs";
import { fuelItems } from "../v2/card-game/lamp-refuel.mjs";
import { lampDry } from "../v2/card-game/lamp-state.mjs";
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
const pours = (s, actor = "vale") =>
  legalActions(s, actor).filter((a) => a.kind === "refuel");
const fill = (item) => ({ kind: "refuel", item });

describe("lamp oil is poured by a play and spent", () => {
  it("names every fuel from data", () => {
    expect(fuelItems).toEqual([
      "oil",
      "greek-acharnae-household-bond",
      "greek-acharnae-oil",
      "greek-oil-flask",
      "greek-test-oil",
    ]);
  });

  it("leaves the flask and the dry lamp alone until the pair is played", () => {
    let s = dryLamp();
    s.items.oil.holder = "station";
    s = act(s, { kind: "take", item: "oil" });
    for (const target of ["pond", "station"]) s = act(s, { kind: "move", target });
    s = act(s, "wait");
    holdChoice(s, "vale", { item: "oil", revision: s.revision });
    expect(s.items.oil.holder).toBe("vale");
    expect(usedUp(s, "oil")).toBe(false);
    expect(s.items.lamp).toMatchObject(dry);
    expect(lampDry(s)).toBe(true);
    expect(refuels(s)).toEqual([]);
    expect(reload(s)).toEqual(s);
  });

  it("gives the hub flask one refill and never a second", () => {
    let s = dryLamp();
    s.items.oil.holder = "vale";
    const [offer] = pours(s);
    expect(pours(s)).toHaveLength(1);
    expect(offer).toMatchObject({
      kind: "refuel",
      actor: "vale",
      item: "oil",
      target: "lamp",
      cards: ["oil", "lamp"],
      label: "Fill Lamp",
      text: "Vale empties the Oil flask into the dry Lamp. The Lamp is full.",
    });
    for (const cards of [["oil", "lamp"], ["lamp", "oil"]]) {
      expect(cardActions(s, cards).actions).toEqual([offer]);
      expect(playLabel(cardActions(s, cards).actions[0])).toBe("Fill Lamp");
    }
    const before = s.turn;
    s = act(s, fill("oil"));
    expect(s.turn).toBe(before + 1);
    expect(lampDry(s)).toBe(false);
    expect(s.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(usedUp(s, "oil")).toBe(true);
    expect(neverBack(s, "oil")).toBe(true);
    const [entry] = refuels(s);
    expect(entry).toMatchObject({
      kind: "action",
      actorId: "vale",
      itemId: "oil",
      targetId: "lamp",
      text: offer.text,
    });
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
    const next = act(s, fill("oil"));
    expect(usedUp(next, "oil")).toBe(true);
    expect(next.items.lamp.fuelRooms).toBe(3);
    expect(next.actors.vale.heldItem).not.toBe("oil");
    expect(reload(next)).toEqual(next);
  });

  it("offers no pour unless the actor holds fuel and a dry lamp", () => {
    const s = dryLamp();
    expect(pours(s)).toEqual([]);
    s.items.oil.holder = "station";
    expect(pours(s)).toEqual([]);
    expect(cardActions(s, ["oil", "lamp"]).actions.map((a) => a.kind)).not.toContain("refuel");
    s.items.oil.holder = "vale";
    expect(pours(s)).toHaveLength(1);
    Object.assign(s.items.lamp, { fuel: 4, fuelRooms: 1 });
    expect(pours(s)).toEqual([]);
    expect(cardActions(s, ["oil", "lamp"]).actions).toEqual([]);
    Object.assign(s.items.lamp, dry);
    s.items.lamp.holder = "station";
    expect(pours(s)).toEqual([]);
    const stale = { ...pours(dryLampWithOil())[0] };
    expect(play(s, stale, s.revision).ok).toBe(false);
  });

  it("never lets a resident pour, by offer or by plan", () => {
    let s = dryLamp();
    s.actors.keeper.place = "station";
    s.items.lamp.holder = "keeper";
    s.items.oil.holder = "keeper";
    expect(pours(s, "keeper")).toEqual([]);
    for (let i = 0; i < 6; i++) s = act(s, "wait");
    expect(refuels(s)).toEqual([]);
    expect(usedUp(s, "oil")).toBe(false);
    expect(lampDry(s)).toBe(true);
    const mine = dryLampWithOil();
    expect(plan(mine, "vale").action?.kind).not.toBe("refuel");
  });

  it("pours the same way in a shared world, by selected cards or by the play", () => {
    const request = (world, op, extra = {}) =>
      dispatchShared({ world, op, actor: "vale", claimed: ["vale"], present: ["vale"], ...extra });
    let world = dispatchShared({ op: "create", save: encodeSave(dryLampWithOil()) }).world;
    world = request(world, "join").world;
    const offer = request(world, "view").actions.find((a) => a.kind === "refuel");
    expect(offer).toMatchObject({ item: "oil", target: "lamp", label: "Fill Lamp" });
    const selected = request(world, "play", { selectedIds: ["lamp", "oil"] });
    const explicit = request(world, "play", { action: offer });
    expect(selected.ok, selected.error).toBe(true);
    expect(selected.world).toEqual(explicit.world);
    expect(selected.world.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(selected.world.gone).toContain("oil");
    expect(request(selected.world, "view").actions.some((a) => a.kind === "refuel")).toBe(false);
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
    s = act(s, { kind: "take", item: "oil" });
    expect(lampDry(s)).toBe(true);
    s = act(s, fill("oil"));
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(usedUp(s, "oil")).toBe(true);
    expect(pours(s)).toEqual([]);
    expect(reload(s)).toEqual(s);
  });

  it("stays a valid world through long play, pouring at most once", () => {
    let s = dryLampWithOil();
    const pick = seeded(7);
    for (let i = 0; i < 120; i++) {
      const actions = legalActions(s);
      if (!actions.length) break;
      const result = play(s, actions[pick(actions.length)], s.revision);
      if (result.ok) s = result.state;
    }
    validateWorld(s);
    expect(refuels(s).length).toBeLessThanOrEqual(1);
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
    s.items[item].holder = place;
    return s;
  }

  it("is taken and carried beside a dry lamp without being poured", () => {
    let s = atGreece("greek-courtyard", "greek-oil-flask");
    s = act(s, { kind: "take", item: "greek-oil-flask" });
    s = act(s, "wait");
    expect(s.items["greek-oil-flask"].holder).toBe("vale");
    expect(s.items.lamp).toMatchObject(dry);
    expect(refuels(s)).toEqual([]);
    expect(reload(s)).toEqual(s);
  });

  it("fills the dry lamp when played and goes back to its home", () => {
    let s = atGreece("greek-courtyard", "greek-oil-flask");
    s = act(s, { kind: "take", item: "greek-oil-flask" });
    expect(playLabel(cardActions(s, ["lamp", "greek-oil-flask"]).actions[0])).toBe("Fill Lamp");
    s = act(s, fill("greek-oil-flask"));
    expect(s.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(refuels(s)[0]).toMatchObject({
      kind: "action",
      actorId: "vale",
      itemId: "greek-oil-flask",
      targetId: "lamp",
      text: "Vale empties the Olive Oil into the dry Lamp. The Lamp is full.",
    });
    expect(s.items["greek-oil-flask"].holder).toBe("greek-colonus");
    expect(usedUp(s, "greek-oil-flask")).toBe(false);
    expect(usedUp(s, "oil")).toBe(false);
    expect(reload(s)).toEqual(s);
  });

  it("offers one pour for each fuel the actor holds", () => {
    const s = atGreece("greek-courtyard", "greek-test-oil");
    s.items["greek-test-oil"].holder = "vale";
    s.items.oil.holder = "vale";
    expect(pours(s).map((a) => a.item)).toEqual(["oil", "greek-test-oil"]);
    const next = act(s, fill("greek-test-oil"));
    expect(next.items["greek-test-oil"].holder).toBe("greek-colonus");
    expect(next.items.oil.holder).toBe("vale");
    expect(usedUp(next, "oil")).toBe(false);
    expect(pours(next)).toEqual([]);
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
