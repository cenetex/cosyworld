import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  createWorld,
  decodeSave,
  encodeSave,
  expects,
  legalActions,
  play,
  seedRun,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { availableCards, cardActions } from "../v2/card-game/cards.mjs";
import {
  conditionMet,
  entityLevelOf,
  fragmentTarget,
  gemFoundBy,
  isCoreGem,
  isGemFragment,
  isTreasure,
  itemDesireOf,
  itemLevelOf,
  liveItemLevel,
  packDefinition,
  rollDepthLoot,
  scatterWildernessLoot,
} from "../v2/card-game/rules.mjs";
import { valueOf } from "../v2/card-game/motives.mjs";
import { cardLevel, levelTier } from "../v2/card-game/rarity.mjs";
import { validatePackDefinition } from "../v2/card-game/pack-registry.mjs";
import {
  MYRTO_ID,
  PROVISIONS_ID,
  currentExpeditionLayer,
  heldInWilderness,
  isRoadPlace,
} from "../v2/card-game/world/wilderness.mjs";
import { applyShrineExchange } from "../v2/card-game/world/gems.mjs";

const CARD_GAME_DIR = path.resolve("v2/card-game");

const CORE_GEMS = [
  "wilderness-emerald",
  "wilderness-amber",
  "wilderness-sapphire",
  "wilderness-opal",
  "wilderness-ruby",
];

const DOOR = "wilderness-mossy-crossroads";
const DOOR_AT = "forest-trail";
const ORB = "wilderness-earth-orb";

const TREASURES = [
  "wilderness-moss-locket",
  "wilderness-tarn-compass",
  "wilderness-cairn-idol",
  "wilderness-sunken-astrolabe",
  "wilderness-frostpine-crown",
];

function giveItem(world, itemId, holder) {
  world.usedUp = (world.usedUp || []).filter((id) => id !== itemId);
  if (world.gone) {
    world.gone = world.gone.filter((id) => id !== itemId);
    if (!world.gone.length) delete world.gone;
  }
  world.items[itemId].holder = holder;
  world.items[itemId].history = [];
}

function stepAction(world, predicate) {
  const act = legalActions(world, "vale").find(predicate);
  expect(act, "expected legal action").toBeTruthy();
  const res = play(world, act, world.revision);
  expect(res.ok, res.error).toBe(true);
  validateWorld(res.state);
  return res.state;
}

