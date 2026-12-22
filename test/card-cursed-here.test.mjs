import { expect, it } from "vitest";
import { createWorld, currentActor, legalActions, play } from "../v2/card-game/world.mjs";
import { curseOffer, cursedHere, places, people, things } from "../v2/card-game/rules.mjs";

const ids = [...Object.keys(places), ...Object.keys(people), ...Object.keys(things)];
const direct = (s) => ids.filter((id) => curseOffer(s, currentActor(s), id));
const once = (s) => ids.filter((id) => cursedHere(s, currentActor(s)).has(id));

it("answers for the whole table what curseOffer answers card by card", () => {
  let s = createWorld({ seed: 5 }), found = 0;
  s.packs["greek-drama"].scope = "full";
  for (const place of Object.keys(places)) {
    const here = structuredClone(s);
    here.actors[currentActor(s)].place = place;
    const cursed = direct(here);
    found += cursed.length;
    expect(once(here)).toEqual(cursed);
  }
  expect(found).toBeGreaterThan(0);
  for (let i = 0; i < 12; i++) {
    s = play(s, legalActions(s).at(i % 3)).state ?? s;
    expect(once(s)).toEqual(direct(s));
  }
});

it("does not carry an answer to a changed world", () => {
  const s = createWorld({ seed: 5 }), actor = currentActor(s);
  s.packs["greek-drama"].scope = "full";
  const cursedAt = Object.keys(places).find((place) => {
    s.actors[actor].place = place;
    return direct(s).length;
  });
  expect(cursedAt).toBeTruthy();
  s.actors[actor].place = "clearing";
  expect(once(s)).toEqual(direct(s));
  s.actors[actor].place = cursedAt;
  expect(once(s)).toEqual(direct(s));
});
