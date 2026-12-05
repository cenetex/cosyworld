import { describe, expect, it } from "vitest";
import { exits } from "../v2/card-game/world.mjs";
import { transportPlace } from "../v2/card-game/pack-transport.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";
import { homeOf, wanders } from "../v2/card-game/resident-home.mjs";
import { stagedWants } from "../v2/card-game/want-talk.mjs";
import { HOME_STAY_SPREAD, HOME_STAY_TURNS, STAY_SPREAD, STAY_TURNS } from "../v2/card-game/world/dwell.mjs";
import { lifeWorld, wait } from "./helpers/world-life.mjs";

const goTo = (s, id, place) => {
  s.actors[id].want = { kind: "place", target: place, since: s.turn, refusals: 0 };
  return wait(s);
};
function pick(s) {
  for (const id of Object.keys(s.actors).sort()) {
    const home = homeOf(id, s);
    if (!wanders(s, id) || !entityActive(s, id) || s.actors[id].place !== home) continue;
    if (stagedWants(s, id).length) continue;
    const next = exits(s, home, id).find(
      (p) => !transportPlace(p) && p !== s.actors.vale.place && exits(s, p, id).includes(home),
    );
    if (next) return { id, home, next };
  }
  throw new Error("no roamer with a two-way door at home");
}

describe("a roamer stays where it goes", () => {
  it("stays two to four days away, sleeps there, then walks home and stays home", () => {
    let s = lifeWorld();
    const { id, home, next } = pick(s);
    s.actors[id].stay = { at: home, until: s.turn };
    for (let i = 0; i < 24 && s.actors[id].place !== next; i++) s = goTo(s, id, next);
    expect(s.actors[id].place).toBe(next);
    const until = s.actors[id].stay.until;
    expect(until - s.turn).toBeGreaterThanOrEqual(STAY_TURNS - 1);
    expect(until - s.turn).toBeLessThan(STAY_TURNS + STAY_SPREAD);
    let slept = false;
    while (s.turn < until - 1) {
      s = goTo(s, id, home);
      expect(s.actors[id].place).toBe(next);
      slept ||= s.actors[id].sleeping?.place === next;
    }
    expect(slept).toBe(true);
    const far = exits(s, home, id).find((p) => p !== next) ?? next;
    for (let i = 0; i < 96 && s.actors[id].place !== home; i++) s = goTo(s, id, far);
    expect(s.actors[id].place).toBe(home);
    const rest = s.actors[id].stay.until - s.turn;
    expect(rest).toBeGreaterThanOrEqual(HOME_STAY_TURNS - 1);
    expect(rest).toBeLessThan(HOME_STAY_TURNS + HOME_STAY_SPREAD);
    for (let i = 0; i < HOME_STAY_TURNS - 2; i++) {
      s = goTo(s, id, far);
      expect(s.actors[id].place).toBe(home);
    }
  });
});
