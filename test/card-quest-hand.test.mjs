import { describe, expect, it } from "vitest";
import { questing } from "./helpers/first-quest.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { besideOwners, notBehindOwners, questStack, tableQuests } from "../v2/card-game/quest-hand.mjs";
import { questCards } from "../v2/card-game/quest-card.mjs";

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
  it("stays with its owner while the want stands, taken or not, and goes once met", () => {
    const s = talk(gathered("pond"), "moth");
    const taken = play1(s, (a) => a.kind === "accept" && a.target === "moth");
    expect(tableQuests(taken, "vale", ["moth"])).toMatchObject([
      { owner: "moth", quest: { offer: "moth", target: "lamp" } },
    ]);
    expect(notBehindOwners(questCards(taken, "vale"), () => tableQuests(taken, "vale", ["moth"]))).toEqual([]);
    expect(notBehindOwners(questCards(taken, "vale"), () => [])).toMatchObject([{ target: "lamp" }]);
    const met = play1(s, (a) => a.kind === "give" && a.item === "lamp" && a.target === "moth");
    expect(tableQuests(met, "vale", ["moth"])).toEqual([]);
  });

  it("lies face down until a Talk teaches it, then face up", () => {
    let s = gathered();
    const table = () => tableQuests(s, "vale", ["vale", "moth", "keeper"]);
    expect(table()).toEqual([{ id: "offer:moth", owner: "moth", quest: null }]);
    s = talk(s, "moth");
    expect(table()).toMatchObject([
      {
        id: "offer:moth",
        owner: "moth",
        quest: { offer: "moth", target: "lamp" },
      },
    ]);
    expect(besideOwners(["vale", "lamp", "moth", "cloth", "keeper"], table(), s)).toEqual([
      "vale",
      "lamp",
      "moth",
      "cloth",
      "offer:moth",
      "keeper",
    ]);
    expect(
      besideOwners(["vale", "lamp", "moth", "cloth", "station"], table(), s, (id) => id === "cloth"),
    ).toEqual(["vale", "lamp", "moth", "offer:moth", "cloth", "station"]);
  });
});

describe("the player's quest cards in the hand", () => {
  const ids = ["tarot:vale:a", "tarot:vale:b", "quest:0"];
  const at = (id, opts) => questStack(ids, id, { expanded: true, ...opts });

  it("lie in one stack: the top shows with the rest as edges beneath it", () => {
    expect(at("tarot:vale:a", { extra: 1 })).toMatchObject({ top: true, shown: true, under: 3, open: false });
    expect(at("tarot:vale:b")).toMatchObject({ top: false, shown: false, under: 0 });
    expect(at("quest:0", { extra: 1 })).toMatchObject({ shown: false, under: 0 });
  });

  it("fan out side by side when opened, each card chosen on its own", () => {
    expect(at("tarot:vale:a", { open: true })).toMatchObject({ shown: true, under: 0, open: true });
    expect(at("tarot:vale:b", { open: true })).toMatchObject({ shown: true, under: 0 });
    expect(at("quest:0", { open: true, extra: 2 })).toMatchObject({ shown: true, under: 2 });
  });

  it("keep a chosen lower card in view and hide all while the avatar is folded", () => {
    expect(at("tarot:vale:b", { chosen: true })).toMatchObject({ shown: true });
    expect(questStack(ids, "tarot:vale:a", { expanded: false })).toMatchObject({ shown: false });
  });

  it("show a lone quest as before, with its other held wants as edges", () => {
    expect(questStack(["quest:0"], "quest:0", { expanded: true, extra: 2, open: true })).toMatchObject({
      top: true, open: false, shown: true, under: 2,
    });
  });
});
