import { expect, it } from "vitest";
import { characterSheet } from "../v2/card-game/character-sheet.mjs";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { learnTold } from "../v2/card-game/quest-learn.mjs";
import { learnLane } from "../v2/card-game/pack-transport.mjs";
import { inlandInvitation } from "../v2/card-game/journey-notes.mjs";

const owner = "greek-shipmaster", port = "greek-harbor", quay = "greek-piraeus";
const fresh = () => createWorld({ opening: false, seed: 17 });
const book = (s, known = () => true) => Object.fromEntries(characterSheet(s, { known }).journal);

it("keeps earlier requests off the hand, recoverable until resolved", () => {
  const s = fresh();
  s.actors.vale.place = "attic";
  for (const id of [owner, "moth", "keeper", "badger"]) learnTold(s, id, "vale");
  const saved = encodeSave(s), resumed = decodeSave(saved);
  const list = book(resumed)["Earlier requests"];
  expect(list).toEqual([["Myrto the Shipmaster", "Lay Travel Provisions in the Charybdis"]]);
  expect(resumed.actors.vale.recall).toHaveLength(3);
  expect(book(resumed, id => id !== owner)["Earlier requests"]).toBeUndefined();
  expect(JSON.stringify(book(resumed, id => id !== "greek-ship"))).not.toContain("Charybdis");
  expect(encodeSave(resumed)).toBe(saved);
  resumed.actors[owner].want = null;
  expect(book(resumed)["Earlier requests"]).toBeUndefined();
});

it("keeps one-way cargo restrictions separate from the return passage", () => {
  const s = fresh();
  learnLane(s, "vale", port, quay);
  learnLane(s, "vale", quay, port);
  const { Passages } = book(decodeSave(encodeSave(s)));
  expect(Passages).toHaveLength(2);
  expect(Passages[0][1]).toContain("Travel Provisions");
  expect(Passages[1][1]).not.toContain("Provisions");
  expect(book(s, id => id !== quay).Passages).toBeUndefined();
  expect(book(s, id => id !== "greek-provisions").Passages[0][1]).not.toContain("Travel Provisions");
});

it("records Myrto’s inland directions only for the conversation's participants and witnesses", () => {
  const s = fresh();
  s.packs["greek-drama"].receipts["greek-ajax-invitation"] = 11;
  s.log.push({ turn: 11, verb: "talk", locationId: port, actorId: "vale", targetId: owner, witnesses: ["keeper"] });
  expect(inlandInvitation(s, "keeper", 11)).toBe(true);
  expect(inlandInvitation(s, "moth", 11)).toBe(false);
  expect(inlandInvitation(s, "vale", 10)).toBe(false);
  expect(book(s).Passages[0][1]).toContain("head inland to Pagasae");
  expect(book(s).Encounters[0][1]).toContain("turn 11");
  expect(JSON.stringify(book(s, id => id === owner))).not.toMatch(/Pagasae|Theban|Wine-Dark/u);
});
