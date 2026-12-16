import { expect, it } from "vitest";
import { settleHeldItems } from "../v2/card-game/held-item.mjs";
import { act, reload } from "./helpers/play.mjs";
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

it("joins exact events even when hidden, keeping other deeds in the same turn separate", () => {
  const explicit = { ...receipt, seq: memory.seq + 1 };
  const cards = accomplishmentMemories(sheet([memory], [explicit]));
  expect(cards).toHaveLength(2);
  const linked = { turn: memory.turn, seq: memory.seq, eventId: receipt.eventId, text: "Request" };
  expect(accomplishmentMemories(sheet([memory], [linked]))).toMatchObject([{ text: memory.text, level: 2 }]);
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

it("keeps different accomplishments when the source and place are hidden", () => {
  const hidden = { turn: 7, minor, place: "" };
  expect(accomplishmentMemories(sheet(
    [{ ...hidden, text: "One deed.", seq: 7 }],
    [{ ...hidden, text: "Request", eventId: "vale:18" }],
  ))).toHaveLength(2);
});

it.each(["give", "drop"])("matches a real farmhouse %s to exactly one assisted deed after reload", kind => {
  const farm = "greek-argive-farm", cheese = "greek-agora-cheese";
  const electra = "greek-electra-aeschylus", orestes = "greek-orestes-aeschylus";
  let s = createWorld({ seed: 7 });
  s.crossings["pond-greek-harbor"].discovered = true;
  s.actors.vale.place = farm;
  s.actors.vale.visited.push("pond", "greek-harbor", "greek-argive-jury", farm);
  s.actors.vale.arcana = { proved: [], did: [], questCount: 1, readings: 0 };
  for (const id of [electra, orestes]) s.actors[id].trust.vale = 2;
  s.items[cheese].holder = "vale";
  settleHeldItems(s);
  for (const target of [electra, orestes]) s = act(s, { kind: "talk", target });
  s = act(s, { kind: "assist", target: electra });
  s = reload(act(s, kind === "give" ? { kind, target: electra, item: cheese } : { kind, item: cheese }));
  const view = characterSheet(s, { known: () => true });
  expect(view.journal).toHaveLength(1);
  const seq = s.log.find(e => e.verb === kind && e.actorId === "vale" && e.turn === s.turn).seq;
  expect(view.journal[0].seq).toBe(seq);
  expect(view.completed[0].entries[0].seq).toBe(seq);
  expect(accomplishmentMemories(characterSheet(s))).toHaveLength(1);
  const legacy = structuredClone(s);
  delete legacy.actors.vale.levelQuest.receipts[0].seq;
  expect(accomplishmentMemories(characterSheet(reload(legacy), { known: () => true }))).toHaveLength(1);
  expect(view.completed[0].entries).toHaveLength(1);
  expect(accomplishmentMemories(view)).toMatchObject([
    { text: view.journal[0].text, id: farm, itemId: cheese, level: 2 },
  ]);
});
