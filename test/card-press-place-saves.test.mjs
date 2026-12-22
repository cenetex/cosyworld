import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import { createWorld, decodeSave, encodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { packDefinition, packPlaces, packThings } from "../v2/card-game/pack-registry.mjs";
import { holdQuest, newWant } from "../v2/card-game/want.mjs";
import { questFor } from "../v2/card-game/talk-quest.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";

const PACK = "greek-drama", RETIRED = "greek-press", MARKET = "greek-acharnae";
const WINE = "greek-wine-skin", OIL = "greek-oil-flask";
const ROOMS = ["greek-wine-press", "greek-olive-press"];
const MAKER = "greek-story-aristophanes-acharnians-first";
const FARM = "greek-attic-farm", PRESS = ROOMS[0];
const TRACK = "greek-road-market-track";
const tracked = ([from, to]) => [from, to].includes(MARKET) && [from, to].includes(PRESS)
  ? [[from, TRACK], [TRACK, to]] : [[from, to]];
const ordered = (edges) => edges.flatMap(tracked).sort((a, b) => a.join(">").localeCompare(b.join(">")));
const removed = ["greek-acharnae-press-wine", "greek-acharnae-press-oil", "greek-press-bread-upkeep", "greek-press-figs-upkeep"];
function oldSave(world = createWorld(), holder = MARKET) {
  const old = structuredClone(world);
  old.packs[PACK].revision = Math.min(80, packDefinition(PACK).revision - 1);
  old.items[RETIRED] = { holder, history: [] };
  old.memories[RETIRED] = structuredClone(old.memories["greek-loom"]);
  for (const room of ROOMS) delete old.memories[room];
  for (const id of [WINE, OIL]) if (old.usedUp.includes(id)) old.items[id].holder = MARKET;
  return old;
}
function loads(old) {
  const save = JSON.stringify(old), local = decodeSave(save);
  const shared = dispatchShared({ op: "create", save });
  expect(shared.ok, shared.error).toBe(true);
  return [local, shared.world];
}
function sound(world) {
  expect(() => validateWorld(world)).not.toThrow();
  expect(decodeSave(encodeSave(world))).toEqual(world);
}
describe("presses become places without resetting a save", () => {
  it("starts both recipes at their own released room along the Farm–Market path", () => {
    const world = createWorld(), pack = packDefinition(PACK);
    expect(pack.revision).toBeGreaterThanOrEqual(80);
    expect(packThings[RETIRED]).toBeUndefined();
    const edges = {
      [ROOMS[0]]: [TRACK, "greek-attic-farm", ROOMS[1]],
      [ROOMS[1]]: [ROOMS[0]],
    };
    for (const room of ROOMS) {
      expect(packPlaces[room].exits).toEqual(edges[room]);
      for (const adjacent of edges[room]) expect(packPlaces[adjacent].exits).toContain(room);
      expect(pack.release.places).toContain(room);
      expect(world.memories[room]).toBeDefined();
    }
    expect(packPlaces[MARKET].exits).not.toContain("greek-attic-farm");
    expect(packPlaces["greek-attic-farm"].exits).not.toContain(MARKET);
    for (const id of [WINE, OIL]) {
      expect(world.items[id].holder).toBe(packThings[id].holder);
      expect(world.usedUp.includes(id)).toBe(Boolean(packThings[id].startsUsed));
      expect(packThings[id].locked.by).toBe(packThings[id].home);
      expect(packThings[id].locked.consumes).toHaveLength(1);
    }
    expect(pack.choices.some((choice) => removed.includes(choice.id))).toBe(false);
    sound(world);
  });
  it.each([MARKET, "vale"])("retires a Press held by %s and preserves its contents and unrelated want", (holder) => {
    const old = oldSave(undefined, holder), kept = newWant("item", "greek-bread", old.turn);
    old.items.bell.holder = RETIRED;
    old.actors.vale.heldItem = RETIRED;
    old.actors.vale.want = newWant("item", RETIRED, old.turn);
    old.actors.vale.under = [kept];
    for (const world of loads(old)) {
      expect(world.items[RETIRED]).toBeUndefined();
      expect(world.memories[RETIRED]).toBeUndefined();
      expect(world.items.bell.holder).toBe(holder);
      expect(world.actors.vale.heldItem).not.toBe(RETIRED);
      expect(world.actors.vale.want).toEqual(kept);
      expect(world.packs[PACK].revision).toBe(packDefinition(PACK).revision);
      for (const room of ROOMS) expect(world.memories[room]).toBeDefined();
      sound(world);
    }
  });
  it("removes a used-up Press and rehomes unmade outputs", () => {
    const old = oldSave();
    old.usedUp = [...new Set([...old.usedUp, RETIRED, WINE, OIL])].sort();
    old.items[WINE].holder = MARKET;
    for (const world of loads(old)) {
      expect(world.usedUp).not.toContain(RETIRED);
      for (const id of [WINE, OIL]) {
        expect(world.usedUp).toContain(id);
        expect(world.items[id].holder).toBe(packThings[id].holder);
      }
      sound(world);
    }
  });
  it("preserves made stock in hand and loose at the old market", () => {
    const old = oldSave();
    old.usedUp = old.usedUp.filter((id) => ![WINE, OIL].includes(id));
    old.items[WINE].holder = "vale";
    old.items[OIL].holder = MARKET;
    for (const world of loads(old)) {
      expect(world.items[WINE].holder).toBe("vale");
      expect(world.items[OIL].holder).toBe(MARKET);
      expect(world.usedUp).not.toContain(WINE);
      expect(world.usedUp).not.toContain(OIL);
      sound(world);
    }
  });
  it("keeps a naturally completed burial and its ordered receipts", () => {
    const { buried } = funeralJourney();
    for (const world of loads(oldSave(buried))) {
      expect(world.packs[PACK].flags["greek-burial-performed"]).toBe(true);
      for (const id of ["greek-anoint-polynices", "greek-shroud-polynices", "greek-bury-polynices"])
        expect(world.packs[PACK].receipts[id]).toBe(buried.packs[PACK].receipts[id]);
      sound(world);
    }
  });
  it("moves the revision85 production want to Wine Press without resetting its progress", () => {
    const old = createWorld();
    old.packs[PACK].revision = 85;
    const want = { ...newWant("place", MARKET, old.turn), refusals: 2, step: { verb: "lay", items: ["greek-grapes"] } };
    old.actors[MAKER].want = want;
    for (const world of loads(old)) {
      expect(world.actors[MAKER].want).toEqual({ ...want, target: ROOMS[0] });
      expect(world.actors[MAKER].xp).toBe(old.actors[MAKER].xp);
      sound(world);
    }
  });
  it.each(["active", "stacked"])("releases a player's %s production quest copied by Talk", (position) => {
    const old = createWorld();
    old.packs[PACK].revision = 85;
    const want = { ...newWant("place", MARKET, old.turn), step: { verb: "lay", items: ["greek-grapes"] } };
    old.actors[MAKER].want = want;
    old.actors.vale.want = null;
    delete old.actors.vale.under;
    holdQuest(old, "vale", questFor(old, MAKER, want), `quest:from:${MAKER}`);
    const kept = newWant("place", MARKET, old.turn);
    if (position === "stacked") holdQuest(old, "vale", kept);
    for (const world of loads(old)) {
      expect(world.actors.vale.want ?? null).toEqual(position === "stacked" ? kept : null);
      expect(world.actors.vale.under ?? []).toEqual([]);
      sound(world);
    }
  });
  it.each([
    newWant("place", MARKET, 0),
    { ...newWant("place", MARKET, 0), step: { verb: "lay", items: ["greek-agora-olives"] } },
    { ...newWant("place", MARKET, 0), step: { verb: "lay", items: ["greek-grapes", "greek-agora-olives"] } },
  ])("preserves an unrelated Market want: %j", (want) => {
    const old = createWorld();
    old.packs[PACK].revision = 85;
    old.actors.vale.want = structuredClone(want);
    delete old.actors.vale.under;
    for (const world of loads(old)) {
      expect(world.actors.vale.want).toEqual(want);
      sound(world);
    }
  });
  it("leaves a current-revision Grapes goal at its chosen place", () => {
    const world = createWorld();
    world.actors.vale.want = { ...newWant("place", MARKET, world.turn), step: { verb: "lay", items: ["greek-grapes"] } };
    delete world.actors.vale.under;
    expect(decodeSave(encodeSave(world))).toEqual(world);
  });
  it("loads a prior parent engine323 save with old player and NPC map knowledge", () => {
    const base = "77b74959d32648d823123e77e43e7420d1f200fd";
    const prior = (file) => execFileSync("git", ["show", `${base}:v2/orchestrator-rust/src/card_shared/${file}`], { encoding: "utf8", maxBuffer: 64 << 20 });
    const context = vm.createContext({ structuredClone, cardContent: JSON.parse(prior("content.json")) });
    vm.runInContext(prior("engine-v323.js").replace("globalThis.cardShared = (json) => {", "globalThis.priorRules = {createWorld, validateWorld}; globalThis.cardShared = (json) => {"), context);
    const old = context.priorRules.createWorld({ seed: 17, packScopes: { [PACK]: "full" } });
    old.routeKnowledge = { vale: [[MARKET, FARM], [FARM, MARKET]], [MAKER]: [[MARKET, FARM], [FARM, MARKET]] };
    expect(old.packs[PACK].revision).toBe(85);
    expect(() => context.priorRules.validateWorld(old)).not.toThrow();
    for (const world of loads(old)) {
      for (const actor of ["vale", MAKER]) {
        expect(world.routeKnowledge[actor]).toEqual(ordered([[MARKET, PRESS], [PRESS, FARM], [FARM, PRESS], [PRESS, MARKET]]));
      }
      expect(world.turn).toBe(old.turn);
      expect(world.actors.vale.xp).toBe(old.actors.vale.xp);
      sound(world);
    }
  });
  it.each([[MARKET, FARM], [FARM, MARKET]])("preserves the direction of the old %s → %s route", (from, to) => {
    const old = createWorld();
    old.packs[PACK].revision = 85;
    old.routeKnowledge.vale = [[from, to]];
    for (const world of loads(old)) {
      expect(world.routeKnowledge.vale).toEqual(ordered([[from, PRESS], [PRESS, to]]));
      sound(world);
    }
  });
  it("deduplicates replacement routes while preserving mixed land, sea and other actor knowledge", () => {
    const old = createWorld(), unrelated = [["station", "pond"], ["sea:pond", "sea:greek-harbor"]];
    old.packs[PACK].revision = 85;
    old.routeKnowledge.vale = [...unrelated, [MARKET, FARM], [MARKET, PRESS], [PRESS, FARM], [MARKET, FARM]];
    old.routeKnowledge.mara = [["station", "pond"]];
    for (const world of loads(old)) {
      expect(world.routeKnowledge.vale).toEqual(ordered([...unrelated, [MARKET, PRESS], [PRESS, FARM]]));
      expect(world.routeKnowledge.mara).toEqual(old.routeKnowledge.mara);
      sound(world);
    }
  });
  it("keeps current-revision route knowledge unchanged and rejects a current invalid old edge", () => {
    const world = createWorld();
    world.routeKnowledge.vale = [[MARKET, TRACK], [TRACK, PRESS], [PRESS, FARM]];
    expect(decodeSave(encodeSave(world))).toEqual(world);
    world.routeKnowledge.vale = [[MARKET, FARM]];
    expect(() => decodeSave(JSON.stringify(world))).toThrow(/fresh start/u);
  });
});
