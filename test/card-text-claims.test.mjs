import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const item = (name, holder, extra = {}) => ({
    name,
    text: `${name}.`,
    holder,
    persona: `${name}.`,
    art: "assets/claim-pack/i.png",
    ...extra,
  });
  const spot = (name, exits) => ({
    name,
    text: `${name}.`,
    persona: `${name}.`,
    exits,
    backdrop: "assets/claim-pack/p.png",
  });
  const person = (name, place, extra = {}) => ({
    name,
    text: `${name}.`,
    place,
    home: place,
    seed: `${name}.`,
    portrait: "assets/claim-pack/a.png",
    tastes: { likes: "quiet", sore: "noise", reason: "Quiet." },
    ...extra,
  });
  const claimPack = {
    schemaVersion: 1,
    id: "claim-pack",
    packId: "cosyworld.claim-pack",
    revision: 2,
    name: "Claim Test Pack",
    description: "Invented pack for text claim rules.",
    entry: "claim-hall",
    places: {
      "claim-hall": spot("Claim Hall", ["claim-sanctuary"]),
      "claim-sanctuary": spot("Claim Sanctuary", ["claim-hall"]),
    },
    avatars: {
      "claim-ruler": person("Ruler", "claim-hall"),
      "claim-envoy": person("Envoy", "claim-sanctuary", {
        want: { kind: "item", target: "claim-token" },
      }),
      "claim-baker": person("Baker", "claim-hall"),
    },
    items: {
      "claim-writ": item("Ruler's Writ", "claim-ruler", {
        author: "claim-ruler",
        claims: [
          {
            id: "open-gate",
            text: "Under the ruler's seal, the gate opens for the house.",
            about: "claim-hall",
          },
        ],
      }),
      "claim-token": item("House Token", "claim-baker"),
      "claim-key": item("Station Key", "claim-hall"),
      "claim-bell": item("Loop Bell", "claim-hall"),
    },
    crossings: [
      { id: "station-claim-hall", from: "station", to: "claim-hall", travelers: "any", travel: "into the hall", requires: [] },
      { id: "claim-hall-station", from: "claim-hall", to: "station", travelers: "any", travel: "back to station", requires: [] },
    ],
    choices: [],
    bridge: { id: "shore-claim-pack", description: "Invented." },
  };
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, claimPack],
    },
  };
});

await import("./helpers/still-cast.mjs");
const { createWorld, decodeSave, encodeSave, legalActions, nameOf, play, validateWorld } =
  await import("../v2/card-game/world.mjs");
const { dispatchShared } = await import("../v2/card-game/shared-world.mjs");
const { packDefinition, packThings } = await import("../v2/card-game/pack-registry.mjs");
const { claimsIn } = await import("../v2/card-game/claims.mjs");
const { narrativeContext } = await import("../v2/card-game/narrative.mjs");
const { knowledgeFacts } = await import("../v2/card-game/knowledge.mjs");
const { tableQuest } = await import("../v2/card-game/quest-hand.mjs");
const { readPage } = await import("../v2/card-game/read-view.mjs");
const { newWant } = await import("../v2/card-game/want.mjs");
const { act } = await import("./helpers/play.mjs");

const PACK = "claim-pack",
  HALL = "claim-hall",
  SANCTUARY = "claim-sanctuary",
  WRIT = "claim-writ",
  RULER = "claim-ruler",
  TOKEN = "claim-token",
  ENVOY = "claim-envoy",
  BAKER = "claim-baker",
  KEY = "claim-key",
  BELL = "claim-bell",
  REQUEST = `quest:${ENVOY}:${TOKEN}`;
const AUTHORS = { [WRIT]: RULER };
const tokenWords = {
  author: ENVOY,
  teachesQuest: TOKEN,
  questReadText:
    "Envoy asks you to put the House Token back into their hands so they can speak for their house.",
  claims: [
    {
      id: "seal",
      text: "Let the bearer of this seal speak for the house, even if the family can send only one voice.",
      about: ENVOY,
    },
  ],
};
const lendTokenWords = () => {
  const copies = [packDefinition(PACK).items[TOKEN], packThings[TOKEN]];
  beforeAll(() => copies.forEach((copy) => Object.assign(copy, structuredClone(tokenWords))));
  afterAll(() => copies.forEach((copy) => Object.keys(tokenWords).forEach((key) => delete copy[key])));
};
const meeting = (place) => {
  const w = createWorld();
  w.crossings["station-claim-hall"].discovered = true;
  w.actors.vale.place = place;
  return w;
};
const sanctuary = () => {
  const s = meeting(SANCTUARY);
  s.actors.vale.visited.push(SANCTUARY);
  s.actors.moth.place = SANCTUARY;
  s.items[TOKEN].holder = "vale";
  const t = {
    s,
    act(kind, fields = {}) {
      t.s = act(t.s, { kind, ...fields });
      return t;
    },
    give: (item, target) => t.act("give", { item, target }),
  };
  return t;
};
const knows = (w, actor, book) =>
  claimsIn(book).every((c) => w.knowledge.known[actor]?.[c.id]?.kind === "read");
const wait = (w) =>
  play(w, legalActions(w).find((a) => a.kind === "wait" && !a.sleep)).state;

