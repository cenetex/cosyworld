import { describe, expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { legalActions, validateWorld } from "../v2/card-game/world.mjs";
import { FAR_BANK, aetherShade } from "../v2/card-game/world/aether.mjs";
import { spiritOfferingCount, spiritWant } from "../v2/card-game/world/spirit-offerings.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, legal, lifeIn, reload } from "./helpers/play.mjs";

const water = "greek-water-jar", bread = "greek-bread", figs = "greek-figs";
const grave = "pond", who = "mara";
function bury(s, id) {
  s.actors[id].place = grave;
  s.actors[id].fate = { state: "grave", place: grave, turn: 0, buriedAt: 0 };
}
function start() {
  const s = greekStart({ full: true });
  bury(s, who);
  s.actors.vale.place = grave;
  return s;
}
function lay(s, item) {
  s.items[item].holder = "vale";
  s.usedUp = s.usedUp.filter((id) => id !== item);
  return act(s, { kind: "drop", item });
}

describe("offerings for the dead", () => {
  lifeIn(false);
  it("names the next offering and the surface grave during Talk in Aether", () => {
    let s = start();
    s.actors.vale.place = FAR_BANK;
    s.actors.vale.visited.push(FAR_BANK);
    s = act(s, { kind: "expedition", phase: "enter-aether" });
    while (!aetherShade(s, "vale")) s = act(s, { kind: "expedition", phase: "descend" });
    const talk = legal(s, { kind: "talk", target: who });
    const next = act(s, { key: talk.key });
    expect(talk.text).toContain("I long for Water.");
    const facts = narrativeContext(next, talk).entities.find((e) => e.id === who).facts;
    expect(facts).toContain("I long for Water. Leave it at my grave in Black pond.");
    expect(spiritOfferingCount(next, who)).toBe(0);
    expect(next.actors[who].place).toBe(grave);
  });

  it("credits one matching drop once, sends a player's gift back into the world and keeps the grave across saves", () => {
    let s = start();
    expect(legalActions(s, who)).toEqual([]);
    expect(spiritWant(s, who)).toBe(water);
    s.actors.vale.place = "station";
    s = lay(s, water);
    expect(spiritOfferingCount(s, who)).toBe(0);
    s.actors.vale.place = grave;
    s = lay(s, figs);
    expect(spiritOfferingCount(s, who)).toBe(0);
    s = reload(lay(s, water));
    expect(s.items[water].holder).not.toBe(grave);
    expect(s.items[figs].holder).toBe(grave);
    expect(spiritOfferingCount(s, who)).toBe(1);
    expect(spiritWant(s, who)).toBe(bread);
    s = lay(s, water);
    expect(spiritOfferingCount(s, who)).toBe(1);
    s = reload(lay(lay(s, bread), figs));
    expect(spiritOfferingCount(s, who)).toBe(3);
    expect(spiritWant(s, who)).toBeTruthy();
    expect(legalActions(s, who)).toEqual([]);
    expect(s.actors[who].place).toBe(grave);
  });

  it("never credits a single drop to two graves and rejects forged or out-of-order receipts", () => {
    const s = start();
    bury(s, "ash");
    const next = lay(s, water);
    expect(spiritOfferingCount(next, "ash") + spiritOfferingCount(next, who)).toBe(1);
    const receipt = next.actors.ash.fate.offerings[0];
    const duplicate = structuredClone(next);
    duplicate.actors[who].fate.offerings = [receipt];
    expect(() => validateWorld(duplicate)).toThrow();
    for (const change of [{ by: "ash" }, { turn: next.turn + 1 }, { item: bread }, { by: "no-such-actor" }]) {
      const invalid = structuredClone(next);
      invalid.actors.ash.fate.offerings[0] = { ...receipt, ...change };
      expect(() => validateWorld(invalid)).toThrow();
    }
  });

  it("counts only the existing receipts for Ajax and Polynices", () => {
    const s = { ajaxGrave: { fareBy: "vale", boarded: true, waterBy: "vale" },
      polynicesRitual: { deliveries: [{ item: water, turn: 20, by: "vale" }], acceptedBy: ["vale"] } };
    expect(spiritOfferingCount(s, "greek-ajax")).toBe(2);
    expect(spiritOfferingCount(s, "greek-polynices-shade")).toBe(1);
  });
});
