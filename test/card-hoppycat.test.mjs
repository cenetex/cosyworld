import { describe, expect, it } from "vitest";
import {
  createWorld,
  encodeSave,
  legalActions,
} from "../v2/card-game/world.mjs";
import {
  entityActive,
  packDefinition,
  packFacts,
  packSceneFacts,
} from "../v2/card-game/pack-registry.mjs";
import {
  createLandingWorld,
  landingPack,
} from "../v2/card-game/pack-landing.mjs";
import { act as playOne, reload } from "./helpers/play.mjs";
import { goTo, seek, stepToward, waitFor } from "./helpers/c-find.mjs";
import { beside } from "./helpers/find-person.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { HOME_STAY_SPREAD, HOME_STAY_TURNS } from "../v2/card-game/world/dwell.mjs";

const pack = packDefinition("hoppycat-archive");
const id = (name) => `hoppycat-${name}`;
const act = (world, kind, fields = {}) =>
  reload(playOne(world, { kind, ...fields }));
function visit(world, target) {
  world = goTo(world, target);
  expect(world.actors.vale.place).toBe(target);
  return world;
}

function stayHome(world) {
  for (const [who, a] of Object.entries(world.actors))
    if (who.startsWith("hoppycat-") && a.place === homeOf(who, world))
      a.stay = { at: a.place, until: world.turn + HOME_STAY_TURNS + HOME_STAY_SPREAD - 1 };
  return world;
}
const holderOf = (world, item) => world.items[id(item)].holder;
function ready(world, kind, thing, to) {
  if (kind === "talk" || kind === "accompany") return seek(world, id(thing));
  if (kind === "give" && to) return seek(world, id(to));
  const holder = thing && holderOf(world, thing);
  if (kind === "ask" && world.actors[holder]) return seek(world, holder);
  if (kind === "take" && !world.actors[holder] && !world.items[holder])
    return goTo(world, holder);
  return world;
}
function escort(world, guest, place) {
  for (let i = 0; i < 96 && world.actors[guest].place !== place; i++) {
    world = seek(world, guest);
    world =
      world.actors[guest].want?.target === place
        ? act(world, "accompany", {
            target: guest,
            destination: stepToward(world, place),
          })
        : act(world, "wait");
  }
  expect(world.actors[guest].place).toBe(place);
  return seek(world, guest);
}

function runSteps(world, steps) {
  for (const [step, thing, to] of steps) {
    const held = thing && world.items[id(thing)]?.holder;
    const kind =
      step === "take" && held !== "vale" && world.actors[held] ? "ask" : step;
    if (kind === "visit") {
      world = visit(world, id(thing));
      continue;
    }
    if (kind === "await") {
      world = waitFor(visit(world, homeOf(id(thing))), (w) => beside(w, id(thing)), "vale", 384);
      continue;
    }
    world = ready(world, kind, thing, to);
    if (kind === "accompany") {
      world = escort(world, id(thing), id(to));
      continue;
    }
    const fields =
      kind === "talk"
        ? { target: id(thing) }
        : thing
          ? { item: id(thing), ...(to ? { target: id(to) } : {}) }
          : {};
    world = act(world, kind, fields);
  }
  return world;
}

const endings = {
  "meraki-atelier": [
    ["talk", "mira-meraki"],
    ["visit", "signal-jetty"],
    ["talk", "staticwashere"],
    ["ask", "meraki-brush", "staticwashere"],
    ["visit", "meraki-atelier"],
    ["give", "meraki-brush", "mira-meraki"],
    ["wait"],
    ["talk", "mira-meraki"],
    ["accompany", "mira-meraki", "halfway-tea-garden"],
    ["talk", "mira-meraki"],
    ["talk", "hoppy-cat"],
  ],
  "prism-foundry": [
    ["visit", "signal-jetty"],
    ["talk", "staticwashere"],
    ["ask", "unfinished-prism", "staticwashere"],
    ["await", "lumen-facet"],
    ["give", "unfinished-prism", "lumen-facet"],
    ["wait"],
    ["take", "unfinished-prism"],
    ["give", "unfinished-prism", "hoppy-cat"],
  ],
  "goldfish-tank": [
    ["give", "red-thread-spool", "hoppy-cat"],
    ["ask", "loop-token", "hoppy-cat"],
    ["visit", "goldfish-tank"],
    ["talk", "phase-two"],
    ["give", "loop-token", "glim-twice"],
    ["take", "concordance-compass"],
    ["talk", "rill-current"],
    ["visit", "signal-jetty"],
    ["talk", "staticwashere"],
    ["visit", "halfway-tea-garden"],
    ["talk", "hoppy-cat"],
    ["visit", "goldfish-tank"],
    ["talk", "arc"],
    ["visit", "halfway-tea-garden"],
    ["give", "concordance-compass", "hoppy-cat"],
  ],
  "settled-light-theatre": [
    ["talk", "solwashere"],
    ["wait"],
    ["talk", "solwashere"],
    ["accompany", "solwashere", "signal-jetty"],
    ["accompany", "solwashere", "halfway-tea-garden"],
    ["talk", "solwashere"],
  ],
};

