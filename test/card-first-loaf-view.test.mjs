import { expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { questFaceKey, questEntryKey } from "../v2/card-game/card-entry.mjs";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { firstLoafAction } from "../v2/card-game/quest-step.mjs";
import {
  isQuestId, liveQuestCards, playerQuestCards, questCaption, questLabel, questHeading, questId,
} from "../v2/card-game/quest-card.mjs";
import { questPile } from "../v2/card-game/quest-hand.mjs";
import { questSceneView } from "../v2/card-game/quest-screen.mjs";
import { MAX_QUESTS } from "../v2/card-game/world/arcana-record.mjs";
import life from "../v2/card-game/world-life.json" with { type: "json" };

const { baker, elder, guest, bread, road: [court, well] } = life.firstLoaf;
const known = () => true;
const cue = (s) => liveQuestCards(s, []).find(q => q.ritual === "first-loaf");

function table(phase, here = court) {
  const s = createWorld({ seed: 7, opening: false, packScopes: { "greek-drama": "full" } });
  for (const id of ["vale", baker, elder, guest]) s.actors[id].place = here;
  s.actors.vale.visited.push(here);
  s.packs["greek-drama"].met = { [baker]: 0, [elder]: 0, [guest]: 0 };
  s.usedUp = s.usedUp.filter(id => id !== bread);
  s.items[bread].holder = "vale";
  if (phase) s.firstLoaf = { phase, source: 1, model: "vale", since: s.turn };
  return s;
}

it("stacks the cue over the level quest, and leaves a pending reward in front", () => {
  const s = table();
  const own = liveQuestCards(s, []).map(questId);
  expect(own).toEqual(["quest:first-loaf", "quest:0"]);
  expect(own.every(isQuestId)).toBe(true);
  const stack = questPile({ actor: "vale", own, table: [], selected: ["vale"] });
  expect(stack(own[0])).toMatchObject({ shown: true, under: 1 });
  expect(stack(own[1]).shown).toBe(false);
  const reward = { face: "reward", index: 0 };
  expect(liveQuestCards(s, [reward])).toMatchObject([{ seals: 0 }, reward, { ritual: "first-loaf" }]);
  expect(characterSheet(s).quests.find(q => q.key === cue(s).key)?.heading).toBe("First Loaf");
  s.actors.vale.arcana = { proved: [], did: [], questCount: MAX_QUESTS };
  expect(liveQuestCards(s, []).map(questId)).toEqual(["quest:first-loaf"]);
  s.actors.vale.place = "station";
  expect(liveQuestCards(s, [])).toEqual([]);
});

it("shows both hosts with one loaf and names the source on the accessible card", () => {
  const s = table("compete"), q = cue(s), caption = questCaption(q);
  expect(questHeading(q)).toBe("First Loaf");
  expect(questLabel(q, true, caption)).toBe("First Loaf · The Chorus Elder · Two hosts, one loaf · from Dione the Baker");
  expect(questSceneView(s, q, known)).toMatchObject({ actor: baker, target: bread, to: elder });
  const ordinary = { ...q, key: "ordinary", ritual: undefined };
  expect(questEntryKey(q)).not.toBe(questEntryKey(ordinary));
  expect(questFaceKey(q)).not.toBe(questFaceKey(ordinary));
  const legal = legalActions(s);
  expect(firstLoafAction(s, q, known, legal)).toMatchObject({ kind: "talk", target: elder });
});

it("keeps a hidden source, recipient and unwitnessed claim private", () => {
  const s = table("compete"), q = cue(s), noSource = id => id !== baker;
  expect(questCaption(q, false, null, noSource)).toBe(q.label);
  expect(questSceneView(s, q, noSource).actor).toBe("vale");
  expect(questSceneView(s, q, id => id !== bread).covered).toBe(true);
  const noTarget = id => id !== elder;
  expect(questSceneView(s, q, noTarget).covered).toBe(true);
  expect(firstLoafAction(s, q, noTarget, legalActions(s))).toBeNull();
  s.controlledActors = ["vale", "moth"];
  s.actors.moth.place = court;
  expect(playerQuestCards(s, "moth").some(c => c.ritual === "first-loaf")).toBe(false);
  const offer = table("offer");
  expect(questCaption(cue(offer), false, null, noSource)).not.toContain("Dione");
});

it("offers only the current player's matching invitation, handover or group meal", () => {
  const s = table("agree"), legal = legalActions(s);
  const trip = firstLoafAction(s, cue(s), known, legal);
  expect(trip).toMatchObject({ kind: "accompany", target: guest, destination: well });
  const other = { ...trip, actor: "moth" };
  expect(firstLoafAction(s, cue(s), known, [other, ...legal.filter(a => a !== trip)])).toBeNull();
  expect(firstLoafAction(s, cue(s), id => id !== well, legal)).toBeNull();
  s.firstLoaf.phase = "offer";
  expect(firstLoafAction(s, cue(s), known, legal)).toMatchObject({ kind: "give", item: bread, target: baker });
  Object.assign(s.firstLoaf, {
    phase: "heard", joined: true, walk: { by: "vale", returning: true, index: life.firstLoaf.road.length - 1 },
  });
  expect(cue(s)).toBeUndefined();
  Object.assign(s.firstLoaf, { invited: true, repair: 6 });
  expect(firstLoafAction(s, cue(s), known, legal)).toMatchObject({ kind: "eat", item: bread, target: null });
  expect(firstLoafAction(s, cue(s), known, legal.filter(a => a.target))).toBeNull();
});

it("shows bread at the well only once both cards are known", () => {
  const s = table("done", well);
  s.firstLoaf.practice = "outside";
  const q = cue(s), noBread = id => id !== bread;
  expect(questSceneView(s, q, known)).toMatchObject({ here: well, target: bread, covered: false });
  expect(questSceneView(s, q, noBread).covered).toBe(true);
  expect(questCaption(q, false, null, noBread)).not.toContain("Bread");
  expect(questSceneView(s, q, id => id !== well)).toMatchObject({ kind: "place", covered: true });
  expect(firstLoafAction(s, q, known, legalActions(s))).toMatchObject({ kind: "drop", item: bread, target: well });
  expect(firstLoafAction(s, q, noBread, legalActions(s))).toBeNull();
});
