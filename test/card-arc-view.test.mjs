import { describe, expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { playerQuestCards, questCaption, questDetail, questHeading, questLabel } from "../v2/card-game/quest-card.mjs";
import { questFan } from "../v2/card-game/quest-hand.mjs";
import { questGuidance } from "../v2/card-game/quest-step.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const known = () => true;
function start(place = "pond") {
  const s = createWorld({ opening: false, seed: 17 });
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.actors.vale.place = place;
  s.actors.vale.visited.push(place);
  s.actors.moth.trust.vale = 1;
  s.items.oil.holder = "vale";
  return s;
}
const walk = (s, target) => act(s, { kind: "move", target, item: null });
const help = (s, target) => act(s, { kind: "assist", target });

describe("a traveler's level arc", () => {
  it("folds large stacks without losing the count or counting the active card twice", () => {
    const stack = { phase: "helping", required: 21, seals: 3, layers: 18 };
    expect(questFan(stack)).toEqual({ seals: "3/21", layers: 18, depth: 4 });
    expect(questFan({ ...stack, layers: undefined, assisting: "moth" })).toEqual(questFan(stack));
    expect(questLabel(stack, false, "Help Pip")).toContain("3 of 21 seals");
    expect(questFan({ ...stack, seals: 20, layers: 1 })).toEqual({ seals: "20/21", layers: 1, depth: 1 });
  });

  it("exposes the cause, a single legal play, and then the need for fresh rest", () => {
    const initial = start("behind-station");
    initial.items.lamp.holder = "vale";
    initial.actors.vale.heldItem = "lamp";
    const helping = help(initial, "oil");
    const [active] = playerQuestCards(helping);
    const choices = legalActions(helping);
    const step = questGuidance(helping, active, choices, known);
    expect(step.note).toMatch(/0 of 2 seals .*station/iu);
    expect(pickedQuestAction(active, choices, helping.revision, null, step).action.kind).toBe("unassist");
    const first = walk(helping, "station");
    expect(questFan(playerQuestCards(first)[0])).toEqual({ seals: "1/2", layers: 1, depth: 1 });
    const s = reload(walk(walk(help(first, "station"), "pond"), "station"));
    const [goal] = playerQuestCards(s);
    expect(goal).toMatchObject({ phase: "personal", target: "behind-station", seals: 2, required: 2 });
    expect(goal.layers).toBeUndefined();
    expect(questFan(goal)).toEqual({ depth: 1 });
    expect(questHeading(goal)).toBe("Personal");
    expect(questCaption(goal)).toMatch(/^Return to .*station/iu);
    expect(questCaption(goal, true)).not.toMatch(/station/iu);
    expect(questDetail(goal)).toMatch(/oil/i);
    expect(questDetail(goal, id => id !== "oil")).toBe("");
    const sheet = characterSheet(s, { known });
    expect(sheet.quests.find(q => q.key === goal.key)).toMatchObject({
      heading: "Personal", words: questCaption(goal), detail: questDetail(goal),
    });
    expect(sheet.accomplishments).toHaveLength(2);
    const legal = legalActions(s);
    const guide = questGuidance(s, goal, legal, known);
    expect(guide.note).toBe(questDetail(goal));
    expect(guide.action).toMatchObject({ kind: "move", target: "behind-station", actor: "vale" });
    expect(questGuidance(s, goal, legal, () => false)).toMatchObject({ action: null });
    expect(pickedQuestAction(goal, [], s.revision, null, guide)).toBeNull();
    const pick = pickedQuestAction(goal, legal, s.revision, null, guide);
    const [rest] = playerQuestCards(reload(act(s, { key: pick.action.key })));
    expect(rest).toMatchObject({ phase: "rest", pendingRest: true, seals: 2 });
    expect(questCaption(rest)).toMatch(/level up/u);
  });

  it("asks for a real sleep at the lit station, never a free rest", () => {
    // The Empty station is a sanctuary, so the forest always has a lit place
    // to go back to: the last seal there turns straight into the rest.
    const first = walk(help(start(), "oil"), "station");
    const s = reload(walk(walk(help(first, "station"), "behind-station"), "station"));
    const [goal] = playerQuestCards(s);
    expect(goal).toMatchObject({ phase: "rest", pendingRest: true, atGoal: true, target: "station" });
    expect(goal.blocked).toBeUndefined();
    expect(questCaption(goal)).toBe("Sleep here to level up");
    expect(questDetail(goal)).toBe("2 of 2 seals");
    expect(goal.layers).toBeUndefined();
    expect(s.actors.vale.arcana.questCount).toBe(3);
    expect(pickedQuestAction(goal, legalActions(s), s.revision, null).action.kind).toBe("wait");
  });

  it.each([
    ["person", "moth", "meet", /^Meet Pip at .*station/iu],
    ["item", "oil", "bring", /^Bring .*oil .*to .*station/iu],
  ])("keeps the whole %s goal in view while its next step changes", (kind, target, verb, caption) => {
    const s = start();
    const want = { kind, target, step: { verb, at: "station" } };
    s.actors.vale.levelQuest = {
      level: 2, version: 2, earnedLevel: 1, phase: "personal", receipts: [{}, {}],
      personal: { want, reason: "You chose to help here.", revision: 4, source: target },
    };
    const [goal] = playerQuestCards(s);
    expect(questCaption(goal)).toMatch(caption);
    expect(questCaption(goal, true, null, () => false)).not.toMatch(/oil|pip|station/iu);
    expect(questDetail(goal, id => id !== "station")).toBe("");
  });

  it("recalls the action on a completed request without naming hidden cards", () => {
    const s = start();
    const delivery = { kind: "item", target: "lamp", step: { verb: "give", to: "moth" } };
    s.actors.vale.lastArc = { level: 4, receipts: [
      { kind: "avatar", source: "moth", want: delivery },
      { kind: "avatar", source: "moth", want: delivery, use: "trade" },
      { kind: "place", source: "station", want: { step: { verb: "lay", items: ["oil"] } } },
      { kind: "item", source: "lamp", want: { step: { verb: "bring", at: "station" } } },
    ] };
    const text = known => characterSheet(s, { known }).accomplishments.map(e => e.text);
    expect(text(known)).toEqual(["I gave Pip the Lamp.", "I traded with Pip.",
      "I brought the Oil flask to the Empty station.", "I carried the Lamp to the Empty station."]);
    expect(text(id => id === "moth")).toEqual(["I helped Pip.", "I traded with Pip.",
      "I completed a request.", "I completed a request."]);
  });

  it("only associates known recipients with a shared meal postcard", () => {
    const s = start();
    s.actors.vale.arcMemory = [{ id: "farm-shared", place: "greek-argive-farm", turn: 2, seq: 3 }];
    const { accomplishments: journal } = characterSheet(s, { known: id => id !== "greek-orestes-aeschylus" });
    expect(journal[0].helps).toEqual(["greek-electra-aeschylus"]);
  });

  it.each(["Electra", "Orestes"])("records a gift to %s without giving the recipient an intention", recipient => {
    const s = start();
    const farm = "greek-argive-farm";
    s.actors.vale.arcMemory = [
      { id: `farm-${recipient.toLowerCase()}`, place: farm, turn: 2, seq: 3 },
      { id: "farm-return", place: farm, turn: 7, seq: 16 },
    ];
    s.actors.vale.lastArc = { level: 2, receipts: [{ source: "oil", place: "station", turn: 4 }] };
    const { accomplishments } = characterSheet(s, { known: id => id !== farm });
    const journal = accomplishments.filter(row => row.seq);
    expect(accomplishments.map(row => row.turn)).toEqual([2, 4, 7]);
    expect(journal[0].place).toBe("");
    expect(journal[0]).not.toHaveProperty("placeId");
    expect(accomplishments[1]).toMatchObject({ placeId: "station", itemId: "oil" });
    const gift = characterSheet(s, { known }).accomplishments[0];
    expect(gift).toMatchObject({ placeId: farm, itemId: "greek-agora-cheese", seq: 3 });
    expect(characterSheet(s, { known: id => id !== gift.itemId }).accomplishments[0]).not.toHaveProperty("itemId");
    expect(journal[0].text).toBe(`I gave ${recipient} the Cheese.`);
    expect(journal[1].text).not.toMatch(/bread/i);
    expect(accomplishments[1].text).toMatch(/oil/i);
    s.playerActorId = "mara";
    expect(characterSheet(s, { known })).toMatchObject({ accomplishments: [] });
  });
});
