import { describe, expect, it } from "vitest";
import { legalActions } from "../v2/card-game/world.mjs";
import { levelOf, rankXp } from "../v2/card-game/want.mjs";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { playGreek } from "./helpers/open-door.mjs";
import { ajaxCamp, ajaxDead, ajaxGrave } from "./helpers/greek-ajax.mjs";

const ajax = "greek-ajax";
const toLevel = (world, level) => {
  const next = structuredClone(world);
  next.actors[ajax].xp = rankXp(rankOf(level));
  return next;
};

describe("Ajax, fated at his next tier", () => {
  it("starts alive and sane, with no fate card", () => {
    const world = ajaxCamp();
    const a = world.actors[ajax];
    expect(a.place).toBe("greek-ajax-household");
    expect(a.fate).toBeUndefined();
    expect(a.curses).toBeUndefined();
    expect(a.doom).toBeUndefined();
    expect(levelOf(world, ajax)).toBe(11);
    const later = playGreek(toLevel(world, 14), "wait");
    expect(later.actors[ajax].curses).toBeUndefined();
  });

  it("takes the Mad and Death cards when he reaches the epic tier", () => {
    const world = playGreek(toLevel(ajaxCamp(), 15), "wait");
    const a = world.actors[ajax];
    expect(levelOf(world, ajax)).toBe(15);
    expect(Object.keys(a.curses).sort()).toEqual(["death", "mad"]);
    expect(a.doom).toMatchObject({ by: ajax, turn: world.turn });
    const most = Math.max(...Object.values(a.trust));
    expect(a.want).toMatchObject({ kind: "person", step: { verb: "attack" } });
    expect(a.trust[a.want.target]).toBe(most);
    expect(a.form).toBe(0);
  });

  it("buries Ajax only once he is a shade", () => {
    const alive = structuredClone(ajaxGrave("public"));
    delete alive.actors[ajax].fate;
    const bury = (w) => legalActions(w).find((a) => a.kind === "bury" && a.target === ajax);
    expect(bury(alive)).toBeUndefined();
    const dead = ajaxDead(alive);
    expect(bury(dead)?.choiceId).toBe("greek-ajax-bury-public");
    const done = playGreek(dead, "bury", { choiceId: "greek-ajax-bury-public" });
    expect(done.actors[ajax].fate.state).toBe("grave");
    expect(done.ajaxGrave).toEqual({ fareBy: null, boarded: false, waterBy: null, breadBy: null });
  });
});
