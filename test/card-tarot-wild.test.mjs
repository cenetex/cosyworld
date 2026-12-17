import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { wildFocus, wildStep } from "../v2/card-game/world/wild-story.mjs";

const advance = (s, number, step, event, next = s) =>
  wildStep(s, next, "vale", number, step, { actorId: "vale", ...event });
const move = { verb: "move" };
const talk = targetId => ({ verb: "talk", targetId });
const walk = targetId => ({ verb: "accompany", targetId, accepted: true });
function at(place) {
  const s = createWorld({ seed: 17 });
  s.actors.vale.place = place;
  return s;
}

it("wild journeys give no credit for waiting, even when fuel or custody changes", () => {
  const s = at("station"), next = at("station");
  s.items.lamp.fuel = 0;
  next.items.lamp.holder = "vale";
  next.items["willows-pipe"].holder = "willows-bank";
  for (const n of [9, 11, 12, 18, 19, 21])
    expect(advance(s, n, 0, { verb: "wait" }, next)).toBe(0);
});

it("wild night travel needs a usable lamp for the Keeper, but the bell also works at the pond", () => {
  const s = at("station"), next = at("pond");
  s.items.lamp.holder = "vale";
  s.actors.vale.heldItem = "lamp";
  expect(advance(s, 9, 1, move, next)).toBe(1);
  s.turn = 25;
  expect(advance(s, 9, 1, move, next)).toBe(10);
  s.items.cloth.holder = "lamp";
  expect(advance(s, 9, 1, move, next)).toBe(1);
  expect(advance(s, 12, 1, move, next)).toBe(1);
  s.items.bell.holder = "vale";
  expect(advance(s, 12, 1, move, next)).toBe(10);
});

it("wild forest meetings need distinct roles or evidence and an actual crossing together", () => {
  const s = at("forest-trail"), next = at("forest-cottage");
  expect(advance(s, 11, 0, talk("skull"))).toBe(0);
  expect(advance(s, 11, 1, talk("rati"))).toBe(1);
  s.items["forest-wolfprint-charm"].holder = "vale";
  expect(advance(s, 11, 0, talk("skull"))).toBe(2);
  next.actors.rati.place = "forest-trail";
  expect(advance(s, 11, 2, walk("rati"), next)).toBe(2);
  next.actors.rati.place = "forest-cottage";
  expect(advance(s, 11, 2, walk("rati"), next)).toBe(10);
});

it("wild river restitution needs two current facts, independent of the saved step", () => {
  const s = at("willows-bank");
  s.items["willows-pipe"].holder = "willows-bank";
  s.items["willows-map"].holder = "vale";
  s.items["willows-paddle"].holder = "willows-thicket";
  const meeting = talk("willows-vodnik");
  expect(advance(s, 18, 1, meeting)).toBe(1);
  s.items["willows-paddle"].holder = "vale";
  s.usedUp = s.usedUp.filter(id => id !== "willows-paddle");
  expect(advance(s, 18, 0, meeting)).toBe(10);
  s.items["willows-pipe"].holder = "vale";
  expect(advance(s, 18, 1, meeting)).toBe(1);
});

it("wild hospitality recognizes shared food and ignores unrelated possessions", () => {
  const s = at("forest-cottage");
  s.items["greek-figs"].holder = "vale";
  s.items.bell.holder = "forest-cottage";
  expect(wildFocus(s, "vale", 19, 1)).toContain("greek-figs");
  expect(advance(s, 19, 1, { verb: "drop", itemId: "bell" })).toBe(1);
  const meal = { verb: "eat", itemId: "greek-figs" };
  expect(advance(s, 19, 1, meal)).toBe(1);
  expect(advance(s, 19, 1, { ...meal, sharedWithIds: ["rati"] })).toBe(10);
});

it("wild homecoming can connect the Listener and a trusted companion instead of carrying a relic", () => {
  const s = at("forest-trail"), next = at("forest-oak");
  expect(advance(s, 21, 0, talk("listener"))).toBe(1);
  next.actors.whiskerwind.place = "forest-oak";
  next.actors.vale.trust.whiskerwind = 0;
  expect(advance(s, 21, 1, walk("whiskerwind"), next)).toBe(1);
  next.actors.vale.trust.whiskerwind = 1;
  expect(advance(s, 21, 1, walk("whiskerwind"), next)).toBe(10);
});

it("wild hospitality follows the guests and only counts an accepted meal or drink", () => {
  const s = at("forest-garden");
  const gift = { verb: "give", itemId: "greek-water-jar", targetId: "whiskerwind", accepted: true, witnesses: ["whiskerwind"] };
  expect(advance(s, 19, 1, { ...gift, witnesses: [] })).toBe(1);
  expect(advance(s, 19, 1, { ...gift, accepted: false })).toBe(1);
  expect(advance(s, 19, 1, { ...gift, targetId: "keeper" })).toBe(1);
  expect(advance(s, 19, 1, gift)).toBe(10);
  expect(advance(s, 19, 1, { verb: "eat", itemId: "greek-figs", sharedWithIds: ["rati"] })).toBe(10);
});

it("carrying a foreign keepsake into the forest opens a homecoming with Oak", () => {
  const s = at("attic"), next = at("forest-cottage");
  expect(advance(s, 21, 0, move, next)).toBe(0);
  s.items["greek-figs"].holder = "vale";
  expect(advance(s, 21, 0, move, next)).toBe(1);
  s.actors.vale.place = "forest-garden";
  expect(advance(s, 21, 0, move, next)).toBe(0);
  expect(advance(next, 21, 1, talk("oak"))).toBe(10);
});
