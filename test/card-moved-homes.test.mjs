import { afterEach, describe, expect, it } from "vitest";
import { createWorld, validateWorld } from "../v2/card-game/world.mjs";
import { packDefinitions, packThings } from "../v2/card-game/pack-registry.mjs";
import { homesMoved, moveHomes } from "../v2/card-game/migrations/moved-homes.mjs";
import { useUp } from "../v2/card-game/item-use.mjs";
import moved from "../v2/card-game/moved-homes.json" with { type: "json" };
import merged from "../v2/card-game/merged-items.json" with { type: "json" };
import { movedHomes } from "../v2/scripts/list-moved-homes.mjs";
import { reload } from "./helpers/play.mjs";

const fresh = createWorld();
const plain = (id) =>
  !fresh.usedUp.includes(id) &&
  !packThings[id].scatterOutside &&
  !fresh.items[id].history.length &&
  fresh.items[id].holder === packThings[id].holder;
const pick = (test) => {
  const id = Object.keys(packThings).sort().find((id) => plain(id) && test(packThings[id].holder, id));
  expect(id).toBeTruthy();
  return id;
};
const elsewhere = (id) => {
  const pack = packDefinitions.find((p) => p.id === packThings[id].packId);
  return Object.keys(pack.places).sort().find((place) => place !== packThings[id].holder);
};
const old = (id) => {
  const s = createWorld();
  delete s.homesMoved;
  s.items[id].holder = elsewhere(id);
  return s;
};

const sound = (id) => {
  try {
    return Boolean(validateWorld(old(id)));
  } catch {
    return false;
  }
};
const withPerson = pick((holder, id) => Object.hasOwn(fresh.actors, holder) && sound(id));
const withPlace = pick(
  (holder, id) =>
    !Object.hasOwn(fresh.actors, holder) && !Object.hasOwn(fresh.items, holder) && sound(id),
);

const shipped = { ...moved };
afterEach(() => {
  for (const id of Object.keys(moved)) delete moved[id];
  Object.assign(moved, shipped);
});

describe("an item whose authored home changed moves once in a saved world", () => {
  it("marks a new world with every move the content names", () => {
    expect(fresh.homesMoved).toEqual(Object.keys(shipped).sort());
    for (const [id, home] of Object.entries(shipped)) {
      if (Object.hasOwn(merged, id)) {
        expect(fresh.items[merged[id]], id).toBeTruthy();
        continue;
      }
      expect(packThings[id]?.holder ?? fresh.items[id]?.holder, id).toBeTruthy();
      expect(home, id).not.toBe(packThings[id]?.holder);
    }
    moved[withPlace] = elsewhere(withPlace);
    expect(createWorld().homesMoved).toContain(withPlace);
  });

  it.each([
    ["a person", withPerson],
    ["a place", withPlace],
  ])("moves an untouched item from its old home to %s, as a new world has it", (_, id) => {
    const s = old(id);
    expect(moveHomes(s, { [id]: elsewhere(id) })).toEqual([id]);
    expect(s.items[id]).toEqual(fresh.items[id]);
    expect(s.homesMoved).toEqual([id]);
  });

  it("leaves an item a traveler holds, one with a history, and one used up", () => {
    const held = old(withPlace);
    held.items[withPlace].holder = "vale";
    const handled = old(withPlace);
    handled.items[withPlace].history = ["Turn 3: Vale put it down."];
    const spent = old(withPlace);
    useUp(spent, withPlace, elsewhere(withPlace));
    spent.items[withPlace].holder = elsewhere(withPlace);
    for (const s of [held, handled, spent]) {
      const before = structuredClone(s.items[withPlace]);
      expect(moveHomes(s, { [withPlace]: elsewhere(withPlace) })).toEqual([]);
      expect(s.items[withPlace]).toEqual(before);
      expect(s.homesMoved).toEqual([withPlace]);
    }
  });

  it("moves each named item at most once in a world", () => {
    const s = old(withPlace);
    const homes = { [withPlace]: elsewhere(withPlace) };
    moveHomes(s, homes);
    s.items[withPlace].holder = elsewhere(withPlace);
    expect(moveHomes(s, homes)).toEqual([]);
    expect(s.items[withPlace].holder).toBe(elsewhere(withPlace));
    const later = createWorld();
    later.items[withPerson].holder = elsewhere(withPerson);
    expect(moveHomes(later, { ...homes, [withPerson]: elsewhere(withPerson) })).toEqual([withPerson]);
    expect(homesMoved({ b: "x", a: "y" })).toEqual(["a", "b"]);
  });

  it("ignores an entry whose home did not change or whose item is unknown", () => {
    const s = createWorld();
    delete s.homesMoved;
    const before = structuredClone(s.items);
    expect(moveHomes(s, { [withPlace]: packThings[withPlace].holder, "no-such-item": "station" })).toEqual([]);
    expect(s.items).toEqual(before);
  });

  it("runs when a saved world loads, and leaves the hand as a new world has it", () => {
    const s = old(withPerson);
    moved[withPerson] = elsewhere(withPerson);
    const loaded = reload(s);
    expect(loaded.items[withPerson]).toEqual(fresh.items[withPerson]);
    expect(loaded.actors[fresh.items[withPerson].holder].heldItem).toBe(
      fresh.actors[fresh.items[withPerson].holder].heldItem,
    );
    expect(loaded.homesMoved).toContain(withPerson);
    expect(validateWorld(loaded)).toBe(loaded);
    loaded.items[withPerson].holder = elsewhere(withPerson);
    expect(reload(loaded).items[withPerson].holder).toBe(elsewhere(withPerson));
  });

  it("lists every item whose authored holder differs between two builds of the content", () => {
    const build = (items) => ({ packs: [{ id: "toy", items }] });
    expect(
      movedHomes(
        build({ a: { holder: "hall" }, b: { holder: "hall" }, gone: { holder: "hall" } }),
        build({ a: { holder: "vault" }, b: { holder: "hall" }, added: { holder: "vault" } }),
      ),
    ).toEqual({ a: "hall" });
  });
});
