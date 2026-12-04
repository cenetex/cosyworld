import { describe, expect, it } from "vitest";
import { exits } from "../v2/card-game/world.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { homeOf, wanders } from "../v2/card-game/resident-home.mjs";
import { lifeWorld, wait } from "./helpers/world-life.mjs";

function reachesHome(s, id) {
  const home = homeOf(id, s);
  const seen = new Set([s.actors[id].place]);
  for (const place of seen) {
    if (place === home) return true;
    for (const to of exits(s, place, id)) seen.add(to);
  }
  return false;
}
const roamers = (s) =>
  Object.keys(s.actors).filter(
    (id) => wanders(s, id) && entityActive(s, id) && entityActive(s, homeOf(id, s)) && reachesHome(s, id),
  );

describe("a roamer keeps its way home", () => {
  it("steps only where its home can still be reached", () => {
    let s = lifeWorld();
    const ids = roamers(s);
    expect(ids).toEqual(expect.arrayContaining(["skull", "greek-academy-socrates"]));
    for (let day = 0; day < 3; day++) {
      s = wait(s, 48);
      const lost = ids.filter((id) => entityActive(s, id) && !reachesHome(s, id));
      expect(lost).toEqual([]);
    }
  });
});