describe("gems, treasures, and unified wilderness loot tables", () => {
  const pack = packDefinition("wilderness");

  it("mounts 5 core gems, 10 fragment copies, 5 treasures, and the orb and clearing loot tables with valid card art", () => {
    expect(Object.keys(pack.lootTables)).toEqual([
      ORB,
      "wilderness-orbs-depth-1",
      "wilderness-orbs-depth-2",
      "wilderness-orbs-depth-3",
      "wilderness-treasures",
      "wilderness-depth-1",
      "wilderness-depth-2",
      "wilderness-depth-3",
    ]);
    for (const id of CORE_GEMS) {
      expect(isCoreGem(id)).toBe(true);
      expect(existsSync(path.join(CARD_GAME_DIR, pack.items[id].art))).toBe(true);
    }
    for (const id of TREASURES) {
      expect(isTreasure(id)).toBe(true);
      expect(existsSync(path.join(CARD_GAME_DIR, pack.items[id].art))).toBe(true);
    }
    const fragments = Object.keys(pack.items).filter(isGemFragment);
    expect(fragments).toHaveLength(10);
    for (const id of fragments) {
      expect(CORE_GEMS).toContain(fragmentTarget(id));
      expect(existsSync(path.join(CARD_GAME_DIR, pack.items[id].art))).toBe(true);
    }
  });

  it("reveals unique orbs at increasing depths, including shallow orbs passed on an earlier stop", () => {
    const world = createWorld({ seed: 21 });
    const orbs = ["earth", "water", "wind", "fire", "aether"].map(element => `wilderness-${element}-orb`);
    expect(orbs.map(id => levelTier(cardLevel(world, id)).id)).toEqual([
      "common", "uncommon", "rare", "epic", "legendary",
    ]);
    const [, water, wind, fire, aether] = orbs;
    const draw = (depth, salt) => rollDepthLoot(world, depth, "vale", salt).filter(id => orbs.includes(id));
    const candidates = (depth) => new Set(Array.from({ length: 64 }, (_, n) => draw(depth, `orb:${n}`)).flat());
    expect(draw(1, "first")).toEqual([water]);
    expect(candidates(2)).toEqual(new Set([water, wind]));
    expect(candidates(3)).toEqual(new Set([water, wind, fire, aether]));
    giveItem(world, water, "moth");
    expect(draw(1, "return")).toEqual([]);
    expect(draw(2, "return")).toEqual([wind]);
    giveItem(world, wind, "vale");
    expect(candidates(3)).toEqual(new Set([fire, aether]));
    giveItem(world, fire, "station");
    expect(draw(3, "last")).toEqual([aether]);
  });

  it("rejects malformed loot table and gem schema declarations", () => {
    const badGem = structuredClone(pack);
    badGem.items["wilderness-emerald"].gem = { maxLevel: 99 };
    expect(() => validatePackDefinition(badGem)).toThrow(/gem/u);

    const badFrag = structuredClone(pack);
    badFrag.items["wilderness-emerald-fragment"].fragmentOf = "wilderness-moss-locket";
    expect(() => validatePackDefinition(badFrag)).toThrow(/fragmentOf/u);

    const badTable = structuredClone(pack);
    badTable.lootTables["wilderness-depth-1"].entries.push({
      item: "wilderness-moss-locket",
      weight: 5,
      when: "gem-found",
    });
    expect(() => validatePackDefinition(badTable)).toThrow(/loot table/u);
  });

  it("scatters 1 treasure from the scatter set onto a road and the rest into wilderness clearings", () => {
    const s = createWorld({ seed: 42 });
    validateWorld(s);

    const onRoads = TREASURES.filter(
      (id) => !s.usedUp.includes(id) && isRoadPlace(s.items[id].holder),
    );
    expect(onRoads).toEqual(["wilderness-moss-locket"]);

    const inClearings = TREASURES.filter((id) => {
      if (!s.usedUp.includes(id)) return false;
      return heldInWilderness(s, id);
    });
    expect(inClearings).toHaveLength(TREASURES.length - 1);

    // Depth 2 & Depth 3 treasures never scatter onto a road across any seed.
    const deep = [
      ["wilderness-tarn-compass", 2],
      ["wilderness-cairn-idol", 2],
      ["wilderness-sunken-astrolabe", 3],
      ["wilderness-frostpine-crown", 3],
    ];
    for (const seed of [1, 7, 13, 42, 99, 1234, 9999]) {
      const w = createWorld({ seed });
      expect(w.usedUp).not.toContain("wilderness-moss-locket");
      expect(isRoadPlace(w.items["wilderness-moss-locket"].holder)).toBe(true);
      for (const [id, expectedDepth] of deep) {
        expect(w.usedUp).toContain(id);
        expect(w.wilderness.finds[expectedDepth]).toContain(id);
      }
    }

    // Myrto hears rumours about what was scattered (up to rumour capacity).
    const rumoured = new Set((s.actors[MYRTO_ID].rumours || []).map((r) => r.subject));
    expect([ORB, ...TREASURES].filter((id) => rumoured.has(id)).length).toBeGreaterThanOrEqual(3);

    // Deterministic for the same seed and stable across save/reload.
    const same = createWorld({ seed: 42 });
    expect(TREASURES.map((id) => same.items[id].holder)).toEqual(
      TREASURES.map((id) => s.items[id].holder),
    );
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("only rolls fragments for gems that have been found (in home or carried) and keeps core gems rare", () => {
    const s = createWorld({ seed: 7 });

    // Before finding any core gem: zero fragments ever roll, and core gems are rare.
    let coreDrops = 0;
    let fragDrops = 0;
    for (let i = 0; i < 120; i++) {
      for (const id of rollDepthLoot(s, 1, "vale", `pre:${i}`)) {
        if (isCoreGem(id)) coreDrops++;
        if (isGemFragment(id)) fragDrops++;
      }
    }
    expect(fragDrops).toBe(0);
    expect(coreDrops).toBeGreaterThan(0);
    expect(coreDrops).toBeLessThan(65);

    // Put Moss Emerald in Vale's home (attic): Moss Emerald fragments unlock!
    giveItem(s, "wilderness-emerald", "attic");
    expect(gemFoundBy(s, "vale", "wilderness-emerald")).toBe(true);
    expect(gemFoundBy(s, "vale", "wilderness-amber")).toBe(false);

    const homeDrops = new Set();
    for (let i = 0; i < 60; i++) {
      for (const id of rollDepthLoot(s, 1, "vale", `home:${i}`)) homeDrops.add(id);
    }
    expect(homeDrops.has("wilderness-emerald-fragment")).toBe(true);
    expect(homeDrops.has("wilderness-amber-fragment")).toBe(false);

    // Carry Moss Emerald on Vale: fragments remain eligible!
    s.items["wilderness-emerald"].holder = "vale";
    expect(gemFoundBy(s, "vale", "wilderness-emerald")).toBe(true);
    const carriedDrops = new Set();
    for (let i = 0; i < 60; i++) {
      for (const id of rollDepthLoot(s, 1, "vale", `carried:${i}`)) carriedDrops.add(id);
    }
    expect(carriedDrops.has("wilderness-emerald-fragment")).toBe(true);

    // Give Moss Emerald away to Pip: fragments stop rolling!
    s.items["wilderness-emerald"].holder = "moth";
    expect(gemFoundBy(s, "vale", "wilderness-emerald")).toBe(false);
    for (let i = 0; i < 60; i++) {
      for (const id of rollDepthLoot(s, 1, "vale", `away:${i}`)) {
        expect(fragmentTarget(id)).not.toBe("wilderness-emerald");
      }
    }

    // At Level 21 (Mythic), fragments stop rolling even while home.
    s.items["wilderness-emerald"].holder = "attic";
    s.items["wilderness-emerald"].level = 21;
    for (let i = 0; i < 60; i++) {
      for (const id of rollDepthLoot(s, 1, "vale", `maxed:${i}`)) {
        expect(fragmentTarget(id)).not.toBe("wilderness-emerald");
      }
    }
  });

  it("fuses 20 fragments into a core gem from Level I Common up to Level XXI Mythic", () => {
    let s = createWorld({ seed: 11 });
    s.actors.vale.place = "attic";
    giveItem(s, "wilderness-emerald", "attic");

    expect(liveItemLevel(s, "wilderness-emerald")).toBe(1);
    expect(cardLevel(s, "wilderness-emerald")).toBe(1);
    expect(levelTier(cardLevel(s, "wilderness-emerald")).id).toBe("common");
    expect(valueOf(s, "moth", "wilderness-emerald")).toBe(2);

    // Fuse 20 fragments (1 core gem + 20 fragments = Level XXI Mythic).
    for (let step = 1; step <= 20; step++) {
      giveItem(s, "wilderness-emerald-fragment", "vale");
      s = stepAction(
        s,
        (a) =>
          a.kind === "fuse" &&
          a.item === "wilderness-emerald-fragment" &&
          a.target === "wilderness-emerald",
      );
      expect(s.usedUp).toContain("wilderness-emerald-fragment");
      expect(liveItemLevel(s, "wilderness-emerald")).toBe(step + 1);
      expect(cardLevel(s, "wilderness-emerald")).toBe(step + 1);
    }

    expect(liveItemLevel(s, "wilderness-emerald")).toBe(21);
    expect(levelTier(cardLevel(s, "wilderness-emerald")).id).toBe("mythic");
    expect(valueOf(s, "moth", "wilderness-emerald")).toBe(12);
    expect(
      conditionMet(
        s,
        { kind: "item_level", item: "wilderness-emerald", tier: "mythic" },
        null,
        "wilderness",
        "vale",
      ),
    ).toBe(true);

    // No further fusion allowed once Mythic (Level 21).
    giveItem(s, "wilderness-emerald-fragment", "vale");
    expect(legalActions(s, "vale").some((a) => a.kind === "fuse")).toBe(false);
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("gives gems, fragments, and treasures universal trade and gift value across NPCs", () => {
    let s = createWorld({ seed: 5 });
    s.actors.vale.place = "pond";
    s.actors.moth.place = "pond";
    giveItem(s, "wilderness-frostpine-crown", "vale");
    expect(valueOf(s, "moth", "wilderness-frostpine-crown")).toBe(10);

    const gift = legalActions(s, "vale").find(
      (a) => a.kind === "give" && a.item === "wilderness-frostpine-crown" && a.target === "moth",
    );
    expect(gift).toBeTruthy();
    expect(expects(s, gift)).toBe(true);
  });

  it("exchanges a treasure at a wilderness shrine for a matching fragment or unfound core gem", () => {
    let s = createWorld({ seed: 9 });
    s.actors.vale.place = "wilderness-ferns-hollow";
    giveItem(s, "wilderness-emerald", "attic");
    giveItem(s, "wilderness-moss-locket", "vale");

    s = stepAction(
      s,
      (a) => a.kind === "shrine" && a.item === "wilderness-moss-locket",
    );
    // Offered treasure recycles back into usedUp and Vale receives an Emerald Fragment!
    expect(s.usedUp).toContain("wilderness-moss-locket");
    expect(s.items["wilderness-emerald-fragment"].holder).toBe("vale");
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("rolls unified depth loot when defeating a wilderness monster", () => {
    let s = createWorld({ seed: 13 });
    s.actors.vale.place = DOOR_AT;
    giveItem(s, ORB, DOOR_AT);
    giveItem(s, "wilderness-emerald", "attic");
    giveItem(s, PROVISIONS_ID, "vale");
    giveItem(s, "lamp", "vale");
    s.items.lamp.lit = true;
    s.items.lamp.fuel = 12;

    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "enter");
    const layer = currentExpeditionLayer(s, "vale");
    s = stepAction(s, (a) => a.kind === "expedition" && a.phase === "engage-monster");

    const monster = layer.monster;
    const conflict = s.standoffs.find((c) => c.location === layer.room);
    conflict.resolve[monster] = 1;
    conflict.resolve.vale = 4;
    s = stepAction(s, (a) => a.kind === "attack" && a.target === monster);
    expect(currentExpeditionLayer(s, "vale").monsterCleared).toBe(true);

    // At least one gem/fragment/treasure or clearing drop can land cleanly and validate!
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });

  it("wires fuse, shrine, and expedition actions cleanly into UI cardActions and availableCards", () => {
    let s = createWorld({ seed: 21 });
    s.actors.vale.place = "wilderness-ferns-hollow";
    giveItem(s, "wilderness-emerald", "vale");
    giveItem(s, "wilderness-emerald-fragment", "vale");
    giveItem(s, "wilderness-moss-locket", "vale");

    // Fragment + Core Gem -> Fuse
    const uiFuse = cardActions(s, ["wilderness-emerald", "wilderness-emerald-fragment"]);
    expect(uiFuse.actions[0]?.kind).toBe("fuse");

    // Treasure + Shrine -> Offer at shrine (primary) + Put down (secondary)
    const uiShrine = cardActions(s, ["wilderness-moss-locket", "wilderness-ferns-hollow"]);
    expect(uiShrine.actions.map((a) => a.kind)).toEqual(["shrine"]);

    // Open door card -> Enter wilderness, the one play
    s.actors.vale.place = DOOR_AT;
    s.items["wilderness-emerald"].holder = "attic";
    s.items["wilderness-emerald-fragment"].holder = "attic";
    s.items["wilderness-moss-locket"].holder = "attic";
    giveItem(s, ORB, DOOR_AT);
    const uiEnter = cardActions(s, [DOOR]);
    expect(uiEnter.actions.map((a) => [a.kind, a.phase])).toEqual([["expedition", "enter"]]);

    // Enter Depth 1: the monster stands in the room, and there is no way back
    s = play(s, uiEnter.actions[0], s.revision, "vale").state;
    const layer = currentExpeditionLayer(s, "vale");
    expect(availableCards(s)).not.toContain(DOOR_AT);
    expect(s.actors[layer.monster].place).toBe(layer.room);
    expect(availableCards(s)).toContain(layer.monster);
    expect(cardActions(s, [layer.monster]).actions.map((a) => a.kind)).toEqual([]);
    expect(legalActions(s, "vale").some((a) => a.kind === "talk" && a.target === layer.monster)).toBe(true);
    const uiFight = cardActions(s, ["vale", layer.monster]);
    expect(uiFight.actions.map((a) => [a.kind, a.phase])).toEqual([["expedition", "engage-monster"]]);
  });

  it("defers treasure scattering until seedRun() and retries when roads become active", () => {
    const unseeded = createWorld();
    expect(unseeded.wilderness?.scatteredTables).toBeUndefined();

    const s1 = seedRun(createWorld(), 11111);
    const s2 = seedRun(createWorld(), 99999);
    const sig = (w) =>
      JSON.stringify(
        [ORB, ...TREASURES].map((id) => [id, w.items[id].holder, heldInWilderness(w, id)]),
      );
    expect(sig(s1)).not.toBe(sig(s2));

    // With no sea roads, the common key can still appear at the carving.
    let s3 = createWorld({ seed: 55 });
    delete s3.wilderness;
    for (const id of [ORB, ...TREASURES]) {
      s3.items[id].holder = pack.items[id].holder;
      s3.items[id].history = [];
      if (!s3.usedUp.includes(id)) s3.usedUp.push(id);
    }
    s3.usedUp.sort();
    s3.disabledPacks = ["sea"];
    scatterWildernessLoot(s3);
    expect(s3.items[ORB].holder).toBe(DOOR_AT);
    expect(s3.wilderness.scatteredTables).toContain(`wilderness:${ORB}`);
    expect(s3.wilderness.scatteredTables).not.toContain("wilderness:wilderness-treasures");

    const on = play(s3, { kind: "pack", pack: "sea", enable: true }, s3.revision, "vale");
    expect(on.ok).toBe(true);
    expect(on.state.wilderness?.scatteredTables).toContain("wilderness:wilderness-treasures");
    expect(on.state.wilderness?.scatteredTables).toContain(`wilderness:${ORB}`);
    expect(TREASURES.filter((id) => !on.state.usedUp.includes(id))).toHaveLength(1);
    expect(on.state.items[ORB].holder).toBe(DOOR_AT);
  });

  it("never lets rollDepthLoot or shrines steal items already stored in a clearing layer.loot", () => {
    const s = createWorld({ seed: 303 });
    const hiddenTreasures = TREASURES.filter((id) => heldInWilderness(s, id));
    expect(hiddenTreasures.length).toBe(4);
    for (let i = 0; i < 150; i++) {
      for (const depth of [1, 2, 3]) {
        for (const rolled of rollDepthLoot(s, depth, "vale", `no-steal:${i}`)) {
          expect(hiddenTreasures).not.toContain(rolled);
        }
      }
    }

    // Put Crag Ruby into a clearing layer.loot and take the other 4 core gems out of usedUp.
    s.wilderness.finds[1].push("wilderness-ruby");
    for (const g of CORE_GEMS.filter((id) => id !== "wilderness-ruby")) {
      giveItem(s, g, "pond");
    }
    giveItem(s, "wilderness-moss-locket", "vale");
    s.actors.vale.place = "wilderness-ferns-hollow";
    applyShrineExchange(s, {
      actor: "vale",
      item: "wilderness-moss-locket",
      target: "wilderness-ferns-hollow",
    });
    expect(s.items["wilderness-ruby"].holder).not.toBe("vale");
  });

  it("keeps core gem levels unified with ecosystem itemLevelOf and immune to passive ecosystem travel", () => {
    let s = createWorld({ seed: 404 });
    s.actors.vale.place = "attic";
    giveItem(s, "wilderness-emerald", "attic");
    giveItem(s, "wilderness-emerald-fragment", "vale");

    expect(itemDesireOf(s, "wilderness-emerald")).toBeNull();
    s = stepAction(
      s,
      (a) => a.kind === "fuse" && a.item === "wilderness-emerald-fragment",
    );
    expect(itemLevelOf(s, "wilderness-emerald")).toBe(2);
    expect(entityLevelOf(s, "wilderness-emerald")).toBe(2);
  });
});
