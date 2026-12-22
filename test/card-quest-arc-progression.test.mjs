import { expect, it } from "vitest";
import { isNight } from "../v2/card-game/level-tiers.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";
import { arcanaLevel, MAX_QUESTS } from "../v2/card-game/world/arcana-record.mjs";
import { beginHistory } from "../v2/card-game/world/history.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { questPlan } from "../v2/card-game/world/quest-plan.mjs";
import { routeBetween } from "../v2/card-game/world/routing.mjs";
import { reload } from "./helpers/play.mjs";

const seat = { actor: "vale", claimed: ["vale"], present: ["vale"] };
const greek = place => "greek-" + place;
const road = [
  "cithaeron-shrine", "seven-gates", "road-oeta-pass", "trachis", "oeta", "delphi",
  "road-sacred-way", "civic-avenue", "city-road-fork", "civic-avenue", "road-potters-lane", "athens",
  "acropolis", "festival", "acropolis", "areopagus", "acropolis", "athens",
  "road-athens-eleusis", "eleusis", "eleusis-lower-precinct", "road-barley-track", "attic-farm",
  "wine-press", "olive-press", "wine-press", "road-market-track", "acharnae", "road-market-track",
  "wine-press", "attic-farm",
  "road-barley-track", "eleusis-lower-precinct", "eleusis", "road-cithaeron-eleusis", "cithaeron-shrine",
].map(greek);

function start() {
  const world = beginHistory(createWorld({ opening: false, seed: 17 }));
  const vale = world.actors.vale;
  vale.place = road[0];
  vale.visited.push(vale.place);
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors["greek-creon"].trust.vale = 2;
  const tierTarots = { 3: "arcanum-0", 6: "arcanum-1", 11: "arcanum-2", 15: "arcanum-3", 19: "arcanum-4" };
  vale.arcana = {
    proved: [], did: [], questCount: 210, readings: 5, level: 5, tierTarots,
    cards: Object.fromEntries(Object.values(tierTarots).map(id => [id, 1])),
  };
  return dispatchShared({ op: "create", ...seat, save: encodeSave(world) });
}

it("earns all 21 seals and sleeps for the final level without dealing a tarot", () => {
  let game = start();
  const vale = () => game.world.actors.vale;
  const quest = () => levelQuest(game.world, "vale");
  const level = () => arcanaLevel(game.world, "vale");
  const checkpoint = () => {
    const before = quest();
    game = { ...game, world: reload(game.world) };
    expect(quest()).toEqual(before);
  };
  const available = (kind, target, sleep = false) => game.actions.find(a =>
    a.kind === kind && (!target || a.target === target) && !a.guards && Boolean(a.sleep) === sleep);
  const act = (kind, target, sleep) => {
    const action = available(kind, target, sleep);
    expect(action, [game.world.turn, vale().place, kind, target].join(" ")).toBeDefined();
    const request = { op: "play", ...seat, revision: game.world.revision, action: action.key };
    game = dispatchShared({ ...request, world: game.world });
    expect(game.ok, game.error).toBe(true);
    return request;
  };
  const walk = to => act("move", to);

  expect(level()).toBe(20);
  expect(quest()).toMatchObject({ level: 21, required: 21, phase: "helping", seals: 0, receipts: [] });
  const issuers = new Set();
  for (let i = 0; i < road.length - 1; i++) {
    const here = road[i], next = road[i + 1];
    if (!issuers.has(here)) {
      while (isNight(game.world) && !available("assist", here)) act("wait");
      const turn = game.world.turn;
      act("assist", here);
      expect(game.world.turn).toBe(turn);
      expect(quest().assist).toMatchObject({ kind: "route", source: here });
      const visited = new Set(vale().visited), steps = new Set();
      while (!quest().assist.discovery) {
        expect(steps.has(vale().place)).toBe(false);
        steps.add(vale().place);
        const plan = questPlan(game.world, "vale", game.actions);
        expect(plan.action?.kind, `${here} via ${vale().place}: ${plan.hint}`).toBe("move");
        walk(plan.action.target);
        expect(quest()).toMatchObject({ phase: "helping", seals: issuers.size, locked: true });
      }
      expect(visited.has(quest().assist.discovery)).toBe(false);
      if (issuers.size === 20) checkpoint();
      for (const place of routeBetween(game.world, vale().place, here, "vale").slice(1)) walk(place);
      issuers.add(here);
      expect(quest()).toMatchObject({ seals: issuers.size, assist: null });
      expect(available("assist", here)).toBeUndefined();
      expect(vale().arcana.questCount).toBe(210 + issuers.size);
      expect(level()).toBe(20);
      if (issuers.size === 21) break;
    }
    walk(next);
  }
  checkpoint();
  expect(quest()).toMatchObject({ phase: "personal", seals: 21, locked: false });
  expect(quest().pendingRest).toBeUndefined();
  expect(vale().arcana.spread?.length ?? 0).toBe(0);
  const { receipts, personal, root } = quest();
  expect(receipts.map(r => r.source)).toEqual([...issuers]);
  expect(new Set(receipts.map(r => r.discovery)).size).toBe(21);
  expect(new Set(receipts.map(r => r.terms)).size).toBe(21);
  expect(new Set(receipts.map(r => r.eventId)).size).toBe(21);
  expect(personal.want).toEqual(root);
  expect(root.kind).toBe("place");
  expect(receipts.find(r => r.eventId === personal.eventId)).toMatchObject({ place: root.target });
  expect(root.target).not.toBe(vale().place);
  const travel = target => {
    let path;
    while (!(path = routeBetween(game.world, vale().place, target, "vale")) && isNight(game.world)) act("wait");
    for (const place of path.slice(1)) {
      while (isNight(game.world) && !available("move", place)) act("wait");
      walk(place);
    }
  };
  travel(root.target);
  checkpoint();
  expect(quest()).toMatchObject({ phase: "rest", pendingRest: true, seals: 21 });
  expect(level()).toBe(20);

  travel(road[0]);
  for (const place of ["cithaeron", "battlefield", "gate", "courtyard", "well", "road-theban-stair", "palace", "sanctuary"].map(greek)) {
    while (isNight(game.world) && !available("move", place)) act("wait");
    if (!available("move", place) && available("talk", "greek-guard")) act("talk", "greek-guard");
    walk(place);
  }
  expect(quest()).toMatchObject({ phase: "rest", pendingRest: true, atGoal: true });
  expect(level()).toBe(20);
  expect(vale().arcana.questCount).toBe(MAX_QUESTS);
  if (!available("wait", null, true)) act("wait");
  const sleep = act("wait", null, true);
  checkpoint();
  expect(level()).toBe(21);
  expect(quest()).toBeNull();
  expect(vale().lastArc).toMatchObject({ version: 2, level: 21, receipts, completedAt: game.world.revision });
  const replay = dispatchShared({ ...sleep, world: game.world });
  expect(replay.ok).toBe(false);
  expect(replay.world.actors.vale.lastArc).toEqual(vale().lastArc);
  expect(game.world.log.filter(e => e.actorId === "vale" && e.levelUp)).toHaveLength(1);
  expect(vale().arcana.spread ?? []).toEqual([]);
  expect(Object.keys(vale().arcana.cards)).toHaveLength(5);
  expect(vale().arcana.questCount).toBe(231);
  expect(quest()).toBeNull();
  expect(available("assist")).toBeUndefined();
}, 180_000);
