import { expect, it } from "vitest";
import { entityActive, packThings } from "../v2/card-game/pack-registry.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const STEM = "greek-story-euripides-ion";
const PYTHIA = `${STEM}-first`;
const CREUSA = `${STEM}-second`;
const BASKET = `${STEM}-object`;
const COURT = "greek-ion-court";
const TOKENS = ["greek-ion-weaving", "greek-ion-gorgon", "greek-ion-serpents"];
const MADE =
  "The Pythia uses the Unfinished Weaving, the Gold Gorgon and the Serpent Necklace. The Delphic cradle basket is ready.";

function atCourt() {
  const s = greekStart();
  s.actors.vale.place = COURT;
  s.actors.vale.visited.push(COURT);
  const t = traveler(reload(s)).talk(PYTHIA);
  expect(t.s.packs[PACK].flags[`${STEM}-heard`]).toBe(true);
  for (const id of TOKENS) t.s.items[id].holder = "vale";
  return traveler(reload(t.s));
}

it("rests the cradle basket locked at the court and scatters its three tokens", () => {
  const s = greekStart();
  expect(packThings[BASKET].locked).toEqual({ by: PYTHIA, consumes: TOKENS });
  expect(s.usedUp).toContain(BASKET);
  expect(s.items[BASKET].holder).toBe(COURT);
  expect(TOKENS.map((id) => s.items[id].holder)).toEqual([
    "greek-delphi",
    "greek-story-aeschylus-eumenides-first",
    "greek-acropolis",
  ]);
  expect(entityActive(s, "greek-ion-serpents")).toBe(false);
  expect(s.actors[PYTHIA].want).toMatchObject({
    kind: "place",
    target: COURT,
    step: { verb: "lay", items: TOKENS },
  });
});

it("has the Pythia make the basket from the tokens laid at the court", () => {
  let t = atCourt();
  for (const id of TOKENS) t = t.drop(id);
  expect(t.s.usedUp).not.toContain(BASKET);
  expect(t.s.log.find((e) => e.verb === "craft")?.text).toBe(MADE);
  expect(t.s.actors[PYTHIA].xp).toBe(1);
});

it("keeps the tokens out of the Pythia's hands, and Creusa's claim retires them", () => {
  let t = atCourt().give(TOKENS[0], PYTHIA);
  expect(t.s.items[TOKENS[0]].holder).toBe("vale");
  for (const id of TOKENS) t = t.drop(id);
  expect(t.s.items[BASKET].holder).toBe(COURT);
  t.s.items[BASKET].holder = "vale";
  t = traveler(reload(t.s)).give(BASKET, CREUSA);
  expect(t.s.packs[PACK].choices[`${STEM}-outcome`]).toBe("second");
  expect(t.s.actors[PYTHIA].want).toBeNull();
  for (const id of TOKENS) expect(entityActive(t.s, id), id).toBe(false);
});
