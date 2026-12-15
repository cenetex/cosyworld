import { describe, expect, it } from "vitest";
import "./helpers/still-cast.mjs";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { questFactId, reserveKnowledge, commitDisclosure } from "../v2/card-game/knowledge.mjs";
import { recalled, recallQuest } from "../v2/card-game/quest-recall.mjs";
import { offerWords, revealedMinor, playerQuestCards } from "../v2/card-game/quest-card.mjs";
import { questReminder, tableOwner, tableQuests, createQuestTable, tableQuest, previewRequest } from "../v2/card-game/quest-hand.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { transitionHandTap } from "../v2/card-game/hand-state.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { act, reload } from "./helpers/play.mjs";

describe("quests in context", () => {
  it("lowers the quest when selecting another avatar for Talk", () => {
    const picked = { questOpen: "offer:moth", selected: [], expandedHolders: new Set(["vale"]) };
    expect(transitionHandTap(picked, { id: "keeper", actor: "vale" }))
      .toMatchObject({ questOpen: false, selection: ["keeper"] });
  });

  it("conceals the Minor until trust opens the card and Talk reveals it", () => {
    const w = createWorld({ opening: false, seed: 17 });
    const owner = "greek-ismene", data = packPeople[owner];
    const saved = { want: data.want, wants: data.wants };
    try {
      w.actors.vale.place = w.actors[owner].place;
      delete data.wants;
      data.want = { kind: "item", target: "lamp", minTrust: 1 };
      w.actors[owner].want = { kind: "item", target: "lamp", since: 0, refusals: 0 };
      w.items.lamp.holder = "vale";
      w.actors[owner].trust.vale = 0;
      const card = () => previewRequest(tableQuest(w, "vale", owner), "vale").quest;
      expect(card()).toMatchObject({ face: "locked", needsTrust: true });
      expect(offerWords(card())).toContain("Earn trust");
      expect(questReminder(w, "vale", owner, () => true)).toBe("");
      expect(revealedMinor(card(), () => true)).toBeNull();
      w.actors[owner].trust.vale = 1;
      expect(card().unheard).toBe(true);
      learnTold(w, owner, "vale");
      expect(revealedMinor(card(), () => true)?.title).toBe("Two of Scarves");
    } finally {
      Object.assign(data, saved);
      if (!saved.wants) delete data.wants;
      if (!saved.want) delete data.want;
    }
  });

  it("allows Help for a recent second-hand request only with trust and no automatic credit", () => {
    const w = createWorld({ opening: false, seed: 17 });
    w.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
    w.actors.vale.place = w.actors.keeper.place = "station";
    w.actors.moth.place = "pond";
    w.items.lamp.holder = "vale";
    const factId = questFactId("moth", w.actors.moth.want);
    learnTold(w, "moth", "keeper");
    w.turn++;
    const marker = reserveKnowledge(w, "keeper", "vale", { seq: ++w.eventSeq, turn: w.turn });
    expect(marker?.factId).toBe(factId);
    commitDisclosure(w, marker, "keeper", "station");
    recallQuest(w, "vale", factId);
    expect(recalled(w, "vale")).toContain(factId);
    const help = () => legalActions(w).find(a => a.kind === "assist" && a.target === "moth");
    w.actors.moth.trust.vale = 1;
    expect(help()).toBeUndefined();
    const sheet = tableQuests(w, "vale", ["vale"]).find(t => t.owner === "moth");
    expect(sheet.quest.heardFrom).toBe("keeper");
    expect(pickedQuestAction(sheet.quest, legalActions(w), w.revision)).toBeNull();
    expect(createQuestTable()(w, "vale", ["vale", "keeper", "lamp"]).some(t => t.owner === "moth")).toBe(false);
    expect(questReminder(w, "vale", "lamp", () => true)).toBe("Pip · Trade Lamp for Black cloth");
    expect(questReminder(w, "vale", "lamp", id => id !== "moth")).toBe("");
    expect(questReminder(w, "vale", "lamp", id => id !== "cloth")).not.toContain("cloth");
    w.actors.moth.trust.vale = 2;
    expect(createQuestTable()(w, "vale", ["vale"]).some(t => t.owner === "moth")).toBe(false);
    const entry = createQuestTable()(w, "vale", ["vale", "keeper"]).find(t => t.owner === "moth");
    expect(entry).toMatchObject({ beside: "keeper", quest: { heardFrom: "keeper" } });
    const besideItem = createQuestTable()(w, "vale", ["vale", "keeper", "lamp"]).find(t => t.owner === "moth");
    expect(besideItem.beside).toBe("lamp");
    expect(tableOwner(entry.id, w, "vale", entry)).toBe("keeper");
    expect(tableOwner(entry.id, w, "vale")).toBe("lamp");
    expect(questReminder(w, "vale", "keeper", () => true)).toContain("Pip");
    w.items.lamp.holder = "attic";
    expect(tableOwner(entry.id, w, "vale")).toBe("keeper");
    w.items.lamp.holder = "vale";
    expect(pickedQuestAction(entry.quest, legalActions(w), w.revision).action).toEqual(help());
    const chosen = reload(act(w, { kind: "assist", target: "moth" }));
    expect(playerQuestCards(chosen)[0]).toMatchObject({ assisting: "moth", seals: 0 });
    expect(chosen.actors.vale.arcana.questCount).toBe(1);
    w.actors.moth.want = null;
    expect(help()).toBeUndefined();
  });
});

it("recalls a learned need on its item or owner without bringing remote cards into the player's hand", () => {
  const w = createWorld({ opening: false, seed: 17 });
  w.actors.vale.place = w.actors.keeper.place = "station";
  w.actors.moth.place = "pond";
  w.items.lamp.holder = "vale";
  const note = id => questReminder(w, "vale", id, () => true);
  expect(note("lamp")).toBe("");
  learnTold(w, "moth", "vale");
  expect(note("lamp")).toContain("Pip");
  expect(note("moth")).toContain("Lamp");
  expect(note("bell")).toBe("");
  expect(createQuestTable()(w, "vale", ["vale", "lamp", "keeper"]).some(t => t.owner === "moth")).toBe(false);
  expect(questReminder(w, "vale", "moth", id => id !== "lamp")).toBe("");
});
