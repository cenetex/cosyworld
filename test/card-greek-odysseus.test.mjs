import { describe, expect, it } from "vitest";
import { bringBack } from "../v2/card-game/item-use.mjs";
import { packDefinition, transports } from "../v2/card-game/pack-registry.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { levelHome } from "../v2/card-game/want.mjs";
import { heirloomWant } from "../v2/card-game/world/heirloom.mjs";
import { reachable } from "../v2/card-game/world/routing.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const ODYSSEUS = "greek-odysseus";
const LOOM = "greek-loom";
const BOW = "greek-story-sophocles-philoctetes-object";
const STRING = "greek-bowstring";
const STRUNG = "greek-strung-bow";
const WOOL = "greek-wool-fillets";
const LINEN = "greek-shelter-blanket";
const SCYLLA = "greek-scylla";
const pack = packDefinition("greek-drama");
const ships = Object.values(transports).map((t) => t.place);

describe("Odysseus, the exiled heir", () => {
  it("has no home, never levels, and wants the Loom, then the Bow, then the Bowstring", () => {
    const s = greekStart();
    expect(s.actors[ODYSSEUS].exile).toBeNull();
    expect(homeOf(ODYSSEUS, s)).toBeNull();
    expect(levelHome(s, ODYSSEUS)).toBeNull();
    expect(pack.avatars[ODYSSEUS].heirloom).toEqual([LOOM, BOW, STRING]);
    expect(heirloomWant(s, ODYSSEUS)).toMatchObject({ kind: "item", target: LOOM });
    expect(heirloomWant(s, ODYSSEUS).step).toBeUndefined();
    s.items[LOOM].holder = ODYSSEUS;
    expect(heirloomWant(s, ODYSSEUS).target).toBe(BOW);
    s.items[BOW].holder = ODYSSEUS;
    expect(heirloomWant(s, ODYSSEUS).target).toBe(STRING);
  });

  it("waits on his island for a ship, then plans past it", () => {
    const s = greekStart();
    expect(s.actors[ODYSSEUS].place).toBe("greek-lemnos");
    expect(reachable(s, ODYSSEUS)).toEqual([]);
    Object.assign(s.transports[SCYLLA], { dock: "greek-lemnos", phase: "docked" });
    expect(reachable(s, ODYSSEUS)).toContain("greek-trachis");
  });
});

describe("the sea scatters his heirloom", () => {
  it("scatters the Loom and lets Deianeira weave where it lands", () => {
    const s = greekStart();
    bringBack(s, STRING, SCYLLA);
    for (const id of [LOOM, BOW]) s.items[id].holder = SCYLLA;
    const t = traveler(reload(s)).act("wait");
    for (const id of [LOOM, BOW, STRING]) {
      expect(t.s.usedUp, id).not.toContain(id);
      expect(ships, id).not.toContain(t.s.items[id].holder);
      expect(Object.keys(pack.places), id).toContain(t.s.items[id].holder);
    }
    const landed = t.s.items[LOOM].holder;
    t.s.actors.vale.place = landed;
    t.s.actors.vale.visited.push(landed);
    t.s.items[WOOL].holder = "vale";
    t.s.usedUp = [...new Set([...t.s.usedUp, LINEN])].sort();
    t.s = reload(t.s);
    t.drop(WOOL);
    expect(t.s.usedUp).toContain(LINEN);
    t.s.actors["greek-story-sophocles-women-of-trachis-first"].place = landed;
    t.act("wait");
    expect(t.s.usedUp).not.toContain(LINEN);
    expect(t.s.items[LINEN].holder).toBe(landed);
  });

  it("takes a piece from anyone aboard", () => {
    const s = greekStart();
    s.actors[ODYSSEUS].place = SCYLLA;
    bringBack(s, STRING, ODYSSEUS);
    const t = traveler(reload(s)).act("wait");
    expect(t.s.items[STRING].holder).not.toBe(ODYSSEUS);
    expect(t.s.log.some((e) => e.text === "The sea takes the Bowstring.")).toBe(true);
  });
});

describe("the strung bow", () => {
  it("only Odysseus strings it, and holding it counts as holding both pieces", () => {
    const s = greekStart();
    s.usedUp = s.usedUp.filter((id) => id !== STRING);
    for (const id of [BOW, STRING]) s.items[id].holder = "vale";
    s.actors.vale.place = "greek-lemnos";
    let t = traveler(reload(s)).act("wait");
    expect(t.s.usedUp).toContain("greek-strung-bow");
    for (const id of [LOOM, BOW, STRING]) t.s.items[id].holder = ODYSSEUS;
    t.s = reload(t.s);
    t.act("wait");
    expect(t.s.items["greek-strung-bow"].holder).toBe(ODYSSEUS);
    expect(t.s.usedUp).toEqual(expect.arrayContaining([BOW, STRING]));
    expect(heirloomWant(t.s, ODYSSEUS)).toBeNull();
  });

  it("splits at sea: the Bow scatters and the Bowstring is lost", () => {
    const s = greekStart();
    s.usedUp = [...new Set([...s.usedUp, BOW, STRING])].filter((id) => id !== STRUNG).sort();
    s.items[STRUNG].holder = SCYLLA;
    const t = traveler(reload(s)).act("wait");
    expect(t.s.usedUp).toEqual(expect.arrayContaining([STRUNG, STRING]));
    expect(t.s.usedUp).not.toContain(BOW);
    expect(ships).not.toContain(t.s.items[BOW].holder);
    expect(t.s.log.some((e) => e.text === "The sea takes the Strung Bow. The Bowstring is lost.")).toBe(true);
  });

  it("only Odysseus and Heracles shoot it", () => {
    expect(pack.items[STRUNG].wielders).toEqual([ODYSSEUS, "greek-story-euripides-alcestis-second"]);
  });
});
