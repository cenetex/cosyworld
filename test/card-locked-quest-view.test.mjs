import { expect, it } from "vitest";
import "./helpers/still-cast.mjs";
import { availableCards, shutBoxes } from "../v2/card-game/cards.mjs";
import {
  inspectClosedCards,
  lockCaption,
} from "../v2/card-game/locked-box.mjs";
import { createPackTable } from "../v2/card-game/pack-table.mjs";
import { nameOf } from "../v2/card-game/rules.mjs";
import { offerCard, questCaption, questCards } from "../v2/card-game/quest-card.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
} from "../v2/card-game/world.mjs";
import { holdQuest, newWant } from "../v2/card-game/want.mjs";
import { act } from "./helpers/play.mjs";

const bank = "willows-bank",
  paddle = "willows-paddle",
  rope = "willows-rope";
const knownBank = (id) => id === bank;
const all = () => true;
const atBank = () => {
  const world = createWorld({ seed: 7 });
  world.actors.vale.place = bank;
  world.items["willows-pipe"].holder = "willows-vodnik";
  return world;
};

it("shows the paddle quest on first inspection, even beside a selected item", () => {
  const world = atBank();
  expect(availableCards(world)).toContain(paddle);
  const hint = "Lay a rope at the Crumbling Bank";
  const pick = (s) =>
    inspectClosedCards(
      s,
      ["lamp", paddle],
      null,
      (id) => id === paddle,
      knownBank,
    );
  expect(lockCaption(world, paddle, knownBank)).toBe(hint);
  expect(lockCaption(world, paddle, () => false)).toBe(
    "Lay a rope somewhere you haven't discovered",
  );
  const offer = pick(world);
  expect(offer).toMatchObject({ id: paddle, text: hint, status: "Locked" });
  expect(offer.accept).toBeUndefined();
  expect(offer.reveal).toBeUndefined();
  const held = decodeSave(encodeSave(world));
  expect(questCards(held)).toHaveLength(0);
  const quest = offerCard(held, "vale", paddle);
  expect(questCaption(quest, false, null, knownBank)).toBe(hint);
  expect(questCaption(quest, false, null, all)).toBe(
    `Lay ${nameOf(rope)} at the Crumbling Bank`,
  );
  held.items[rope].holder = "vale";
  const open = act(held, { kind: "drop", item: rope, target: bank });
  expect(questCards(open)).toHaveLength(0);
  expect(lockCaption(open, paddle, all)).toBeNull();
  expect(act(open, { kind: "take", item: paddle }).items[paddle].holder).toBe(
    "vale",
  );
});

it("keeps the clue readable with a full quest hand", () => {
  const world = atBank();
  for (const place of ["pond", "clearing", "station"]) {
    holdQuest(
      world,
      "vale",
      newWant("place", place, world.turn),
      `quest:place:${place}`,
    );
  }
  const view = inspectClosedCards(world, [paddle], null, all, knownBank);
  expect(view.status).toBe("Locked");
  expect(view.accept).toBeUndefined();
  expect(view.text).toBe("Lay a rope at the Crumbling Bank");
});

it("keeps the reward out of discovery packs until its lock opens", () => {
  let world = atBank();
  const table = createPackTable({
    reducedMotion: { matches: false },
    getWorld: () => world,
    placeHere: () => bank,
    isResidentOffer: () => false,
    cardIsCovered: all,
    isSaveBlocked: () => false,
    isPipPrelude: () => false,
    isTitleShowing: () => false,
  });
  const sync = () =>
    table.packSync(
      [bank, paddle],
      new Set(shutBoxes(world).map((box) => box.id)),
      shutBoxes(world).map((box) => box.id),
    );
  sync();
  expect(table.pack.ids).toEqual([bank]);
  const frame = { dataset: {}, querySelector: () => null };
  table.applyPackFrame(frame, paddle);
  expect(frame.hidden).toBe(true);
  expect(table.packHand([paddle, rope, bank])).toEqual([bank, paddle, rope]);
  table.pack.open();
  table.applyPackFrame(frame, paddle);
  expect(frame.hidden).toBe(false);
  expect(frame.dataset.pack).toBeUndefined();
  table.pack.dismiss({ unturned: all });
  world.items[rope].holder = "vale";
  world = act(world, { kind: "drop", item: rope, target: bank });
  sync();
  expect(table.pack.ids).toEqual([bank, paddle]);
  expect(inspectClosedCards(world, [paddle], null, all, knownBank).reveal).toBe(
    paddle,
  );
  expect(
    inspectClosedCards(world, [], "tarot:vale:down:0", all, knownBank).reveal,
  ).toBe("tarot:vale:down:0");
});
