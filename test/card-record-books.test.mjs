import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { bookProblems } from "../v2/card-game/book-schema.mjs";
import { claimsIn } from "../v2/card-game/claims.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";

const ACCOUNTS = "greek-helen-accounts";
const WREATH = "greek-hecuba-grave-wreath";
const HECUBA = "greek-story-euripides-hecuba";
const { buried } = funeralJourney();
function mourned() {
  const world = greekStart();
  world.actors.vale.place = "greek-thrace";
  world.actors.vale.visited.push("greek-thrace");
  return traveler(world)
    .talk(`${HECUBA}-first`)
    .take(`${HECUBA}-object`)
    .give(`${HECUBA}-object`, `${HECUBA}-first`).s;
}
const holding = (world, book) => {
  const w = structuredClone(world);
  w.items[book].holder = "vale";
  return w;
};
const read = (w, book) =>
  play(w, legalActions(w).find((a) => a.kind === "read" && a.item === book)).state;
const record = (w, pack, ...choices) => {
  for (const [n, choice] of choices.entries())
    w.packs[pack].receipts[choice] = w.turn + n;
  return w;
};

describe("a record book", () => {
  it("writes Hoppy Cat's labels and a witness tablet's delivery as they happen", () => {
    const w = record(createWorld(), "hoppycat-archive", "hoppycat-table-invitation", "hoppycat-table-signal", "hoppycat-table-credit");
    const written = (book) => claimsIn(book, w).map((c) => [c.text, c.author]);
    expect(written("hoppycat-return-path-checklist")).toEqual([
      ["Static drew the way from Signal Jetty to the Halfway Tea Garden on the back, with a blank for his signature.", "hoppycat-staticwashere"],
      ["Static left the signed Invitation Home on the Signal Jetty bench, so the traveller can board or stay for another cup.", "hoppycat-staticwashere"],
    ]);
    expect(written("hoppycat-provenance-card")).toEqual([
      ["Penny has inked Ledger’s name on the Maker’s Label, ready for the tea table at the Halfway Tea Garden.", "hoppycat-penny-vellum"],
    ]);
    const tablet = "greek-egypt-testimony";
    expect(claimsIn(tablet, w)).toHaveLength(1);
    record(w, "greek-drama", "greek-helen-egypt-passage");
    expect(claimsIn(tablet, w)[1].text).toBe(
      "At Proteus's Tomb in Egypt, Menelaus agreed to passage and kept the tablet at the tomb while the Travel Provisions were spent.",
    );
  });

  it("is checked against what its book records, and forgets a record its book drops", () => {
    const w = read(mourned(), WREATH);
    const id = claimsIn(WREATH, w)[0].id;
    expect(w.knowledge.known.vale[id]?.kind).toBe("read");
    const forged = structuredClone(w);
    forged.knowledge.facts[id].source.claim = "greek-hear-decree";
    expect(() => validateWorld(forged)).toThrow(expect.objectContaining({ check: "knowledge" }));
    const copied = structuredClone(w);
    copied.knowledge.facts[`${id}:again`] = { ...copied.knowledge.facts[id], id: `${id}:again` };
    expect(() => validateWorld(copied)).toThrow(expect.objectContaining({ check: "knowledge" }));
    const saved = encodeSave(w);
    const account = packDefinition("greek-drama").items[WREATH];
    const records = account.records;
    account.records = records.slice(1);
    try {
      const loaded = decodeSave(saved);
      expect(loaded.knowledge.facts[id]).toBeUndefined();
      expect(loaded.knowledge.known.vale[id]).toBeUndefined();
      expect(Object.keys(loaded.knowledge.known.vale).filter((f) => f.includes(WREATH))).toHaveLength(0);
    } finally {
      account.records = records;
    }
  });

  it("loads a rules 198 world holding a record book, locally and shared, for its holder to read", () => {
    const shared = dispatchShared({ op: "create", save: encodeSave(buried) }).world;
    for (const world of [
      decodeSave(encodeSave(holding(buried, ACCOUNTS))),
      dispatchShared({ op: "upgrade", from: "full-card-world/198", world: holding(shared, ACCOUNTS) }).world,
    ]) {
      expect(world.items[ACCOUNTS].holder).toBe("vale");
      const w = read(world, ACCOUNTS);
      expect(claimsIn(ACCOUNTS, w).every((c) => w.knowledge.known.vale[c.id]?.kind === "read")).toBe(true);
    }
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
