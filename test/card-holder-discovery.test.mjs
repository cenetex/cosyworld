import { describe, expect, it } from "vitest";
import { rankOf } from "../v2/card-game/level-tiers.mjs";
import { levelOf, rankXp } from "../v2/card-game/want.mjs";
import { acceptHolderTarot, tarotOffer, validArcana } from "../v2/card-game/world/arcana.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

const owner = "greek-elder", item = "greek-bread", card = "arcanum-20";
const talk = { kind: "talk", target: owner };
const supper = { kind: "eat", item, target: owner };
const offer = s => tarotOffer(s, "vale", owner);
function follow(s) {
  if (s.actors.vale.place !== s.actors[owner].place)
    s = act(s, { kind: "move", target: s.actors[owner].place });
  return act(s, talk);
}
function elder(level, trust = 1) {
  const s = greekStart(), a = s.actors[owner];
  s.actors.vale.place = a.place;
  a.level = rankOf(level);
  a.xp = rankXp(a.level);
  a.trust.vale = trust;
  s.items[item].holder = "vale";
  s.usedUp = s.usedUp.filter(id => id !== item);
  return s;
}

describe("the person behind Judgement", () => {
  lifeIn(false);

  it("uses the Elder’s home level, then Talk, and preserves the invitation after departure", () => {
    const helped = reload(act(elder(19), supper));
    expect(levelOf(helped, owner)).toBe(20);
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

  it("keeps the offer closed at nineteen and opens it for a late helper at twenty-one", () => {
    expect(offer(follow(act(elder(18), supper)))).toBeNull();
    expect(offer(act(elder(21), talk))).toBeNull();
    expect(offer(follow(act(elder(21), supper)))).toBe(card);
  });

  it("lets someone who knew a departed giver remember the helper", () => {
    const s = act(elder(19), supper);
    const heir = "greek-baker", baker = s.actors[heir], giver = s.actors[owner];
    giver.talked = [heir];
    giver.fate = { state: "shade", place: giver.place, turn: s.turn };
    baker.level = rankOf(20);
    baker.xp = rankXp(baker.level);
    s.actors.vale.place = baker.place;
    const after = reload(act(s, { kind: "talk", target: heir }));
    expect(after.log.some(e => e.actorId === heir && e.text.includes("Chorus Elder"))).toBe(true);
    expect(tarotOffer(after, "vale", heir)).toBe(card);
    expect(offer(after)).toBeNull();
  });

  it("credits no one for a declined invitation to supper", () => {
    const s = act(elder(20, 0), supper);
    expect(s.log.findLast(e => e.verb === "eat").accepted).toBe(false);
    expect(s.actors.vale.arcana?.favors ?? []).not.toContain(card);
    expect(offer(follow(s))).toBeNull();
  });
});
