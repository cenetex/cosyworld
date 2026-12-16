import { describe, expect, it, vi } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { minorCard } from "../v2/card-game/minor-arcana.mjs";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import {
  minorTitle, playerQuestCards, questCaption, questDetail,
  questHeading, questVerb, revealedMinor,
} from "../v2/card-game/quest-card.mjs";
import { previewRequest, tableQuest } from "../v2/card-game/quest-hand.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { playMinor } from "../v2/card-game/rules.mjs";
import { settleHeldItems } from "../v2/card-game/held-item.mjs";
import { act, lifeFor, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const known = () => true;
const help = (s, target) => act(s, { kind: "assist", target });
const walk = (s, target) => act(s, { kind: "move", target, item: null });
function levelTwo(place) {
  const s = createWorld({ opening: false, seed: 17 });
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  s.actors.vale.place = place;
  s.actors.vale.visited.push(place);
  s.actors.moth.trust.vale = 1;
  return s;
}

describe("Minor Arcana in the hand and journal", () => {
  it("names a heard request and its selected assist without changing the task", () => {
    let s = levelTwo("pond");
    s.actors.moth.place = "pond";
    s.items.lamp.holder = "vale";
    const unheard = previewRequest({ id: "offer:moth", owner: "moth" }, "vale").quest;
    expect(revealedMinor(unheard, known)).toBeNull();
    expect(revealedMinor(playerQuestCards(s)[0], known)).toBeNull();
    s = act(s, { kind: "talk", target: "moth" });
    s.actors.moth.trust.vale = 2;
    const { quest } = tableQuest(s, "vale", "moth");
    expect(revealedMinor(quest, known)?.title).toBe("Two of Lamps");
    expect(revealedMinor(quest, id => id !== "lamp")).toBeNull();
    expect(revealedMinor(quest, id => id !== "cloth")).toBeNull();
    expect(revealedMinor(quest, id => id !== "moth")).toBeNull();
    const helping = reload(help(s, "moth"));
    const [active] = playerQuestCards(helping);
    expect(revealedMinor(active, known)).toEqual(quest.minor);
    expect(questCaption(active)).toBe("Trade Lamp for Black cloth");
    expect(helping.actors.vale.levelQuest.assist.want).not.toHaveProperty("minor");
    const sheet = show => characterSheet(helping, { known: show }).quests.find(q => q.key === active.key);
    expect(sheet(known).minor).toEqual({ title: "Two of Lamps", suit: "Lamp" });
    expect(sheet(id => id !== "lamp")).not.toHaveProperty("minor");
  });

  it("shows the current return and leaves the earlier requests under their own titles", () => {
    const atStart = levelTwo("behind-station");
    atStart.items.oil.holder = "vale";
    atStart.items.lamp.holder = "vale";
    atStart.actors.vale.heldItem = "lamp";
    const first = walk(help(atStart, "oil"), "station");
    const s = reload(walk(walk(help(first, "station"), "pond"), "station"));
    const [goal] = playerQuestCards(s);
    const sheet = characterSheet(s, { known });
    expect(goal.phase).toBe("personal");
    expect(questHeading(goal)).toBe("Personal");
    expect(questVerb(s, goal)).toBe("Return");
    expect(sheet.quests.find(q => q.key === goal.key)).toMatchObject({
      minor: { title: "Six of Moths" }, detail: questDetail(goal), words: questCaption(goal),
    });
    // The walk back to the station, a sanctuary, reads as shelter.
    expect(sheet.accomplishments.map(e => e.minor.title)).toEqual(["Six of Lamps", "Four of Moths"]);
  });

  it("keeps an observed choice separate from the title and the account of what happened", () => {
    const farm = "greek-argive-farm", cheese = "greek-agora-cheese";
    const electra = "greek-electra-aeschylus", orestes = "greek-orestes-aeschylus";
    let s = levelTwo(farm);
    s.crossings["pond-greek-harbor"].discovered = true;
    s.items[cheese].holder = "vale";
    settleHeldItems(s);
    for (const target of [electra, orestes]) {
      s.actors[target].trust.vale = 2;
      s = act(s, { kind: "talk", target });
    }
    const choice = help(s, electra);
    expect(playerQuestCards(choice)[0].minor.title).toBe("Two of Bells");
    const playTitle = target => playMinor(choice, "vale", cardActions(choice, [cheese, target]).actions[0]).title;
    expect(playTitle(electra)).toBe("Two of Bells");
    expect(playTitle(orestes)).toBe("Two of Bells");
    expect(playTitle(farm)).toBe("Three of Lamps");
    const given = act(choice, { kind: "give", target: electra, item: cheese });
    const { accomplishments: journal } = characterSheet(given, { known });
    expect(journal[0]).toMatchObject({ text: "I gave Electra the Cheese.", minor: { title: "Two of Bells" } });
    expect(journal[0].minor).not.toHaveProperty("prompt");
    given.playerActorId = "mara";
    expect(characterSheet(given, { known }).accomplishments).toEqual([]);
  });

  it("keeps the objection in the journal and uses the existing person cards", () => {
    lifeFor(true);
    const electra = "greek-electra-aeschylus", orestes = "greek-orestes-aeschylus";
    const farm = "greek-argive-farm", cheese = "greek-agora-cheese", seal = "greek-muster-seal";
    let s = createWorld({ seed: 7 });
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = farm;
    s.actors.vale.visited.push("pond", "greek-harbor", "greek-argive-jury", farm);
    s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
    s.actors[electra].trust.vale = 0;
    s.actors[orestes].trust.vale = 2;
    s.actors[orestes].trust[electra] = 3;
    s.items[cheese].holder = s.items["wilderness-moss-locket"].holder = "vale";
    s.items[seal].holder = electra;
    settleHeldItems(s);
    const ask = { kind: "ask", target: electra, item: seal };
    for (const move of [
      { kind: "talk", target: electra }, { kind: "talk", target: orestes }, ask,
      { kind: "give", target: electra, item: "wilderness-moss-locket" }, ask,
      { kind: "give", target: electra, item: cheese }, ask,
      a => a.kind === "wait" && !a.sleep && !a.guards,
    ]) s = act(s, move);
    expect(playerQuestCards(s)).toHaveLength(1);
    expect(playerQuestCards(s)[0].seals).toBe(0);
    const sheet = characterSheet(s, { known });
    expect(sheet.accomplishments.at(-1).minor.title).toBe("Five of Bells");
    const repeat = legalActions(s).find(a => a.kind === "ask" && a.target === electra && a.item === seal);
    expect(playMinor(s, "vale", repeat)?.title).toBe("Eight of Bells");
    const plays = legalActions(s).filter(a => a.kind === "talk");
    expect(plays.map(a => a.key).sort()).toEqual([`talk:vale::${electra}`, `talk:vale::${orestes}`]);
    expect(plays.every(a => !a.account)).toBe(true);
  }, 30_000);

  it("renders the title as accessible text independently of the suit ornament", () => {
    vi.stubGlobal("document", { createElement: () => ({ dataset: {} }) });
    try {
      expect(minorTitle(minorCard("Moth", "Knight"))).toMatchObject({
        textContent: "Knight of Moths", className: "minor-title", dataset: { suit: "moth" },
      });
      const traveler = { minorChart: { "knight-of-moths": 1 }, minorCounts: { "knight-of-moths": 40 } };
      expect(minorTitle(minorCard("Moth", "Knight"), traveler).textContent)
        .toBe("Knight of Moths · Level VI · Uncommon");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
