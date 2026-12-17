import { describe, expect, it } from "vitest";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { levelOf, rankXp } from "../v2/card-game/want.mjs";
import { acceptHolderTarot, tarotOffer, validArcana } from "../v2/card-game/world/arcana.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

const owner = "greek-guard", item = "greek-bread", card = "arcanum-4";
const talk = { kind: "talk", target: owner };
const supper = { kind: "eat", item, target: owner };
const offer = s => tarotOffer(s, "vale", owner);
function follow(s) {
  if (s.actors.vale.place !== s.actors[owner].place)
    s = act(s, { kind: "move", target: s.actors[owner].place });
  return act(s, talk);
}
function guard(level, trust = 1) {
  const s = greekStart(), a = s.actors[owner];
  s.actors.vale.place = a.place;
  a.level = rankOf(level);
  a.xp = rankXp(a.level);
  a.trust.vale = trust;
  s.items[item].holder = "vale";
  s.usedUp = s.usedUp.filter(id => id !== item);
  return s;
}

describe("the person behind The Emperor", () => {
  lifeIn(false);

  it("recognizes a shared meal, then Talk, and preserves the invitation after departure", () => {
    const helped = reload(act(guard(3), supper));
    expect(levelOf(helped, owner)).toBe(4);
    expect(helped.actors[owner].glimpse.id).toBe(card);
    expect(levelOf(helped, "vale")).toBe(0);
    expect(offer(helped)).toBeNull();
    const invited = reload(act(helped, talk));
    expect(offer(invited)).toBe(card);
    expect(acceptHolderTarot(invited, "vale", owner)).toBe(true);
    const saved = reload(invited);
    expect(offer(saved)).toBeNull();
    expect(saved.actors.vale.upgrades ?? []).not.toContain(card);
    expect(saved.actors.vale.arcana.spread).toEqual([{ card, story: 0, face: "up" }]);
    saved.actors.vale.arcana.spread[0].story = 9;
    expect(validArcana(saved)).toBe(false);
  });

  it("needs a favor even at the level cap and accepts one at the starting level", () => {
    expect(offer(follow(act(guard(1), supper)))).toBe(card);
    expect(offer(act(guard(21), talk))).toBeNull();
    expect(offer(follow(act(guard(21), supper)))).toBe(card);
  });

  it("does not pay out again for asking back and regifting the same loaf", () => {
    const gift = { kind: "give", item, target: owner };
    const given = reload(act(guard(1, 0), gift));
    expect(levelOf(given, owner)).toBe(2);
    const returned = act(given, { kind: "ask", item, target: owner });
    const again = reload(act(returned, gift));
    expect(levelOf(again, owner)).toBe(2);
    expect(offer(follow(again))).toBe(card);
  });

  it("preserves the favor without paying again for another drink from the Well", () => {
    let s = guard(1);
    const water = "greek-water-jar";
    for (let i = 0; i < 2; i++) {
      s.items[water].holder = "vale";
      s = reload(act(s, { ...supper, item: water }));
      expect(s.items[water].holder).toBe("greek-well");
      expect(levelOf(s, owner)).toBe(2);
    }
    expect(offer(follow(s))).toBe(card);
  });

  it("lets someone who knew a departed giver remember the helper", () => {
    const s = act(guard(3), supper);
    const heir = "greek-baker", baker = s.actors[heir], giver = s.actors[owner];
    giver.talked = [heir];
    giver.fate = { state: "shade", place: giver.place, turn: s.turn };
    baker.level = rankOf(20);
    baker.xp = rankXp(baker.level);
    s.actors.vale.place = baker.place;
    const after = reload(act(s, { kind: "talk", target: heir }));
    expect(after.log.some(e => e.actorId === heir && e.text.includes("Gate Guard"))).toBe(true);
    expect(tarotOffer(after, "vale", heir)).toBe(card);
    expect(offer(after)).toBeNull();
  });

  it("credits no one for a declined invitation to supper", () => {
    const s = act(guard(20, 0), supper);
    expect(s.log.findLast(e => e.verb === "eat").accepted).toBe(false);
    expect(s.actors.vale.arcana?.favors ?? []).not.toContain(card);
    expect(offer(follow(s))).toBeNull();
  });
});
