import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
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
function nextDawn(s) {
  let t = (Math.floor(s.turn / DAYLIGHT_TURNS) + 1) * DAYLIGHT_TURNS;
  if ((t / DAYLIGHT_TURNS) % 2 !== 0) t += DAYLIGHT_TURNS;
  s.turn = t - 1;
  s.revision = Math.max(s.revision, s.turn);
  return traveler(reload(s)).act("wait", {});
}

describe("the Argolid, the makers' town", () => {
  it("sets out fresh barley cakes at the crossroads each dawn", () => {
    const fresh = greekStart();
    expect(fresh.items[CAKES].holder).toBe(CROSSROADS);
    const t = standAt(fresh, CROSSROADS).take(CAKES);
    t.act("eat", { item: CAKES, target: null });
    expect(t.s.usedUp).toContain(CAKES);
    const after = nextDawn(t.s);
    expect(after.s.usedUp).not.toContain(CAKES);
    expect(after.s.items[CAKES].holder).toBe(CROSSROADS);
  });

  it("has Medea's Nurse seal an amphora from Theban oil and wine", () => {
    const fresh = greekStart();
    expect(fresh.usedUp).toContain(AMPHORA);
    expect(fresh.items["greek-oil-flask"].holder).not.toBe(CORINTH);
    expect(fresh.items["greek-wine-skin"].holder).not.toBe(CORINTH);
    const t = standAt(carry(fresh, "greek-oil-flask", "greek-wine-skin"), CORINTH)
      .drop("oil-flask")
      .drop("wine-skin");
    expect(t.s.usedUp).not.toContain(AMPHORA);
    expect(t.s.items[AMPHORA].holder).toBe(CORINTH);
    expect(t.s.log.find((e) => e.verb === "craft")?.text).toBe(
      "Medea’s Nurse uses the Olive Oil and the Wine. The Corinthian Amphora is ready.",
    );
  });
});

describe("Pagasae, the Scylla's supply port", () => {
  it("has Philon pack sea stores from Argive cakes and a Corinthian amphora", () => {
    const fresh = greekStart();
    expect(fresh.usedUp).toContain(STORES);
    fresh.usedUp = fresh.usedUp.filter((id) => id !== AMPHORA);
    const t = standAt(carry(fresh, CAKES, AMPHORA), PAGASAE)
      .drop("argive-barley-cakes")
      .drop("corinth-amphora");
    expect(t.s.usedUp).not.toContain(STORES);
    expect(t.s.items[STORES].holder).toBe(PAGASAE);
    expect(t.s.items[CAKES].holder).toBe(CROSSROADS);
    expect(t.s.items[AMPHORA].holder).toBe(CORINTH);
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
