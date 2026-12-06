import { describe, expect, it } from "vitest";
import {
  entityActive,
  itemCopies,
  packPeople,
  packPlaces,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { consume } from "../v2/card-game/pack-items.mjs";
import { bringBack, usedUp } from "../v2/card-game/item-use.mjs";
import {
  isWineStock,
  wineProductionReady,
} from "../v2/card-game/wine-production.mjs";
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
const liveWine = (s) =>
  itemCopies("greek-wine-skin").filter((id) => inPlay(s, id));
const renewedStock = (s, id) =>
  isWineStock(id) ? liveWine(s)[0] : inPlay(s, id) && id;

function wait(s) {
  const action = legalActions(s).find((a) => a.kind === "wait" && !a.sleep);
  const result = play(s, action, s.revision);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

function remake(s, id) {
  const recipe = packThings[id].locked
    ? id
    : isWineStock(id) &&
      itemCopies("greek-wine-skin").find((copy) => packThings[copy].locked);
  expect(recipe, `${id} has a replacement recipe`).toBeTruthy();
  for (let tries = 0; tries < 3 && !renewedStock(s, id); tries++)
    s = layRecipe(s, recipe);
  return s;
}

function layRecipe(s, id) {
  const { by, consumes } = packThings[id].locked,
    home = packThings[id].home;
  s = structuredClone(s);
  const placeMaker = Boolean(packPlaces[by]);
  if (placeMaker) {
    s.actors.vale.place = home;
    s.actors.vale.visited = [...new Set([...s.actors.vale.visited, home])];
  } else s.actors[by].place = home;
  for (const need of consumes) {
    s.usedUp = s.usedUp.filter((other) => other !== need);
    s.items[need].holder = home;
  }
  if (placeMaker) {
    const last = consumes.at(-1);
    s.items[last].holder = "vale";
    s = reload(s);
    const action = legalActions(s).find(
      (a) => a.kind === "drop" && a.item === last && a.target === home,
    );
    expect(action).toBeDefined();
    const result = play(s, action, s.revision);
    expect(result.ok, result.error).toBe(true);
    s = result.state;
  } else s = wait(reload(s));
  for (const need of consumes.filter((need) => packThings[need].returnsTo))
    expect(packThings[need].returnsTo).toContain(s.items[need].holder);
  return s;
}

const lays = (person, place, item) =>
  [person.want, ...(person.wants || []).map((w) => w.want)].some(
    (w) =>
      w?.kind === "place" &&
      w.target === place &&
      w.step?.verb === "lay" &&
      w.step.items?.includes(item),
  );

describe("home lure recipes are laid at their maker's place", () => {
  for (const id of copies.filter((id) => packThings[id].locked))
    it(id, () => {
      const { by, consumes } = packThings[id].locked;
      if (packPlaces[by]) expect(by).toBe(packThings[id].home);
      else
        expect(
          consumes.some((need) =>
            lays(packPeople[by], packThings[id].home, need),
          ),
        ).toBe(true);
    });
});

describe("a consumed home lure can be replaced without duplicating stock", () => {
  it("names lures", () => expect(copies.length).toBeGreaterThan(0));

  for (const id of copies)
    it(`${id} has a replacement through three uses`, () => {
      let s = greekStart({ full: true });
      if (packThings[id].locked) bringBack(s, id, packThings[id].home);
      if (!s.items[id] || !entityActive(s, id)) return;
      if (isWineStock(id))
        for (const other of liveWine(s).filter((copy) => copy !== id))
          consume(s, other);
      let stock = id;
      for (let round = 0; round < 3; round++) {
        consume(s, stock);
        s = reload(s);
        if (isWineStock(id)) {
          expect(liveWine(s)).toEqual([]);
          expect(wineProductionReady(s)).toBe(true);
        }
        s = remake(s, id);
        stock = renewedStock(s, id);
        expect(stock, `round ${round}`).toBeTruthy();
        expect(inPlay(s, stock)).toBe(true);
        if (isWineStock(id)) {
          expect(liveWine(s)).toEqual([stock]);
          expect(wineProductionReady(s)).toBe(false);
          if (!packThings[id].locked) expect(usedUp(s, id)).toBe(true);
        }
        expect(reload(s)).toEqual(s);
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
