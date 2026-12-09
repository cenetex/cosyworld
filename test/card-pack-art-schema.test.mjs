import { expect, it } from "vitest";
import { artProblems, artRevision } from "../v2/card-game/pack-art-schema.mjs";

const pack = (art) => ({
  id: "school",
  avatars: { kid: {} },
  items: { book: {} },
  places: { yard: {} },
  ...(art === undefined ? {} : { art }),
});

it("accepts a pack art revision and revisions for its own cards", () => {
  expect(artProblems(pack())).toEqual([]);
  expect(artProblems(pack({}))).toEqual([]);
  expect(artProblems(pack({ revision: 2, cards: { kid: 3, book: 0, yard: 9 } }))).toEqual([]);
});

it("refuses a bad revision, a stranger's card and an unknown field", () => {
  for (const art of [
    7,
    { revision: -1 },
    { revision: 1.5 },
    { cards: { owl: 1 } },
    { cards: { kid: "2" } },
    { paint: true },
  ])
    expect(artProblems(pack(art)), JSON.stringify(art)).toHaveLength(1);
});

it("gives a card its own revision, else the pack's, else zero", () => {
  const school = pack({ revision: 2, cards: { kid: 5 } });
  expect(artRevision(school, "kid")).toBe(5);
  expect(artRevision(school, "book")).toBe(2);
  expect(artRevision(pack(), "kid")).toBe(0);
});

it("lets a pack call its paintings references, and nothing else", () => {
  expect(artProblems(pack({ reference: true }))).toEqual([]);
  expect(artProblems(pack({ reference: false }))).toHaveLength(1);
  expect(artProblems(pack({ reference: "yes" }))).toHaveLength(1);
});
