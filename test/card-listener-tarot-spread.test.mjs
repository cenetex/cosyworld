import { describe, expect, it } from "vitest";
import { cardActions } from "../v2/card-game/cards.mjs";
import { firstFoolNote } from "../v2/card-game/first-fool-view.mjs";
import { createPipWorld } from "../v2/card-game/pip-landing.mjs";
import { pickedQuestAction } from "../v2/card-game/quest-action.mjs";
import { levelCards } from "../v2/card-game/quest-card.mjs";
import { slotsUsed } from "../v2/card-game/want.mjs";
import { arcanaLevel, recordOf, spreadOf } from "../v2/card-game/world/arcana.mjs";
import { called, pathOwed } from "../v2/card-game/world/arcana-record.mjs";
import { legalActions, validateWorld } from "../v2/card-game/world.mjs";
import { act, reload } from "./helpers/play.mjs";

const FOOL = "arcanum-0";
const PATHS = ["arcanum-1", "arcanum-2"];
const known = () => true;

function owed({ withListener = true } = {}) {
  const s = createPipWorld(5);
  s.actors.vale.upgrades = [FOOL];
  s.actors.vale.arcana = { proved: [FOOL], did: [], level: 1, foolAt: "station", dreamt: true };
  if (withListener) s.actors.vale.place = s.actors.listener.place;
  return reload(s);
}
const talk = (s) => act(s, (a) => a.kind === "talk" && a.target === "listener");
const tarotPlays = (s) => legalActions(s, "vale").filter((a) => a.tarot !== undefined);
const take = (s, card) => act(s, (a) => a.take && a.label === `Take ${card}`);

describe("the level-one path from the Listener", () => {
  it("puts no path buttons on the avatar", () => {
    const s = owed();
    expect(pathOwed(s, "vale")).toBe(true);
    expect(tarotPlays(s)).toEqual([]);
    expect(cardActions(s, ["vale"]).actions.map((a) => a.kind)).toEqual(["wait"]);
    expect(firstFoolNote(s, known)).not.toMatch(/Select your avatar/u);
  });

  it("lays the offered arcana as a spread when Vale talks to the Listener", () => {
    const s = talk(owed());
    expect(spreadOf(s, "vale").map(({ card, face, choice }) => ({ card, face, choice })))
      .toEqual(PATHS.map((card) => ({ card, face: "up", choice: true })));
    expect(s.log.some((e) => e.text === "The Listener lays out a spread for Vale.")).toBe(true);
    expect(slotsUsed(s.actors.vale)).toBe(1);
    expect(pathOwed(s, "vale")).toBe(false);
    expect(() => validateWorld(reload(s))).not.toThrow();
  });

  it("gives one button per spread card, and taking one closes the spread", () => {
    let s = talk(owed());
    const cards = levelCards(s, "vale");
    const buttons = cards.map((card) => pickedQuestAction(card, legalActions(s, "vale"), s.revision, null));
    expect(buttons.map((b) => b.tap)).toEqual(["Take The Magician", "Take The High Priestess"]);
    s = take(s, "The High Priestess");
    expect(s.actors.vale.arcana).toMatchObject({ foolPath: "arcanum-2", need: ["arcanum-2"] });
    expect(spreadOf(s, "vale").map(({ card, face, choice }) => ({ card, face, choice })))
      .toEqual([{ card: "arcanum-2", face: "up", choice: undefined }]);
    expect(s.actors.vale.upgrades).toContain("arcanum-2");
    expect(arcanaLevel(s, "vale")).toBe(1);
    expect(tarotPlays(s).filter((a) => a.take)).toEqual([]);
    expect(reload(s).actors.vale.arcana).toEqual(s.actors.vale.arcana);
  });

  it("waits for the meeting, and the laid spread waits for a choice", () => {
    let s = owed({ withListener: false });
    s.actors.vale.place = "station";
    s = reload(s);
    expect(called(s, "vale")).toBe(true);
    expect(s.actors.listener.place).not.toBe("station");
    for (let i = 0; i < 3; i++) s = act(s, (a) => a.kind === "wait" && !a.sleep);
    expect(pathOwed(s, "vale")).toBe(true);
    expect(recordOf(s, "vale").spread).toEqual([]);
    expect(firstFoolNote(s, known)).toBe("Visit the Listener for a reading.");

    s.actors.vale.place = s.actors.listener.place;
    s = talk(reload(s));
    for (let i = 0; i < 3; i++) s = act(reload(s), (a) => a.kind === "wait" && !a.sleep);
    expect(spreadOf(s, "vale").filter((slot) => slot.choice).map((slot) => slot.card)).toEqual(PATHS);
    expect(s.actors.vale.arcana.foolPath).toBeUndefined();
    s = take(s, "The Magician");
    expect(s.actors.vale.arcana.foolPath).toBe("arcanum-1");
  });

  it("loads an old save with a pending choice and lays the spread at the next meeting", () => {
    const old = createPipWorld(5);
    old.actors.vale.upgrades = [FOOL];
    old.actors.vale.arcana = { proved: [FOOL], did: [], level: 1, foolAt: "station" };
    old.actors.vale.place = old.actors.listener.place;
    const s = reload(old);
    expect(() => validateWorld(s)).not.toThrow();
    expect(s.actors.vale.arcana).toEqual(old.actors.vale.arcana);
    expect(firstFoolNote(s, known)).toBe("Sleep at home to meet the Listener.");
    s.actors.vale.arcana.dreamt = true;
    expect(spreadOf(talk(s), "vale").map((slot) => slot.card)).toEqual(PATHS);
  });
});
