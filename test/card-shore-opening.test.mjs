import { expect, it } from "vitest";
import { createWorld, itemPlace } from "../v2/card-game/world.mjs";
import { packDefinitions, packIdOf } from "../v2/card-game/pack-registry.mjs";
import { settleItemCycle } from "../v2/card-game/pack-items.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";

const walk = ["attic", "pond", "station"];
const outside = (id) => packIdOf(id) !== "hub";
const lostKeyed = Object.entries(Object.assign({}, ...packDefinitions.map((p) => p.items || {})))
  .filter(([id, item]) => /station-key$/.test(id) || Array.isArray(item.recoverTo)).map(([id]) => id);

it("names no opening shore place as a start, scatter or recovery for another pack's things", () => {
  for (const pack of packDefinitions)
    for (const [id, item] of Object.entries(pack.items || {})) {
      const named = [item.holder, ...[item.recoverTo].flat(), ...(Array.isArray(item.scatterOutside) ? item.scatterOutside : [])];
      for (const place of walk) expect(named, `${pack.id} ${id}`).not.toContain(place);
    }
});

it("opens with only the shore's own things on the walk from the attic to the station", () => {
  for (const seed of [0, 1, 17, 23, 77, 4242]) {
    for (const opening of [true, false]) {
      const s = createWorld({ opening, seed });
      const strays = Object.keys(s.items).filter((id) => walk.includes(itemPlace(s, id)) && outside(id));
      expect(strays, `seed ${seed}`).toEqual([]);
    }
  }
});

it("sends nothing an absent traveler held back to the pond at dawn", () => {
  const s = createWorld({ seed: 17 });
  s.sharedVersion = 1;
  s.controlledActors = ["vale", "mara"];
  s.presentActors = ["vale"];
  s.turn = DAYLIGHT_TURNS * 2;
  const carried = Object.keys(s.items).filter(outside);
  for (const id of carried) s.items[id].holder = "mara";
  settleItemCycle(s, String, () => {});
  const strays = carried.filter((id) => walk.includes(itemPlace(s, id)));
  expect(strays).toEqual([]);
});

it("scatters every station key outside the hub, the same way for the same seed", () => {
  const keys = Object.keys(createWorld({ seed: 1 }).items).filter((id) => /station-key$/.test(id));
  expect(keys.length).toBeGreaterThan(0);
  const places = new Set();
  for (let seed = 0; seed < 40; seed++)
    for (const id of keys) {
      const place = itemPlace(createWorld({ seed }), id);
      expect(packIdOf(place), `seed ${seed}`).not.toBe("hub");
      expect(packIdOf(place), `seed ${seed}`).not.toBe(packIdOf(id));
      expect(itemPlace(createWorld({ seed }), id)).toBe(place);
      places.add(place);
    }
  expect(places.size).toBeGreaterThan(1);
});

it("returns a lost key to a seeded place outside the hub at dawn", () => {
  const seen = new Set();
  for (let seed = 0; seed < 30; seed++) {
    const s = createWorld({ seed });
    s.sharedVersion = 1;
    s.controlledActors = ["vale", "mara"];
    s.presentActors = ["vale"];
    s.turn = DAYLIGHT_TURNS * 2;
    for (const id of lostKeyed) s.items[id].holder = "mara";
    settleItemCycle(s, String, () => {});
    for (const id of lostKeyed) {
      expect(packIdOf(itemPlace(s, id)), `${id} seed ${seed}`).not.toBe("hub");
      if (/station-key$/.test(id)) seen.add(itemPlace(s, id));
    }
  }
  expect(seen.size).toBeGreaterThan(1);
});

it("keeps the Void Wayfinder Behind the Station", () => {
  for (const seed of [0, 1, 23]) expect(itemPlace(createWorld({ seed }), "elysium-wayfinder")).toBe("behind-station");
});
