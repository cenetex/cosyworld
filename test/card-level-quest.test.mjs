import { describe, expect, it } from "vitest";
import { createWorld, legalActions, validateWorld } from "../v2/card-game/world.mjs";
import { questTerms } from "../v2/card-game/want.mjs";
import { assistOffers, levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { arcanaLevel, MAX_QUESTS, STARTER } from "../v2/card-game/world/arcana-record.mjs";
import { bodiesAt } from "../v2/card-game/world/resident-life.mjs";
import { nearestRoute } from "../v2/card-game/world/routing.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

function atPond(questCount = 3) {
  const s = createWorld({ opening: false, seed: 17 });
  const player = s.actors.vale;
  player.place = "pond";
  player.visited = [...new Set([...player.visited, "pond"])];
  s.actors.moth.trust.vale = 1;
  player.arcana = { proved: [], did: [], questCount, readings: 0 };
  s.items.oil.holder = "vale";
  return s;
}
const assist = (s, target) => act(s, { kind: "assist", target });
const walk = (s, target) => act(s, { kind: "move", target, item: null });
const station = "station";

describe("one level quest per traveler", () => {
  it("picks rest stops by distance then preference, even when the exits are reversed", () => {
    const state = atPond();
    const paths = { pond: ["east", "west"], east: ["far"], west: ["pond"] };
    const choose = (...targets) => nearestRoute(state, "pond", targets, "vale",
      (world, place, actor) => {
        expect(world.actors[actor].place).toBe(place);
        return paths[place] ?? [];
      });
    expect(choose("far", "west", "east")).toEqual(["pond", "west"]);
    expect(choose("far", "east", "west")).toEqual(["pond", "east"]);
    expect(choose("far")).toEqual(["pond", "east", "far"]);
    expect(choose("far", "pond")).toEqual(["pond"]);
    expect(choose("unreachable")).toBeUndefined();
    expect(state.actors.vale.place).toBe("pond");
  });

  it("counts the selected assist", () => {
    const s = atPond();
    expect(levelQuest(s)).toMatchObject({ level: 3, locked: true, seals: 0, required: 3 });
    const helping = assist(s, "oil");
    expect(helping.turn).toBe(s.turn);
    expect(assistOffers(helping)).toEqual([]);
    const home = reload(walk(helping, station));
    expect(levelQuest(home)).toMatchObject({
      root: { kind: "connect" }, atGoal: false, locked: true, seals: 1, assist: null,
    });
    const again = act(home, "wait");
    expect(levelQuest(again).seals).toBe(1);
    const paused = reload(act(assist(again, station), "unassist"));
    expect(paused.turn).toBe(again.turn);
    expect(levelQuest(paused)).toEqual(levelQuest(again));
    const back = walk(paused, "behind-station");
    expect(levelQuest(back).seals).toBe(1);
    expect(assistOffers(back).some(o => o.source === "oil")).toBe(false);
  });

  it("retires the old Harbor goal without losing progress toward a sanctuary rest", () => {
    const s = createWorld({ opening: false, seed: 17 }), a = s.actors.vale;
    a.place = "greek-harbor";
    a.visited.push(a.place);
    s.items.lamp.holder = "vale";
    s.actors.moth.trust.vale = 1;
    a.arcana = { proved: [], did: [], questCount: 13, readings: 0 };
    a.levelQuest = { level: 5, since: 0, target: a.place, arrived: true, earned: [] };
    const road = "greek-road-thebes";
    const away = reload(walk(reload(s), road));
    expect(levelQuest(away)).toMatchObject({ atGoal: false, locked: true });
    const out = walk(assist(away, road), "greek-courtyard");
    const back = reload(walk(out, road));
    expect(levelQuest(back)).toMatchObject({
      level: 5, pendingRest: true, root: { target: "greek-sanctuary" }, locked: false, seals: 4,
    });
    const pending = reload(act(back, "wait"));
    expect(levelQuest(pending)).toMatchObject({ level: 5, pendingRest: true });
    expect(levelQuest(pending).arrived).toBeUndefined();
    expect(arcanaLevel(pending, "vale")).toBe(4);
  });

  it("credits one return per issuer and level, never at pickup, on departure or by waiting", () => {
    const home = walk(atPond(), station);
    const taken = reload(assist(home, station));
    const want = { kind: "place", target: station, from: "quest:place:station" };
    const pending = { seals: 0, locked: true, assist: { kind: "route", source: station, want } };
    expect(levelQuest(taken)).toMatchObject(pending);
    const waited = act(taken, "wait");
    expect(levelQuest(waited)).toMatchObject(pending);
    const away = reload(walk(waited, "behind-station"));
    expect(levelQuest(away)).toMatchObject(pending);
    const back = reload(walk(act(away, "wait"), station));
    expect(levelQuest(back)).toMatchObject({ seals: 1, locked: true, assist: null });
    expect(back.actors.vale.levelQuest.earned).toEqual([questTerms(want)]);
    expect(assistOffers(back).some(o => o.source === station)).toBe(false);
    expect(levelQuest(act(back, "wait")).seals).toBe(1);
  });

  it("honors old outbound saves on return, including overlapping older receipts", () => {
    for (const overlap of [false, true]) {
      const s = assist(walk(atPond(overlap ? 4 : 3), station), station);
      const { level, since, target, earned: past, assist: selected } = s.actors.vale.levelQuest;
      s.actors.vale.levelQuest = { level, since, target, earned: past, assist: selected };
      const { earned, assist: route } = s.actors.vale.levelQuest;
      const receipt = questTerms(route.want);
      if (overlap) earned.push(receipt);
      route.want.target = "behind-station";
      const legacy = reload(s);
      expect(levelQuest(legacy).assist.want.target).toBe(station);
      const away = reload(walk(legacy, "behind-station"));
      expect(levelQuest(away).seals).toBe(earned.length);
      const back = reload(walk(away, station));
      expect(levelQuest(back)).toMatchObject({ seals: earned.length + 1, assist: null });
      expect(back.actors.vale.levelQuest.earned).toContain(receipt);
    }
  });

  it("finishes an old level II commitment on the old terms and starts III on the new terms", () => {
    const legacy = assist(atPond(1), "oil");
    legacy.actors.vale.levelQuest = {
      level: 2, since: 0, target: "attic", earned: [], assist: legacy.actors.vale.levelQuest.assist,
    };
    const open = reload(walk(reload(legacy), station));
    expect(arcanaLevel(open, "vale")).toBe(1);
    // The Empty station is itself a sanctuary, so the rest may happen here.
    expect(levelQuest(open)).toMatchObject({ level: 2, pendingRest: true, atGoal: true, locked: false, seals: 1 });
    expect(assistOffers(open)).toEqual([]);
    const away = reload(act(open, "wait"));
    expect(arcanaLevel(away, "vale")).toBe(1);
    away.sharedVersion = 1;
    away.actors.vale.place = "attic";
    away.actors.vale.visited.push("attic");
    const next = reload(act(act(away, "wait"), { sleep: true }));
    expect(levelQuest(next)).toMatchObject({ level: 3, seals: 0, required: 3, locked: true, phase: "helping" });
    expect(next.log.filter(e => e.levelUp)).toHaveLength(1);
  });

  it("holds level III for a fresh sanctuary sleep, even after sleeping on the road", () => {
    const s = atPond(5);
    s.sharedVersion = 1;
    const a = s.actors.vale;
    a.place = "greek-road-theban-stair";
    a.visited.push(a.place);
    a.levelQuest = { level: 3, since: 0, target: "greek-palace", earned: [] };
    const pending = reload(walk(s, "greek-palace"));
    expect(levelQuest(pending)).toMatchObject({
      level: 3, pendingRest: true, atGoal: false, root: { target: "greek-sanctuary" },
    });
    const onRoad = act(act(act(pending, "wait"), "wait"), { sleep: true });
    expect(onRoad.actors.vale.sleeping?.since).toBe(onRoad.turn);
    expect(arcanaLevel(onRoad, "vale")).toBe(2);
    onRoad.actors.vale.levelQuest.target = "attic";
    const arrived = reload(walk(onRoad, "greek-sanctuary"));
    expect(levelQuest(arrived)).toMatchObject({
      pendingRest: true, atGoal: true, root: { target: "greek-sanctuary" },
    });
    const waited = act(arrived, "wait");
    expect(waited.actors.vale.arcana.questCount).toBe(5);
    const rested = reload(act(waited, { sleep: true }));
    expect(arcanaLevel(rested, "vale")).toBe(3);
    expect(rested.log.filter(e => e.levelUp)).toHaveLength(1);
    expect(levelQuest(rested)).toMatchObject({ level: 4, locked: true });
  });

  it("keeps the sanctuary gate when blocked and ignores continuing sleep ticks", () => {
    const s = atPond(5);
    s.sharedVersion = 1;
    const a = s.actors.vale;
    a.levelQuest = { level: 3, since: 0, earned: [], target: "attic", pendingRest: true };
    // Camp behind the station, which is no sanctuary.
    const away = "behind-station";
    const camp = reload(walk(walk(s, station), away));
    expect(levelQuest(camp)).toMatchObject({ pendingRest: true, atGoal: false, root: { target: station } });
    camp.actors.vale.sleeping = { since: camp.turn, place: away, present: bodiesAt(camp, away) };
    const continued = act(camp, { sleep: true });
    expect(continued.actors.vale.sleeping?.since).toBe(camp.turn);
    expect(continued.actors.vale.arcana.questCount).toBe(5);
    expect(levelQuest(continued).pendingRest).toBe(true);
  });

  it("credits the owner and the selected helper when a known request is fulfilled", () => {
    let s = atPond();
    s.actors.moth.place = "pond";
    s.items.lamp.holder = "vale";
    s = act(s, { kind: "talk", target: "moth" });
    s.actors.moth.trust.vale = 2;
    s = reload(assist(s, "moth"));
    s = act(s, { kind: "give", target: "moth", item: "lamp" });
    expect(levelQuest(s)).toMatchObject({ seals: 1, locked: true, assist: null });
    expect(s.actors.moth.trust.vale).toBeGreaterThanOrEqual(2);
    expect(s.actors.moth.want?.target).not.toBe("lamp");
  });

  it("resumes partial progress from quest totals and older tarot saves", () => {
    const s = reload(atPond(4));
    expect(levelQuest(s)).toMatchObject({ level: 3, seals: 1, locked: true });
    s.actors.vale.arcana = { proved: [STARTER], did: [], level: 2, calls: 1 };
    const home = reload(walk(reload(assist(s, "oil")), station));
    expect(levelQuest(home)).toMatchObject({ level: 3, seals: 2, locked: false });
  });

  it("rejects false sources, destinations and duplicate receipts", () => {
    const s = assist(atPond(4), "oil");
    for (const edit of [
      r => { r.assist.source = "lamp"; },
      r => { r.assist.want.step.at = "pond"; },
      r => { r.target = "missing"; },
      r => { r.arrived = "yes"; },
      r => { r.earned = ["same", "same"]; },
      r => { r.pendingRest = true; },
    ]) {
      const copy = structuredClone(s);
      edit(copy.actors.vale.levelQuest);
      expect(() => validateWorld(copy)).toThrow(expect.objectContaining({ check: "actor:vale:level-quest" }));
    }
  });

  it("carries an old save through its last seal and stops at the level cap", () => {
    const penultimate = atPond(MAX_QUESTS - 2);
    penultimate.actors.vale.levelQuest = { level: 21, since: 0, target: station, earned: [] };
    expect(levelQuest(penultimate)).toMatchObject({ level: 21, seals: 19, required: 20 });
    const open = reload(walk(assist(penultimate, "oil"), station));
    expect(levelQuest(open)).toMatchObject({ locked: false, seals: 20 });
    const camp = reload(act(open, "wait"));
    expect(camp.actors.vale.arcana.questCount).toBe(MAX_QUESTS - 1);
    // The Empty station is itself a sanctuary, so the rest may happen here.
    expect(levelQuest(camp)).toMatchObject({ pendingRest: true, atGoal: true });
    camp.actors.vale.place = "attic";
    camp.actors.vale.visited.push("attic");
    const waited = act(camp, "wait");
    expect(levelQuest(waited).pendingRest).toBe(true);
    const s = reload(act(waited, { sleep: true }));
    expect(s.actors.vale.arcana.questCount).toBe(MAX_QUESTS);
    expect(levelQuest(s)).toBeNull();
    expect(legalActions(s).some(a => a.kind === "assist")).toBe(false);
  });
});
