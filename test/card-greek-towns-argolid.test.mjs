import { describe, expect, it } from "vitest";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const CAKES = "greek-argive-barley-cakes";
const AMPHORA = "greek-corinth-amphora";
const STORES = "greek-sea-stores";
const CROSSROADS = "greek-argolid-road";
const CORINTH = "greek-corinth";
const PAGASAE = "greek-pagasae";
const PYTHIA = "greek-story-euripides-ion-first";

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
});

describe("Pagasae, the Scylla's supply port", () => {
  it("has Philon pack Travel Provisions from any Grain and Wine", () => {
    const fresh = greekStart();
    expect(fresh.usedUp).toContain(STORES);
    const t = standAt(carry(fresh, CAKES, AMPHORA), PAGASAE)
      .drop("argive-barley-cakes")
      .drop("corinth-amphora");
    expect(t.s.usedUp).not.toContain(STORES);
    expect(t.s.items[STORES].holder).toBe(PAGASAE);
    expect(t.s.items[CAKES].holder).toBe(CROSSROADS);
    expect(t.s.items[AMPHORA].holder).toBe(CORINTH);
    expect(t.s.log.find((e) => e.verb === "craft")?.text).toBe(
      "Philon the Pilot uses the Grain and the Wine. The Travel Provisions is ready.",
    );
  });
});

describe("Delphi, the oracle", () => {
  it("has the Pythia point travelers to places they have not reached", () => {
    let t = standAt(greekStart(), "greek-ion-court").talk(PYTHIA).talk(PYTHIA);
    expect(lastWords(t)).toMatch(/Pagasae Anchorage\. Ask Philon the pilot/u);
    t = standAt(t.s, PAGASAE).talk("pagasae-pilot");
    t = standAt(t.s, "greek-ion-court").talk(PYTHIA);
    expect(lastWords(t)).toMatch(/Medea’s Nurse keeps the house at Corinth/u);
    t = standAt(t.s, CORINTH).talk("story-euripides-medea-first");
    t = standAt(t.s, "greek-ion-court").talk(PYTHIA);
    expect(lastWords(t)).not.toMatch(/The Pythia points/u);
  });
});
