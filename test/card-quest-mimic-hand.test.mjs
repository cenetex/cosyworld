import { describe, expect, it } from "vitest";
import "./helpers/still-cast.mjs";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { questFactId, reserveKnowledge, commitDisclosure } from "../v2/card-game/knowledge.mjs";
import { recalled, recallQuest } from "../v2/card-game/quest-recall.mjs";
import { questTalkCaption, offerWords, revealedMinor, playerQuestCards } from "../v2/card-game/quest-card.mjs";
import { quotedAskCard, createQuestTable, tableQuest, previewRequest } from "../v2/card-game/quest-hand.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { transitionHandTap } from "../v2/card-game/hand-state.mjs";
import { questTalk } from "../v2/card-game/cards.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { act, reload } from "./helpers/play.mjs";

describe("a selected quest and a listener", () => {
  it("keeps the requested card raised while selecting and lowering a listener", () => {
    const picked = { questOpen: "offer:moth", selected: [], expandedHolders: new Set(["vale"]) };
    const input = { id: "keeper", actor: "vale", pairQuest: true };
    const paired = transitionHandTap(picked, input);
    expect(paired).toMatchObject({ questOpen: picked.questOpen, selection: ["keeper"] });
    const lower = transitionHandTap({ ...picked, selected: paired.selection }, input);
    expect(lower).toMatchObject({ questOpen: picked.questOpen, selection: [] });
    expect(transitionHandTap(picked, { ...input, pairQuest: false }).questOpen).toBe(false);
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
      expect(questTalk(w, card(), "keeper")).toBeNull();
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
    const remembered = createQuestTable()(w, "vale", ["vale"]).find(t => t.owner === "moth");
    expect(remembered.quest.heardFrom).toBe("keeper");
    expect(pickedQuestAction(remembered.quest, legalActions(w), w.revision)).toBeNull();
    w.actors.moth.trust.vale = 2;
    const entry = createQuestTable()(w, "vale", ["vale", "keeper"]).find(t => t.owner === "moth");
    expect(entry).toMatchObject({ beside: "vale", quest: { heardFrom: "keeper" } });
    expect(questTalkCaption(entry.quest, "keeper", () => true)).toBe("Talk to the keeper · Trade Lamp for Black cloth");
    expect(questTalkCaption(entry.quest, "keeper", () => false)).not.toMatch(/keeper|Lamp|cloth/);
    expect(pickedQuestAction(entry.quest, legalActions(w), w.revision).action).toEqual(help());
    const chosen = reload(act(w, { kind: "assist", target: "moth" }));
    expect(playerQuestCards(chosen)[0]).toMatchObject({ assisting: "moth", seals: 0 });
    expect(chosen.actors.vale.arcana.questCount).toBe(1);
    w.actors.moth.want = null;
    expect(help()).toBeUndefined();
  });
});

it("raises the seller's priced quest once after Ask and leaves ordinary refusals alone", () => {
  const w = createWorld({ opening: false, seed: 17 });
  w.actors.vale.place = w.actors.moth.place = "pond";
  w.items.lamp.holder = "vale";
  const s = act(w, { kind: "ask", target: "moth", item: "cloth" });
  learnTold(s, "moth", "vale");
  s.actors.vale.offered = { from: "moth", turn: s.turn };
  const table = () => [tableQuest(s, "vale", "moth")];
  const pick = () => quotedAskCard(s, "vale", w.eventSeq, ["cloth"], table);
  expect(pick()?.id).toBe("offer:moth");
  expect(quotedAskCard(s, "vale", s.eventSeq, ["cloth"], table)).toBeNull();
  expect(quotedAskCard(s, "vale", w.eventSeq, ["lamp"], table)).toBeNull();
  delete s.actors.vale.offered;
  expect(pick()).toBeNull();
});
