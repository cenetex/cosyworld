import { describe, expect, it } from "vitest";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import "./helpers/still-cast.mjs";

const GRAIN = "greek-wheat";
const AMPHORA = "greek-corinth-amphora";
const WINE = "greek-wine-skin";
const WOOL = "greek-wool-fillets";
const SPRIG = "greek-olive-sprig";
const LINEN = "greek-shelter-blanket";
const WREATH = "greek-delphi-wreath";
const CORINTH = "greek-corinth";
const PAGASAE = "greek-pagasae";
const TRACHIS = "greek-trachis";
const DELPHI = "greek-ion-court";
const PYTHIA = "greek-story-euripides-ion-first";
const NURSE = "greek-story-euripides-medea-first";

const standAt = (s, place) => {
  s.actors.vale.place = place;
  if (!s.actors.vale.visited.includes(place)) s.actors.vale.visited.push(place);
  return traveler(reload(s));
};
const carry = (s, ...items) => {
  for (const id of items) s.items[id].holder = "vale";
  return s;
};
const lastWords = (t) => t.s.log.filter((e) => e.verb === "talk").at(-1)?.text;
describe("the Argolid, the makers' town", () => {
  it("keeps no Wine of Corinth's own", () => {
    const fresh = greekStart();
    expect(packThings[AMPHORA]).toBeUndefined();
    expect(fresh.items[AMPHORA]).toBeUndefined();
  });

  it("has Medea's Nurse wait on the Linen woven at Trachis", () => {
    expect(greekStart().actors[NURSE].want).toMatchObject({ kind: "item", target: LINEN });
  });
});

describe("Pagasae, the Scylla's port", () => {
  it("has Philon pack nothing: Travel Provisions are Myrto's alone", () => {
    expect(packThings["greek-sea-stores"]).toBeUndefined();
    const fresh = greekStart();
    const t = standAt(carry(fresh, GRAIN, WINE), PAGASAE)
      .drop("wheat")
      .drop("wine-skin");
    expect(t.s.log.some((e) => e.verb === "craft")).toBe(false);
    expect(t.s.usedUp).toContain("greek-provisions");
  });
});

describe("Trachis, the loom", () => {
  it("weaves used-up Linen once Wool reaches the Loom, and the Wool scatters", () => {
    const fresh = greekStart();
    expect(fresh.usedUp).not.toContain(LINEN);
    fresh.usedUp = [...fresh.usedUp, LINEN].sort();
    const t = standAt(carry(fresh, WOOL), TRACHIS).drop(WOOL);
    expect(t.s.usedUp).not.toContain(LINEN);
    expect(t.s.items[LINEN].holder).toBe(TRACHIS);
    expect(packThings[WOOL].returnsTo).toContain(t.s.items[WOOL].holder);
    expect(t.s.usedUp).not.toContain(WOOL);
    expect(t.s.items["greek-loom"].holder).toBe(TRACHIS);
    expect(t.s.log.findLast((e) => e.verb === "craft").text).toBe("Deianeira weaves the Linen on the Loom.");
  });
});

describe("Delphi, the oracle", () => {
  it("has the Pythia point travelers to places they have not reached", () => {
    let t = standAt(greekStart(), DELPHI).talk(PYTHIA).talk(PYTHIA);
    expect(lastWords(t)).toMatch(/Pagasae Anchorage\. Ask Philon the pilot/u);
    t = standAt(t.s, PAGASAE).talk("pagasae-pilot");
    t = standAt(t.s, DELPHI).talk(PYTHIA);
    expect(lastWords(t)).toMatch(/Medea’s Nurse keeps the house at Corinth/u);
    t = standAt(t.s, CORINTH).talk("story-euripides-medea-first");
    t = standAt(t.s, DELPHI).talk(PYTHIA);
    expect(lastWords(t)).not.toMatch(/The Pythia points/u);
  });

  it("has the Pythia make the Oracle Wreath from the Sacred Olive Sprig and Wool", () => {
    const fresh = greekStart();
    expect(fresh.usedUp).toContain(WREATH);
    let t = standAt(carry(fresh, SPRIG, WOOL), DELPHI);
    t = t.give(SPRIG, PYTHIA);
    expect(t.s.usedUp).toContain(WREATH);
    t = t.give(WOOL, PYTHIA);
    expect(t.s.usedUp).not.toContain(WREATH);
    expect(t.s.items[WREATH].holder).toBe(DELPHI);
    expect(t.s.items[SPRIG].holder).toBe("greek-colonus");
    expect(packThings[WOOL].returnsTo).toContain(t.s.items[WOOL].holder);
    expect(t.s.log.find((e) => e.verb === "craft")?.text).toBe(
      "The Pythia uses the Sacred Olive Sprig and the Wool. The Oracle Wreath is ready.",
    );
    expect(fresh.actors["greek-story-euripides-hippolytus-second"].want).toMatchObject({
      kind: "item",
      target: WREATH,
    });
  });
});
