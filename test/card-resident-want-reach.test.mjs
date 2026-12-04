import { describe, expect, it } from "vitest";
import { createWorld, exits, wantAPI } from "../v2/card-game/world.mjs";
import { entityActive, packPeople } from "../v2/card-game/pack-registry.mjs";
import { transportPlace } from "../v2/card-game/pack-transport.mjs";
import { DAY_TURNS, homeOf, wanders } from "../v2/card-game/resident-home.mjs";
import { wantCandidates } from "../v2/card-game/want.mjs";
import { lifeWorld, reload, wait } from "./helpers/world-life.mjs";

const residents = (s) =>
  Object.keys(packPeople).filter((id) => s.actors[id] && entityActive(s, id));

function walk(s, id, aboard) {
  const from = s.actors[id].place;
  const seen = new Set([from]);
  for (const place of seen)
    for (const to of exits(s, place, id))
      if (entityActive(s, to) && (aboard || !transportPlace(to))) seen.add(to);
  return [...seen].filter((p) => p !== from && !transportPlace(p)).sort();
}

describe("resident wants stay within reach", () => {
  it("never wants a person who already stands in its own place", () => {
    const s = lifeWorld();
    const api = wantAPI(s);
    const crowded = residents(s).filter((id) =>
      residents(s).some((o) => o !== id && s.actors[o].place === s.actors[id].place),
    );
    expect(crowded.length).toBeGreaterThan(0);
    for (const id of crowded)
      for (const [wide, anywhere] of [[false, false], [true, false], [true, true]]) {
        const here = wantCandidates(s, id, api, null, wide, anywhere).filter((c) => {
          const [kind, target] = c.split(":");
          return kind === "person" && s.actors[target].place === s.actors[id].place;
        });
        expect(here, id).toEqual([]);
      }
  });

  it("plans no want past a ship it cannot board", () => {
    const s = lifeWorld();
    const api = wantAPI(s);
    let shipBound = 0;
    for (const id of residents(s).filter((r) => wanders(s, r))) {
      const ashore = walk(s, id, false);
      if (walk(s, id, true).length > ashore.length) shipBound++;
      expect(api.reachable(id), id).toEqual(ashore);
    }
    expect(shipBound).toBeGreaterThan(0);
  });

  it("walks toward no person or item not yet in play", () => {
    let s = reload(createWorld({ seed: 1, packScopes: { "greek-drama": "full" } }));
    const chased = new Set();
    for (let turn = 0; turn < 2 * DAY_TURNS; turn++) {
      const before = Object.fromEntries(
        residents(s).map((id) => [id, [s.actors[id].place, s.actors[id].want]]),
      );
      s = wait(s);
      for (const [id, [place, want]] of Object.entries(before))
        if (
          want && want.kind !== "place" &&
          !entityActive(s, want.target) &&
          s.actors[id].place !== place &&
          s.actors[id].place !== homeOf(id, s)
        )
          chased.add(`${id} -> ${want.target}`);
    }
    expect([...chased]).toEqual([]);
  });
});
