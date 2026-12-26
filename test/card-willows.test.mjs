import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { visibleExits } from "../v2/card-game/world/geography.mjs";
import "./helpers/no-dwell.mjs";
import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { combatPortrait } from "../v2/card-game/combat-portraits.mjs";
import { uncannyVariant } from "../v2/card-game/transitions.mjs";
import { woodlandWorld } from "../v2/card-game/realms/woodland-world.mjs";
import { summonTransport } from "../v2/card-game/pack-transport.mjs";
import {
  createWorld,
  legalActions,
  play,
  encodeSave,
  decodeSave,
  exits,
  canTrade,
  willingToGive,
} from "../v2/card-game/world.mjs";
import { bringBack } from "../v2/card-game/item-use.mjs";
import { canSacrifice } from "../v2/card-game/world/for-good.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import {
  packDefinitions,
  packProfiles,
  packFacts,
  hub,
  validatePackDefinition,
  entityActive,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import {
  backdrop,
  portrait,
  residentPose,
  sceneStaging,
} from "../v2/card-game/scene.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { darkMist, isNight } from "../v2/card-game/daylight.mjs";
import { locationWeather } from "../v2/card-game/weather.mjs";
import { cardChoices, availableCards, cardPlay, lockWords, playLabel, playText } from "../v2/card-game/cards.mjs";
import { act as actOn, legal } from "./helpers/play.mjs";

const pack = packDefinitions.find((p) => p.id === "willows");
const PADDLE = "willows-paddle";
const PIPE = "willows-pipe";
const MAP = "willows-map";
const ROPE = "willows-rope";
const VODNIK = "willows-vodnik";
const find = (world, fields) =>
  legalActions(world).find((a) =>
    Object.entries(fields).every(([key, value]) => a[key] === value),
  );
function act(world, fields) {
  const action = legal(world, fields);
  if (action.choiceId)
    expect(cardChoices(world, action.target).map((a) => a.choiceId)).toContain(
      action.choiceId,
    );
  return actOn(world, fields);
}
const move = (world, target) => act(world, { kind: "move", target });
const drop = (world, item) =>
  act(world, { kind: "drop", item: `willows-${item}` });
const take = (world, item) =>
  act(world, { kind: "take", item: `willows-${item}` });
// Wait out the saved world clock until night and mist beside the ship's rail.
// The jump skips the rounds between, so the ship counts its idle rounds from
// here (a resident aboard would otherwise sail it off on the next round).
// Only night and mist open the way: the ship carries no cargo.
function mist(world) {
  while (!darkMist(world)) world.turn += 1;
  world.revision = Math.max(world.revision, world.turn);
  world.transports["greek-ship"].since = world.turn;
  return world;
}
function sail(world) {
  Object.assign(world.transports["greek-ship"], {
    destination: "greek-harbor",
    phase: "sea",
  });
  return world;
}
function clock(world, night) {
  while (isNight(world) !== night) world.turn += 1;
  world.revision = Math.max(world.revision, world.turn);
  return world;
}
function shore(options) {
  const world = createWorld(options);
  world.items[PIPE].holder = pack.items[PIPE].holder;
  return world;
}
function island() {
  let world = enableMotives(shore({ opening: true }), {
    questPrograms: true,
    personalQuests: true,
  });
  world = selectLamp(world);
  world = move(world, "pond");
  expect(world.actors.vale.place).toBe("pond");
  world.crossings["pond-greek-harbor"].discovered = true;
  summonTransport(world, "greek-ship", "pond");
  world = move(world, "greek-ship");
  world = move(sail(mist(world)), "willows-landing");
  expect(world.actors.moth.place).toBe("willows-landing");
  world.actors.moth.place = "pond";
  return world;
}
function passVodnik(world) {
  world.items[PIPE].holder = VODNIK;
  return world;
}
function takePipe(world) {
  world.actors.vale.place = pack.items[PIPE].holder;
  return take(world, "pipe");
}
function meetVodnik(world) {
  world = clock(world, true);
  world.actors.vale.place = "willows-thicket";
  return act(world, { kind: "wait" });
}
function canoeReady(world) {
  world = meetVodnik(takePipe(world));
  world = act(world, { kind: "trade", item: PIPE, receive: MAP });
  world = move(world, "willows-camp");
  world = take(act(world, { kind: "give", item: MAP, target: "willows-swede" }), "rope");
  world = move(move(clock(world, false), "willows-thicket"), "willows-bank");
  world = take(drop(world, "rope"), "paddle");
  world = move(move(world, "willows-thicket"), "willows-camp");
  return drop(move(world, "willows-landing"), "paddle");
}
const canoe = (w, from = "willows-landing", to = "pond") =>
  exits(w, from, "vale").includes(to);

