import { beforeAll, describe, expect, it } from "vitest";
import "./helpers/still-cast.mjs";
import { decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { knowsFact, questFactId } from "../v2/card-game/knowledge.mjs";
import { recalled, RECALL_LIMIT } from "../v2/card-game/quest-recall.mjs";
import { rememberedQuests } from "../v2/card-game/quest-hand.mjs";
import { openDoorStart } from "./helpers/open-door.mjs";

let start;
beforeAll(() => {
  start = openDoorStart();
});
const OWNERS = ["moth", "keeper", "badger", "greek-ismene"];
const fresh = () => {
  const s = structuredClone(start);
  delete s.actors.vale.recall;
  for (const id of Object.keys(s.knowledge.known.vale ?? {})) delete s.knowledge.known.vale[id];
  return s;
};
const factOf = (s, owner) => questFactId(owner, s.actors[owner].want);
function tell(s, ...owners) {
  for (const owner of owners) learnTold(s, owner, "vale");
  return s;
}

describe("a player remembers the last three quests learned", () => {
  it("keeps the newest three and forgets the oldest", () => {
    const s = tell(fresh(), ...OWNERS);
    expect(RECALL_LIMIT).toBe(3);
    expect(recalled(s, "vale")).toEqual(OWNERS.slice(1).map((o) => factOf(s, o)));
  });

  it("a forgotten quest is still known, so its owner still counts it as told", () => {
    const s = tell(fresh(), ...OWNERS);
    expect(knowsFact(s, "vale", factOf(s, "moth"))).toBe(true);
  });

  it("talking about a quest again makes it the newest", () => {
    const s = tell(fresh(), "moth", "keeper", "badger", "moth", "greek-ismene");
    expect(recalled(s, "vale")).toEqual(["badger", "moth", "greek-ismene"].map((o) => factOf(s, o)));
  });

  it("residents keep no list", () => {
    const s = fresh();
    learnTold(s, "keeper", "moth");
    expect(s.actors.moth.recall).toBeUndefined();
  });

  it("a save without the list starts from the newest quests already known", () => {
    const s = tell(fresh(), ...OWNERS);
    delete s.actors.vale.recall;
    OWNERS.forEach((o, turn) => (s.knowledge.known.vale[factOf(s, o)].learnedTurn = turn));
    expect(recalled(s, "vale")).toEqual(OWNERS.slice(1).map((o) => factOf(s, o)));
  });
});

describe("the remembered list in a save", () => {
  it("survives a round trip", () => {
    const s = tell(fresh(), ...OWNERS);
    expect(decodeSave(encodeSave(s)).actors.vale.recall).toEqual(s.actors.vale.recall);
  });

  it.each([
    ["more than three", (ids) => [...ids, "quest:moth:pond"]],
    ["a repeat", (ids) => [ids[0], ids[0]]],
    ["an empty list", () => []],
    ["something other than a quest", (ids) => [ids[0], "topic:weather"]],
  ])("rejects %s", (_, make) => {
    const s = tell(fresh(), ...OWNERS);
    s.actors.vale.recall = make(s.actors.vale.recall);
    expect(() => decodeSave(encodeSave(s))).toThrow();
  });
});

describe("the remembered quests the hand can show", () => {
  it("lists live remembered quests newest first", () => {
    const s = tell(fresh(), ...OWNERS);
    const shown = rememberedQuests(s, "vale");
    expect(shown.map((card) => card.offer)).toEqual(["greek-ismene", "badger", "keeper"]);
  });

  it("drops a quest whose owner no longer wants it", () => {
    const s = tell(fresh(), ...OWNERS);
    s.actors.badger.want = null;
    expect(rememberedQuests(s, "vale").map((card) => card.offer)).toEqual(["greek-ismene", "keeper"]);
  });
});
