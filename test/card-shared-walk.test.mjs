import { describe, expect, it } from "vitest";
import { createWorld, legalActions, validateWorld, wantAPI } from "../v2/card-game/world.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { guardAuthority } from "../v2/card-game/guard-shields.mjs";
import { playerQuestCards, questCaption } from "../v2/card-game/quest-card.mjs";
import { questStep } from "../v2/card-game/quest-step.mjs";
import { reviseStalledWants, STALL_TURNS, settleWants, wantMet } from "../v2/card-game/want.mjs";
import { wantPlace } from "../v2/card-game/world/resident-life.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";
import { handOver } from "./helpers/greek-objects.mjs";

const neighbor = "greek-market-neighbor", bread = "greek-bread";
const agora = "greek-athens", avenue = "greek-civic-avenue", fork = "greek-city-road-fork";
const lane = "greek-road-potters-lane", stair = "greek-road-assembly-stair";
const gate = "greek-north-gate", guard = "greek-theban-guard";
const hill = "greek-assembly", house = "greek-demos-house";
const card = s => playerQuestCards(s).find(c => c.ritual === "walk");
const walk = (s, destination) => act(s, { kind: "accompany", target: neighbor, destination });
const eat = { kind: "eat", target: neighbor, item: bread };
function market() {
  const s = createWorld({ seed: 5 });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.packs["greek-drama"].met[neighbor] = 0;
  s.actors.vale.place = agora;
  return s;
}
const start = () => walk(walk(handOver(market(), bread), lane), avenue);

