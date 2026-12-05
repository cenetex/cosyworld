import { describe, expect, it } from "vitest";
import {
  entityActive,
  itemCopies,
  packPeople,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { consume } from "../v2/card-game/pack-items.mjs";
import { homeLures } from "../v2/card-game/world/watch.mjs";
import { legalActions, play } from "../v2/card-game/world.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { reload } from "./helpers/play.mjs";

const lures = [
  ...new Set(Object.keys(packPeople).flatMap((id) => homeLures(id))),
].sort();
const returning = Object.keys(packThings)
  .filter((id) => packThings[id].returnsTo)
  .sort();

const inPlay = (s, id) => !s.usedUp.includes(id) && entityActive(s, id);
const copies = lures.flatMap((lure) => itemCopies(lure)).sort();

function wait(s) {
  const action = legalActions(s).find((a) => a.kind === "wait" && !a.sleep);
  const result = play(s, action, s.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

function remake(s, id) {
  expect(packThings[id].locked, `${id} is locked with a maker`).toBeDefined();
  for (let tries = 0; tries < 3 && !inPlay(s, id); tries++) s = layRecipe(s, id);
  return s;
}

function layRecipe(s, id) {
  const { by, consumes } = packThings[id].locked,
    home = packThings[id].home;
  s = structuredClone(s);
  s.actors[by].place = home;
  for (const need of consumes) {
    s.usedUp = s.usedUp.filter((other) => other !== need);
    s.items[need].holder = home;
  }
  s = wait(reload(s));
  for (const need of consumes.filter((need) => packThings[need].returnsTo))
    expect(packThings[need].returnsTo).toContain(s.items[need].holder);
  return s;
}

const lays = (person, place, item) =>
  [person.want, ...(person.wants || []).map((w) => w.want)].some(
    (w) => w?.kind === "place" && w.target === place &&
      w.step?.verb === "lay" && w.step.items?.includes(item),
  );

describe("a maker of a home lure wants its recipe laid where it is made", () => {
  for (const id of copies.filter((id) => packThings[id].locked))
    it(id, () => {
      const { by, consumes } = packThings[id].locked;
      expect(consumes.some((need) => lays(packPeople[by], packThings[id].home, need))).toBe(true);
    });
});

describe("every copy of a resident's home lure can be had again after it is used", () => {
  it("names lures", () => expect(copies.length).toBeGreaterThan(0));

  for (const id of copies)
    it(`${id} renews through three uses`, () => {
      let s = greekStart();
      if (!s.items[id] || !entityActive(s, id)) return;
      if (!inPlay(s, id)) s = remake(s, id);
      for (let round = 0; round < 3; round++) {
        consume(s, id);
        s = reload(s);
        if (!inPlay(s, id)) s = remake(s, id);
        expect(inPlay(s, id), `round ${round}`).toBe(true);
      }
    });
});

describe("a used thing with returnsTo comes back at one of its places", () => {
  for (const id of returning)
    it(`${id} lands by the run seed`, () => {
      const places = new Set();
      for (let seed = 1; seed <= 24; seed++) {
        const once = () => {
          const s = greekStart();
          s.run = { seed };
          s.items[id].holder = "vale";
          consume(s, id);
          expect(s.usedUp).not.toContain(id);
          return s.items[id].holder;
        };
        const at = once();
        expect(packThings[id].returnsTo).toContain(at);
        expect(once()).toBe(at);
        places.add(at);
      }
      if (packThings[id].returnsTo.length > 1)
        expect(places.size).toBeGreaterThan(1);
    });
});
