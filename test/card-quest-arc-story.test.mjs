import { describe, expect, it } from "vitest";
import { settleHeldItems } from "../v2/card-game/held-item.mjs";
import { isNight, rankOf } from "../v2/card-game/level-tiers.mjs";
import { packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { arcMemories } from "../v2/card-game/world/arc-memory.mjs";
import { arcanaLevel } from "../v2/card-game/world/arcana-record.mjs";
import { settleForms } from "../v2/card-game/world/forms.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { routeBetween } from "../v2/card-game/world/routing.mjs";
import { act, reload } from "./helpers/play.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";

const farm = "greek-argive-farm", yard = "greek-argive-jury", shore = "greek-argos-sanctuary";
const corinth = "greek-corinth", sanctuary = "greek-sanctuary", tomb = "greek-argos-tomb";
const electra = "greek-electra-aeschylus", orestes = "greek-orestes-aeschylus";
const king = "greek-story-aeschylus-suppliant-women-first", leader = "greek-story-aeschylus-suppliant-women-second";
const cheese = "greek-agora-cheese", bread = "greek-bread", charcoal = "greek-hearth-charcoal";
const choices = s => s.packs["greek-drama"].choices;
const offering = s => choices(s)["greek-atreid-offering"];
const verdict = s => choices(s)["greek-story-aeschylus-suppliant-women-outcome"];
const memories = (s, id) => arcMemories(s, "vale").filter(m => m.id === id);
const talk = (s, target) => act(s, { kind: "talk", target });
const lanes = [[yard, shore, "greek-road-argos-mycenae"], [shore, corinth, "greek-road-argos-corinth"]];
const laneBetween = (s, to) => lanes.find(([a, b]) => [a, b].includes(to) && [a, b].includes(s.actors.vale.place))?.[2];
const step = (s, target) => act(s, { kind: "move", target, item: null });
const walk = (s, target) => {
  const lane = laneBetween(s, target);
  return step(lane ? step(s, lane) : s, target);
};
const wait = s => act(s, a => a.kind === "wait" && !a.sleep && !a.guards);
const help = (s, target) => act(s, { kind: "assist", target });
const bring = (s, destination) => act(s, { kind: "accompany", target: king, destination });
const escort = s => bring(bring(help(s, king), "greek-road-argos-mycenae"), yard);

function scene() {
  const s = createWorld({ seed: 7 });
  s.crossings["pond-greek-harbor"].discovered = true;
  const vale = s.actors.vale;
  vale.place = farm;
  vale.visited.push("pond", "greek-harbor", yard, farm);
  vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  for (const id of [electra, orestes, king, leader, "greek-creon", "greek-story-aristophanes-lysistrata-second"])
    s.actors[id].trust.vale = 2;
  s.items[cheese].holder = "vale";
  settleHeldItems(s);
  return s;
}

function farmhouse(selected, recipient) {
  const s = scene();
  const heard = talk(talk(s, electra), orestes);
  const selectedState = reload(help(heard, selected));
  expect(selectedState.turn).toBe(heard.turn);
  expect(levelQuest(selectedState)).toMatchObject({ level: 2, required: 2, seals: 0, assist: { source: selected } });
  const result = reload(act(selectedState, recipient
    ? { kind: "give", target: recipient, item: cheese }
    : { kind: "drop", item: cheese }));
  expect(choices(result)).not.toHaveProperty("greek-atreid-response");
  return result;
}

function hearAppeal(s) {
  return talk(walk(walk(s, yard), shore), king);
}

describe("the farmhouse and the shore", () => {
  it("credits only the traveler who set the shared table, even when both chose to help", () => {
    let world = scene();
    world.sharedVersion = 1;
    const players = ["vale", "mara"];
    const mara = world.actors.mara;
    mara.place = farm;
    mara.visited.push(farm);
    mara.arcana = structuredClone(world.actors.vale.arcana);
    world.actors[orestes].trust.mara = 2;
    function takeTurn(actor, kind, fields) {
      const request = { world, actor, claimed: players, present: players };
      const { actions } = dispatchShared({ ...request, op: "view" });
      const action = actions.find(a => a.kind === kind && Object.entries(fields).every(([k, v]) => a[k] === v));
      expect(action, `${actor} ${kind}`).toBeDefined();
      const result = dispatchShared({ ...request, op: "play", action, revision: world.revision });
      expect(result.ok, result.error).toBe(true);
      world = result.world;
    }
    takeTurn("mara", "talk", { target: orestes });
    takeTurn("mara", "assist", { target: orestes });
    takeTurn("vale", "talk", { target: electra });
    takeTurn("vale", "assist", { target: electra });
    takeTurn("vale", "drop", { item: cheese });
    expect(offering(world)).toBeUndefined();
    expect(choices(world)).not.toHaveProperty("greek-atreid-response");
    expect(world.actors.vale.levelQuest.receipts).toMatchObject([{ actor: "vale", source: electra }]);
    expect(world.actors.mara.levelQuest.assist).toBeUndefined();
    expect(world.actors.mara.levelQuest.receipts).toHaveLength(0);
    expect(memories(world, "farm-shared")).toHaveLength(1);
    expect(arcMemories(world, "mara").some(m => m.id === "farm-shared")).toBe(false);
  });

  it.each([true, false])("remembers the siblings' conversation only if Vale stays to witness it (stay %s)", stay => {
    const gift = farmhouse(orestes, electra);
    expect(offering(gift)).toBe("electra");
    expect(levelQuest(gift)).toMatchObject({ seals: 0, assist: null });
    expect(memories(gift, "farm-electra")).toMatchObject([{ source: electra, place: farm }]);
    expect(memories(gift, "farm-talk")).toHaveLength(0);

    const heard = hearAppeal(stay ? wait(gift) : gift);
    const conversation = heard.log.find(e => e.verb === "talk" && e.actorId === orestes && e.targetId === electra);
    expect(conversation?.locationId).toBe(farm);
    expect(conversation.witnesses.includes("vale")).toBe(stay);
    expect(memories(heard, "farm-talk")).toHaveLength(stay ? 1 : 0);
    expect(memories(heard, "farm-bread")).toHaveLength(stay ? 1 : 0);
    expect(levelQuest(heard).seals).toBe(0);

    const back = reload(walk(escort(heard), farm));
    expect(levelQuest(back)).toMatchObject({ seals: 1, assist: null });
    expect(back.items[bread].holder === farm).toBe(stay);
    expect(memories(back, "farm-return")).toHaveLength(1);
    expect(/bread/iu.test(memories(back, "farm-return")[0].text)).toBe(stay);
    expect(memories(back, "farm-talk")).toHaveLength(stay ? 1 : 0);
    expect(memories(back, "shore-escort")).toHaveLength(1);
    expect(memories(back, "shore-vote")).toHaveLength(0);
    expect(verdict(back)).toBeUndefined();
    expect(choices(back)).not.toHaveProperty("greek-atreid-response");
  });

  it("credits a shared table once and keeps the charcoal delivery distinct from a public answer", () => {
    const table = farmhouse(orestes, null);
    expect(offering(table)).toBeUndefined();
    expect(levelQuest(table)).toMatchObject({
      seals: 1, assist: null, receipts: [{ actor: "vale", source: orestes, place: farm }],
    });
    expect(memories(table, "farm-shared")).toMatchObject([{ source: farm }]);
    for (const id of ["farm-electra", "farm-orestes", "farm-talk"]) expect(memories(table, id)).toHaveLength(0);
    const opened = help(talk(hearAppeal(wait(table)), leader), leader);
    const picked = act(walk(opened, corinth), { kind: "take", item: charcoal });
    const carried = reload(walk(picked, shore));
    expect(levelQuest(carried)).toMatchObject({ seals: 1, assist: { source: leader } });
    expect(memories(carried, "shore-charcoal")).toHaveLength(0);

    const laid = reload(act(carried, { kind: "drop", item: charcoal }));
    expect(levelQuest(laid)).toMatchObject({ seals: 2, phase: "personal", assist: null });
    expect(verdict(laid)).toBeUndefined();
    expect(memories(laid, "shore-charcoal")).toHaveLength(1);
    expect(memories(laid, "shore-pledge")).toHaveLength(0);

    const answered = reload(talk(laid, leader));
    expect(verdict(answered)).toBe("second");
    expect(memories(answered, "shore-pledge")).toHaveLength(1);
    expect(memories(answered, "shore-vote")).toHaveLength(0);
    expect(levelQuest(answered).personal).toEqual(levelQuest(laid).personal);
    expect(levelQuest(answered).seals).toBe(2);
  });

  it("finds its personal destination in the first credited request when Vale changed course", () => {
    const helped = escort(hearAppeal(wait(farmhouse(orestes, electra))));
    const heard = talk(helped, king);
    expect(levelQuest(heard).seals).toBe(1);
    const away = walk(help(heard, yard), shore);
    expect(levelQuest(away).seals).toBe(1);
    const familiar = reload(walk(away, yard));
    expect(levelQuest(familiar)).toMatchObject({ seals: 1, assist: { kind: "route" } });
    const closed = reload(walk(walk(familiar, "greek-mycenae-palace"), yard));
    expect(levelQuest(closed)).toMatchObject({
      phase: "personal", seals: 2, personal: { source: king, want: { target: shore } },
      receipts: [{ source: king, start: shore, place: yard }, { source: yard, kind: "route" }],
    });
    const returned = walk(closed, shore);
    expect(levelQuest(returned)).toMatchObject({ phase: "rest", pendingRest: true, seals: 2 });
    expect(arcanaLevel(returned, "vale")).toBe(1);
    expect(memories(returned, "farm-electra")).toHaveLength(1);
  });

  it("allows Vale to leave before the vote, return in person and earn level II only on a fresh Sleep", () => {
    const farmDeed = farmhouse(electra, electra);
    const heard = hearAppeal(wait(farmDeed));
    expect(levelQuest(heard).seals).toBe(1);
    const delivered = reload(escort(heard));
    expect(memories(delivered, "shore-escort")).toHaveLength(1);
    expect(verdict(delivered)).toBeUndefined();
    expect(levelQuest(delivered)).toMatchObject({
      level: 2, seals: 2, phase: "personal",
      personal: { source: electra, want: { kind: "place", target: farm } },
      receipts: [{ source: electra, place: farm }, { source: king, start: shore, place: yard }],
    });
    const { personal, receipts } = levelQuest(delivered);
    expect(personal.eventId).toBe(receipts[0].eventId);
    expect(receipts[0].eventId).not.toBe(receipts[1].eventId);
    expect(delivered.actors.vale.arcana.questCount).toBe(3);
    expect(arcanaLevel(delivered, "vale")).toBe(1);
    const leave = reload(walk(delivered, farm));
    expect(levelQuest(leave)).toMatchObject({ phase: "rest", seals: 2, pendingRest: true });
    expect(verdict(leave)).toBeUndefined();
    expect(memories(leave, "shore-vote")).toHaveLength(0);
    expect(memories(leave, "farm-return")[0].text).not.toMatch(/citizens/iu);

    const voted = reload(talk(delivered, king));
    expect(verdict(voted)).toBe("first");
    expect(memories(voted, "shore-vote")).toHaveLength(1);
    expect(memories(voted, "shore-pledge")).toHaveLength(0);
    expect(levelQuest(voted).personal).toEqual(levelQuest(delivered).personal);
    let s = reload(walk(voted, farm));
    expect(memories(s, "farm-return")[0].text).toMatch(/citizens/iu);
    expect(memories(s, "farm-return")[0].text).toMatch(/Electra/u);
    expect(levelQuest(s)).toMatchObject({ phase: "rest", seals: 2, pendingRest: true });
    expect(arcanaLevel(s, "vale")).toBe(1);

    const path = routeBetween(s, farm, sanctuary, "vale", {});
    expect(path?.at(-1)).toBe(sanctuary);
    for (const place of path.slice(1)) {
      if (s.actors.vale.place === "greek-gate" &&
          !legalActions(s).some(a => a.kind === "move" && a.target === place))
        s = talk(s, "greek-guard");
      while (isNight(s) && !legalActions(s).some(a => a.kind === "move" && a.target === place))
        s = wait(s);
      s = walk(s, place);
    }
    const ready = reload(wait(s));
    expect(arcanaLevel(ready, "vale")).toBe(1);
    Object.assign(ready.actors["greek-baker"], { place: sanctuary,
      want: { kind: "place", target: "greek-palace", since: ready.turn, refusals: 0 } });
    const interrupted = reload(act(ready, { sleep: true }));
    expect(interrupted.actors.vale.sleeping).toBeUndefined();
    expect(arcanaLevel(interrupted, "vale")).toBe(1);
    expect(levelQuest(interrupted)).toMatchObject({ phase: "rest", pendingRest: true, seals: 2 });
    const rested = reload(act(interrupted, { sleep: true }));
    expect(rested.log.filter(e => e.levelUp && e.actorId === "vale").map(e => e.turn))
      .toEqual([interrupted.turn + 1]);
    expect(arcanaLevel(rested, "vale")).toBe(2);
    expect(rested.actors.vale.arcana.questCount).toBe(3);
    expect(rested.actors.vale.lastArc.receipts).toEqual(receipts);
    expect(levelQuest(rested)).toMatchObject({ level: 3, seals: 0, required: 3 });
    expect(memories(rested, "farm-electra")).toHaveLength(1);
    expect(memories(rested, "shore-vote")).toHaveLength(1);
  });

  it.each([
    [orestes, "orestes", "I gave Orestes the Cheese."],
    [electra, "electra", "I gave Electra the Cheese."],
    [null, undefined, "I set the Cheese between Electra and Orestes."],
  ])("records who got the Cheese and waits for an actual tomb Talk to record testimony (%s)", (recipient, expected, text) => {
    const meal = farmhouse(recipient ?? electra, recipient);
    expect(offering(meal)).toBe(expected);
    expect(arcMemories(meal)).toMatchObject([{
      id: "farm-" + (expected ?? "shared"), source: recipient ?? farm, place: farm, text,
    }]);
    let s = wait(meal);
    expect(s.items[bread].holder === farm).toBe(Boolean(recipient));
    expect(memories(s, "farm-bread")).toHaveLength(recipient ? 1 : 0);
    expect(levelQuest(s).seals).toBe(1);
    expect(memories(s, "farm-tomb")).toHaveLength(0);
    s.actors.vale.place = tomb;
    s.actors.vale.visited.push(tomb);
    const level = rankOf(6);
    for (const id of [electra, orestes])
      Object.assign(s.actors[id], { place: tomb, level, xp: (level * (level - 1)) / 2 });
    settleForms(s, () => {});

    const first = packTalkChoice(s, { actor: "vale", kind: "talk", target: orestes });
    expect(first?.choiceId === "greek-argos-hear-tomb-witness").toBe(Boolean(recipient));
    for (let i = 0; i < 2; i++) {
      if (i) earnTalk(s, orestes, "vale");
      s = reload(talk(s, orestes));
      expect(memories(s, "farm-tomb")).toHaveLength(recipient ? 1 : 0);
      expect(choices(s)).not.toHaveProperty("greek-atreid-response");
      expect(levelQuest(s).seals).toBe(1);
    }
  });
});
