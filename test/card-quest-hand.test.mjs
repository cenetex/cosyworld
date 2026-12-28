import { describe, expect, it } from "vitest";
import { isNight } from "../v2/card-game/level-tiers.mjs";
import { questing } from "./helpers/first-quest.mjs";
import { createWorld, legalActions, play, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { besideOwners, previewRequest, notBehindOwners, questPile, createQuestTable, tableQuests } from "../v2/card-game/quest-hand.mjs";
import { cardActions, playText } from "../v2/card-game/cards.mjs";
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
  it("shows the playable invitation and keeps the unfinished story locked", () => {
    const s = talk(gathered("pond"), "moth");
    const invitation = tableQuests(s, "vale", ["moth"])[0].quest;
    const accepted = play1(s, a => a.kind === "accept" && a.holder === "moth");
    const held = levelCards(accepted, "vale").find(q => q.target === "arcanum-0");
    expect(questSceneView(s, invitation, () => true)).toMatchObject({ kind: "person", target: "moth", verb: "Help" });
    expect(questSceneView(s, held, () => true)).toEqual({ kind: "arcanum", art: tarotBack("locked") });
    expect(createQuestTable()(s, "vale", ["moth"])[0].quest.target).toBe("lamp");
  });

  it("previews how to learn a request without learning or accepting it", () => {
    const entry = { id: "offer:greek-sanctuary", owner: "greek-sanctuary", quest: null };
    const { quest } = previewRequest(entry, "vale");
    expect(offerWords(quest)).toBe("Reveal what’s missing");
    expect(quest.target).toBe(entry.owner);
    expect(entry.quest).toBeNull();
    const wait = { actor: "vale", kind: "wait" };
    const other = [{ ...wait, sleep: true }, { ...wait, guards: true }, { ...wait, actor: "moth" }];
    expect(pickedQuestAction(quest, other)).toBeNull();
    expect(pickedQuestAction(quest, [...other, wait])).toMatchObject({ action: wait, tap: "Reveal" });
  });

  it("offers the same wake on the sleeper and the locked request, without playing either", () => {
    const world = gathered();
    const pip = world.actors.moth;
    pip.sleeping = { place: pip.place, since: world.turn, until: world.turn + 5 };
    pip.trust.vale = 2;
    const entry = createQuestTable()(world, "vale", ["moth"]).find(e => e.quest?.talk);
    expect(entry?.quest.lock).toBe("Asleep");
    const { actions } = cardActions(world, ["moth"]);
    expect(actions).toMatchObject([{ kind: "wake", target: "moth", label: "Wake" }]);
    const pick = pickedQuestAction(entry.quest, legalActions(world));
    expect(pick).toMatchObject({ action: actions[0], label: "Wake", title: playText(actions[0]) });
    expect(pick.title).toMatch(/trust/i);
    expect(pickedQuestAction(entry.quest, [])).toBeNull();
    expect(pip.trust.vale).toBe(2);
    expect(pip.sleeping).toBeDefined();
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
    expect(pickedQuestAction({ ...quest, kind: "place" }, [pick.action])).toBeNull();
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
    const after = tableQuests(met, "vale", ["moth"]);
    expect(after[0]).toMatchObject({ quest: { holderCard: "arcanum-0" } });
    expect(after.map((entry) => entry.quest?.target)).not.toContain("lamp");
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

  it("shows only the top of a stack until opened and leaves single cards direct", () => {
    const closed = pile();
    expect(ids.filter(id => closed(id).shown)).toEqual(ids.slice(0, 1));
    expect(closed(ids[0])).toMatchObject({ under: 2, expandable: true, chosen: false, open: false });
    expect(closed(ids[1])).toMatchObject({ under: 0, expandable: false, shown: false });
    const single = pile({ own: ids.slice(0, 1) });
    expect(single(ids[0])).toMatchObject({ shown: true, under: 0, expandable: false });
    expect(single.group).toBeNull();
  });

  it("fans real siblings without selecting, and stays open when a selected card is lowered", () => {
    let fan = pile().group;
    for (const picked of [false, ...ids, false]) {
      const at = pile({ picked, fan });
      fan = at.fanned;
      expect(ids.filter(id => at(id).shown)).toEqual(ids);
      ids.forEach((id, index) => expect(at(id)).toMatchObject({
        chosen: id === picked, index, count: ids.length, under: 0, open: true, expandable: index === 0,
      }));
    }
    expect(ids.some(id => pile({ selected: [] })(id).shown)).toBe(false);
  });

  it("refolds on a new group or holder, and preserves the chosen Major through its turn", () => {
    const fan = pile().group;
    expect(pile({ selected: [], fan }).fanned).toBeNull();
    expect(pile({ own: ids.slice(1), fan }).fanned).toBeNull();
    expect(pile({ selected: ["moth"], table: [
      { id: "offer:moth", owner: "moth" }, { id: "offer:moth:talk", owner: "moth" },
    ], fan })("offer:moth")).toMatchObject({ under: 1, open: false });
    const turned = pile({ own: ["quest:0", "tarot:vale:arcanum-0"], picked: "tarot:vale:arcanum-0", fan });
    expect(turned("tarot:vale:arcanum-0")).toMatchObject({ chosen: true, shown: true, open: true });
  });

  it("puts the Listener's offer on top and keeps the dream choice spread open", () => {
    const listener = "offer:listener";
    const table = [listener + ":talk", listener].map(id => ({ id, owner: "listener" }));
    const at = pile({ table, listener, selected: [] });
    expect(at(listener)).toMatchObject({ shown: true, under: 1, expandable: true });
    expect(at(listener + ":talk").shown).toBe(false);
    const dreams = pile({ dreams: ids });
    expect(ids.every(id => dreams(id).shown && !dreams(id).expandable)).toBe(true);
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

it("reveals the Gate Guard’s earned Help once and shows no card for a rumour", () => {
  const guard = "greek-guard", wine = "greek-wine-skin", table = createQuestTable();
  let world = enableMotives(createWorld({ seed: 13 }));
  world.crossings["pond-greek-harbor"].discovered = true;
  world.packs["greek-drama"].met[guard] = 0;
  for (const id of ["vale", "moth", "keeper", guard]) world.actors[id].place = "station";
  world.turn = world.revision = 25;
  world.items[wine].holder = "vale";
  world = play1(world, a => a.kind === "give" && a.item === wine && a.target === guard);
  const cards = () => table(world, "vale", [guard]);
  const reveal = () => {
    const back = cards().find(c => !c.quest);
    const pick = pickedQuestAction(previewRequest(back, "vale").quest, legalActions(world));
    expect(pick.tap).toBe("Reveal");
    world = play(world, pick.action).state;
  };
  expect(isNight(world)).toBe(true);
  expect(world.actors[guard].want.step.with).toBe("greek-shipmaster");
  reveal();
  const help = { owner: guard, quest: { holderCard: "arcanum-4" } };
  expect(cards()).toMatchObject([help]);
  world = decodeSave(encodeSave(world));
  expect(cards()).toMatchObject([help]);
  const news = { kind: "item", subject: "bell", at: "pond", holder: null, teller: null, hops: 0, day: 0 };
  world = structuredClone(world);
  world.actors.vale.rumours = [news];
  world.actors[guard].rumours = [];
  expect(cards()).toMatchObject([help]);
  world = structuredClone(world);
  world.actors.vale.rumours = [];
  world.actors[guard].rumours = [news];
  expect(cards()).toMatchObject([help]);
});

it("does not hand back Myrto’s face-down card once there is nothing new behind it", () => {
  const myrto = "greek-shipmaster", table = createQuestTable();
  let world = enableMotives(createWorld({ seed: 7, opening: false }));
  world.crossings["pond-greek-harbor"].discovered = true;
  for (const id of ["vale", myrto, "greek-guard"]) world.actors[id].place = "greek-harbor";
  world.actors[myrto].trust.vale = 1;
  world.items["greek-wine-skin"].holder = "greek-guard";
  const back = () => table(world, "vale", [myrto]).find(c => c.owner === myrto && !c.quest);
  const lines = [];
  while (back() && lines.length < 6) {
    world = play(world, pickedQuestAction(previewRequest(back(), "vale").quest, legalActions(world)).action).state;
    lines.push(world.log.findLast(e => e.actorId === "vale" && e.verb === "talk").text);
  }
  expect(table(world, "vale", [myrto])).toContainEqual(expect.objectContaining({ owner: myrto, quest: expect.objectContaining({ target: "greek-ship" }) }));
  expect(back()).toBeUndefined();
  expect(new Set(lines).size).toBe(lines.length);
  world = decodeSave(encodeSave(world));
  expect(back()).toBeUndefined();
});

it("keeps the Vodník's lock alone until his pipe request can turn over", () => {
  const id = "willows-vodnik", table = createQuestTable();
  let world = createWorld({ seed: 7 });
  world.actors.vale.place = "willows-thicket";
  while (!isNight(world)) world.turn++;
  world.revision = world.turn;
  world = play(world, legalActions(world).find(a => a.kind === "wait" && !a.sleep)).state;
  const cards = () => table(world, "vale", [id]).map(entry => previewRequest(entry, "vale").quest);
  expect(cards()).toEqual([expect.objectContaining({ needsTrust: true })]);
  world = structuredClone(world);
  world.actors[id].trust.vale = 1;
  const picked = pickedQuestAction(cards()[0], legalActions(world));
  expect(picked).toMatchObject({ tap: "Reveal", action: { requestOwner: id } });
  world = play(world, picked.action).state;
  expect(cards()).toEqual([expect.objectContaining({ target: "willows-pipe" })]);
});

it("only offers a meeting from a matching personal card", () => {
  const action = { key: "meet", actor: "vale", kind: "talk", target: "moth" };
  const card = { actor: "vale", target: "moth", phase: "personal" };
  const pick = quest => pickedQuestAction(quest, [action], 0, null, { action });
  expect(pick(card)).toBeNull();
  const personal = { want: { step: { verb: "meet" } } };
  expect(pick({ ...card, personal })).toMatchObject({ action, tap: "Meet" });
  expect(pick({ ...card, personal, target: "keeper" })).toBeNull();
});
