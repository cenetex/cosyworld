import { describe, expect, it } from "vitest";
import {
  createWorld,
  exits,
  knownActors,
  willingToGive,
} from "../v2/card-game/world.mjs";
import { DAY_TURNS } from "../v2/card-game/resident-home.mjs";
import { OFFSTAGE_TURNS } from "../v2/card-game/world/offstage.mjs";
import { STALL_TURNS } from "../v2/card-game/want.mjs";
import { freeToRoam, lifeWorld, reload, wait } from "./helpers/world-life.mjs";

const DUSK = DAY_TURNS + DAY_TURNS / 2;
const JAR = "greek-water-jar";
const BAKER = "greek-baker";
const ELDER = "greek-elder";
const want = (s, kind, target) => ({
  kind,
  target,
  since: s.turn,
  refusals: 0,
});

function unmetPair(seed, setup) {
  const s = createWorld({ opening: true, seed });
  s.turn = s.revision = DUSK - 1;
  s.items[JAR].holder = ELDER;
  s.actors[BAKER].place = "greek-well";
  s.actors[BAKER].want = want(s, "item", JAR);
  setup?.(s);
  return reload(s);
}

function bakerSlot(s) {
  const boundary = wait(s);
  const index = boundary.offstageSchedule.ids.indexOf(BAKER);
  expect(index).toBeGreaterThanOrEqual(0);
  const offset = index % OFFSTAGE_TURNS;
  const before = offset ? wait(reload(boundary), offset - 1) : s;
  return { before, after: offset ? wait(before) : boundary };
}

describe("residents play after dawn and dusk where no player is", () => {
  it("walks a roaming resident to its want one step at a time", () => {
    let s = lifeWorld({ turn: 2 * DAY_TURNS - 1, place: "greek-harbor" });
    const goal = want(s, "place", "greek-courtyard");
    s.actors["greek-creon"].want = goal;
    s = freeToRoam(reload(s), "greek-creon");
    const path = [s.actors["greek-creon"].place];
    while (s.turn - goal.since < STALL_TURNS && path.at(-1) !== "greek-courtyard") {
      expect(s.actors["greek-creon"].want).toEqual(goal);
      const before = s;
      s = wait(s);
      const here = s.actors["greek-creon"].place;
      if (here === path.at(-1)) continue;
      expect(exits(before, path.at(-1), "greek-creon")).toContain(here);
      path.push(here);
    }
    expect(path.at(-1)).toBe("greek-courtyard");
    expect(path.length).toBeGreaterThan(2);
    expect(s.turn - goal.since).toBeLessThan(STALL_TURNS);
  });

  it("asks a resident the player has not met, and the usual rules decide", () => {
    for (const keeps of [false, true]) {
      const s = unmetPair(7, (w) => {
        if (keeps) w.actors[ELDER].want = want(w, "item", JAR);
      });
      expect(knownActors(s)).not.toContain(ELDER);
      const gives = willingToGive(s, ELDER, JAR, BAKER);
      expect(gives).toBe(!keeps);
      const { before, after } = bakerSlot(s);
      expect(before.items[JAR].holder).toBe(ELDER);
      expect(before.actors[BAKER].want?.refusals).toBe(0);
      expect(after.items[JAR].holder).toBe(gives ? BAKER : ELDER);
      if (!gives) expect(after.actors[BAKER].want.refusals).toBe(1);
      else {
        expect(after.actors[BAKER].xp).toBe(before.actors[BAKER].xp + 1);
        expect(wait(after).actors[BAKER].xp).toBe(after.actors[BAKER].xp);
      }
    }
  });

  it("writes no log line for a play nobody sees", () => {
    const s = unmetPair(7);
    const { after } = bakerSlot(s);
    expect(after.items[JAR].holder).toBe(BAKER);
    const fresh = after.log.filter((e) => e.seq > s.eventSeq);
    expect(fresh.some((e) => e.actorId === BAKER)).toBe(false);
    expect(fresh.some((e) => e.locationId === "greek-well")).toBe(false);
  });

  it("skips an offscreen resident when another player is in the room at its slot", () => {
    let s = wait(unmetPair(7));
    const offset = s.offstageSchedule.ids.indexOf(BAKER) % OFFSTAGE_TURNS;
    expect(offset).toBeGreaterThan(0);
    s.sharedVersion = 1;
    s.controlledActors = s.presentActors = ["vale", "mara"];
    s.actors.mara.place = s.actors[BAKER].place;
    s = wait(reload(s), offset);
    expect(s.items[JAR].holder).toBe(ELDER);
  });

  it.each([false, true])("delivers the Writ to Creon offscreen with a scheduled slot (%s)", (scheduled) => {
    const s = lifeWorld({ seed: 13, turn: scheduled ? 24 : 8 });
    s.actors["greek-guard"].place = s.actors["greek-creon"].place = "greek-gate";
    s.items["greek-creon-writ"].holder = "greek-guard";
    if (scheduled) {
      s.offstageSchedule = { at: 24, ids: ["greek-creon", "greek-guard"] };
      s.peaceUntil["greek-guard"] = 26;
    }
    const after = wait(reload(s));
    expect(after.turn).toBe(s.turn + 1);
    expect(after.items["greek-creon-writ"].holder).toBe("greek-creon");
    expect(after.log.some((e) => e.seq > s.eventSeq && e.actorId === "greek-guard")).toBe(false);
  });

  it("keeps the boundary plan for watches, then resumes immediate handoffs", () => {
    const s = lifeWorld({ seed: 13, turn: 23 });
    s.actors["greek-guard"].place = s.actors["greek-creon"].place = "greek-gate";
    s.items["greek-creon-writ"].holder = "greek-guard";
    s.peaceUntil["greek-guard"] = 26;
    const boundary = wait(reload(s));
    expect(boundary.items["greek-creon-writ"].holder).toBe("greek-guard");
    expect(boundary.offstageSchedule.ids).not.toContain("greek-guard");
    expect(wait(boundary).items["greek-creon-writ"].holder).toBe("greek-creon");
  });

  it("preserves slot order after a form change and drops an expired schedule on reload", () => {
    const s = wait(unmetPair(7));
    const ids = s.offstageSchedule.ids;
    [ids[0], ids[1]] = [ids[1], ids[0]];
    expect(reload(s).offstageSchedule.ids).toEqual(ids);
    s.turn += OFFSTAGE_TURNS;
    s.revision += OFFSTAGE_TURNS;
    expect(reload(s).offstageSchedule).toBeUndefined();
  });

  it("gives the same world from the same seed and plays", () => {
    const run = () => wait(unmetPair(11), DAY_TURNS + 2);
    expect(run()).toEqual(run());
  });
});