describe("The Willows", () => {
  it("lays the camp Rope to free the paddle once, then weaves another Rope from the held Loom and Wool", () => {
    const bank = "willows-bank", camp = "willows-camp";
    let world = passVodnik(createWorld({ seed: 7 }));
    world.actors.vale.place = camp;
    world = take(world, "rope");
    world = move(move(world, "willows-thicket"), bank);
    expect(find(world, { kind: "take", item: PADDLE })).toBeUndefined();
    expect(lockWords(world, PADDLE, () => true)).toMatch(/^Lay Rope/);
    const preview = cardPlay(world, [ROPE, bank]).action;
    expect(playLabel(preview)).toBe("Lay");
    expect(playText(preview)).toBe("Vale lowers the Rope over the Crumbling Bank.");
    world = drop(world, "rope");
    expect(world.usedUp).toContain(ROPE);
    expect(world.log.findLast((entry) => entry.verb === "craft")).toMatchObject({
      itemId: PADDLE, consumedIds: [ROPE], locationId: bank,
      text: "Vale frees the Worn Paddle with the Rope.",
    });
    world = take(decodeSave(encodeSave(world)), "paddle");
    expect(world.items[PADDLE].holder).toBe("vale");

    world = move(move(world, "willows-thicket"), camp);
    world.items["greek-loom"].holder = camp;
    world.items["greek-wool-fillets"].holder = "vale";
    world = act(world, { kind: "wait" });
    expect(world.usedUp).not.toContain("greek-loom");
    expect(world.usedUp).not.toContain(ROPE);
    expect(world.items["greek-wool-fillets"].holder).not.toBe("vale");
    expect(world.items["greek-loom"].holder).toBe(camp);
    world = take(world, "rope");
    world = move(move(world, "willows-thicket"), bank);
    world = drop(drop(world, "paddle"), "rope");
    expect(world.items[ROPE].holder).toBe(bank);
    expect(world.usedUp).not.toContain(ROPE);
    expect(world.log.filter((e) => e.verb === "craft" && e.itemId === PADDLE)).toHaveLength(1);
  });

  it("weaves the Rope again after Hermes takes it as payment", () => {
    const place = "greek-divine-heights", scene = "greek-story-aristophanes-peace";
    const camp = "willows-camp";
    let world = createWorld({ seed: 7 });
    world.crossings["pond-greek-harbor"].discovered = true;
    world.actors.vale.visited.push("greek-harbor", place);
    world.actors.vale.place = place;
    world.items[ROPE].holder = "vale";
    expect(canSacrifice(ROPE)).toBe(false);
    world = act(world, { kind: "talk", target: `${scene}-first` });
    world = act(world, { kind: "give", item: ROPE, target: `${scene}-second` });
    expect(world.packs["greek-drama"].choices[`${scene}-outcome`]).toBe("second");
    expect(world.usedUp).toContain(ROPE);
    expect(world.gone ?? []).not.toContain(ROPE);
    world = decodeSave(encodeSave(world));
    world.actors.vale.place = "willows-thicket";
    world = move(world, camp);
    world.items["greek-loom"].holder = camp;
    world.items["greek-wool-fillets"].holder = "vale";
    world = act(world, { kind: "wait" });
    expect(world.usedUp).not.toContain(ROPE);
    expect(world.items[ROPE].holder).toBe(camp);
  });

  it("wins the Swede's trust with his lost pipe: he smokes it at his fire", () => {
    expect(pack.items[PIPE].claims).toBeUndefined();
    let world = island();
    expect(world.items[PIPE].holder).toBe(world.actors.vale.place);
    world = move(selectLamp(take(world, "pipe"), "lamp"), "willows-camp");
    expect(world.actors["willows-swede"].trust.vale ?? 0).toBeLessThan(2);
    world = act(world, { kind: "give", item: PIPE, target: "willows-swede" });
    expect(world.items[PIPE].holder).toBe("willows-swede");
    expect(portrait("willows-swede", null, world)).toBe(
      "./assets/willows/swede-pipe.webp",
    );
    expect(world.packs.willows.flags["willows-pipe-lit"]).toBeFalsy();
    world = act(world, { kind: "talk", target: "willows-swede" });
    expect(world.packs.willows.flags["willows-pipe-lit"]).toBe(true);
    expect(world.actors["willows-swede"].trust.vale).toBe(2);
    expect(world.log.some((e) => e.text.includes("still they hum"))).toBe(true);
    expect(world.log.some((e) => /thicket/i.test(e.text) && /pipe/i.test(e.text) && e.text.includes("hum"))).toBe(true);
  });

  it("loads a revision 4 save without the sheet and the food sack, and gives the vodník the map", () => {
    const old = JSON.parse(encodeSave(island()));
    old.packs.willows.revision = 4;
    old.items["willows-sheet"] = { holder: "willows-camp", history: [] };
    old.items["willows-provisions"] = { holder: "vale", history: ["Turn 0: Vale takes it."] };
    delete old.items[MAP];
    old.items[PADDLE] = { holder: "vale", history: ["Turn 0: Vale takes it."] };
    const save = JSON.stringify(old);
    const shared = dispatchShared({ op: "create", save }).world;
    for (const world of [
      decodeSave(save),
      dispatchShared({ op: "upgrade", from: "full-card-world/191", world: shared }).world,
    ]) {
      expect(world.packs.willows.revision).toBe(pack.revision);
      expect(world.items["willows-sheet"]).toBeUndefined();
      expect(world.items["willows-provisions"]).toBeUndefined();
      expect(world.items[MAP].holder).toBe(VODNIK);
      expect(world.items[PADDLE].holder).toBe("vale");
    }
  });

  it("retires revision 9 camp observations while keeping the Swede's pipe and trust", () => {
    let world = move(selectLamp(takePipe(island()), "lamp"), "willows-camp");
    world = act(world, { kind: "give", item: PIPE, target: "willows-swede" });
    world = act(world, { kind: "talk", target: "willows-swede" });
    function withOldCamp(world) {
      const pack = world.packs.willows;
      pack.revision = 9;
      pack.receipts["willows-pace-willows"] = 1;
      pack.receipts["willows-pace-again"] = 2;
      pack.flags["willows-willows-paced"] = true;
      pack.flags["willows-willows-nearer"] = true;
      return world;
    }
    const oldShared = withOldCamp(dispatchShared({ op: "create", save: encodeSave(world) }).world);
    const oldLocal = JSON.stringify(withOldCamp(structuredClone(world)));
    for (const loaded of [
      decodeSave(oldLocal),
      dispatchShared({ op: "create", save: oldLocal }).world,
      dispatchShared({ op: "upgrade", from: "full-card-world/337", world: oldShared }).world,
    ]) {
      expect(loaded.packs.willows.revision).toBe(pack.revision);
      expect(loaded.packs.willows.receipts).toEqual(world.packs.willows.receipts);
      expect(loaded.packs.willows.flags).toEqual({ "willows-pipe-lit": true });
      expect(loaded.actors["willows-swede"].trust.vale).toBe(2);
      expect(loaded.items[PIPE].holder).toBe("willows-swede");
    }
  });

  it("loads revision 8 saves with the pipe on the road and the paddle taken by holding the rope", () => {
    const base = JSON.parse(encodeSave(island()));
    base.packs.willows.revision = 8;
    base.items[PIPE] = { holder: "willows-thicket", history: [] };
    const saves = [
      { [ROPE]: "vale", [PADDLE]: "willows-bank" },
      { [ROPE]: "vale", [PADDLE]: "vale" },
      { [ROPE]: "willows-camp", [PADDLE]: "willows-camp" },
    ].map((holders) => {
      const old = structuredClone(base);
      for (const [id, holder] of Object.entries(holders))
        old.items[id] = {
          holder,
          history: holder === pack.items[id].holder ? [] : ["Turn 0: Vale takes it."],
        };
      return [holders, JSON.stringify(old)];
    });
    for (const [holders, save] of saves) {
      const shared = dispatchShared({ op: "create", save }).world;
      for (const world of [
        decodeSave(save),
        dispatchShared({ op: "upgrade", from: "full-card-world/191", world: shared }).world,
      ]) {
        expect(world.packs.willows.revision).toBe(pack.revision);
        expect(world.items[PIPE].holder).toBe("willows-thicket");
        expect(world.items[PADDLE].holder).toBe(holders[PADDLE]);
        expect(world.items[ROPE].holder).toBe(holders[ROPE]);
      }
    }
  });

  it("shares the ship side passage at sea while preserving riders and dock", () => {
    let world = dispatchShared({
      op: "create",
      save: encodeSave(createWorld()),
    }).world;
    world.actors.vale.place = world.actors.mara.place = "pond";
    // BoardyAI's introductions are tested on their own; here he stays home.
    world.actors.boardyai.want = null;
    world.crossings["pond-greek-harbor"].discovered = true;
    summonTransport(world, "greek-ship", "pond");
    const request = { claimed: ["vale", "mara"], present: ["vale", "mara"] };
    const go = (actor, target, kind = "move") => {
      const view = dispatchShared({ op: "view", world, ...request, actor });
      const action = view.actions.find(
        (a) => a.kind === kind && (target === null || a.target === target),
      );
      expect(action, `${actor} to ${target}`).toBeDefined();
      const result = dispatchShared({
        op: "play",
        world,
        ...request,
        actor,
        action,
      });
      expect(result.ok, result.error).toBe(true);
      world = result.world;
    };
    const sees = (target) =>
      dispatchShared({ op: "view", world, ...request, actor: "vale" }).actions.some(
        (a) => a.kind === "move" && a.target === target,
      );
    // Board at Black Pond by day. The island appears only in mist at sea.
    go("vale", "greek-ship");
    go("mara", "greek-ship");
    mist(world);
    expect(sees("willows-landing")).toBe(false);
    go("mara", "greek-harbor", "course");
    expect(world.transports["greek-ship"].phase).toBe("sea");
    go("vale", "willows-landing");
    expect(world.actors.mara.place).toBe("greek-ship");
    expect(world.transports["greek-ship"]).toMatchObject({
      phase: "arrived",
      dock: "greek-harbor",
      riders: ["mara"],
    });
    go("mara", "greek-harbor");
    expect(world.transports["greek-ship"].dock).toBe("greek-harbor");
    // The ship has made port: Vale waits on the island, mist or not.
    expect(sees("greek-ship")).toBe(false);
    // The lamp calls the empty ship home, but a docked ship is out of reach.
    summonTransport(world, "greek-ship", "pond");
    mist(world);
    expect(world.transports["greek-ship"].dock).toBe("pond");
    expect(sees("greek-ship")).toBe(false);
  });

  it("gives the four locations their voices, and the Swede and the vodník their roles", () => {
    expect(Object.keys(pack.avatars)).toEqual(["willows-swede", VODNIK]);
    expect(Object.keys(pack.places)).toHaveLength(4);
    const thicket = pack.places["willows-thicket"];
    expect(thicket.road).toBeUndefined();
    expect(thicket.exits).toEqual(["willows-camp"]);
    expect(thicket.retired).toBeUndefined();
    expect(pack.places["willows-camp"].exits).not.toContain("willows-bank");
    for (const id of Object.keys(pack.places)) {
      expect(packProfiles[id].kind).toBe("location");
      expect(packProfiles[id].persona).toMatch(/^(I am|We are)\b/);
    }
    const world = island();
    const open = Object.keys(pack.places).filter((place) => {
      const view = structuredClone(world);
      view.actors.vale.place = place;
      return visibleExits(view, place, "vale").length > 0;
    });
    expect(open).toEqual(Object.keys(pack.places));
    const back = sail(mist(world));
    expect(exits(back, "willows-landing", "vale")).toContain("greek-ship");
    expect(move(back, "greek-ship").actors.vale.place).toBe("greek-ship");
  });

  it("accepts a bounded any of two to four conditions and the @sea dock", () => {
    expect(validatePackDefinition(structuredClone(pack))).toBeTruthy();
    const requires = (bad) => {
      const copy = structuredClone(pack);
      copy.crossings[0].requires = [bad];
      return () => validatePackDefinition(copy);
    };
    const sea = { kind: "ship_at", transport: "greek-ship", dock: "@sea" };
    expect(requires({ kind: "any", conditions: [sea] })).toThrow();
    expect(requires({ ...sea, dock: "@land" })).toThrow();
    expect(requires({ kind: "any", conditions: [sea, sea] })).not.toThrow();
  });

  it("rises beside the rail only on a misty night at sea, and keeps a traveller there until the next", () => {
    let world = enableMotives(createWorld({ opening: true }), {
      questPrograms: true,
      personalQuests: true,
    });
    world = move(selectLamp(world), "pond");
    world.crossings["pond-greek-harbor"].discovered = true;
    summonTransport(world, "greek-ship", "pond");
    world = move(world, "greek-ship");
    const at = (turn) =>
      Object.assign(structuredClone(world), { turn, revision: turn });
    const deck = (w) => exits(w, "greek-ship", "vale");
    // Night is every other block of 24 turns; the deck has its own sea
    // weather (weather.json "sea": mist, rain, mist, rain, mist, clear).
    const day = at(0);
    expect(isNight(day)).toBe(false);
    expect(deck(day)).not.toContain("willows-landing");
    expect(availableCards(day)).not.toContain("willows-landing");
    let clearNight = at(24);
    while (locationWeather(clearNight, "greek-ship").condition === "mist")
      clearNight.turn = clearNight.revision += 1;
    expect(isNight(clearNight)).toBe(true);
    expect(deck(clearNight)).not.toContain("willows-landing");
    expect(availableCards(clearNight)).not.toContain("willows-landing");
    const mistyDay = at(48);
    expect(locationWeather(mistyDay, "greek-ship").condition).toBe("mist");
    expect(isNight(mistyDay)).toBe(false);
    expect(deck(mistyDay)).not.toContain("willows-landing");
    // Night, dark mist and the ship at sea are all it takes: the ship has no
    // cargo, no Travel Provisions and nothing from Hoppy Cat aboard.
    const night = mist(at(0));
    expect(night.turn).toBe(24);
    for (const [id, item] of Object.entries(night.items))
      if (id.startsWith("greek-provisions") || id.startsWith("hoppycat-"))
        expect(item.holder, id).not.toBe("greek-ship");
    // Docked anywhere, at Black Pond or the Wine-Dark Harbor, the same dark
    // mist raises nothing.
    expect(night.transports["greek-ship"]).toMatchObject({ dock: "pond", phase: "docked" });
    expect(deck(night)).not.toContain("willows-landing");
    expect(availableCards(night)).not.toContain("willows-landing");
    const harbor = structuredClone(night);
    Object.assign(harbor.transports["greek-ship"], {
      dock: "greek-harbor",
      phase: "docked",
    });
    expect(deck(harbor)).not.toContain("willows-landing");
    expect(availableCards(harbor)).not.toContain("willows-landing");
    const sea = structuredClone(night);
    Object.assign(sea.transports["greek-ship"], {
      dock: "greek-harbor",
      destination: "pond",
      phase: "sea",
    });
    expect(deck(sea)).toContain("willows-landing");
    expect(availableCards(sea)).toContain("willows-landing");
    // At sea by day, or on a rainy night at sea, the card stays away.
    for (const turn of [0, 36]) {
      const off = Object.assign(structuredClone(sea), { turn, revision: turn });
      expect(deck(off)).not.toContain("willows-landing");
    }
    // Stepping off at sea leaves the empty ship to finish its voyage; the
    // island keeps a way back only while a ship sails.
    const fromSea = move(sea, "willows-landing");
    expect(fromSea.actors.vale.place).toBe("willows-landing");
    expect(fromSea.transports["greek-ship"].phase).not.toBe("sea");
    expect(exits(fromSea, "willows-landing", "vale")).not.toContain("greek-ship");
    sail(fromSea);
    expect(exits(fromSea, "willows-landing", "vale")).toContain("greek-ship");
    for (const dock of ["pond", "greek-harbor"]) {
      const docked = structuredClone(fromSea);
      Object.assign(docked.transports["greek-ship"], {
        dock,
        destination: null,
        phase: "docked",
      });
      expect(exits(docked, "willows-landing", "vale")).not.toContain("greek-ship");
    }
    // Ashore when the mist lifts: no way back until the next misty night.
    const ashore = structuredClone(fromSea);
    ashore.turn = ashore.revision = 36;
    expect(exits(ashore, "willows-landing", "vale")).not.toContain(
      "greek-ship",
    );
    expect(mist(ashore).turn).toBe(72);
    expect(exits(ashore, "willows-landing", "vale")).toContain("greek-ship");
    expect(exits(fromSea, "pond", "vale")).not.toContain("willows-landing");
    expect(pack.crossings.some((c) => c.from === "pond" && c.to === "willows-landing")).toBe(false);
  });

  it("can wait at camp by day and night without collecting a sign", () => {
    let world = move(selectLamp(island(), "lamp"), "willows-camp");
    for (const night of [false, true]) {
      world = act(clock(world, night), { kind: "wait" });
      expect(world.packs.willows.receipts).toEqual({});
      expect(packFacts(world, "willows-camp")).toEqual([]);
      const camp = narrativeContext(world).entities.find((e) => e.id === "willows-camp");
      expect(camp.facts.join(" ")).not.toContain("Discoveries recorded");
    }
    expect(pack.choices.filter((choice) => choice.on === "wait")).toEqual([]);
  });

  it("shows the canoe's outstanding wants on the Black Pond card at River Landing", () => {
    let world = island();
    const words = () => lockWords(world, "pond", () => true);
    expect(availableCards(world)).toContain("pond");
    expect(canoe(world)).toBe(false);
    expect(words()).toMatch(/Lay Worn Paddle here.*give the Swede's Map to the Swede/i);
    world.items[MAP].holder = "willows-swede";
    expect(words()).toBe("Lay Worn Paddle here");
    bringBack(world, PADDLE, "willows-landing");
    expect(words()).toBe("carry a lamp");
    expect(canoe(world)).toBe(false);
    world = selectLamp(world, "lamp");
    expect(words()).toBeNull();
    expect(canoe(world)).toBe(true);
    world.items[MAP].holder = VODNIK;
    expect(words()).toBe("Give the Swede's Map to the Swede");
    expect(canoe(world)).toBe(false);
  });

  it("meets the vodník before nightfall, without waiting out the whole day", () => {
    const world = createWorld({ seed: 7 });
    world.actors.vale.place = "willows-thicket";
    world.turn = world.revision = 20;
    expect(isNight(world)).toBe(false);
    const dusk = act(world, { kind: "wait" });
    expect(entityActive(dusk, VODNIK)).toBe(true);
  });

  it("locks the Crumbling Bank day and night, with the vodník on the road by night only", () => {
    const vodnik = pack.avatars[VODNIK];
    expect(vodnik.place).toBe("willows-thicket");
    expect(vodnik.anchored).toEqual({ until: [{ kind: "holding", item: PIPE, actor: VODNIK }] });
    expect(pack.items[MAP].holder).toBe(VODNIK);
    expect(pack.routes).toEqual([
      expect.objectContaining({
        from: "willows-thicket",
        to: "willows-bank",
        sealed: { quest: { kind: "item", target: PIPE, to: VODNIK } },
      }),
    ]);
    const world = createWorld({ seed: 7 });
    world.actors.vale.place = "willows-thicket";
    const reach = (w) =>
      legalActions(w).filter(
        (a) => a.target === VODNIK || a.item === MAP || a.receive === MAP,
      );
    const day = act(clock(structuredClone(world), false), { kind: "wait" });
    expect(entityActive(day, VODNIK)).toBe(false);
    expect(reach(day)).toEqual([]);
    expect(exits(day, "willows-thicket", "vale")).not.toContain("willows-bank");
    expect(lockWords(day, "willows-bank", () => true)).toMatch(/Pipe/);
    const night = meetVodnik(world);
    expect(entityActive(night, VODNIK)).toBe(true);
    expect(night.actors[VODNIK].place).toBe("willows-thicket");
    expect(reach(night).map((a) => a.kind)).toEqual(
      expect.arrayContaining(["talk", "threaten"]),
    );
    expect(exits(night, "willows-thicket", "vale")).not.toContain("willows-bank");
    const back = structuredClone(night);
    back.actors.vale.place = "willows-bank";
    expect(exits(back, "willows-bank", "vale")).toContain("willows-thicket");
  });

  it("shows the map and pipe with their current holders", () => {
    let world = meetVodnik(shore({ seed: 7 }));
    const sprite = (state = world) => portrait(VODNIK, null, state);
    const art = "./assets/willows/vodnik";
    expect(sprite()).toBe(art + ".webp");
    expect(uncannyVariant(sprite())).toBe("assets/willows/vodnik-uncanny.webp");
    for (const pose of ["attack", "guard", "hit"])
      expect(combatPortrait(VODNIK, pose, sprite(), "left")).toBe(
        `./assets/combat/willows-vodnik-${pose}.webp`,
      );

    const sleeping = {
      place: "willows-thicket",
      since: world.turn,
      until: world.turn + 1,
    };
    const asleep = structuredClone(world);
    asleep.actors[VODNIK].sleeping = sleeping;
    expect(sprite(asleep)).toBe(
      "./assets/sleep/residents/willows-vodnik-sleeping.webp",
    );

    world = takePipe(world);
    world.actors.vale.place = "willows-thicket";
    world = act(world, { kind: "trade", item: PIPE, receive: MAP });
    expect(sprite()).toBe(art + "-pipe.webp");
    expect(combatPortrait(VODNIK, "guard", sprite(), "left")).toBeNull();

    const lostPipe = structuredClone(world);
    lostPipe.items[PIPE].holder = "willows-thicket";
    expect(sprite(lostPipe)).toBe(art + "-empty-handed.webp");

    const gift = structuredClone(asleep);
    delete gift.actors[VODNIK].sleeping;
    gift.items[PIPE].holder = VODNIK;
    expect(sprite(gift)).toBe(art + "-pipe-and-map.webp");

    world.actors[VODNIK].sleeping = { ...sleeping, until: world.turn + 1 };
    expect(sprite()).toBe(
      "./assets/sleep/residents/willows-vodnik-empty-handed-sleeping.webp",
    );
  });

  it("scatters the pipe off the island, and lets the Swede paddle off alone once he has it back", () => {
    for (const seed of [1, 7, 23]) {
      const away = createWorld({ seed }).items[PIPE].holder;
      expect(pack.items[PIPE].scatterOutside).toContain(away);
      expect(createLandingWorld(pack, seed).items[PIPE].holder).toBe(pack.entry);
    }
    const swede = "willows-swede";
    const waits = (w, n) => {
      for (let i = 0; i < n; i++) w = act(w, { kind: "wait" });
      return w;
    };
    const stuck = waits(createWorld({ seed: 7 }), 40);
    expect(stuck.actors[swede].place).toBe("willows-camp");
    expect(stuck.items[PIPE].holder).not.toBe(swede);
    let world = canoeReady(island());
    world.items["willows-tarp"].holder = "willows-camp";
    world.items[PIPE].holder = swede;
    world.actors.vale.place = "willows-camp";
    world.actors[swede].place = "willows-camp";
    for (let i = 0; i < 40 && world.actors[swede].place !== "pond"; i++) world = act(world, { kind: "wait" });
    expect(world.actors[swede].place).toBe("pond");
  });

  it("leaves the pipe where it starts while the vodník keeps the road, night after night", () => {
    let world = meetVodnik(shore({ seed: 7 }));
    for (let i = 0; i < 30; i++) world = act(world, { kind: "wait" });
    expect(world.items[PIPE].holder).toBe(pack.items[PIPE].holder);
    expect(world.items[MAP].holder).toBe(VODNIK);
  });

  it("trades the vodník the pipe for the map, returns the map and takes the rope from camp", () => {
    let world = meetVodnik(shore({ seed: 7 }));
    expect(willingToGive(world, VODNIK, MAP, "vale")).toBe(false);
    expect(world.items[ROPE].holder).toBe("willows-camp");
    world = meetVodnik(takePipe(world));
    world = act(world, { kind: "trade", item: PIPE, receive: MAP });
    expect(world.items[MAP].holder).toBe("vale");
    expect(world.items[PIPE].holder).toBe(VODNIK);
    for (const night of [false, true]) {
      const w = act(clock(structuredClone(world), night), { kind: "wait" });
      expect(entityActive(w, VODNIK)).toBe(true);
      expect(visibleExits(w, "willows-thicket", "vale")).toContain("willows-bank");
      expect(exits(w, "willows-thicket", "vale").includes("willows-bank")).toBe(!night);
    }
    world = move(world, "willows-camp");
    world = take(act(world, { kind: "give", item: MAP, target: "willows-swede" }), "rope");
    expect(world.items[ROPE].holder).toBe("vale");
    expect(world.items[MAP].holder).toBe("willows-swede");
    world = move(move(clock(world, false), "willows-thicket"), "willows-bank");
    world = take(drop(world, "rope"), "paddle");
    expect(world.items[PADDLE].holder).toBe("vale");
    expect(world.usedUp).toContain(ROPE);
  });

  it("gives the Swede his pipe, then fights the vodník for the map and fetches the paddle before nightfall", () => {
    let world = clock(island(), false);
    world = act(move(take(world, "pipe"), "willows-camp"), { kind: "give", item: PIPE, target: "willows-swede" });
    world = meetVodnik(move(world, "willows-thicket"));
    world = act(world, { kind: "threaten", target: VODNIK, item: MAP });
    for (let i = 0; i < 12 && world.items[MAP].holder === VODNIK; i++)
      world = act(world, { kind: "attack", target: VODNIK });
    world = take(world, "map");
    world = clock(world, false);
    world = move(world, "willows-camp");
    world = take(act(world, { kind: "give", item: MAP, target: "willows-swede" }), "rope");
    world = move(move(world, "willows-thicket"), "willows-bank");
    world = take(drop(world, "rope"), "paddle");
    world = move(move(world, "willows-thicket"), "willows-camp");
    world = drop(move(world, "willows-landing"), "paddle");
    expect(world.items[PIPE].holder).toBe("willows-swede");
    expect(canoe(world)).toBe(true);
  });

  it("will not give the rope for the pipe, which buys only the Swede's trust", () => {
    let world = takePipe(clock(shore({ seed: 7 }), false));
    world = move(world, "willows-camp");
    expect(canTrade(world, "vale", PIPE, ROPE)).toBe(false);
  });

  it("opens the bank when the vodník is beaten, until the next nightfall locks it again", () => {
    let world = meetVodnik(shore({ seed: 7 }));
    world = act(world, { kind: "threaten", target: VODNIK, item: MAP });
    for (let i = 0; i < 12 && world.items[MAP].holder === VODNIK; i++)
      world = act(world, { kind: "attack", target: VODNIK });
    expect(world.items[MAP].holder).toBe("willows-thicket");
    expect(isNight(world)).toBe(true);
    expect(entityActive(world, VODNIK)).toBe(false);
    expect(visibleExits(world, "willows-thicket", "vale")).toContain("willows-bank");
    world = take(world, "map");
    expect(world.items[PIPE].holder).toBe(pack.items[PIPE].holder);
    const day = act(clock(world, false), { kind: "wait" });
    expect(entityActive(day, VODNIK)).toBe(false);
    expect(exits(day, "willows-thicket", "vale")).toContain("willows-bank");
    let night = clock(day, true);
    expect(exits(night, "willows-thicket", "vale")).not.toContain("willows-bank");
    for (let i = 0; i < 6 && night.actors[VODNIK].place !== "willows-thicket"; i++)
      night = act(night, { kind: "wait" });
    expect(entityActive(night, VODNIK)).toBe(true);
    expect(night.actors[VODNIK].place).toBe("willows-thicket");
  });

  it("locks the bank again and sends the vodník back to the road when he loses the pipe", () => {
    let world = meetVodnik(takePipe(shore({ seed: 7 })));
    world = act(world, { kind: "trade", item: PIPE, receive: MAP });
    world.actors[VODNIK].place = "willows-camp";
    expect(visibleExits(world, "willows-thicket", "vale")).toContain("willows-bank");
    world.items[PIPE].holder = "vale";
    expect(exits(world, "willows-thicket", "vale")).not.toContain("willows-bank");
    world = clock(world, false);
    expect(entityActive(world, VODNIK)).toBe(false);
    world = clock(world, true);
    for (let i = 0; i < 6 && world.actors[VODNIK].place !== "willows-thicket"; i++)
      world = act(world, { kind: "wait" });
    expect(world.actors[VODNIK].place).toBe("willows-thicket");
    world.items[PIPE].holder = VODNIK;
    expect(visibleExits(world, "willows-thicket", "vale")).toContain("willows-bank");
  });

  it("runs the canoe only while the paddle lies at the landing and the Swede holds his map", () => {
    let world = canoeReady(island());
    expect(world.items[PADDLE].holder).toBe("willows-landing");
    expect(world.items[MAP].holder).toBe("willows-swede");
    expect(canoe(world)).toBe(true);
    expect(canoe(world, "pond", "willows-landing")).toBe(false);
    const noMap = structuredClone(world);
    noMap.items[MAP].holder = "willows-camp";
    const noPaddle = structuredClone(world);
    noPaddle.items[PADDLE].holder = "willows-camp";
    const carried = structuredClone(world);
    carried.items[PADDLE].holder = "vale";
    for (const shut of [noMap, noPaddle, carried]) {
      expect(canoe(shut)).toBe(false);
      expect(exits(shut, "willows-landing", "willows-swede")).not.toContain("pond");
    }
    const painting = (w) => backdrop("willows-landing", w);
    const mended = "./assets/willows/landing-mended.webp";
    const day = clock(structuredClone(world), false);
    expect(painting(day)).toBe(mended);
    expect(painting(clock(noMap, false))).not.toBe(mended);
    const departed = structuredClone(day);
    departed.packs.willows.flags["willows-swede-gone"] = true;
    expect(painting(departed)).toBe(mended);
    const night = clock(structuredClone(day), true);
    while (darkMist(night)) night.turn += 1;
    expect(painting(night)).toBe("./assets/willows/landing-night.webp");
    const misty = sail(mist(structuredClone(day)));
    expect(painting(misty)).toBe("./assets/willows/landing-ship-night.webp");
    expect(move(world, "pond").actors.vale.place).toBe("pond");
  });

  it("poses the Swede for the returned map until the paddle reaches the landing", () => {
    const sprite = (world) => portrait("willows-swede", null, world);
    const swedeScale = (world) =>
      sceneStaging(world, { locationId: "willows-camp" }).actors.find(
        (a) => a.id === "willows-swede",
      )?.scale;
    let world = move(selectLamp(passVodnik(island()), "lamp"), "willows-camp");
    expect(sprite(world)).toBe("./assets/willows/swede-seated.webp");
    const seated = swedeScale(world);
    const away = structuredClone(world);
    away.actors["willows-swede"].place = "willows-landing";
    expect(sprite(away)).toBe("./assets/willows/swede.webp");
    away.actors["willows-swede"].place = "willows-bank";
    expect(sprite(away)).toBe("./assets/willows/swede-listening.webp");
    world.items[MAP].holder = "willows-swede";
    expect(sprite(world)).toBe("./assets/willows/swede-worried.webp");
    expect(swedeScale(world)).toBeCloseTo(seated / 0.62);
    const ready = structuredClone(world);
    bringBack(ready, PADDLE, "willows-landing");
    expect(sprite(ready)).toBe("./assets/willows/swede-seated.webp");
    const shared = dispatchShared({
      op: "view",
      world: dispatchShared({ op: "create", save: encodeSave(world) }).world,
      actor: "vale",
      claimed: ["vale"],
      present: ["vale"],
    }).world;
    expect(sprite(shared)).toBe(sprite(world));
    expect(residentPose(world, "vale")).toBeNull();
    expect(portrait("willows-swede")).toBe("./assets/willows/swede.webp");

    const bad = structuredClone(pack);
    bad.avatars["willows-swede"].poses = [
      { portrait: "assets/willows/swede-seated.webp", at: "pond", scale: 2 },
    ];
    expect(packProblems(bad, hub).join(" ")).toContain("poses need");
  });

  it("mounts into an older save while preserving its items, places and discoveries", () => {
    const old = createWorld();
    const priorItems = Object.fromEntries(
      Object.entries(old.items).filter(([id]) => !pack.items[id]),
    );
    const priorPacks = Object.fromEntries(
      Object.entries(old.packs).filter(([id]) => id !== "willows"),
    );
    delete old.packs.willows;
    for (const id of Object.keys(pack.places)) {
      delete old.locations[id];
      delete old.memories[id];
    }
    for (const id of Object.keys(pack.items)) {
      delete old.items[id];
      delete old.memories[id];
    }
    for (const id of Object.keys(pack.avatars)) {
      delete old.actors[id];
      delete old.memories[id];
      delete old.peaceUntil[id];
      for (const actor of Object.values(old.actors)) delete actor.trust[id];
    }
    for (const c of pack.crossings) delete old.crossings[c.id];
    const mounted = decodeSave(JSON.stringify(old));
    expect(mounted.packs.willows.revision).toBe(pack.revision);
    for (const [id, item] of Object.entries(priorItems))
      expect(mounted.items[id]).toEqual(item);
    for (const [id, state] of Object.entries(priorPacks))
      expect(mounted.packs[id]).toEqual(state);
  });

  it("keeps the Swede at River Camp without his pipe, lets him paddle to Black Pond with it, and brings him home through the ship's mist at sea when he loses it", () => {
    expect(pack.choices.some((c) => c.id === "willows-swede-departs")).toBe(false);
    expect(pack.avatars["willows-swede"].requires).toBeUndefined();
    expect(pack.avatars["willows-swede"].home).toBe("willows-camp");
    let world = canoeReady(island());
    world.items["willows-tarp"].holder = "willows-camp";
    const wantPond = (w) => {
      const swede = w.actors["willows-swede"];
      swede.place = "willows-landing";
      swede.want = { kind: "place", target: "pond", since: w.turn, refusals: 0 };
      for (let i = 0; i < 8 && w.actors["willows-swede"].place !== "pond"; i++)
        w = act(w, { kind: "wait" });
      return w;
    };
    world = clock(world, false);
    const stays = wantPond(structuredClone(world));
    expect(stays.actors["willows-swede"].place).toBe("willows-camp");
    world.items[PIPE].holder = "willows-swede";
    const where = (w = world) => w.actors["willows-swede"].place;
    const waits = (w, n, until = () => false) => {
      for (let i = 0; i < n && !until(w); i++) w = act(w, { kind: "wait" });
      return w;
    };
    expect(where(wantPond(structuredClone(world)))).toBe("pond");
    summonTransport(world, "greek-ship", "pond");
    world = wantPond(world);
    expect(where()).toBe("pond");
    expect(world.items[PIPE].holder).toBe("willows-swede");
    expect(entityActive(world, "willows-swede")).toBe(true);
    expect(world.packs.willows.flags["willows-swede-gone"]).toBeUndefined();
    expect(world.items[MAP].holder).toBe("willows-swede");
    expect(canoe(world)).toBe(true);
    expect(canoe(world, "pond", "willows-landing")).toBe(false);
    world.items[PIPE].holder = "vale";
    world = waits(world, 8, (w) => where(w) === "greek-ship");
    expect(where()).toBe("greek-ship");
    world = waits(mist(world), 6, (w) => w.transports["greek-ship"].phase !== "docked");
    if (world.transports["greek-ship"].phase === "docked") {
      expect(world.transports["greek-ship"].dock).toBe("pond");
      world = waits(sail(world), 1);
    }
    world = waits(world, 4, (w) => where(w) !== "greek-ship");
    expect(where()).toBe("willows-landing");
    world = waits(world, 8, (w) => where(w) === "willows-camp");
    expect(where()).toBe("willows-camp");
  });

  it("lets the Swede travel along when invited aboard only with his pipe, and stay in the world", () => {
    let world = createWorld({ seed: 7 });
    world.actors.vale.place = "pond";
    world.crossings["pond-greek-harbor"].discovered = true;
    summonTransport(world, "greek-ship", "pond");
    world = move(sail(mist(move(world, "greek-ship"))), "willows-landing");
    sail(world);
    bringBack(world, PADDLE, "willows-landing");
    world.items[MAP].holder = "willows-swede";
    world.actors["willows-swede"].place = "willows-landing";
    world.actors["willows-swede"].trust.vale = 2;
    const invite = { kind: "accompany", target: "willows-swede", destination: "greek-ship" };
    expect(find(world, invite)).toBeUndefined();
    world.items[PIPE].holder = "willows-swede";
    world = act(world, invite);
    expect(world.actors["willows-swede"].place).toBe("greek-ship");
    expect(entityActive(world, "willows-swede")).toBe(true);
    expect(world.items[MAP].holder).toBe("willows-swede");
  });

  it("keeps the Swede to the tent before his pipe, and lets the player put it up or take it down", () => {
    const tarp = "willows-tarp", swede = "willows-swede";
    const wants = (w) => w.actors[swede].want?.step?.items?.[0] ?? w.actors[swede].want?.target ?? null;
    let world = createWorld({ seed: 7 });
    world.actors.vale.place = "willows-camp";
    expect(wants(world)).toBe(tarp);
    expect(sceneStaging(world, { locationId: "willows-camp" }).floorItems.map((i) => i.id)).not.toContain(tarp);
    world.items[tarp].holder = "vale";
    world = act(world, { kind: "drop", item: tarp });
    expect(wants(world)).toBe(PIPE);
    expect(sceneStaging(world, { locationId: "willows-camp" }).floorItems.map((i) => i.id)).not.toContain(tarp);
    world = act(world, { kind: "take", item: tarp });
    expect(wants(world)).toBe(tarp);
  });

  it("has the Swede lay down what he is handed, then carry the paddle to the landing", () => {
    const swede = "willows-swede";
    const waits = (w, until) => {
      for (let i = 0; i < 30 && !until(w); i++) w = act(w, { kind: "wait" });
      return w;
    };
    for (const [item, place] of [["willows-rope", "willows-camp"], ["willows-tarp", "willows-camp"]]) {
      let world = createWorld({ seed: 7 });
      world.actors.vale.place = "willows-camp";
      world.items[item].holder = swede;
      world = waits(world, (w) => w.items[item].holder !== swede);
      expect(world.items[item].holder).toBe(place);
    }
    let world = canoeReady(island());
    world.items["willows-tarp"].holder = "willows-camp";
    world.items[PIPE].holder = swede;
    world.actors.vale.place = "willows-camp";
    world.actors[swede].place = "willows-camp";
    world.items[PADDLE].holder = swede;
    world = waits(world, (w) => w.actors[swede].place === "willows-landing");
    world = move(world, "willows-landing");
    world = waits(world, (w) => w.items[PADDLE].holder !== swede);
    expect(world.items[PADDLE].holder).toBe("willows-landing");
    expect(world.actors[swede].want.target).toBe("pond");
  });

  it("names a dropped item once, with no doubled article", () => {
    let world = meetVodnik(createWorld({ seed: 7 }));
    world = act(world, { kind: "threaten", target: VODNIK, item: MAP });
    for (let i = 0; i < 12 && world.items[MAP].holder === VODNIK; i++)
      world = act(world, { kind: "attack", target: VODNIK });
    const line = world.log.find((e) => e.verb === "attack" && /drops/.test(e.text)).text;
    expect(line).toMatch(/drops The Swede's Map\./);
    expect(line).not.toMatch(/the The/);
  });

  it("lets the island speak in its own voice around the residents and their wants", () => {
    for (const id of ["willows-landing", "willows-camp", "willows-bank"]) {
      expect(pack.places[id].voice).toContain("first person");
    }
    expect(pack.places["willows-thicket"].voice).toContain("we, us and our");
    expect(pack.places["willows-bank"].persona).not.toContain(
      "authored places",
    );
    const swede = pack.avatars["willows-swede"];
    expect(swede.seed).toBe("The Swede, a traveller on the river.");
    expect(swede.voice).toBeUndefined();
    expect(swede.wants.map((entry) => entry.want.target)).toContain(MAP);
    const vodnik = pack.avatars[VODNIK];
    expect(vodnik.voice).toBeUndefined();
    expect(vodnik.tastes.reason).toMatch(/^I keep what the river takes/);
    expect(vodnik.want).toEqual({ kind: "item", target: PIPE, minTrust: 1 });
    expect(portrait(VODNIK)).toBe("./assets/willows/vodnik.webp");
  });
});

it("keeps the Willows the same shape by night as by day", () => {
  for (const id of ["willows-landing", "willows-camp", "willows-thicket", "willows-bank"]) {
    const lines = night => {
      let count = 0;
      const g = { triangle: () => {}, stroke: points => count += points.length - 1, light() {}, lamp() {} };
      woodlandWorld(g, { id, seed: 23, night });
      return count;
    };
    expect(lines(true), id).toBe(lines(false));
  }
});
