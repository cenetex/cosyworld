import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { bookProblems } from "../v2/card-game/book-schema.mjs";
import { claimsIn } from "../v2/card-game/claims.mjs";

const record = (w, pack, ...choices) => {
  for (const [n, choice] of choices.entries())
    w.packs[pack].receipts[choice] = w.turn + n;
  return w;
};

describe("a record book", () => {
  it("writes Hoppy Cat's labels as they happen", () => {
    const w = record(createWorld(), "hoppycat-archive", "hoppycat-table-invitation", "hoppycat-table-signal", "hoppycat-table-credit");
    const written = (book) => claimsIn(book, w).map((c) => [c.text, c.author]);
    expect(written("hoppycat-return-path-checklist")).toEqual([
      ["Static drew the way from Signal Jetty to the Halfway Tea Garden on the back, with a blank for his signature.", "hoppycat-staticwashere"],
      ["Static left the signed Invitation Home on the Signal Jetty bench, so the traveller can board or stay for another cup.", "hoppycat-staticwashere"],
    ]);
    expect(written("hoppycat-provenance-card")).toEqual([
      ["Penny has inked Ledger’s name on the Maker’s Label, ready for the tea table at the Halfway Tea Garden.", "hoppycat-penny-vellum"],
    ]);
  });
});

describe("the book schema for records", () => {
  const pack = (book) => ({
    id: "sample",
    places: { hall: { name: "The Hall" } },
    avatars: { scribe: { name: "The Scribe" } },
    items: { book: { name: "A Book", holder: "hall", author: "scribe", ...book } },
  });
  it("takes an author and the choices a book records, with or without claims", () => {
    const claim = { id: "visit", text: "The hall is old." };
    expect(bookProblems(pack({ records: ["visit"] }))).toEqual([]);
    expect(bookProblems(pack({ records: ["meet"], claims: [claim] }))).toEqual([]);
    expect(bookProblems(pack({ records: ["meet", "rest", "leave"], claims: [claim] }))).not.toEqual([]);
    expect(bookProblems(pack({ records: ["visit"], claims: [claim] }))).not.toEqual([]);
    expect(bookProblems(pack({ records: ["visit"], claims: [] }))).not.toEqual([]);
  });

  it("accepts a single tellable sentence for a named receipt", () => {
    const note = { visit: "The scribe marked the visit." };
    expect(bookProblems(pack({ records: ["visit"], recordText: note }))).toEqual([]);
    expect(bookProblems(pack({ records: ["leave"], recordText: note }))).not.toEqual([]);
    expect(bookProblems(pack({ records: ["visit"], recordText: { visit: "A visitor came. A visitor left." } }))).not.toEqual([]);
  });
});
