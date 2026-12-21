import { describe, expect, it } from "vitest";
import { questing } from "./helpers/first-quest.mjs";
import { createWorld, legalActions, play, holdChoice, encodeSave, decodeSave } from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { syncTableFold, besideOwners, previewRequest, notBehindOwners, questPile, createQuestTable, tableQuests } from "../v2/card-game/quest-hand.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { levelCards, questCards, offerWords, tarotBack } from "../v2/card-game/quest-card.mjs";
import { questSceneView } from "../v2/card-game/quest-screen.mjs";

const talk = (s, target) =>
  play(
    s,
    legalActions(s).find((a) => a.kind === "talk" && a.target === target),
  ).state;

const gathered = (place = "station") => {
  const s = enableMotives(questing(createWorld()));
  for (const id of ["vale", "moth", "keeper"]) s.actors[id].place = place;
  s.items.lamp.holder = "vale";
  s.actors.vale.want = null;
  s.actors.keeper.want = null;
  return s;
};
const play1 = (s, pick) => play(s, legalActions(s).find(pick)).state;

describe("the quest card behind a resident", () => {
  it("distinguishes unread, locked and revealed cards when the hand folds", () => {
    const s = gathered();
    const fold = { dataset: {}, style: { setProperty() {}, removeProperty() {} } };
    const face = (quest) => {
      syncTableFold(fold, s, { quest }, () => true, false);
      return fold.dataset.face;
    };
    expect(face(null)).toBe("down");
    const request = { actor: "vale", offer: "moth", kind: "item", target: "lamp" };
    expect(face({ ...request, talk: "locked" })).toBe("locked");
    expect(face({ ...request, holderCard: "arcanum-0" })).toBe("invitation");
    expect(face(request)).toBe("up");
  });

  it("keeps Pip’s first request on top of the invitation and further conversation through reload", () => {
    const table = createQuestTable();
    let s = createWorld({ opening: true, seed: 17 });
    const hold = item => holdChoice(s, "vale", { item, revision: s.revision });
    hold(null);
    s = play1(s, a => a.kind === "move" && a.target === "pond" && !a.item);
    hold("lamp");
    const offers = () => table(s, "vale", ["moth"]);
    const pick = e => pickedQuestAction(previewRequest(e, "vale").quest, legalActions(s));
    const request = offers()[0];
    expect(pick(request).tap).toBe("Reveal");
    s = decodeSave(encodeSave(play(s, pick(request).action).state));
    const [heard, invitation, conversation] = offers();
    expect(heard).toMatchObject({ id: request.id, quest: { target: "lamp" } });
    const stack = picked => questPile({ actor: "vale", own: [], table: offers(), selected: ["moth"], picked });
    expect(stack()(heard.id)).toMatchObject({ shown: true, under: 2, next: invitation.id });
    expect(pick(invitation).tap).toBe("Help Pip");
    expect(stack(invitation.id)(heard.id)).toMatchObject({ shown: false, fanned: true });
    expect(stack(invitation.id)(invitation.id).next).toBe(conversation.id);
    expect(pick(conversation).tap).toBe("Reveal");
    expect(stack(conversation.id)(conversation.id).next).toBe(heard.id);
  });

  it("shows only a locked back for both the invitation and the unfinished story", () => {
    const s = talk(gathered("pond"), "moth");
    const invitation = tableQuests(s, "vale", ["moth"])[0].quest;
    const accepted = play1(s, a => a.kind === "accept" && a.holder === "moth");
    const held = levelCards(accepted, "vale").find(q => q.target === "arcanum-0");
    for (const q of [invitation, held]) {
      expect(q.instruction).toContain("Pip");
      expect(questSceneView(s, q, () => true)).toEqual({ kind: "arcanum", art: tarotBack("locked") });
    }
  });

  it("previews how to learn a request without learning or accepting it", () => {
    const entry = { id: "offer:greek-sanctuary", owner: "greek-sanctuary", quest: null };
    const { quest } = previewRequest(entry, "vale");
    expect(offerWords(quest)).toBe("Wait here to learn what’s missing");
    expect(quest.target).toBe(entry.owner);
    expect(entry.quest).toBeNull();
  });

  it("offers Talk only for the unheard resident and their legal conversation", () => {
    const world = createWorld({ seed: 17, opening: false });
    world.actors.vale.place = "ruby-high-courtyard";
    world.crossings["station-ruby-high-courtyard"].discovered = true;
    const entry = tableQuests(world, "vale", ["ruby-high-mika"])[0];
    const { quest } = previewRequest(entry, "vale");
    const legal = legalActions(world);
    const pick = pickedQuestAction(quest, legal);
    expect(pick).toMatchObject({ tap: "Reveal", action: { kind: "talk", target: entry.owner } });
    expect(pickedQuestAction(quest, legal.filter(a => a.key !== pick.action.key))).toBeNull();
    expect(pickedQuestAction({ ...quest, kind: "place" }, legal)).toBeNull();
    const greeting = pickedQuestAction({ ...quest, key: `offer:${entry.owner}:talk` }, legal);
    expect(greeting.action.requestOwner).toBeUndefined();
    expect(pick.action.requestOwner).toBe(entry.owner);
    const after = play(world, pick.action).state;
    expect(tableQuests(after, "vale", [entry.owner])[0].quest.target).toBe("ruby-high-hall-pass");
  });

  it("stays with its owner while the want stands, and goes once met", () => {
    const s = talk(gathered("pond"), "moth");
    expect(legalActions(s).filter(a => a.kind === "accept")).toMatchObject([{ holder: "moth" }]);
    expect(tableQuests(s, "vale", ["moth"])).toMatchObject([
      { owner: "moth", quest: { holderCard: "arcanum-0" } },
      { owner: "moth", quest: { offer: "moth", target: "lamp" } },
    ]);
    expect(questCards(s, "vale")).toEqual([]);
    expect(notBehindOwners(questCards(s, "vale"), () => tableQuests(s, "vale", ["moth"]))).toEqual([]);
    const met = play1(s, (a) => a.kind === "give" && a.item === "lamp" && a.target === "moth");
    expect(tableQuests(met, "vale", ["moth"])).toMatchObject([{ quest: { holderCard: "arcanum-0" } }]);
  });

  it("lies face down until a Talk teaches it, then face up", () => {
    let s = gathered();
    const table = () => tableQuests(s, "vale", ["vale", "moth", "keeper"]).filter(entry => !entry.quest?.holderCard);
    expect(table()).toEqual([{ id: "offer:moth", owner: "moth", quest: null }]);
    const down = besideOwners(["vale", "lamp", "moth", "cloth", "keeper"], table());
    s = talk(s, "moth");
    expect(besideOwners(["vale", "lamp", "moth", "cloth", "keeper"], table())).toEqual(down);
    expect(table()).toMatchObject([
      {
        id: "offer:moth",
        owner: "moth",
        quest: { offer: "moth", target: "lamp" },
      },
    ]);
    expect(besideOwners(["vale", "lamp", "moth", "cloth", "keeper"], table())).toEqual([
      "vale",
      "lamp",
      "offer:moth",
      "moth",
      "cloth",
      "keeper",
    ]);
    expect(
      besideOwners(["vale", "lamp", "moth", "cloth", "station"], table()),
    ).toEqual(["vale", "lamp", "offer:moth", "moth", "cloth", "station"]);
  });
});

