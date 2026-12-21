import { describe, expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { liveQuestCards, offerWords, playerQuestCards, questCaption, questId, questLabel, questNear, questVerb } from "../v2/card-game/quest-card.mjs";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { questGuidance } from "../v2/card-game/quest-step.mjs";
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

  it("keeps the last rest and uncollected rewards in hand, and the final milestone on the sheet", () => {
    const pending = atPond(MAX_QUESTS - 1);
    expect(liveQuestCards(pending, [])[0]).toMatchObject({ pendingRest: true });
    const done = atPond(MAX_QUESTS);
    const reward = { face: "reward", index: 0 };
    expect(liveQuestCards(done, [reward])).toEqual([reward]);
    expect(characterSheet(done).quests.some(q => q.words.includes("All level quests complete"))).toBe(true);
  });

  it("shows outstanding requests in the fan and keeps their count out of the hint", () => {
    const s = atPond(4);
    const [root] = playerQuestCards(s);
    expect(root).toMatchObject({ level: 3, locked: true, seals: 1, required: 2 });
    const words = questCaption(root, true);
    expect(root.layers).toBe(1);
    expect(words).toBe("Look for a request somewhere new");
    expect(questCaption(root)).toBe(words);
    expect(pick(s, root)).toBeNull();
  });

  it.each([11, 12])("keeps the hint at the old Harbor destination with unfinished requests at %i", questCount => {
    const s = atPond(questCount), a = s.actors.vale;
    a.place = "greek-harbor";
    a.visited.push(a.place);
    s.items.lamp.holder = "vale";
    a.levelQuest = { level: 5, since: 0, target: a.place, earned: [] };
    const [card] = playerQuestCards(reload(s));
    expect(card).toMatchObject({ atGoal: false, locked: true, layers: 14 - questCount });
    expect(questCaption(card)).toMatch(/^Select .+, then tap the small card/u);
    expect(questCaption(card, true)).toBe(questCaption(card));
    expect(pick(s, card)).toBeNull();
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
    expect(root.hintSource).toBe(owner);
    expect(questCaption(root)).toMatch(/^Select .+, then tap the small card/u);
    expect(questCaption(root, true, null, () => false)).toBe("Select a card with a tarot back tucked behind it");
    const table = tableQuests(s, "vale", [owner]);
    const request = table.find((entry) => entry.owner === owner).quest;
    expect(offerWords(request)).toContain(owner === "oil" ? "Bring Oil flask to" : "Go somewhere new and return to Empty station");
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
    expect(questLabel(assist, false, caption)).toBe(`0 of 2 seals · ${caption}`);
    if (owner === "station") {
      const away = act(helping, { kind: "move", target: "behind-station" });
      expect(questCaption(playerQuestCards(away)[0])).toBe("Find your way back to Empty station");
    }
    const aside = pick(helping, assist);
    expect(aside).toMatchObject({ label: "Set aside", action: { kind: "unassist" }, confirmKey: null });
    expect(playerQuestCards(act(helping, { key: aside.action.key }))).toEqual([root]);
  });

  it("follows a new discovery through familiar stops and records the trip only on return", () => {
    const s = atPond(1), farm = "greek-argive-farm", yard = "greek-argive-jury", shore = "greek-argos-sanctuary";
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = farm;
    s.actors.vale.visited.push(farm, yard);
    const walk = (world, target) => reload(act(world, { kind: "move", target, item: null }));
    const begin = act(s, { kind: "assist", target: farm });
    const known = () => true;
    const guide = world => questGuidance(world, playerQuestCards(world)[0], legalActions(world), known);
    expect(guide(begin).note).toContain("Go through The Jury Yard of Argos");
    const familiar = walk(begin, yard);
    const [active] = playerQuestCards(familiar);
    expect(questCaption(active)).toBe("Go somewhere new and return to The Argive Farmhouse");
    expect(questVerb(familiar, active)).toBe("Explore");
    expect(questNear(familiar, active)).toBe(false);
    expect(guide(familiar).note).toMatch(/Visit .+, then return/u);
    const hidden = questGuidance(familiar, active, legalActions(familiar), id => id === farm || id === yard);
    expect(hidden.note).toContain("Look at the nearby cards first");
    expect(hidden.note).not.toMatch(/Altar|Palace/u);
    const early = walk(familiar, farm);
    expect(playerQuestCards(early)[0]).toMatchObject({ seals: 0, returnTrip: "explore", assisting: farm });
    const fresh = walk(walk(early, yard), shore);
    expect(questVerb(fresh, playerQuestCards(fresh)[0])).toBe("Return");
    expect(questCaption(playerQuestCards(fresh)[0])).toBe("Find your way back to The Argive Farmhouse");
    const preview = (world, confirmation = null, visible = known) => {
      const [card] = playerQuestCards(world);
      const legal = legalActions(world);
      return pickedQuestAction(card, legal, world.revision, confirmation, questGuidance(world, card, legal, visible));
    };
    const concealed = preview(fresh, null, id => id !== yard);
    expect(concealed.action.kind).toBe("unassist");
    expect(concealed.confirmKey).toBeTruthy();
    expect(concealed.title).not.toContain("Jury");
    const back = preview(fresh);
    expect(back).toMatchObject({ label: "Continue", action: { kind: "move", target: yard } });
    const almost = reload(act(fresh, { key: back.action.key }));
    expect(playerQuestCards(almost)[0].seals).toBe(0);
    const last = preview(almost, back.secondary.confirmKey);
    expect(last).toMatchObject({
      label: "Return", action: { kind: "move", target: farm }, confirmKey: null,
      secondary: { action: { kind: "unassist" }, warning: expect.stringContaining("no longer earn a seal") },
    });
    const confirm = preview(almost, last.secondary.confirmKey);
    expect(confirm).toMatchObject({ confirming: true, label: "Set aside", action: { kind: "unassist" } });
    expect(preview(almost).action.key).toBe(last.action.key);
    const aside = walk(act(almost, { key: confirm.action.key }), farm);
    const retry = act(aside, { kind: "assist", target: farm });
    expect(playerQuestCards(walk(walk(retry, yard), shore))[0]).toMatchObject({ seals: 0, returnTrip: "explore" });
    const home = reload(act(almost, { key: last.action.key }));
    expect(playerQuestCards(home)[0]).toMatchObject({ seals: 1, assisting: null });
    expect(characterSheet(home, { known }).accomplishments.at(-1).text)
      .toBe("I visited Argive Shore Altar and returned to The Argive Farmhouse.");
    expect(characterSheet(home, { known: id => id !== shore }).accomplishments.at(-1).text)
      .not.toContain("Altar");
  });

  it("asks for a delivery back to its own place and conceals unknown names", () => {
    const q = { offer: "greek-sanctuary", step: { items: ["greek-figs"] }, actor: "vale", lies: "greek-palace" };
    expect(offerWords(q)).toBe("Bring the Dried Figs from the Theban Palace Forecourt back to the Hillside Sanctuary");
    expect(offerWords(q, () => false)).not.toMatch(/Figs|Forecourt|Sanctuary/u);
    expect(offerWords({ ...q, lies: "vale" })).toBe("Return the Dried Figs to the Hillside Sanctuary");
  });

  it("exposes the bottom level card after finishing a request at the old goal", () => {
    const s = atPond(2);
    s.actors.vale.levelQuest = { level: 2, since: 0, target: "pond", earned: [] };
    const [root] = playerQuestCards(s);
    expect(root.layers).toBeUndefined();
    expect(questCaption(root)).toBe("Rest at a sanctuary to level up");
    expect(pick(s, root)).toBeNull();
  });

  it("retains the sanctuary requirement on old saves with an early arrival", () => {
    const s = atPond(2), a = s.actors.vale;
    a.visited.push("station");
    a.levelQuest = { level: 2, since: 0, target: "station", earned: [] };
    const [before] = playerQuestCards(s);
    expect(pick(s, before)).toBeNull();
    a.levelQuest.arrived = true;
    const [after] = playerQuestCards(reload(s));
    expect(questCaption(after)).toBe("Rest at a sanctuary to level up");
    expect(pick(s, after)).toBeNull();
  });

  it("offers the existing Wait and Sleep actions in order without interrupting play for a tarot draw", () => {
    const s = atPond(5), a = s.actors.vale;
    a.place = "greek-palace";
    a.visited.push(a.place);
    a.levelQuest = { level: 3, since: 0, target: "greek-sanctuary", earned: [], pendingRest: true };
    const card = state => playerQuestCards(state)[0];
    expect(questCaption(card(s), true)).toBe("Rest at a sanctuary to level up");
    expect(pick(s, card(s))).toBeNull();
    const there = act(s, { kind: "move", target: "greek-sanctuary", item: null });
    expect(questCaption(card(there))).toBe("Sleep here to level up");
    const settle = pick(there, card(there));
    expect(settle.tap).toBe("Wait");
    const settled = reload(act(there, { key: settle.action.key }));
    const rest = pick(settled, card(settled));
    expect(rest).toMatchObject({ label: "Sleep", action: { sleep: true } });
    const asleep = reload(act(settled, { key: rest.action.key }));
    expect(asleep.actors.vale.arcana.questCount).toBe(6);
    expect(legalActions(asleep).filter(o => o.take && o.tarot !== undefined)).toEqual([]);
    const awake = reload(act(asleep, { kind: "wait", sleep: undefined }));
    expect(card(awake).pendingTarot).toBeUndefined();
    expect(legalActions(awake).some(o => o.kind === "assist")).toBe(true);
  });

  it("keeps a learned resident quest actionable beside its owner", () => {
    let s = atPond(1);
    s.actors.moth.place = "pond";
    s.items.lamp.holder = "vale";
    s = act(s, { kind: "talk", target: "moth" });
    s.actors.moth.trust.vale = 2;
    const table = tableQuests(s, "vale", ["moth"]).find(t => t.id === "offer:moth");
    const help = pick(s, table.quest);
    expect(help).toMatchObject({ label: "Help Pip", tap: "Help Pip", action: { target: "moth" } });
    const [active] = playerQuestCards(act(s, { key: help.action.key }));
    expect(questCaption(active)).toBe("Trade Lamp for Black cloth");
    expect(questCaption(active, true)).not.toMatch(/lamp/iu);
    expect(questCaption(active, false, null, () => false)).not.toMatch(/Pip|lamp/iu);
  });
});
