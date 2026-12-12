import { describe, expect, it } from "vitest";
import stories from "../v2/card-game/arc-stories.json" with { type: "json" };
import { MINOR_ARCANA, MINOR_RANKS, MINOR_SUITS, minorCard } from "../v2/card-game/minor-arcana.mjs";

const reasons = ["Trust & belonging", "Objects & care", "Travel & discovery", "Truth & choices"];
const beats = [
  "Begin", "Bond", "Together", "Shelter", "Loss", "Return", "Search",
  "Practice", "Vigil", "Community", "News", "Escort", "Care", "Stewardship",
];

describe("Minor Arcana", () => {
  it("pairs each rank’s beat with each suit’s reason in table order", () => {
    expect(MINOR_SUITS).toEqual(["Cups", "Coins", "Batons", "Swords"]);
    expect(MINOR_RANKS).toEqual([
      "Ace", "Two", "Three", "Four", "Five", "Six", "Seven",
      "Eight", "Nine", "Ten", "Page", "Knight", "Queen", "King",
    ]);
    expect(MINOR_ARCANA).toHaveLength(56);
    expect(new Set(MINOR_ARCANA.map(c => c.id)).size).toBe(56);
    for (const [row, rank] of MINOR_RANKS.entries()) {
      for (const [col, suit] of MINOR_SUITS.entries()) {
        const card = minorCard(suit, rank);
        expect(card).toBe(MINOR_ARCANA[row * 4 + col]);
        expect(card).toEqual({
          id: `${rank.toLowerCase()}-of-${suit.toLowerCase()}`,
          title: `${rank} of ${suit}`, rank, suit, beat: beats[row], reason: reasons[col],
          prompt: expect.any(String),
        });
      }
    }
  });

  it("gives every card a distinct short question and leaves the answer open", () => {
    const prompts = MINOR_ARCANA.map(c => c.prompt);
    expect(new Set(prompts).size).toBe(56);
    for (const prompt of prompts) {
      expect(prompt).toMatch(/^[A-Z][^?!\.\n]+\?$/u);
      expect(prompt.length).toBeLessThanOrEqual(48);
    }
    expect(minorCard("Swords", "Two").prompt).toContain("go first");
    expect(minorCard("Coins", "Three").prompt).toContain("both");
    expect(minorCard("Swords", "Five").prompt).toContain("vouch");
    expect(minorCard("Cups", "Queen").prompt).toContain("make amends");
  });

  it("links every authored memory to an existing card", () => {
    const ids = new Set(MINOR_ARCANA.map(card => card.id));
    for (const [key, story] of Object.entries(stories))
      expect(ids.has(story.minor), key).toBe(true);
  });

  it("shares immutable cards and rejects unknown or mismatched names", () => {
    for (const value of [MINOR_SUITS, MINOR_RANKS, MINOR_ARCANA, ...MINOR_ARCANA])
      expect(Object.isFrozen(value)).toBe(true);
    for (const [suit, rank] of [
      ["Wands", "Ace"], ["Cups", "One"], ["swords", "Two"], ["Coins", "ten"],
      ["Ace", "Batons"], ["Cups", 1], ["constructor", "Page"], [null, null], [],
    ]) expect(minorCard(suit, rank)).toBeNull();
  });
});