describe("the player's quest cards in the hand", () => {
  const ids = ["tarot:vale:a", "tarot:vale:b", "quest:0"];
  const pile = (options = {}) => questPile({
    actor: "vale", own: ids, picked: false, selected: ["vale"], table: [], ...options,
  });

  it("keeps exactly one face up as the stack cycles, including after reselecting the top", () => {
    for (const picked of [false, ...ids]) {
      const at = pile({ picked });
      const top = picked || ids[0];
      expect(ids.filter(id => at(id).shown)).toEqual([top]);
      expect(at(top)).toMatchObject({ top: true, under: 2, open: false, next: ids[(ids.indexOf(top) + 1) % ids.length] });
    }
    expect(ids.some(id => pile({ selected: [] })(id).shown)).toBe(false);
  });

  it("keeps an expanded inventory and arrival requests tucked until their own card is chosen", () => {
    const table = [
      { owner: "oil", id: "offer:oil" },
      { owner: "keeper", beside: "pond", id: "offer:keeper", quest: { atCall: true } },
    ];
    const show = (selected) => {
      const at = pile({ table, selected, expanded: new Set(["vale", "pond"]) });
      return [...ids, "offer:oil", "offer:keeper"].filter(id => at(id).shown);
    };
    expect(show([])).toEqual([]);
    expect(show(["lamp"])).toEqual([]);
    expect(show(["oil"])).toEqual(["offer:oil"]);
    expect(show(["pond"])).toEqual(["offer:keeper"]);
  });

  it("shows only the chosen holder's request even with several owners expanded", () => {
    const table = ["moth", "oil"].map(owner => ({ owner, id: `offer:${owner}` }));
    const options = { table, selected: ["vale", "moth"], expanded: new Set(["vale", "moth", "oil"]) };
    const shown = at => [...ids, "offer:moth", "offer:oil"].filter(id => at(id).shown);
    expect(shown(pile(options))).toEqual(["offer:moth"]);
    expect(shown(pile({ ...options, picked: "offer:oil" }))).toEqual(["offer:oil"]);
    expect(shown(pile({ ...options, dreams: ids.slice(0, 2) }))).toEqual(ids.slice(0, 2));
  });

  it("keeps the three distant memories in the sheet and off the level V hand", () => {
    const s = createWorld({ opening: false, seed: 17 });
    s.actors.vale.place = "attic";
    s.actors.vale.arcana = { proved: [], did: [], questCount: 10, readings: 0 };
    for (const id of ["moth", "keeper", "badger", "greek-baker", "greek-shipmaster"]) learnTold(s, id, "vale");
    expect(tableQuests(s, "vale", ["vale"]).filter(t => t.beside === "vale")).toHaveLength(3);
    expect(createQuestTable()(s, "vale", ["vale"])).toEqual([]);
  });
});
