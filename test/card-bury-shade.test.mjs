import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { availableCards, cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import { usedUp } from "../v2/card-game/item-use.mjs";
import { entityActive } from "../v2/card-game/pack-registry.mjs";

const RITE = ["greek-oil-flask", "cloth", "greek-shovel"];
const NIGHT = 30,
  DAY = 6;
const shadeWorld = ({ rite = RITE, turn = NIGHT } = {}) => {
  const s = createWorld({ seed: 5 });
  s.turn = s.revision = turn;
  const place = homeOf("moth", s);
  s.actors.moth.place = place;
  s.actors.moth.fate = { state: "shade", place, turn: 0 };
  s.actors.moth.want = null;
  s.actors.vale.place = place;
  const away = Object.keys(s.locations).find((id) => id !== place);
  for (const id of RITE) s.items[id].holder = rite.includes(id) ? place : away;
  return { s, place };
};
const bury = (s) => legalActions(s, "vale").find((a) => a.kind === "bury" && a.target === "moth");
const kindsOf = (s, id) => new Set(legalActions(s, id).map((a) => a.kind));

describe("burying a shade", () => {
  it("offers Bury on the shade's card at night once oil, cloth and shovel are there", () => {
    const { s } = shadeWorld();
    expect(bury(s)).toBeTruthy();
    const chosen = cardPlay(s, ["moth"]).action;
    expect(chosen?.kind).toBe("bury");
    expect(playLabel(chosen, s)).toBe("Bury");
  });

  it("offers Talk, not Bury, while any rite item is missing", () => {
    for (const missing of RITE) {
      const { s } = shadeWorld({ rite: RITE.filter((id) => id !== missing) });
      expect(bury(s)).toBeUndefined();
      expect(cardPlay(s, ["moth"]).action?.kind).toBe("talk");
    }
  });

  it("makes a grave, spends the oil and cloth and leaves the shovel", () => {
    const { s, place } = shadeWorld();
    const result = play(s, bury(s));
    expect(result.ok, result.error).toBe(true);
    const next = result.state;
    expect(next.actors.moth.fate).toMatchObject({ state: "grave", place });
    expect(next.items["greek-oil-flask"].holder).not.toBe(place);
    expect(usedUp(next, "cloth") || next.items.cloth.holder !== place).toBe(true);
    expect(next.items["greek-shovel"].holder).toBe(place);
    expect(usedUp(next, "greek-shovel")).toBe(false);
  });

  it("lets a shade only talk or wait at night, and never bury", () => {
    const { s } = shadeWorld();
    s.actors.vale.fate = { state: "shade", place: s.actors.vale.place, turn: 0 };
    const kinds = kindsOf(s, "vale");
    expect([...kinds].every((k) => ["talk", "wait"].includes(k))).toBe(true);
    expect(kinds.has("talk")).toBe(true);
    expect(kinds.has("wait")).toBe(true);
  });
});

describe("shades by day", () => {
  it("hides a shade's card and every play on it by day", () => {
    const { s } = shadeWorld({ turn: DAY });
    expect(availableCards(s)).not.toContain("moth");
    expect(legalActions(s, "vale").some((a) => a.target === "moth")).toBe(false);
    expect(bury(s)).toBeUndefined();
  });

  it("shows the same shade by night", () => {
    const { s } = shadeWorld();
    expect(availableCards(s)).toContain("moth");
  });

  it("lets a player shade only wait by day", () => {
    const { s } = shadeWorld({ turn: DAY });
    s.actors.vale.fate = { state: "shade", place: s.actors.vale.place, turn: 0 };
    expect([...kindsOf(s, "vale")]).toEqual(["wait"]);
    expect(availableCards(s)).toContain("vale");
  });

  it("keeps a player's grave on the table by day", () => {
    const { s, place } = shadeWorld({ turn: DAY });
    s.actors.vale.fate = { state: "grave", place, turn: 0, buriedAt: 0 };
    expect(entityActive(s, "vale")).toBe(true);
    expect(availableCards(s)).toContain("vale");
  });
});
