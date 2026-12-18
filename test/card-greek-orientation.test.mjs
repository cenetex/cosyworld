import { expect, it } from "vitest";
import { ATHENS_SPARTA, endWar } from "./helpers/greek-wars.mjs";
import { cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import { packDefinition, packGiveChoice, recapLines } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { decodeSave, encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";
import { handOver } from "./helpers/greek-objects.mjs";
import { greekStart, landRoad, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";
import { waitLiving } from "./helpers/b-thebes.mjs";

const pack = "greek-drama";
const troezen = "greek-story-euripides-hippolytus";
const nurse = `${troezen}-first`;
const theseus = `${troezen}-second`;
const decide = (t, branch) =>
  t.act("talk", { target: branch === "first" ? nurse : theseus });
const hearing = "greek-troezen-hear-the-nurse";
const reachTroezen = () => traveler(greekStart()).move("harbor", "troezen");
const choices = () => packDefinition(pack).choices;
const recapOf = (world, stem) =>
  recapLines(world, packDefinition(pack), choices().find((c) => c.id === `${stem}-hear`));
const lastTalk = (world, actor) =>
  world.log.findLast(
    (entry) => entry.verb === "talk" && entry.actorId === actor,
  );
const storyState = ({ packs }) => {
  const { choices, flags, receipts } = packs[pack];
  return { choices, flags, receipts };
};

it("repeats the premise for a late arriving second traveler without a new receipt", () => {
  const stem = "greek-story-euripides-medea";
  const speaker = `${stem}-first`;
  const t = traveler(greekStart())
    .move("harbor", "argolid-road", "corinth")
    .talk(speaker);
  const opening = choices().find((choice) => choice.id === `${stem}-hear`);
  expect(lastTalk(t.s, "vale").text).toBe(opening.text);

  const { world } = dispatchShared({ op: "create", save: encodeSave(t.s) });
  world.actors.mara.place = "greek-corinth";
  world.actors.mara.visited.push("greek-corinth");
  const request = {
    actor: "mara",
    claimed: ["vale", "mara"],
    present: ["vale", "mara"],
  };
  const talk = (current) => {
    const req = { ...request, world: current };
    const action = dispatchShared({ ...req, op: "view" }).actions.find(
      (a) => a.kind === "talk" && a.target === speaker,
    );
    expect(action).toBeDefined();
    const result = dispatchShared({ ...req, op: "play", action });
    expect(result.ok, result.error).toBe(true);
    return result.world;
  };
  const admitted = talk(world);
  expect(lastTalk(admitted, "mara").text).toBe(opening.text);
  expect(storyState(admitted)).toEqual(storyState(world));
  earnTalk(admitted, speaker, "mara");
  const repeated = talk(admitted);
  expect(lastTalk(repeated, "mara").text).toBe(opening.text);
  expect(storyState(repeated)).toEqual(storyState(world));
});

it.each(["first", "second"])(
  "recaps only the %s Troezen decision after reload",
  (branch) => {
    const t = reachTroezen().talk(nurse);
    decide(t, branch);
    const expected = structuredClone(storyState(t.s));
    t.s = decodeSave(encodeSave(t.s));
    const [[answer, line]] = recapOf(t.s, troezen);
    expect(answer).toBe(`${troezen}-${branch}-answer`);
    for (let repeat = 0; repeat < 2; repeat++) {
      earnTalk(t.s, nurse, "vale");
      t.talk(nurse);
      expect(lastTalk(t.s, "vale").text).toBe(line);
      expect(storyState(t.s)).toEqual(expected);
    }
  },
);

it("lets Theseus hear the nurse or act on Phaedra’s word, with no tablet", () => {
  const start = reachTroezen();
  const outcome = (t) => storyState(t.s).choices[`${troezen}-outcome`];
  const withoutProof = start.fork().act("wait").talk(theseus);
  expect(outcome(withoutProof)).toBeUndefined();
  expect(recapOf(start.s, troezen)).toEqual([]);
  expect(legalActions(start.s).some((action) => action.choiceId?.startsWith(troezen))).toBe(false);

  const oral = start.fork().talk(nurse);
  expect(outcome(oral)).toBeUndefined();
  const banished = oral.fork().talk(theseus);
  expect(outcome(banished)).toBe("second");
  banished.talk(nurse);
  earnTalk(banished.s, theseus, "vale");
  banished.talk(theseus);
  expect(storyState(banished.s).receipts[hearing]).toBeUndefined();

  oral.talk(nurse);
  expect(outcome(oral)).toBe("first");

  const saved = dispatchShared({ op: "create", save: encodeSave(oral.s) });
  expect(saved.ok, saved.error).toBe(true);
  let world = saved.world;
  world.actors.mara.place = "greek-troezen";
  const lateAction = (kind, fields) => {
    world.actors[fields.target].place = world.actors.mara.place;
    delete world.actors[fields.target].sleeping;
    const seats = ["vale", "mara"];
    const request = { world, actor: "mara", claimed: seats, present: seats };
    const action = dispatchShared({ ...request, op: "view" }).actions.find(
      (entry) =>
        entry.kind === kind &&
        Object.entries(fields).every(([key, value]) => entry[key] === value),
    );
    expect(action).toBeDefined();
    const result = dispatchShared({ ...request, op: "play", action });
    expect(result.ok, result.error).toBe(true);
    world = result.world;
  };
  lateAction("talk", { target: theseus });
  expect(storyState(world).receipts[hearing]).toBeUndefined();
  lateAction("talk", { target: nurse });
  lateAction("talk", { target: theseus });
  expect(storyState(world).receipts[hearing]).toBe(world.turn);

  oral.s.actors[theseus].place = oral.s.actors.vale.place;
  delete oral.s.actors[theseus].sleeping;
  oral.talk(theseus);
  expect(storyState(oral.s).receipts[hearing]).toBe(oral.s.turn);
  expect(recapOf(oral.s, troezen).map(([id]) => id)).toContain(hearing);
  expect(decodeSave(encodeSave(oral.s))).toEqual(oral.s);
}, 90000);

it("shows the eligible Acharnae Give decisions and lets the later bond scene take precedence", () => {
  const stem = "greek-story-aristophanes-acharnians";
  const first = `${stem}-first`;
  const second = `${stem}-second`;
  const item = "greek-wine-skin";
  const walked = landRoad(traveler(greekStart()))
    .move("battlefield")
    .drop("shovel")
    .drop("oil-flask")
    .move("cithaeron", "eleusis", "attic-farm");
  walked.s.items[item].holder = "vale";
  walked.s.usedUp = walked.s.usedUp.filter((id) => id !== item);
  const t = walked.move("acharnae");
  t.talk(first).s = endWar(t.s, ATHENS_SPARTA);
  for (const [branch, target] of [
    ["first", first],
    ["second", second],
  ]) {
    const answer = choices().find(
      (choice) => choice.id === `${stem}-${branch}-answer`,
    );
    const { action } = cardPlay(t.s, [item, target]);
    expect(action).toMatchObject({ kind: "give", item, target });
    expect(action.label).toBeUndefined();
    expect(packGiveChoice(t.s, action)?.choiceId).toBe(answer.id);
  }
  const publicSale = t.fork().give(item, second);
  publicSale.s = handOver(publicSale.s, item);
  const ordinary = cardPlay(publicSale.s, [item, second]).action;
  expect(ordinary.kind).toBe("give");
  expect(playLabel(ordinary)).toBe("Give to Megarian Trader");

  t.give(item, first);
  t.s = waitLiving(t.s, first);
  t.talk(first);
  const bond = "greek-acharnae-sign-household-bond";
  expect(storyState(t.s).receipts[bond]).toBe(t.s.turn);
  expect(lastTalk(t.s, "vale").text).toContain("on his account");
  const expected = structuredClone(storyState(t.s));
  const [[, settlement]] = recapOf(t.s, stem);
  t.s = waitLiving(t.s, first);
  t.talk(first);
  expect(lastTalk(t.s, "vale").text).toBe(settlement);
  expect(storyState(t.s)).toEqual(expected);
});
