import { describe, expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { availableCards, cardPlay, playLabel } from "../v2/card-game/cards.mjs";
import { exits } from "../v2/card-game/world/geography.mjs";
import { portrait, sceneStaging } from "../v2/card-game/scene.mjs";
import { gone, usedUp } from "../v2/card-game/item-use.mjs";
import { entityActive, packGroup } from "../v2/card-game/pack-registry.mjs";

const RITE = ["greek-oil-flask", "greek-shelter-blanket", "greek-shovel"];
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
  for (const id of [...RITE, "cloth"]) s.items[id].holder = rite.includes(id) ? place : away;
  return { s, place };
};
const bury = (s) => legalActions(s, "vale").find((a) => a.kind === "bury" && a.target === "moth");
const kindsOf = (s, id) => new Set(legalActions(s, id).map((a) => a.kind));

describe("burying a shade", () => {
  it("offers Bury on the shade's card at night once oil, Linen and shovel are there", () => {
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
      expect(legalActions(s, "vale").some((a) => a.kind === "talk" && a.target === "moth")).toBe(true);
    }
  });

  it("leaves the Black cloth out of the rite", () => {
    const { s } = shadeWorld({ rite: ["greek-oil-flask", "cloth", "greek-shovel"] });
    expect(bury(s)).toBeUndefined();
  });

  it("makes a grave, uses up the oil and Linen for now and leaves the shovel", () => {
    const { s, place } = shadeWorld();
    const result = play(s, bury(s));
    expect(result.ok, result.error).toBe(true);
    const next = result.state;
    expect(next.actors.moth.fate).toMatchObject({ state: "grave", place });
    expect(next.items["greek-oil-flask"].holder).not.toBe(place);
    expect(usedUp(next, "greek-shelter-blanket")).toBe(true);
    expect(gone(next, "greek-shelter-blanket")).toBe(false);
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

describe("on-site shade, home door unlock, and home burial", () => {
  it("opens a locked home door permanently after talking to a shade and buries the sleeping-pose corpse at home", () => {
    let s = createWorld({ seed: 5 });
    s.sharedVersion = 1;
    s.controlledActors = s.presentActors = ["vale", "ada"];
    s.turn = s.revision = NIGHT;
    const door = s.doors.loft;
    s.actors.ada.place = "pond";
    s.actors.ada.fate = { state: "shade", place: "pond", home: "loft", turn: 1 };
    // Remove shears so Sail Loft door is locked.
    s.items.shears.holder = "attic";
    s.actors.vale.place = door;
    expect(exits(s, door, "vale")).not.toContain("loft");
    // Talk to Sage's shade at Black Pond where she died.
    s.actors.vale.place = "pond";
    const talk = legalActions(s, "vale").find((a) => a.kind === "talk" && a.target === "ada");
    expect(talk).toBeTruthy();
    s = play(s, talk).state;
    expect(s.actors.ada.fate.heard).toBe(true);
    // The locked Sail Loft door is now permanently open.
    expect(exits(s, door, "vale")).toContain("loft");
    // Inside Sail Loft by day, Sage appears in her sleeping pose and can be buried there.
    s.turn = s.revision = NIGHT + 24;
    s.actors.vale.place = "loft";
    for (const id of RITE) s.items[id].holder = "loft";
    expect(availableCards(s)).toContain("ada");
    expect(portrait("ada", null, s)).toContain("ada-sleeping");
    expect(sceneStaging(s).actors).toContainEqual(expect.objectContaining({ id: "ada", pose: "sleep" }));
    const buryAda = legalActions(s, "vale").find((a) => a.kind === "bury" && a.target === "ada");
    expect(buryAda).toBeTruthy();
    s = play(s, buryAda).state;
    expect(s.actors.ada.fate).toMatchObject({ state: "grave", place: "loft", heard: true });
    expect(s.actors.ada.place).toBe("loft");
    // Door stays open permanently even after burial.
    expect(exits(s, door, "vale")).toContain("loft");
  });

  it("falls back to base oil and cloth when the Greek pack is disabled", () => {
    let s = createWorld({ seed: 5 });
    const toggle = play(s, { kind: "pack", actor: "vale", pack: packGroup("greek-drama"), enable: false });
    expect(toggle.ok, toggle.error).toBe(true);
    s = toggle.state;
    s.turn = s.revision = NIGHT;
    const place = homeOf("moth", s);
    s.actors.moth.place = place;
    s.actors.moth.fate = { state: "shade", place, turn: 0 };
    s.actors.moth.want = null;
    s.actors.vale.place = place;
    s.items.oil.holder = "attic";
    s.items.cloth.holder = "attic";
    expect(bury(s)).toBeUndefined();
    s.items.oil.holder = place;
    s.items.cloth.holder = place;
    const action = bury(s);
    expect(action).toBeTruthy();
    const next = play(s, action).state;
    expect(next.actors.moth.fate).toMatchObject({ state: "grave", place });
    expect(usedUp(next, "oil")).toBe(false);
    expect(usedUp(next, "cloth")).toBe(false);
  });
});
