import { expect, it } from "vitest";
import { accomplishmentMemories } from "../v2/card-game/inner-life.mjs";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";

const minor = { title: "Two of Bells", suit: "bells" };
const gift = { turn: 3, placeId: "greek-argive-farm", place: "Farm", sourceId: "greek-electra-aeschylus", minor };
const memory = { ...gift, seq: 12, text: "I gave Electra the Cheese." };
const receipt = { ...gift, eventId: "vale:5", itemId: "greek-agora-cheese", text: "Electra" };
const sheet = (journal, entries = []) => ({ actor: "vale", journal, completed: [{ level: 2, entries }] });

it("uses one postcard for a journal beat and its receipt, keeping the story, item and level", () => {
  const [first] = accomplishmentMemories(sheet([memory]));
  const cards = accomplishmentMemories(sheet([memory], [receipt, receipt]));
  expect(cards).toEqual([{ ...first, level: 2, itemId: receipt.itemId }]);
  expect(first).toMatchObject({ name: gift.place, id: gift.placeId, text: memory.text, minor, turn: 3 });
  expect(first).not.toHaveProperty("level");
});

it("keeps separate accomplishments at one place and preserves selection across new events", () => {
  const later = { ...memory, seq: 18, turn: 6, text: "I returned." };
  const another = { ...receipt, sourceId: "greek-orestes-aeschylus", eventId: "vale:6", text: "Orestes" };
  const [first] = accomplishmentMemories(sheet([memory]));
  const cards = accomplishmentMemories(sheet([memory, later], [receipt, another]));
  expect(cards.map(c => c.text)).toEqual([later.text, another.text, memory.text]);
  expect(cards.at(-1).key).toBe(first.key);
  expect(new Set(cards.map(c => c.key)).size).toBe(3);
});

it("keeps item achievements when place art is unavailable", () => {
  const [card] = accomplishmentMemories(sheet([], [{ turn: 11, eventId: "vale:21", itemId: "lamp", text: "Lamp" }]));
  expect(card).toMatchObject({ text: "Lamp", turn: 11, itemId: "lamp", level: 2 });
  expect(card.id).toBeUndefined();
});

it("keeps ordinary witnessed deeds in the save without making visit postcards", () => {
  const start = createWorld();
  const world = play(start, legalActions(start).find(a => a.kind === "take")).state;
  const save = encodeSave(world);
  const loaded = decodeSave(save);
  expect(loaded.placeMemory).toEqual(world.placeMemory);
  expect(accomplishmentMemories(characterSheet(loaded, { known: () => true }))).toEqual([]);
  expect(encodeSave(world)).toBe(save);
});
