import { expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { settleHeldItems } from "../v2/card-game/held-item.mjs";
import { playerQuestCards } from "../v2/card-game/quest-card.mjs";
import { questGuidance } from "../v2/card-game/quest-step.mjs";
import { receiptMinor } from "../v2/card-game/world/minor-quests.mjs";
import { levelQuest } from "../v2/card-game/world/level-quest.mjs";
import { questPlan } from "../v2/card-game/world/quest-plan.mjs";
import { validChoiceReceipt } from "../v2/card-game/pack-choice-schema.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

function lampRequest(place) {
  let s = createWorld({ opening: false, seed: 17 });
  s.actors.vale.place = s.actors.moth.place = place;
  s.actors.vale.visited = [...new Set([...s.actors.vale.visited, place])];
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.actors.moth.trust.vale = 2;
  s.items.lamp.holder = "vale";
  settleHeldItems(s);
  s = act(s, { kind: "talk", target: "moth" });
  return reload(act(s, { kind: "assist", target: "moth" }));
}

it("keeps a standing trade on the selected request and records the play actually made", () => {
  const s = lampRequest("pond");
  const { action } = questPlan(s, "vale", legalActions(s));
  expect(action).toMatchObject({ kind: "trade", item: "lamp", receive: "cloth", target: "moth" });
  const traded = reload(act(s, { key: action.key }));
  expect(traded.items.cloth.holder).toBe("vale");
  expect(receiptMinor(levelQuest(traded).receipts[0]).title).toBe("Two of Lamps");
  const gift = reload(act(s, { kind: "give", item: "lamp", target: "moth" }));
  expect(receiptMinor(levelQuest(gift).receipts[0]).title).toBe("Two of Scarves");
});

it("tests the receiving hand before recommending a light-sensitive handover", () => {
  const s = lampRequest("pond");
  s.items.cloth.holder = "pond";
  settleHeldItems(s);
  const previous = structuredClone(s.items.lamp);
  const { action } = questPlan(s, "vale", legalActions(s));
  expect(action).toMatchObject({ kind: "give", item: "lamp", target: "moth" });
  expect(s.items.lamp).toEqual(previous);
  expect(levelQuest(act(s, { key: action.key })).seals).toBe(1);
  const daylight = lampRequest("station");
  expect(questPlan(daylight, "vale", legalActions(daylight)).action?.kind).not.toBe("give");
});

it("recomputes from available plays and hides the holder when the destination is unknown", () => {
  const s = lampRequest("pond");
  const actions = legalActions(s);
  const [card] = playerQuestCards(s);
  const guidance = questGuidance(s, card, actions, id => id !== "moth");
  expect(guidance.action).toBeNull();
  expect(guidance.note).not.toMatch(/Pip/);
  expect(questPlan(s, "vale", actions.filter(a => !["give", "trade"].includes(a.kind))).action).toBeNull();
  s.items.lamp.holder = "pond";
  settleHeldItems(s);
  expect(questPlan(s, "vale", legalActions(s)).action).toMatchObject({ kind: "take", item: "lamp" });
});

it("allows historical receipts without reviving timed opportunities", () => {
  const receipt = { kind: "receipt", choiceId: "past" };
  const archived = { id: "past", archived: true, effects: [{ kind: "choose" }] };
  const valid = (condition, choice) => validChoiceReceipt(condition, [choice], () => true, () => true, () => true);
  expect(valid(receipt, archived)).toBe(true);
  expect(valid({ ...receipt, within: 5 }, archived)).toBe(false);
  expect(valid(receipt, { ...archived, effects: [] })).toBe(false);
});
