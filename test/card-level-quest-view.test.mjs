import { describe, expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { offerWords, playerQuestCards, questCaption, questId, questLabel } from "../v2/card-game/quest-card.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { tableQuests, notBehindOwners } from "../v2/card-game/quest-hand.mjs";
import { MAX_QUESTS } from "../v2/card-game/world/arcana-record.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

function atPond(questCount) {
  const s = createWorld({ opening: false, seed: 17 });
  const player = s.actors.vale;
  player.place = "pond";
  player.visited = [...new Set([...player.visited, "pond"])];
  s.actors.moth.trust.vale = 1;
  player.arcana = { proved: [], did: [], questCount, readings: 0 };
  return s;
}
const pick = (s, card) => pickedQuestAction(card, legalActions(s), s.revision, null);

describe("the primary level card", () => {
  it("gives a first objective and a final receipt without empty seal counters", () => {
    for (const [count, text] of [[0, "Fulfill a request"], [MAX_QUESTS, "All level quests complete"]]) {
      const s = atPond(count);
      const cards = playerQuestCards(s);
      expect(cards).toHaveLength(1);
      expect(questCaption(cards[0])).toContain(text);
      expect(questCaption(cards[0])).not.toContain("0/0");
      expect(pick(s, cards[0])).toBeNull();
    }
  });

  it("shows progress and conceals an undiscovered destination", () => {
    const s = atPond(4);
    const [root] = playerQuestCards(s);
    expect(root).toMatchObject({ level: 3, locked: true, seals: 1, required: 2 });
    const words = questCaption(root, true);
    expect(words).toContain("Locked");
    expect(words).toContain("1/2");
    expect(words).toContain("Discover somewhere");
    expect(pick(s, root)).toBeNull();
  });

  it("explains how to unlock requests when no one trusts the traveler", () => {
    const s = atPond(1);
    s.actors.moth.trust.vale = 0;
    expect(questCaption(playerQuestCards(s)[0])).toContain("Earn trust");
  });

  it.each(["oil", "station"])("takes %s's offer in the same slot and restores the root", (owner) => {
    const s = owner === "oil" ? atPond(1) : act(atPond(1), { kind: "move", target: "station" });
    s.items.oil.holder = "vale";
    const [root] = playerQuestCards(s);
    const table = tableQuests(s, "vale", [owner]);
    const request = table.find((entry) => entry.owner === owner).quest;
    expect(offerWords(request)).toContain(owner === "oil" ? "Bring Oil flask to" : "Leave and find your way back to Empty station");
    const start = pick(s, request);
    expect(start).toMatchObject({ label: owner === "oil" ? "Help Oil flask" : "Help Empty station", action: { kind: "assist", target: owner }, confirmKey: null });
    const helping = reload(act(s, { key: start.action.key }));
    const shown = notBehindOwners(playerQuestCards(helping), () => table);
    expect(shown).toHaveLength(1);
    const [assist] = shown;
    expect(questId(assist)).toBe(questId(root));
    expect(assist).toMatchObject({ assisting: owner, target: request.target, step: request.step });
    const caption = questCaption(assist);
    expect(caption).not.toMatch(/Assisting|seals/u);
    expect(questLabel(assist, false, caption)).toContain(`0/1 seals · ${caption}`);
    if (owner === "station") {
      const away = act(helping, { kind: "move", target: "behind-station" });
      expect(questCaption(playerQuestCards(away)[0])).toBe("Find your way back to Empty station");
    }
    const aside = pick(helping, assist);
    expect(aside).toMatchObject({ label: "Set aside", action: { kind: "unassist" }, confirmKey: null });
    expect(playerQuestCards(act(helping, { key: aside.action.key }))).toEqual([root]);
  });

  it("offers Wait when the last seal unlocks a destination already reached", () => {
    const s = atPond(2);
    s.actors.vale.levelQuest = { level: 2, since: 0, target: "pond", earned: [] };
    const [root] = playerQuestCards(s);
    expect(questCaption(root)).toContain("Wait here");
    expect(pick(s, root)).toMatchObject({ label: "Wait", action: { kind: "wait" }, confirmKey: null });
  });

  it("keeps a learned resident quest actionable beside its owner", () => {
    let s = atPond(1);
    s.actors.moth.place = "pond";
    s.items.lamp.holder = "vale";
    s = act(s, { kind: "talk", target: "moth" });
    s.actors.moth.trust.vale = 2;
    const [table] = tableQuests(s, "vale", ["moth"]);
    const help = pick(s, table.quest);
    expect(help).toMatchObject({ label: "Help Pip", tap: "Help Pip", action: { target: "moth" } });
    const [active] = playerQuestCards(act(s, { key: help.action.key }));
    expect(questCaption(active)).toBe("Help Pip get the lamp");
    expect(questCaption(active, true)).not.toMatch(/lamp/iu);
    expect(questCaption(active, false, null, () => false)).not.toMatch(/Pip|lamp/iu);
  });
});