describe("text items that teach what they say", () => {
  it("have an author of their pack and one to three claims", () => {
    for (const [book, author] of Object.entries(AUTHORS)) {
      const claims = claimsIn(book);
      expect(claims.length, book).toBeGreaterThan(0);
      expect(claims.every((c) => c.author === author), book).toBe(true);
    }
    expect(claimsIn(KEY)).toEqual([]);
    expect(claimsIn(BELL)).toEqual([]);
  });

  it("give a reader of the writ its claims, each told as the ruler's from it", () => {
    let w = meeting(HALL);
    w.items[WRIT].holder = "vale";
    w = play(w, legalActions(w).find((a) => a.kind === "read" && a.item === WRIT)).state;
    const facts = narrativeContext(w).entities.find((e) => e.id === "vale").facts;
    for (const { text } of claimsIn(WRIT))
      expect(facts).toContain(`I read this just now in Ruler's Writ, by Ruler: ${text}`);
  });

  it("are read by the residents who hold them, one a turn, and stay in hand", () => {
    let w = meeting(HALL);
    w = wait(w);
    expect(knows(w, RULER, WRIT)).toBe(true);
    expect(w.items[WRIT].holder).toBe(RULER);
    expect(knows(w, "vale", WRIT)).toBe(false);
  });

  it("leaves the House Token without words, so Envoy tells their own request", () => {
    expect(claimsIn(TOKEN)).toEqual([]);
    const t = sanctuary();
    t.s.items[TOKEN].holder = BAKER;
    expect(tableQuest(t.s, "vale", ENVOY).quest).toBeNull();
    t.act("talk", { target: ENVOY });
    expect(tableQuest(t.s, "vale", ENVOY).quest).toMatchObject({ target: TOKEN });
  });

  describe("a request taught by reading", () => {
    lendTokenWords();

    it("turns Envoy's request face up only for the token's reader", () => {
      const t = sanctuary();
      const seen = t.s.eventSeq;
      expect(tableQuest(t.s, "vale", ENVOY).quest).toBeNull();
      t.act("read", { item: TOKEN });
      const entry = t.s.log.find((e) => e.verb === "read" && e.itemId === TOKEN);
      expect(entry.witnesses).toContain("moth");
      expect(t.s.knowledge.known.moth?.[REQUEST]).toBeUndefined();
      expect(t.s.knowledge.known.vale[REQUEST]).toMatchObject({
        kind: "read",
        book: TOKEN,
        teller: null,
        eventSeq: entry.seq,
      });
      expect(t.s.actors.vale.told ?? []).not.toContain(ENVOY);
      expect(readPage(t.s, "vale", seen).claims).toContainEqual(expect.stringMatching(/^Envoy asks you/u));
      expect(readPage(t.s, "moth", seen)).toBeNull();
      expect(knowledgeFacts(t.s, "vale", nameOf, [REQUEST])[0]).toMatch(/House Token: Envoy wants/u);
      const wrongBook = structuredClone(t.s);
      wrongBook.knowledge.known.vale[REQUEST].book = WRIT;
      expect(() => validateWorld(wrongBook)).toThrow(expect.objectContaining({ check: "knowledge" }));
      expect(tableQuest(t.s, "vale", ENVOY).quest).toMatchObject({
        target: TOKEN,
        step: { verb: "give", to: ENVOY },
      });
      expect(tableQuest(t.s, "moth", ENVOY).quest).toBeNull();
      t.give(TOKEN, ENVOY);
      expect(t.s.log).toContainEqual(expect.objectContaining({
        verb: "want_met",
        actorId: "vale",
        ownerId: ENVOY,
      }));
    });

    it("still shows the token's written claim when Envoy wants something else", () => {
      const t = sanctuary();
      t.s.actors[ENVOY].want = newWant("person", BAKER, t.s.turn);
      const seen = t.s.eventSeq;
      t.act("read", { item: TOKEN });
      expect(t.s.knowledge.known.vale[REQUEST]).toBeUndefined();
      expect(readPage(t.s, "vale", seen).claims).toEqual(claimsIn(TOKEN).map((c) => c.text));
    });

    it("replays the Read in shared play", () => {
      const run = (request) => dispatchShared(structuredClone(request));
      const started = run({ op: "create", save: encodeSave(sanctuary().s) });
      expect(started.ok, started.error).toBe(true);
      const read = started.actions.find((a) => a.kind === "read" && a.item === TOKEN);
      const request = { op: "play", world: started.world, actor: "vale", action: read.key };
      const played = run(request);
      expect(played.ok, played.error).toBe(true);
      expect(played.world.knowledge.known.vale[REQUEST]).toMatchObject({ kind: "read", book: TOKEN });
      expect(run(request).world).toEqual(played.world);
    });
  });

  it("load from an older save, locally and shared, for their holders to read", () => {
    const played = wait(meeting(HALL));
    played.items[WRIT].holder = "vale";
    const older = (world) => {
      const s = structuredClone(world);
      s.knowledge.facts[claimsIn(WRIT)[0].id].text = "The gate stays shut to the household.";
      s.packs[PACK].revision -= 1;
      return s;
    };
    const shared = dispatchShared({ op: "create", save: encodeSave(played) }).world;
    for (const world of [
      decodeSave(JSON.stringify(older(played))),
      dispatchShared({ op: "upgrade", from: "full-card-world/198", world: older(shared) }).world,
    ]) {
      expect(world.knowledge.facts[claimsIn(WRIT)[0].id].text).toBe(claimsIn(WRIT)[0].text);
      expect(world.items[WRIT].holder).toBe("vale");
      expect(world.packs[PACK].revision).toBe(packDefinition(PACK).revision);
      const read = legalActions(world, "vale").find((a) => a.kind === "read" && a.item === WRIT);
      expect(knows(play(world, read).state, "vale", WRIT)).toBe(true);
    }
  });
});
