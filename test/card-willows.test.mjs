import "./helpers/no-dwell.mjs";
import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { combatPortrait } from "../v2/card-game/combat-portraits.mjs";
import { uncannyVariant } from "../v2/card-game/transitions.mjs";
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
import { cardChoices, availableCards, lockWords } from "../v2/card-game/cards.mjs";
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
const seen = (world, id) =>
  Object.hasOwn(world.packs.willows.receipts, `willows-${id}`);
// Wait until this place's sign turns up. Each Wait
// notices at most one sign, in the run's seeded order.
function observe(world, id) {
  for (let i = 0; i < 16 && !seen(world, id); i++)
    world = act(world, { kind: "wait" });
  expect(seen(world, id), id).toBe(true);
  return world;
}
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
function island() {
  let world = enableMotives(createWorld({ opening: true }), {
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
function discoveries() {
  let world = observe(passVodnik(island()), "examine-hull");
  world = move(world, "willows-camp");
  world = act(world, { kind: "talk", target: "willows-swede" });
  world = move(world, "willows-thicket");
  world = observe(world, "examine-hollows");
  world = move(world, "willows-bank");
  world = observe(world, "hear-humming");
  world = observe(world, "look-beneath-roots");
  world = move(move(world, "willows-thicket"), "willows-camp");
  return observe(world, "compare-signs");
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
  world = act(world, { kind: "trade", item: MAP, receive: ROPE });
  world = move(move(world, "willows-thicket"), "willows-bank");
  world = take(drop(world, "rope"), "paddle");
  world = move(move(world, "willows-thicket"), "willows-camp");
  return drop(move(world, "willows-landing"), "paddle");
}
const canoe = (w, from = "willows-landing", to = "pond") =>
  exits(w, from, "vale").includes(to);

describe("The Willows", () => {
  it("opens the Worn Paddle at the bank while the Tent Rope lies there, and frees it once taken", () => {
    const bank = pack.items[PADDLE].holder;
    expect(pack.items[PADDLE].sealed).toEqual({});
    expect(pack.choices.some((c) => c.id === "willows-hook-paddle")).toBe(false);
    let world = passVodnik(createWorld({ seed: 7 }));
    world.actors.vale.place = bank;
    const open = (w) => entityActive(w, PADDLE);
    expect(open(world)).toBe(false);
    expect(find(world, { item: PADDLE })).toBeUndefined();
    expect(lockWords(world, PADDLE, () => true)).toMatch(/^Lay Tent Rope/);
    for (let i = 0; i < 6; i++) world = act(world, { kind: "wait" });
    expect(open(world)).toBe(false);
    world.items[ROPE].holder = "vale";
    expect(open(world)).toBe(false);
    expect(find(world, { item: PADDLE })).toBeUndefined();
    world = drop(world, "rope");
    expect(world.items[ROPE].holder).toBe(bank);
    expect(open(world)).toBe(true);
    const swede = structuredClone(world);
    swede.items[ROPE].holder = "willows-swede";
    expect(open(swede)).toBe(false);
    world = take(world, "rope");
    expect(open(world)).toBe(false);
    world = take(drop(world, "rope"), "paddle");
    expect(world.items[PADDLE].holder).toBe("vale");
    expect(world.items[ROPE].holder).toBe(bank);
    world = take(world, "rope");
    world = move(world, "willows-thicket");
    world = drop(move(world, "willows-camp"), "paddle");
    expect(open(world)).toBe(true);
    world = take(world, "paddle");
    world = move(move(world, "willows-thicket"), bank);
    world = drop(world, "paddle");
    expect(world.items[PADDLE].holder).toBe(bank);
    expect(open(world)).toBe(false);
    world = drop(world, "rope");
    expect(open(world)).toBe(true);
  });

  it("sees the hollows and the drowned man by day, or by night with the Lamp in hand", () => {
    let world = clock(passVodnik(island()), true);
    expect(world.items.lamp.holder).toBe("vale");
    const dark = structuredClone(world);
    dark.items.lamp.holder = "willows-landing";
    let bank = move(move(move(dark, "willows-camp"), "willows-thicket"), "willows-bank");
    for (let i = 0; i < 6; i++) bank = act(bank, { kind: "wait" });
    expect(seen(bank, "look-beneath-roots")).toBe(false);
    expect(seen(bank, "hear-humming")).toBe(true);
    world = observe(move(move(world, "willows-camp"), "willows-thicket"), "examine-hollows");
    world = observe(move(world, "willows-bank"), "look-beneath-roots");
    expect(isNight(world)).toBe(true);
  });

  it("wins the Swede's trust with his lost pipe: he smokes it at his fire", () => {
    expect(pack.items[PIPE].claims).toBeUndefined();
    let world = island();
    expect(world.items[PIPE].holder).toBe(world.actors.vale.place);
    world = move(take(world, "pipe"), "willows-camp");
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
  });

  it("loads a revision 4 save without the sheet and the food sack, and gives the vodník the map", () => {
    const old = JSON.parse(encodeSave(discoveries()));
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

  it("loads revision 8 saves with the pipe on the road and the paddle taken by holding the rope", () => {
    const base = JSON.parse(encodeSave(discoveries()));
    base.packs.willows.revision = 8;
    base.items[PIPE] = { holder: "willows-thicket", history: [] };
    const saves = [
      { [ROPE]: "vale", [PADDLE]: "willows-bank" },
      { [ROPE]: "vale", [PADDLE]: "vale" },
      { [ROPE]: "willows-swede", [PADDLE]: "willows-camp" },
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
    mist(world);
    go("vale", "greek-ship");
    go("mara", "greek-ship");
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
      expect(packProfiles[id].persona).toContain("first person");
    }
    const world = island();
    const open = Object.keys(pack.places).filter((place) => {
      const view = structuredClone(world);
      view.actors.vale.place = place;
      return exits(view, place, "vale").length > 0;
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

  it("records each discovery before it becomes a fact for the landscape or Swede", () => {
    let world = passVodnik(island());
    expect(packFacts(world, "willows-landing")).toEqual([]);
    world = move(move(world, "willows-camp"), "willows-thicket");
    world = move(world, "willows-bank");
    // Wait finds signs; no observation is a story button.
    expect(legalActions(world).some((a) => a.kind === "choose")).toBe(false);
    world = act(world, { kind: "wait" });
    expect(
      ["hear-humming", "look-beneath-roots"].some((id) => seen(world, id)),
    ).toBe(true);
    expect(world.log.findLast((e) => e.verb === "wait").text).toMatch(
      /humming|drowned man/,
    );
    world = discoveries();
    expect(packFacts(world, "willows-swede").join(" ")).toContain(
      "compared the canoe damage",
    );
    expect(pack.choices.every((c) => c.on)).toBe(true);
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
    let world = meetVodnik(createWorld({ seed: 7 }));
    const sprite = (state = world) => portrait(VODNIK, null, state);
    const art = "./assets/willows/vodnik";
    expect(sprite()).toBe(art + ".webp");
    expect(uncannyVariant(sprite())).toBe("assets/willows/vodnik-uncanny.webp");
    const discovered = structuredClone(world);
    for (const [flag, pose] of [
      ["willows-hollows-seen", "seated"],
      ["willows-humming-heard", "listening"],
      ["willows-mark-seen", "worried"],
    ]) {
      discovered.packs.willows.flags[flag] = true;
      expect(sprite(discovered)).toBe(art + `-${pose}.webp`);
      expect(uncannyVariant(sprite(discovered))).toBe(
        `assets/willows/vodnik-${pose}-uncanny.webp`,
      );
    }
    for (const pose of ["attack", "guard", "hit"])
      expect(combatPortrait(VODNIK, pose, sprite(), "left")).toBe(
        `./assets/combat/willows-vodnik-${pose}.webp`,
      );

    const sleeping = {
      place: "willows-thicket",
      since: world.turn,
      until: world.turn + 1,
    };
    discovered.actors[VODNIK].sleeping = sleeping;
    expect(sprite(discovered)).toBe(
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

    const gift = structuredClone(discovered);
    delete gift.actors[VODNIK].sleeping;
    gift.items[PIPE].holder = VODNIK;
    expect(sprite(gift)).toBe(art + "-pipe-and-map.webp");

    world.actors[VODNIK].sleeping = { ...sleeping, until: world.turn + 1 };
    expect(sprite()).toBe(
      "./assets/sleep/residents/willows-vodnik-empty-handed-sleeping.webp",
    );
  });

  it("leaves the pipe where it starts while the vodník keeps the road, night after night", () => {
    let world = meetVodnik(createWorld({ seed: 7 }));
    for (let i = 0; i < 30; i++) world = act(world, { kind: "wait" });
    expect(world.items[PIPE].holder).toBe(pack.items[PIPE].holder);
    expect(world.items[MAP].holder).toBe(VODNIK);
  });

  it("trades the vodník the pipe for the map, and the Swede the map for his rope", () => {
    expect(pack.items[ROPE].holder).toBe("willows-swede");
    expect(pack.avatars["willows-swede"].want).toEqual({ kind: "item", target: MAP });
    let world = meetVodnik(createWorld({ seed: 7 }));
    expect(willingToGive(world, VODNIK, MAP, "vale")).toBe(false);
    expect(willingToGive(world, "willows-swede", ROPE, "vale")).toBe(false);
    world = meetVodnik(takePipe(world));
    world = act(world, { kind: "trade", item: PIPE, receive: MAP });
    expect(world.items[MAP].holder).toBe("vale");
    expect(world.items[PIPE].holder).toBe(VODNIK);
    for (const night of [false, true]) {
      const w = act(clock(structuredClone(world), night), { kind: "wait" });
      expect(entityActive(w, VODNIK)).toBe(true);
      expect(exits(w, "willows-thicket", "vale")).toContain("willows-bank");
    }
    world = move(world, "willows-camp");
    world = act(world, { kind: "trade", item: MAP, receive: ROPE });
    expect(world.items[ROPE].holder).toBe("vale");
    expect(world.items[MAP].holder).toBe("willows-swede");
    world = move(move(world, "willows-thicket"), "willows-bank");
    world = take(drop(world, "rope"), "paddle");
    expect(world.items[PADDLE].holder).toBe("vale");
    expect(world.items[ROPE].holder).toBe("willows-bank");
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
    world.items[MAP].holder = "willows-swede";
    world.items[ROPE].holder = "willows-bank";
    world = take(move(world, "willows-bank"), "paddle");
    world = move(move(world, "willows-thicket"), "willows-camp");
    world = drop(move(world, "willows-landing"), "paddle");
    expect(world.items[PIPE].holder).toBe("willows-swede");
    expect(canoe(world)).toBe(true);
  });

  it("will not give the rope for the pipe, which buys only the Swede's trust", () => {
    let world = takePipe(clock(createWorld({ seed: 7 }), false));
    world = move(world, "willows-camp");
    expect(canTrade(world, "vale", PIPE, ROPE)).toBe(false);
  });

  it("opens the bank when the vodník is beaten, until the next nightfall locks it again", () => {
    let world = meetVodnik(createWorld({ seed: 7 }));
    world = act(world, { kind: "threaten", target: VODNIK, item: MAP });
    for (let i = 0; i < 12 && world.items[MAP].holder === VODNIK; i++)
      world = act(world, { kind: "attack", target: VODNIK });
    expect(world.items[MAP].holder).toBe("willows-thicket");
    expect(isNight(world)).toBe(true);
    expect(entityActive(world, VODNIK)).toBe(false);
    expect(exits(world, "willows-thicket", "vale")).toContain("willows-bank");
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
    let world = meetVodnik(takePipe(createWorld({ seed: 7 })));
    world = act(world, { kind: "trade", item: PIPE, receive: MAP });
    world.actors[VODNIK].place = "willows-camp";
    expect(exits(world, "willows-thicket", "vale")).toContain("willows-bank");
    world.items[PIPE].holder = "vale";
    expect(exits(world, "willows-thicket", "vale")).not.toContain("willows-bank");
    world = clock(world, false);
    expect(entityActive(world, VODNIK)).toBe(false);
    world = clock(world, true);
    for (let i = 0; i < 6 && world.actors[VODNIK].place !== "willows-thicket"; i++)
      world = act(world, { kind: "wait" });
    expect(world.actors[VODNIK].place).toBe("willows-thicket");
    world.items[PIPE].holder = VODNIK;
    expect(exits(world, "willows-thicket", "vale")).toContain("willows-bank");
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

  it("poses the Swede from saved discoveries in local and shared play", () => {
    const sprite = (world) => portrait("willows-swede", null, world);
    const swedeScale = (world) =>
      sceneStaging(world, { locationId: "willows-camp" }).actors.find(
        (a) => a.id === "willows-swede",
      )?.scale;
    let world = move(passVodnik(island()), "willows-camp");
    expect(sprite(world)).toBe("./assets/willows/swede-seated.webp");
    const seated = swedeScale(world);
    const away = structuredClone(world);
    away.actors["willows-swede"].place = "willows-landing";
    expect(sprite(away)).toBe("./assets/willows/swede.webp");
    away.actors["willows-swede"].place = "willows-bank";
    expect(sprite(away)).toBe("./assets/willows/swede-listening.webp");
    world = observe(move(world, "willows-thicket"), "examine-hollows");
    world = observe(move(world, "willows-bank"), "hear-humming");
    expect(sprite(world)).toBe("./assets/willows/swede-listening.webp");
    world = discoveries();
    expect(sprite(world)).toBe("./assets/willows/swede-worried.webp");
    expect(swedeScale(world)).toBeCloseTo(seated / 0.62);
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
    expect(where(wantPond(structuredClone(world)))).not.toBe("pond");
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
    world.items[PADDLE].holder = "willows-landing";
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

  it("names a dropped item once, with no doubled article", () => {
    let world = meetVodnik(createWorld({ seed: 7 }));
    world = act(world, { kind: "threaten", target: VODNIK, item: MAP });
    for (let i = 0; i < 12 && world.items[MAP].holder === VODNIK; i++)
      world = act(world, { kind: "attack", target: VODNIK });
    const line = world.log.find((e) => e.verb === "attack" && /drops/.test(e.text)).text;
    expect(line).toMatch(/drops The Swede's Map\./);
    expect(line).not.toMatch(/the The/);
  });

  it("paces the willows nearer by night and keeps night signs to the dark", () => {
    const night = (world) => {
      return clock(structuredClone(world), true);
    };
    // The mist lands the player at night; the pacing starts by day.
    let world = move(clock(island(), false), "willows-camp");
    world = observe(world, "pace-willows");
    expect(seen(world, "pace-again") || seen(world, "listen-tent")).toBe(false);
    expect(packFacts(world, "willows-camp").join(" ")).toContain(
      "eleven paces",
    );
    world = observe(night(world), "pace-again");
    world = observe(world, "listen-tent");
    const facts = packFacts(world, "willows-camp").join(" ");
    expect(facts).toContain("nine paces");
    expect(facts).toContain("where by day there were eleven");
    world = move(world, "willows-thicket");
    world = observe(world, "look-up-willows");
    expect(world.packs.willows.flags["willows-shapes-seen"]).toBe(true);
    world = move(move(world, "willows-camp"), "willows-landing");
    const place = narrativeContext(world).entities.find(
      (e) => e.id === "willows-landing",
    );
    expect(place.facts.join(" ")).toMatch(/Discoveries recorded so far: \d/);
  });

  it("lets the places narrate and the willows count, with the Swede only a seed", () => {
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
    expect(["item", "place", "person", "connect"]).toContain(swede.want.kind);
    const vodnik = pack.avatars[VODNIK];
    expect(vodnik.voice).toBeUndefined();
    expect(vodnik.tastes.reason).toMatch(/^I keep what the river takes/);
    expect(vodnik.want).toEqual({ kind: "item", target: PIPE, minTrust: 1 });
    expect(portrait(VODNIK)).toBe("./assets/willows/vodnik.webp");
  });
});
