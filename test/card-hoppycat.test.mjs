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

const pack = packDefinition("hoppycat-archive");
const id = (name) => `hoppycat-${name}`;
const act = (world, kind, fields = {}) =>
  reload(playOne(world, { kind, ...fields }));
function visit(world, target) {
  const queue = [[world.actors.vale.place]],
    seen = new Set();
  while (queue.length) {
    const path = queue.shift(),
      here = path.at(-1);
    if (here === target) {
      for (const next of path.slice(1))
        world = act(world, "move", { target: next });
      return world;
    }
    if (seen.has(here)) continue;
    seen.add(here);
    for (const next of pack.places[here].exits) queue.push([...path, next]);
  }
  throw new Error(`Missing route to ${target}`);
}

function runSteps(world, steps) {
  for (const [kind, thing, to] of steps) {
    if (kind === "visit") {
      world = visit(world, id(thing));
      continue;
    }
    const fields =
      kind === "talk"
        ? { target: id(thing) }
        : kind === "accompany"
          ? { target: id(thing), destination: id(to) }
          : thing
            ? { item: id(thing), ...(to ? { target: id(to) } : {}) }
            : {};
    world = act(world, kind, fields);
  }
  return world;
}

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
    let world = createLandingWorld(pack, 7);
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
      ["visit", "prism-foundry"],
      ["give", "unfinished-prism", "lumen-facet"],
      ["wait"],
      ["take", "unfinished-prism"],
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
    for (const guest of [
      "glim-twice",
      "mira-meraki",
      "lumen-facet",
      "ledger-opus",
      "solwashere",
    ])
      expect(world.actors[id(guest)].place).toBe(id("halfway-tea-garden"));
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
    let world = visit(createLandingWorld(pack), atelier);
    world = act(world, "talk", { target: mira });
    expect(world.packs[pack.id].receipts[id("table-mira-offer")]).toBe(
      world.turn,
    );
    const offer = expect.stringContaining("sketch to Fable");
    expect(packFacts(world, mira)).toContainEqual(offer);
    expect(packSceneFacts(world, atelier)).toContainEqual(offer);
    expect(world.items[id("sketch")].holder).toBe(id("tapi-lilt"));
    world = visit(world, id("halfway-tea-garden"));
    world = act(world, "ask", { item: id("sketch") });
    expect(world.items[id("sketch")].holder).toBe(id("tapi-lilt"));
    world = act(world, "talk", { target: id("tapi-lilt") });
    world = act(world, "ask", { item: id("sketch") });
    world = visit(world, atelier);
    world = act(world, "give", { item: id("sketch"), target: id("fable") });
    world = act(world, "wait");
    expect(world.packs[pack.id].choices[id("table-piece")]).toBe("draft");
    expect(world.packs[pack.id].flags[id("table-draft-ready")]).toBe(true);
    expect(world.packs[pack.id].flags[id("table-paint-ready")]).toBeUndefined();
    expect(world.items[id("sketch")].holder).toBe(id("fable"));
    world = act(world, "talk", { target: mira });
    expect(world.packs[pack.id].flags[id("table-mira-agree")]).toBe(true);
  });

  it("finishes an evening with either room in every small-world pair", () => {
    const pairs = new Set();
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
        ["visit", "prism-foundry"],
        ["give", "unfinished-prism", "lumen-facet"],
        ["wait"],
        ["take", "unfinished-prism"],
        ["visit", "halfway-tea-garden"],
        ["give", "unfinished-prism", "hoppy-cat"],
      ],
      "goldfish-tank": [
        ["visit", "signal-jetty"],
        ["take", "red-thread-spool"],
        ["visit", "halfway-tea-garden"],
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
    for (let seed = 0; seed < 100 && pairs.size < 6; seed++) {
      const start = createWorld({ seed }),
        rooms = start.packs[pack.id].specials;
      const pair = [...rooms].sort().join();
      if (pairs.has(pair)) continue;
      pairs.add(pair);
      start.actors.vale.place = id("halfway-tea-garden");
      start.items[id("red-thread-spool")].holder = id("signal-jetty");

      expect(entityActive(start, id("loop-token"))).toBe(
        rooms.includes(id("goldfish-tank")),
      );
      for (const room of rooms) {
        let world = act(act(start, "wait"), "talk", {
          target: id("hoppy-cat"),
        });
        world = runSteps(visit(world, room), endings[room.slice(9)]);
        world = act(world, "wait");
        expect(world.packs[pack.id].flags[id("table-evening")]).toBe(true);
        const spool = world.items[id("red-thread-spool")].holder;
        if (spool === id("hoppy-cat"))
          world = runSteps(world, [["ask", "red-thread-spool", "hoppy-cat"]]);
        else if (spool !== "vale")
          world = runSteps(visit(world, spool), [["take", "red-thread-spool"]]);
        world = runSteps(world, [
          ["visit", "signal-jetty"],
          ["talk", "staticwashere"],
          ["give", "red-thread-spool", "staticwashere"],
          ["take", "red-thread-spool"],
        ]);
        expect(world.packs[pack.id].flags[id("table-signal")]).toBe(true);
        expect(world.items[id("red-thread-spool")].holder).toBe("vale");
      }
    }
    expect(pairs.size).toBe(6);
  }, 90000);

  it("keeps each asked-for thing out of reach until its errand is run", () => {
    const holder = (world, item) => world.items[id(item)].holder;
    const can = (world, kind, item) =>
      legalActions(world).some((a) => a.kind === kind && a.item === id(item));
    const refused = (world, item, from) => {
      const next = act(world, "ask", { item: id(item) });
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
      ["visit", "signal-jetty"],
      ["talk", "staticwashere"],
      ["ask", "unfinished-prism", "staticwashere"],
      ["take", "red-thread-spool"],
      ["visit", "settled-light-theatre"],
    ]);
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
      ["visit", "halfway-tea-garden"],
    ]);
    expect(holder(world, "red-thread-spool")).toBe(id("hoppy-cat"));
    world = refused(world, "loop-token", "hoppy-cat");
    world = runSteps(world, [
      ["ask", "red-thread-spool", "hoppy-cat"],
      ["give", "red-thread-spool", "hoppy-cat"],
      ["ask", "loop-token", "hoppy-cat"],
      ["ask", "halfway-cup", "hoppy-cat"],
      ["visit", "goldfish-tank"],
      ["give", "loop-token", "glim-twice"],
    ]);
    expect(holder(world, "halfway-cup")).toBe("vale");
    expect(can(world, "take", "concordance-compass")).toBe(true);
  });

  it("trades the red thread for the cup while Hoppy wants it", () => {
    let world = runSteps(createLandingWorld(pack, 7), [
      ["take", "red-thread-spool"],
      ["visit", "halfway-tea-garden"],
      ["wait"],
    ]);
    world = act(world, "trade", {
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
