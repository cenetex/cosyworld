import { expect, it } from "vitest";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { isNight } from "../v2/card-game/daylight.mjs";
import { packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { encodeSave, legalActions } from "../v2/card-game/world.mjs";
import { greekStart, playGreek, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const pack = "greek-drama";
const camp = "greek-trojan-camp";
const stem = "greek-story-euripides-rhesus";
const charioteer = `${stem}-first`;
const hector = `${stem}-second`;
const hear = `${stem}-hear`;
const bedside = `${stem}-first-answer`;
const stable = `${stem}-second-answer`;
const linen = "greek-story-euripides-trojan-women-object";
const choiceForTalk = (world, target) =>
  packTalkChoice(world, { kind: "talk", actor: "vale", target })?.choiceId;

it("has Hector count the teams before any agreement, and Hector trusts the traveler", () => {
  let world = greekStart();
  world.actors.vale.place = camp;
  expect(world.packs[pack].choices).toEqual({});
  expect(world.packs[pack].receipts[hear]).toBeUndefined();
  expect(world.items[linen].holder).toBe(charioteer);
  expect(cardPlay(world, [hector]).action).toMatchObject({ kind: "talk", target: hector });
  expect(choiceForTalk(world, hector)).toBe(stable);

  world = playGreek(world, "talk", { target: hector });
  const postedTurn = world.turn;
  expect(world.packs[pack].receipts[stable]).toBe(postedTurn);
  expect(world.packs[pack].receipts[hear]).toBeUndefined();
  expect(world.packs[pack].choices).toEqual({});
  expect(world.packs[pack].flags["greek-rhesus-stable-count-posted"]).toBe(true);
  expect(world.actors[hector].trust.vale).toBe(2);

  const shared = dispatchShared({ op: "create", save: encodeSave(world) });
  expect(shared.ok, shared.error).toBe(true);
  expect(shared.world.packs[pack].receipts[stable]).toBe(postedTurn);
  expect(shared.world.actors[hector].trust.vale).toBe(2);
});

it("records the bedside witness and the public count on separate visits without a choice menu", () => {
  let world = greekStart();
  world.actors.vale.place = camp;
  expect(choiceForTalk(world, charioteer)).toBe(hear);
  world = playGreek(world, "talk", { target: charioteer });
  expect(choiceForTalk(world, charioteer)).toBeUndefined();
  while (!isNight(world)) world = playGreek(world, "wait");
  expect(choiceForTalk(world, hector)).toBeUndefined();
  expect(choiceForTalk(world, charioteer)).toBe(bedside);
  world = playGreek(world, "talk", { target: charioteer });
  const reportedTurn = world.turn;
  expect(world.packs[pack].receipts[bedside]).toBe(reportedTurn);
  expect(world.packs[pack].receipts[stable]).toBeUndefined();
  expect(world.actors[charioteer].trust.vale).toBe(2);
  while (isNight(world)) world = playGreek(world, "wait");
  for (let i = 0; i < 96 && choiceForTalk(world, hector) !== stable; i++)
    world = traveler(playGreek(world, "wait")).meetAt(hector, camp).s;
  expect(choiceForTalk(world, hector)).toBe(stable);
  world = playGreek(world, "talk", { target: hector });
  expect(world.packs[pack].receipts[stable]).toBe(world.turn);
  expect(world.packs[pack].receipts[bedside]).toBe(reportedTurn);
  expect(legalActions(world).some((action) => action.kind === "choose" && action.choiceId.startsWith(stem))).toBe(false);
});
