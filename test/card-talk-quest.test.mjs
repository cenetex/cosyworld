// Talk tells a want (#2196, rules 99; rules 133): a player's Talk that reveals
// a want records it as heard and hands the player nothing. The quest that
// would meet it is read with `questFor`, and a tap (a later package) takes it.
import { describe, expect, it } from "vitest";
import { questing } from "./helpers/first-quest.mjs";
import { recalled } from "../v2/card-game/quest-recall.mjs";
import { questFactId } from "../v2/card-game/knowledge.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  nameOf,
  validateWorld,
  wantAPI,
  wantText,
} from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { newWant, questsOf } from "../v2/card-game/want.mjs";
import { questOwners } from "../v2/card-game/quest-learn.mjs";
import {
  pruneTalkQuests,
  questFor,
  talkQuest,
  talkQuestFrom,
  toldWant,
} from "../v2/card-game/talk-quest.mjs";
import { act, reload } from "./helpers/play.mjs";
import { earnTalk } from "../v2/card-game/conversation.mjs";

const talk = (s, target) =>
  act(s, (a) => a.kind === "talk" && a.target === target);
const wait = (s) => act(s, (a) => a.kind === "wait" && !a.sleep);
// Vale, Pip and the keeper at the station; Pip wants the lit lamp, which
// Vale holds. Vale holds no quest.
function gathered(place = "station") {
  const s = enableMotives(questing(createWorld()));
  for (const id of ["vale", "moth", "keeper"]) s.actors[id].place = place;
  s.items.lamp.holder = "vale";
  s.actors.vale.want = null;
  return s;
}

describe("Talk tells a want", () => {
  it("records what was told, and holds no quest", () => {
    let s = talk(gathered(), "moth");
    expect(s.actors.vale.want).toBeNull();
    expect(questOwners(s, "vale")).toEqual(["moth"]);
    expect(toldWant(s, "vale", "moth")).toBe(true);
    expect(recalled(s, "vale")).toEqual([questFactId("moth", s.actors.moth.want)]);
    const again = talk(gathered(), "moth");
    earnTalk(again, "moth", "vale");
    expect(talk(again, "moth").knowledge.known.vale).toEqual(
      s.knowledge.known.vale,
    );
    const quest = questFor(s, "moth", s.actors.moth.want);
    expect(quest).toMatchObject({
      kind: "item",
      target: "lamp",
      step: { verb: "give", to: "moth" },
    });
    expect(wantText(quest)).toBe(
      `give the lit ${nameOf("lamp")} to ${nameOf("moth")}`,
    );
    s = reload(s);
    expect(validateWorld(s)).toBeTruthy();
  });

  it("stops being offered once their want changes", () => {
    let s = talk(gathered(), "moth");
    expect(toldWant(s, "vale", "moth")).toBe(true);
    s.actors.moth.want = newWant("place", "pond", s.turn);
    expect(toldWant(s, "vale", "moth")).toBe(false);
  });

  it("reads the quest that meets a place or a person they want", () => {
    const s = gathered();
    const bring = questFor(s, "moth", newWant("place", "pond", 0));
    expect(bring).toMatchObject({
      kind: "person",
      target: "moth",
      step: { verb: "bring", at: "pond" },
    });
    expect(wantText(bring)).toBe(`bring ${nameOf("moth")} to ${nameOf("pond")}`);
    const introduce = questFor(s, "moth", newWant("person", "keeper", 0));
    expect(introduce).toMatchObject({
      kind: "person",
      target: "moth",
      step: { verb: "bring", to: "keeper" },
    });
    expect(talkQuestFrom(bring)).toBe("moth");
    expect(talkQuestFrom(introduce)).toBe("moth");
    // A want Talk gives no quest for.
    expect(questFor(s, "moth", { kind: "connect", target: "humans" })).toBeNull();
  });

  it("meets the told quest for both: the helper's trust, and Pip's own XP", () => {
    let s = talk(gathered("pond"), "moth");
    const [vale, pip] = [s.actors.vale.xp, s.actors.moth.xp];
    s = act(
      s,
      (a) => a.kind === "give" && a.target === "moth" && a.item === "lamp",
    );
    expect(s.actors.vale.want).toBeNull();
    expect(s.actors.vale.closed["quest:from:moth"][1]).toContain("lamp");
    expect(s.actors.vale.xp).toBe(vale);
    expect(s.actors.moth.xp).toBeGreaterThan(pip);
    expect(s.actors.moth.trust.vale).toBe(1);
    expect(s.actors.vale.questRewards).toBeUndefined();
  });

  it("meets a give quest by a Trade that hands the item over, as a Give does", () => {
    let s = talk(gathered("pond"), "moth");
    s.items.cloth.holder = "moth";
    s = act(
      s,
      (a) => a.kind === "trade" && a.target === "moth" && a.item === "lamp",
    );
    expect(s.items.lamp.holder).toBe("moth");
    expect(s.actors.vale.want).toBeNull();
    expect(s.actors.vale.closed["quest:from:moth"][1]).toContain("lamp");
    expect(s.actors.vale.arcana).toMatchObject({ questCount: 1 });
    expect(s.actors.moth.trust.vale).toBe(1);
  });

  it("closes nothing when their want changes first, without a refusal", () => {
    let s = talk(gathered(), "moth");
    const xp = s.actors.vale.xp;
    s.actors.moth.want = newWant("place", "pond", s.turn);
    s = wait(s);
    expect(s.actors.vale.want).toBeNull();
    expect(s.actors.vale.closed).toBeUndefined();
    expect(s.actors.vale.xp).toBe(xp);
    expect(validateWorld(reload(s))).toBeTruthy();
  });

  it("prunes only a player's Talk quest", () => {
    const s = gathered();
    s.actors.vale.want = {
      ...newWant("item", "lamp", 0),
      step: { verb: "give", to: "moth" },
    };
    s.actors.moth.want = newWant("place", "pond", 0);
    pruneTalkQuests(s, wantAPI(s));
    expect(questsOf(s, "vale")).toEqual([]);
  });

  it("is for players only", () => {
    const s = gathered();
    s.actors.keeper.want = newWant("item", "bell", 0);
    expect(talkQuest(s, "keeper", "moth", wantAPI(s))).toBeNull();
    expect(questOwners(s, "keeper")).toEqual([]);
    // A want Talk gives no quest for records nothing.
    s.actors.moth.want = null;
    expect(talkQuest(s, "vale", "moth", wantAPI(s))).toBeNull();
    expect(questOwners(s, "vale")).toEqual([]);
  });

  it("refuses a malformed saved record", () => {
    const s = talk(gathered(), "moth");
    // A Talk quest with both a place and a person is no quest.
    const bad = JSON.parse(encodeSave(s));
    bad.actors.vale.want = {
      ...newWant("person", "moth", 0),
      step: { verb: "bring", at: "pond", to: "keeper" },
    };
    expect(() => decodeSave(JSON.stringify(bad))).toThrow();
  });
});
