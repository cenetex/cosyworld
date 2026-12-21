import { expect, it } from "vitest";
import { describeBeatCards, discoveryCue } from "../v2/card-game/dialogue-cards.mjs";

const names = { vale: "Vale", moth: "Pip", lamp: "Lamp", hush: "Hush" };
const describe = (cards) => describeBeatCards(cards, {
  speaker: "vale",
  displayName: (id) => names[id],
  cardIsCovered: (id) => id === "hush",
});

it("clears the accessible description on a reply without cards", () => {
  expect(describe()).toBe("");
  expect(describe([])).toBe("");
});

it("describes another person's request and avoids repeating the speaker", () => {
  expect(describe([
    { kind: "want", id: "lamp", owner: "moth" },
    { kind: "want", id: "lamp", owner: "vale" },
  ])).toBe("Want card: Pip to Lamp. Want card: Lamp");
});

it("keeps covered owners and subjects private in the accessible description", () => {
  expect(describe([
    { kind: "want", id: "lamp", owner: "hush" },
    { kind: "item", id: "lamp", dir: "give" },
    { kind: "rumour", id: "hush" },
  ])).toBe("Want card: covered to Lamp. Given card: Lamp. Shared card: covered");
});

it("summarizes every discovery without replaying the reveal or naming covered subjects", () => {
  const beat = { line: {}, cards: [{ kind: "lane", id: "hush", dir: "receive" }] };
  expect(discoveryCue(beat)).toBe("Route learned");
  beat.cards.push({ kind: "want", id: "hush", dir: "receive" });
  expect(discoveryCue(beat)).toBe("Request + route");
  expect(discoveryCue(beat, true)).toBe("Request + route");
  expect(discoveryCue(beat, false, true)).toBe("Request + route · Head inland");
  expect(describe([{ kind: "lane", at: "lamp", id: "hush" }])).toBe("Route card: Lamp to covered");
  expect(discoveryCue({ line: {}, cards: [beat.cards[1]] })).toBe("Request revealed");
  expect(discoveryCue({ ...beat, pending: true })).toBe("");
  expect(discoveryCue({ ...beat, line: null })).toBe("");
  beat.cards[0].fresh = false;
  beat.cards[1].dir = "give";
  expect(discoveryCue(beat)).toBe("");
  expect(discoveryCue(null)).toBe("");
});
