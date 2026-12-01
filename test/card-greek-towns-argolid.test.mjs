import { describe, expect, it } from "vitest";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import { packGiveChoice, packThings } from "../v2/card-game/pack-registry.mjs";
import { cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import "./helpers/still-cast.mjs";

const CAKES = "greek-argive-barley-cakes";
const AMPHORA = "greek-corinth-amphora";
const WOOL = "greek-wool-bale";
const SPRIG = "greek-olive-sprig";
const LINEN = "greek-trachis-linen";
const WREATH = "greek-delphi-wreath";
const CROSSROADS = "greek-argolid-road";
const CORINTH = "greek-corinth";
const PAGASAE = "greek-pagasae";
const TRACHIS = "greek-trachis";
const DELPHI = "greek-ion-court";
const PYTHIA = "greek-story-euripides-ion-first";
const DEIANEIRA = "greek-story-sophocles-women-of-trachis-first";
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
  it("keeps Grain at the crossroads and Wine at Corinth, back home once used", () => {
    const fresh = greekStart();
    expect(fresh.items[CAKES].holder).toBe(CROSSROADS);
    expect(fresh.items[AMPHORA].holder).toBe(CORINTH);
    expect(fresh.usedUp).not.toContain(AMPHORA);
    const t = standAt(fresh, CORINTH).take(AMPHORA);
    t.act("eat", { item: AMPHORA, target: null });
    expect(t.s.usedUp).not.toContain(AMPHORA);
    expect(t.s.items[AMPHORA].holder).toBe(CORINTH);
  });

  it("has Medea's Nurse wait on the Linen woven at Trachis", () => {
    expect(greekStart().actors[NURSE].want).toMatchObject({ kind: "item", target: LINEN });
  });
});

describe("Pagasae, the Scylla's port", () => {
  it("has Philon pack nothing: Travel Provisions are Myrto's alone", () => {
    expect(packThings["greek-sea-stores"]).toBeUndefined();
    const fresh = greekStart();
    const t = standAt(carry(fresh, CAKES, AMPHORA), PAGASAE)
      .drop("argive-barley-cakes")
      .drop("corinth-amphora");
    expect(t.s.log.some((e) => e.verb === "craft")).toBe(false);
    expect(t.s.usedUp).toContain("greek-provisions");
  });
});

describe("Trachis, the loom", () => {
  it("has Deianeira weave Linen from Wool, and the Wool goes home", () => {
    const fresh = greekStart();
    expect(fresh.usedUp).toContain(LINEN);
    let t = standAt(carry(fresh, WOOL), TRACHIS);
    const loom = cardPlay(t.s, [WOOL, DEIANEIRA]).action;
    expect(playLabel(loom)).toBe("Give to Deianeira");
    expect(packGiveChoice(t.s, loom)?.choiceId).toBe("greek-trachis-weave-linen");
    t = t.give(WOOL, DEIANEIRA);
    expect(t.s.usedUp).not.toContain(LINEN);
    expect(t.s.items[LINEN].holder).toBe(TRACHIS);
    expect(t.s.items[WOOL].holder).toBe("greek-thetis");
    expect(t.s.usedUp).not.toContain(WOOL);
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
    expect(t.s.items[WOOL].holder).toBe("greek-thetis");
    expect(t.s.log.find((e) => e.verb === "craft")?.text).toBe(
      "The Pythia uses the Sacred Olive Sprig and the Wool. The Oracle Wreath is ready.",
    );
    expect(fresh.actors["greek-story-euripides-hippolytus-second"].want).toMatchObject({
      kind: "item",
      target: WREATH,
    });
  });
});
