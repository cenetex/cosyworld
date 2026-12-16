import { expect, it } from "vitest";
import { settleHeldItems } from "../v2/card-game/held-item.mjs";
import { act, reload } from "./helpers/play.mjs";
import { accomplishmentMemories } from "../v2/card-game/inner-life.mjs";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";

const farm = "greek-argive-farm", cheese = "greek-agora-cheese", electra = "greek-electra-aeschylus";
const memory = { id: "farm-electra", turn: 3, seq: 12, place: farm };
const receipt = { source: electra, kind: "avatar", place: farm, turn: 3, eventId: "vale:5", want: { target: cheese } };

function cards(arcMemory, receipts = [], known = () => true) {
  const world = createWorld();
  Object.assign(world.actors.vale, { arcMemory, lastArc: { level: 2, receipts } });
  return accomplishmentMemories(characterSheet(world, { known }));
}

it("keeps one stable identity for the beat and receipt, even before discoveries are visible", () => {
  const [first] = cards([memory]);
  const both = cards([memory], [receipt]);
  expect(both).toEqual([{ ...first, level: 2 }]);
  expect(first).toMatchObject({ id: farm, itemId: cheese, text: "I gave Electra the Cheese.",
    minor: { title: "Two of Bells" }, turn: 3 });
  expect(cards([memory], [receipt], () => false)).toMatchObject([{ key: first.key, level: 2 }]);
});

it("distinguishes same-turn deeds at the same place and keeps selection across new events", () => {
  const explicit = { ...receipt, seq: 13 };
  const first = cards([memory], [explicit]);
  expect(first.map(card => card.seq)).toEqual([13, 12]);
  expect(new Set(first.map(card => card.key)).size).toBe(2);
  expect(cards([memory, { id: "farm-return", turn: 6, place: farm, seq: 18 }], [explicit]).slice(1)).toEqual(first);
  expect(cards([memory], [explicit], () => false)).toHaveLength(2);
});

it("keeps item achievements when place art is unavailable", () => {
  const [card] = cards([], [receipt], id => id !== farm);
  expect(card).toMatchObject({ turn: 3, itemId: cheese, level: 2 });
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

it.each(["give", "drop"])("matches a real farmhouse %s to exactly one assisted deed after reload", kind => {
  const orestes = "greek-orestes-aeschylus";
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
  expect(view.accomplishments).toHaveLength(1);
  const seq = s.log.find(e => e.verb === kind && e.actorId === "vale" && e.turn === s.turn).seq;
  expect(view.accomplishments[0].seq).toBe(seq);
  expect(s.actors.vale.levelQuest.receipts[0].seq).toBe(seq);
  expect(accomplishmentMemories(characterSheet(s))).toHaveLength(1);
  const legacy = structuredClone(s);
  delete legacy.actors.vale.levelQuest.receipts[0].seq;
  expect(accomplishmentMemories(characterSheet(reload(legacy), { known: () => true }))).toHaveLength(1);
  expect(accomplishmentMemories(view)).toMatchObject([
    { text: view.accomplishments[0].text, id: farm, itemId: cheese, level: 2 },
  ]);
});
