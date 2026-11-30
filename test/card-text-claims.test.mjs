import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { claimsIn } from "../v2/card-game/claims.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";

const AUTHORS = {
  "greek-creon-writ": "greek-creon",
  "greek-helen-accounts": "greek-rhapsode",
  "greek-atreid-record": "greek-rhapsode",
  "greek-egypt-testimony": "greek-helen-egypt",
  "greek-troy-testimony": "greek-helen-troy",
  "greek-tomb-testimony": "greek-electra-aeschylus",
  "greek-palace-testimony": "greek-electra-sophocles",
  "greek-farm-testimony": "greek-electra-euripides",
  "hoppycat-concordance-compass": "hoppycat-rill-current",
  "ratiradio-station-key": "ratiradio-rati",
  "ratiradio-request-slip": "ratiradio-rati",
  "willows-map": "willows-swede",
  "willows-pipe": "willows-swede",
};
const WRIT = "greek-creon-writ",
  CREON = "greek-creon";
const sanctuary = () => {
  const world = greekStart({ full: true });
  const here = "greek-sanctuary";
  world.actors.vale.place = here;
  world.actors.vale.visited.push(here);
  world.items[WRIT].holder = "vale";
  const t = traveler(world);
  t.s.actors.moth.place = here;
  return t;
};
const knows = (w, actor, book) =>
  claimsIn(book).every((c) => w.knowledge.known[actor]?.[c.id]?.kind === "read");
const meeting = (place) => {
  const w = createWorld();
  for (const id of ["pond-greek-harbor", "pond-willows-landing"]) w.crossings[id].discovered = true;
  w.actors.vale.place = place;
  return w;
};
const wait = (w) =>
  play(w, legalActions(w).find((a) => a.kind === "wait" && !a.sleep)).state;

describe("text items that teach what they say", () => {
  it("have an author of their pack and one to three claims", () => {
    for (const [book, author] of Object.entries(AUTHORS)) {
      const claims = claimsIn(book);
      expect(claims.length, book).toBeGreaterThan(0);
      expect(claims.every((c) => c.author === author), book).toBe(true);
    }
    expect(claimsIn("greek-helen-accounts").map((c) => c.claim)).toEqual(["egypt", "troy"]);
    expect(claimsIn("greek-atreid-record")).toHaveLength(3);
    expect(claimsIn("hoppycat-loop-token")).toEqual([]);
  });

  it("give a reader of Helen's tablet both accounts, each told as the Bard's from it", () => {
    let w = createWorld({ packScopes: { "greek-drama": "full" } });
    w.crossings["pond-greek-harbor"].discovered = true;
    w.actors.vale.place = "greek-harbor";
    w.items["greek-helen-accounts"].holder = "vale";
    w = play(w, legalActions(w).find((a) => a.kind === "read" && a.item === "greek-helen-accounts")).state;
    const facts = narrativeContext(w).entities.find((e) => e.id === "vale").facts;
    for (const { text } of claimsIn("greek-helen-accounts"))
      expect(facts).toContain(`I read this just now in Helen’s Account Tablet, by The Bard: ${text}`);
  });

  it("are read by the residents who hold them, one a turn, and stay in hand", () => {
    let w = meeting("greek-palace");
    w = wait(w);
    expect(knows(w, CREON, WRIT)).toBe(true);
    w.actors.vale.place = "willows-camp";
    w = wait(wait(w));
    for (const book of ["willows-map", "willows-pipe"])
      expect(knows(w, "willows-swede", book), book).toBe(true);
    expect(w.items[WRIT].holder).toBe(CREON);
    expect(knows(w, "vale", WRIT)).toBe(false);
  });

  it("replays the Read in shared play", () => {
    const run = (request) => dispatchShared(structuredClone(request));
    const started = run({ op: "create", save: encodeSave(sanctuary().s) });
    expect(started.ok, started.error).toBe(true);
    const read = started.actions.find((a) => a.kind === "read" && a.item === WRIT);
    const request = { op: "play", world: started.world, actor: "vale", action: read.key };
    const played = run(request);
    expect(played.ok, played.error).toBe(true);
    expect(played.world.knowledge.known.vale[claimsIn(WRIT)[0].id]).toMatchObject({ kind: "read", book: WRIT });
    expect(run(request).world).toEqual(played.world);
  });

  it("load from an older save, locally and shared, for their holders to read", () => {
    const played = wait(meeting("greek-palace"));
    played.items[WRIT].holder = "vale";
    const older = (world) => {
      const s = structuredClone(world);
      s.knowledge.facts[claimsIn(WRIT)[0].id].text = "The gate stays shut to the household.";
      s.packs["greek-drama"].revision -= 1;
      return s;
    };
    const shared = dispatchShared({ op: "create", save: encodeSave(played) }).world;
    for (const world of [
      decodeSave(JSON.stringify(older(played))),
      dispatchShared({ op: "upgrade", from: "full-card-world/198", world: older(shared) }).world,
    ]) {
      expect(world.knowledge.facts[claimsIn(WRIT)[0].id].text).toBe(claimsIn(WRIT)[0].text);
      expect(world.items[WRIT].holder).toBe("vale");
      expect(world.packs["greek-drama"].revision).toBe(packDefinition("greek-drama").revision);
      const read = legalActions(world, "vale").find((a) => a.kind === "read" && a.item === WRIT);
      expect(knows(play(world, read).state, "vale", WRIT)).toBe(true);
    }
  });
});