describe("the Agora Neighbor's walk", () => {
  it("keeps an ordinary trip ordinary without bread or without the resident's desire", () => {
    const s = market();
    s.actors[neighbor].trust.vale = 2;
    expect(card(walk(s, lane))).toBeUndefined();
    s.actors[neighbor].want = null;
    expect(card(walk(handOver(s, bread), lane))).toBeUndefined();
  });

  it("offers the walk on Talk and starts it only on accepted travel", () => {
    const s = handOver(market(), bread);
    expect(card(s)).toBeUndefined();
    const heard = act(s, { kind: "talk", target: neighbor });
    expect(questCaption(card(heard))).toMatch(/Potters’ Lane.*share.*[Bb]read/);
    expect(heard.actors[neighbor].want.walk).toBeUndefined();
    expect(questStep(heard, card(heard), false)?.action).toMatchObject({
      kind: "accompany", target: neighbor, destination: lane,
    });
    expect(card(walk(heard, lane)).visited).toBe(1);
  });

  it("offers one leg at a time, respects the gate, and credits only the shared meal", () => {
    lifeFor(true);
    let s = reload(start());
    expect(questCaption(card(s))).toContain("City Road Fork");
    expect(questCaption(card(s), true)).not.toContain("City Road Fork");
    for (const stop of [fork, gate, stair, hill, house]) {
      expect(wantPlace(s, neighbor)).toBe(stop);
      expect(card(s).step.at).toBe(stop);
      if (stop === stair) {
        expect(questStep(s, card(s), false)).toBeNull();
        s.actors[guardAuthority(s, guard)].trust.vale = 1;
        s = act(s, { kind: "talk", target: guard });
      }
      const step = questStep(s, card(s), false);
      expect(step?.action).toMatchObject({ kind: "accompany", target: neighbor, destination: stop });
      s = reload(act(s, { key: step.action.key }));
      expect(s.actors[neighbor].place).toBe(stop);
      expect(s.actors[neighbor].xp).toBe(0);
      expect(s.actors.vale.arcana?.questCount ?? 0).toBe(0);
    }
    expect(card(s).step).toEqual({ verb: "eat", with: neighbor, at: house });
    const guest = "greek-elder";
    s.actors[guest].place = house;
    s.actors[guest].trust.vale = 1;
    const away = structuredClone(s);
    away.actors[neighbor].place = hill;
    const without = act(away, { key: cardPlay(away, [bread]).action.key });
    expect(without.actors[neighbor].xp).toBe(0);
    expect(without.actors.vale.arcana?.questCount ?? 0).toBe(0);
    expect(act(s, eat).actors[neighbor].xp).toBe(1);
    const foodCard = cardPlay(s, [bread]).action;
    expect(questStep(s, card(s), false)?.action?.key).toBe(foodCard.key);
    s = reload(act(s, { key: foodCard.key }));
    const meal = s.log.findLast(e => e.verb === "eat");
    expect(meal.sharedWithIds).toEqual(expect.arrayContaining([neighbor, guest]));
    expect(card(s)).toBeUndefined();
    expect(s.items[bread].holder).not.toBe("vale");
    expect(s.actors.vale.arcana.questCount).toBe(1);
    expect(s.actors[neighbor].trust.vale).toBe(1);
    expect(s.log.filter(e => e.actorId === neighbor && e.verb === "want_met")).toHaveLength(1);
  });

  it.each(["vale", neighbor])("recovers after early bread when %s hosts with cheese", (host) => {
    lifeFor(true);
    const cheese = "greek-agora-cheese";
    let s = handOver(market(), bread);
    s.actors[guardAuthority(s, guard)].trust.vale = 1;
    s = act(s, { kind: "talk", target: neighbor });
    s = walk(walk(s, lane), avenue);
    s = reload(act(s, { key: cardPlay(s, [bread]).action.key }));
    expect(questCaption(card(s))).toMatch(/City Road Fork.*2\/7.*[Ss]hare.*food.*House of Demos/);
    expect(questCaption(card(s), true)).not.toMatch(/City Road Fork|House of Demos|Agora Neighbor/);
    expect(card(s).visited).toBe(2);
    s = act(s, { kind: "move", target: lane });
    s = act(s, { kind: "move", target: agora });
    s = act(s, { kind: "take", item: cheese });
    s = act(s, { kind: "move", target: lane });
    s = act(s, { kind: "move", target: avenue });
    expect(card(s).visited).toBe(2);
    if (host === neighbor) s = act(s, { key: cardPlay(s, [cheese, neighbor]).action.key });
    expect(s.items[cheese].holder).toBe(host);
    for (const stop of [fork, gate, stair, hill, house]) {
      if (stop === stair) s = act(s, { kind: "talk", target: guard });
      s = walk(s, stop);
    }
    s = reload(s);
    expect(card(s)).toMatchObject({ visited: 7, target: cheese });
    expect(questCaption(card(s))).toMatch(/Share.*food.*Agora Neighbor.*House of Demos/);
    expect(wantMet(s, neighbor, null, { ...eat, item: "greek-wine-skin", actor: "vale", accepted: true })).toBe(false);
    const next = questStep(s, card(s), false)?.action;
    expect(next?.kind).toBe(host === neighbor ? "wait" : "eat");
    expect(s.actors.vale.arcana?.questCount ?? 0).toBe(0);
    s = reload(act(s, { key: next.key }));
    expect(s.log.findLast(e => e.verb === "eat")).toMatchObject({ actorId: host, itemId: cheese });
    expect(s.log.filter(e => e.verb === "want_met" && [neighbor, "vale"].includes(e.actorId))
      .map(e => e.wantMet.target)).toEqual([cheese, cheese]);
    expect(card(s)).toBeUndefined();
    expect(s.actors[neighbor].xp).toBe(1);
    expect(s.actors.vale.arcana.questCount).toBe(1);
  });

  it("remembers a detour and counts only shared stops in order, even if arrivals are separate", () => {
    lifeFor(false);
    let s = reload(walk(walk(start(), lane), agora));
    expect(card(s).step.at).toBe(fork);
    s = walk(walk(s, lane), avenue);
    expect(card(s).visited).toBe(2);
    s.actors.vale.place = fork;
    settleWants(s, ["vale"], wantAPI(s));
    expect(s.actors[neighbor].place).toBe(avenue);
    expect(card(s).visited).toBe(2);
    s.actors[neighbor].place = fork;
    settleWants(s, [neighbor], wantAPI(s));
    s = reload(s);
    expect(card(s).step.at).toBe(gate);
    s.actors[neighbor].place = gate;
    const step = questStep(s, card(s), false);
    expect(step.action).toMatchObject({ kind: "move", target: gate });
    s = act(s, { key: step.action.key });
    expect(card(s).step.at).toBe(stair);
  });

  it("keeps a walk open beyond the stall limit", () => {
    const s = start();
    s.turn += STALL_TURNS * 2;
    reviseStalledWants(s, [neighbor], wantAPI(s));
    expect(card(s).step.at).toBe(fork);
  });

  it("cannot skip a visit, claim an early meal, or turn the walk into blanket consent", () => {
    const s = start();
    expect(legalActions(s).some(a => a.kind === "eat" && a.target === neighbor)).toBe(true);
    expect(act(s, eat).items[bread].holder).toBe("vale");
    s.actors.vale.place = s.actors[neighbor].place = house;
    settleWants(s, ["vale", neighbor], wantAPI(s));
    expect(card(s).step.at).toBe(fork);
    expect(wantMet(s, neighbor, null, { ...eat, actor: "vale", accepted: true })).toBe(false);
    expect(act(s, eat).items[bread].holder).toBe("vale");
    s.actors[neighbor].trust.vale = 1;
    const early = act(s, { key: cardPlay(s, [bread]).action.key });
    expect(early.log.findLast(e => e.verb === "eat").sharedWithIds).toContain(neighbor);
    expect(early.actors[neighbor].xp).toBe(0);
    expect(early.actors.vale.arcana?.questCount ?? 0).toBe(0);
    s.actors[neighbor].want.walk = 99;
    expect(() => validateWorld(s)).toThrow();
  });
});