describe("Hoppy Cat refresh", () => {
  it("keeps the refreshed cast size", () => {
    expect(Object.keys(pack.places)).toHaveLength(10);
    expect(Object.keys(pack.avatars)).toHaveLength(16);
    expect(Object.keys(pack.items)).toHaveLength(10);
  });

  it("starts a valid jetty save from the host or pack link and sails home", () => {
    for (const url of [
      "https://hoppy.lonelyforest.com/",
      "https://hoppycat.lonelyforest.com/",
      "http://localhost/?pack=hoppycat-archive",
    ]) {
      const world = reload(createLandingWorld(landingPack(url)));
      expect(world.actors.vale.place).toBe(pack.entry);
      expect(pack.entry).toBe(id("signal-jetty"));
      let returned = act(world, "move", { target: "greek-ship" });
      returned = act(returned, "course", { target: "pond" });
      returned = act(act(returned, "wait"), "move", { target: "pond" });
      expect(returned.actors.vale.place).toBe("pond");
      expect(
        legalActions(returned).some(
          (a) => a.kind === "move" && a.target === id("halfway-tea-garden"),
        ),
      ).toBe(false);
    }
    expect(landingPack("https://example.com/?pack=unknown")).toBeNull();
    expect(createLandingWorld().opening).toBeDefined();
  });

  it("walks the guests to tea and keeps every deed through a save", () => {
    let world = stayHome(createLandingWorld(pack, 7));
    const steps = [
      ["take", "red-thread-spool"],
      ["visit", "halfway-tea-garden"],
      ["talk", "hoppy-cat"],
      ["give", "red-thread-spool", "hoppy-cat"],
      ["ask", "halfway-cup", "hoppy-cat"],
      ["ask", "loop-token", "hoppy-cat"],
      ["visit", "goldfish-tank"],
      ["talk", "phase-two"],
      ["give", "loop-token", "glim-twice"],
      ["talk", "glim-twice"],
      ["accompany", "glim-twice", "signal-jetty"],
      ["accompany", "glim-twice", "halfway-tea-garden"],
      ["talk", "glim-twice"],
      ["give", "halfway-cup", "glim-twice"],
      ["wait"],
      ["visit", "meraki-atelier"],
      ["talk", "mira-meraki"],
      ["talk", "ledger-opus"],
      ["visit", "halfway-tea-garden"],
      ["talk", "tapi-lilt"],
      ["ask", "name-tag", "tapi-lilt"],
      ["visit", "signal-jetty"],
      ["talk", "staticwashere"],
      ["ask", "meraki-brush", "staticwashere"],
      ["ask", "unfinished-prism", "staticwashere"],
      ["visit", "meraki-atelier"],
      ["give", "meraki-brush", "mira-meraki"],
      ["wait"],
      ["give", "name-tag", "penny-vellum"],
      ["take", "name-tag"],
      ["give", "name-tag", "ledger-opus"],
      ["accompany", "ledger-opus", "halfway-tea-garden"],
      ["talk", "ledger-opus"],
      ["visit", "meraki-atelier"],
      ["talk", "mira-meraki"],
      ["accompany", "mira-meraki", "halfway-tea-garden"],
      ["talk", "mira-meraki"],
      ["talk", "hoppy-cat"],
      ["await", "lumen-facet"],
      ["give", "unfinished-prism", "lumen-facet"],
      ["wait"],
      ["take", "unfinished-prism"],
      ["take", "red-thread-spool"],
      ["visit", "halfway-tea-garden"],
      ["drop", "red-thread-spool"],
      ["take", "context-seed"],
      ["give", "context-seed", "patch-fern"],
      ["talk", "lumen-facet"],
      ["accompany", "lumen-facet", "halfway-tea-garden"],
      ["talk", "lumen-facet"],
      ["give", "unfinished-prism", "hoppy-cat"],
      ["visit", "goldfish-tank"],
      ["take", "concordance-compass"],
      ["talk", "rill-current"],
      ["visit", "signal-jetty"],
      ["talk", "staticwashere"],
      ["visit", "halfway-tea-garden"],
      ["talk", "hoppy-cat"],
      ["visit", "goldfish-tank"],
      ["talk", "arc"],
      ["visit", "halfway-tea-garden"],
      ["give", "concordance-compass", "hoppy-cat"],
      ["take", "red-thread-spool"],
      ["visit", "settled-light-theatre"],
      ["drop", "red-thread-spool"],
      ["talk", "solwashere"],
      ["wait"],
      ["talk", "solwashere"],
      ["talk", "nix-fermata"],
      ["wait"],
      ["take", "fermata-clapper"],
      ["give", "fermata-clapper", "nix-fermata"],
      ["take", "red-thread-spool"],
      ["accompany", "solwashere", "signal-jetty"],
      ["accompany", "solwashere", "halfway-tea-garden"],
      ["talk", "solwashere"],
      ["visit", "signal-jetty"],
      ["talk", "staticwashere"],
      ["give", "red-thread-spool", "staticwashere"],
      ["take", "red-thread-spool"],
    ];
    world = runSteps(world, steps);
    for (const choice of [
      "glim-arrived",
      "mira-arrived",
      "lumen-arrived",
      "share-ledger",
      "share-sol",
    ])
      expect(world.packs[pack.id].receipts[id(`table-${choice}`)]).toBeGreaterThan(0);
    for (const flag of [
      "cup",
      "credit",
      "share-ledger",
      "share-mira",
      "share-sol",
      "route-ready",
      "tomorrow",
      "signal",
    ])
      expect(world.packs[pack.id].flags[id(`table-${flag}`)]).toBe(true);
    expect(world.items[id("red-thread-spool")].holder).toBe("vale");
    expect(world.items[id("name-tag")].holder).toBe(id("ledger-opus"));
    const forged = structuredClone(world);
    delete forged.packs[pack.id].receipts[id("table-glim-agree")];
    expect(() => encodeSave(forged)).toThrow();
  });

  it("lets Mira offer her sketch for a story and keeps the chosen piece", () => {
    const atelier = id("meraki-atelier");
    const mira = id("mira-meraki");
    let world = runSteps(createLandingWorld(pack, 7), [["talk", "mira-meraki"]]);
    expect(world.packs[pack.id].receipts[id("table-mira-offer")]).toBe(
      world.turn,
    );
    const offer = expect.stringContaining("sketch to Fable");
    expect(packFacts(world, mira)).toContainEqual(offer);
    expect(packSceneFacts(world, atelier)).toContainEqual(offer);
    expect(world.items[id("sketch")].holder).toBe(id("tapi-lilt"));
    world = runSteps(world, [["ask", "sketch"]]);
    expect(world.items[id("sketch")].holder).toBe(id("tapi-lilt"));
    world = runSteps(world, [
      ["talk", "tapi-lilt"],
      ["ask", "sketch"],
      ["give", "sketch", "fable"],
      ["wait"],
    ]);
    expect(world.packs[pack.id].choices[id("table-piece")]).toBe("draft");
    expect(world.packs[pack.id].flags[id("table-draft-ready")]).toBe(true);
    expect(world.packs[pack.id].flags[id("table-paint-ready")]).toBeUndefined();
    expect(world.items[id("sketch")].holder).toBe(id("fable"));
    world = runSteps(world, [["talk", "mira-meraki"]]);
    expect(world.packs[pack.id].flags[id("table-mira-agree")]).toBe(true);
  });

  const smallWorldStarts = () => {
    const starts = new Map();
    for (let seed = 0; seed < 100 && starts.size < 6; seed++) {
      const rooms = createWorld({ seed }).packs[pack.id].specials;
      const pair = [...rooms].sort().join();
      if (!starts.has(pair)) starts.set(pair, { seed, rooms });
    }
    return [...starts.values()];
  };

  it("finds all six small-world pairs", () => {
    expect(smallWorldStarts()).toHaveLength(6);
  });

  for (const room of Object.keys(endings).map((name) => id(name))) {
    it(`finishes an evening in ${room} in every small-world pair that has it`, () => {
      const mine = smallWorldStarts().filter((s) => s.rooms.includes(room));
      expect(mine).toHaveLength(3);
      for (const { seed, rooms } of mine) {
        const start = createWorld({ seed });
        start.actors.vale.place = id("halfway-tea-garden");
        start.items[id("red-thread-spool")].holder = "vale";
        stayHome(start);

        expect(entityActive(start, id("loop-token"))).toBe(
          rooms.includes(id("goldfish-tank")),
        );
        let world = runSteps(start, [["wait"], ["talk", "hoppy-cat"]]);
        world = runSteps(visit(world, room), endings[room.slice(9)]);
        world = act(seek(world, id("hoppy-cat")), "wait");
        expect(world.packs[pack.id].flags[id("table-evening")]).toBe(true);
        const spool = world.items[id("red-thread-spool")].holder;
        if (spool !== "vale")
          world = runSteps(world, [
            [world.actors[spool] ? "ask" : "take", "red-thread-spool"],
          ]);
        world = runSteps(world, [
          ["visit", "signal-jetty"],
          ["talk", "staticwashere"],
          ["give", "red-thread-spool", "staticwashere"],
        ]);
        expect(world.packs[pack.id].flags[id("table-signal")]).toBe(true);
      }
    }, 90000);
  }

  it("keeps each asked-for thing out of reach until its errand is run", () => {
    const holder = (world, item) => world.items[id(item)].holder;
    const can = (world, kind, item) =>
      legalActions(world).some((a) => a.kind === kind && a.item === id(item));
    const refused = (world, item, from) => {
      const next = act(seek(world, id(from)), "ask", { item: id(item) });
      expect(holder(next, item)).toBe(id(from));
      return next;
    };
    let world = createLandingWorld(pack, 7);
    world = runSteps(world, [["wait"], ["talk", "staticwashere"]]);
    world = refused(world, "meraki-brush", "staticwashere");
    world = refused(world, "unfinished-prism", "staticwashere");
    world = visit(world, id("settled-light-theatre"));
    expect(can(world, "take", "fermata-clapper")).toBe(false);
    world = visit(world, id("goldfish-tank"));
    expect(can(world, "take", "concordance-compass")).toBe(false);
    world = visit(world, id("prism-foundry"));
    expect(can(world, "take", "context-seed")).toBe(false);
    world = visit(world, id("halfway-tea-garden"));
    world = refused(world, "halfway-cup", "hoppy-cat");
    world = refused(world, "loop-token", "hoppy-cat");
    world = refused(world, "name-tag", "tapi-lilt");
    expect(can(world, "ask", "draft-page")).toBe(false);

    world = runSteps(world, [
      ["talk", "hoppy-cat"],
      ["talk", "staticwashere"],
      ["ask", "unfinished-prism", "staticwashere"],
    ]);
    world.items[id("red-thread-spool")].holder = "vale";
    world = visit(world, id("settled-light-theatre"));
    expect(holder(world, "unfinished-prism")).toBe("vale");
    expect(can(world, "take", "fermata-clapper")).toBe(true);
    world = runSteps(world, [
      ["take", "fermata-clapper"],
      ["visit", "halfway-tea-garden"],
      ["drop", "red-thread-spool"],
      ["visit", "prism-foundry"],
    ]);
    expect(holder(world, "fermata-clapper")).toBe("vale");
    expect(can(world, "take", "context-seed")).toBe(true);
    world = runSteps(world, [
      ["drop", "fermata-clapper"],
      ["drop", "unfinished-prism"],
    ]);
    world = refused(world, "loop-token", "hoppy-cat");
    const spool = holder(world, "red-thread-spool");
    world = runSteps(world, [
      spool === id("hoppy-cat")
        ? ["ask", "red-thread-spool", "hoppy-cat"]
        : ["take", "red-thread-spool"],
      ["give", "red-thread-spool", "hoppy-cat"],
      ["ask", "loop-token", "hoppy-cat"],
      ["ask", "halfway-cup", "hoppy-cat"],
      ["give", "loop-token", "glim-twice"],
    ]);
    expect(holder(world, "halfway-cup")).toBe("vale");
    world = visit(world, holder(world, "concordance-compass"));
    expect(can(world, "take", "concordance-compass")).toBe(true);
  });

  it("trades the red thread for the cup while Hoppy wants it", () => {
    let world = runSteps(createLandingWorld(pack, 7), [
      ["take", "red-thread-spool"],
      ["visit", "halfway-tea-garden"],
      ["wait"],
    ]);
    world = act(seek(world, id("hoppy-cat")), "trade", {
      item: id("red-thread-spool"),
      receive: id("halfway-cup"),
    });
    expect(world.items[id("halfway-cup")].holder).toBe("vale");
    expect(world.items[id("red-thread-spool")].holder).toBe(id("hoppy-cat"));
    world = act(world, "ask", { item: id("loop-token") });
    expect(world.items[id("loop-token")].holder).toBe("vale");
    world = act(world, "ask", { item: id("red-thread-spool") });
    expect(world.items[id("red-thread-spool")].holder).toBe("vale");
  });

});
