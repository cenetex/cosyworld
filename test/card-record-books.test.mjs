import { describe, expect, it } from "vitest";
import { bookProblems } from "../v2/card-game/book-schema.mjs";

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
