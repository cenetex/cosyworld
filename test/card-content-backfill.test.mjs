// Adding a place or a dock to a pack never invalidates a world.
// Every authored thing has a slot in a saved world; from rules 93 a world
// saved before the content grew gains the new slots as it loads, locally and
// on the server, which moves every shared world onto the current content.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";
import { newest } from "../v2/scripts/rules-pins.mjs";

const read = (path) =>
  readFileSync(
    new URL(`../v2/orchestrator-rust/src/card_shared/${path}`, import.meta.url),
    "utf8",
  );
const content = JSON.parse(read("content.json"));
const version = newest(read("rules.json"));

// A released bundle hosted as Rust hosts it, with the given pack content.
function engine(rules, files) {
  const runtime = vm.createContext({ structuredClone, cardContent: files });
  vm.runInContext(read(`engine-v${rules}.js`), runtime);
  return (request) => JSON.parse(runtime.cardShared(JSON.stringify(request)));
}

// Grow the harbor and add a dock to the vessel serving the existing port.
function grow(base, port) {
  const grown = structuredClone(base);
  const greek = grown.files["v2/card-game/packs.json"].packs.find(
    (p) => p.id === "greek-drama",
  );
  greek.places["greek-test-quay"] = {
    name: "The Test Quay",
    text: "A short quay.",
    persona: "A short quay.",
    exits: ["greek-harbor"],
    backdrop: greek.places["greek-harbor"].backdrop,
  };
  greek.places["greek-harbor"].exits.push("greek-test-quay");
  greek.places["greek-test-dock"] = {
    ...structuredClone(greek.places["greek-lemnos"]),
    name: "The Test Dock",
  };
  const board = greek.crossings.find((c) => c.from === port && c.transport);
  const ship = greek.transports[board.transport];
  ship.docks.push("greek-test-dock");
  ship.lanes.push({ from: port, to: "greek-test-dock" });
  greek.crossings.push({
    ...structuredClone(board),
    id: "greek-test-dock-ship",
    from: "greek-test-dock",
  });
  return grown;
}
const grown = grow(content, "greek-sicily");
const filled = (world) => {
  expect(world.memories["greek-test-quay"]).toEqual({ text: null, turn: null });
  expect(world.memories["greek-test-dock"]).toEqual({ text: null, turn: null });
  expect(world.crossings["greek-test-dock-ship"]).toBeTruthy();
};

describe("content added after a world was saved", () => {
  it("adds Tiresias to a revision-65 save without changing its history or bonds", () => {
    const priorContent = structuredClone(content);
    const greek = priorContent.files["v2/card-game/packs.json"].packs.find(
      (p) => p.id === "greek-drama",
    );
    greek.revision = 65;
    delete greek.avatars["greek-tiresias"];
    greek.avatars["greek-ismene"].poses = greek.avatars["greek-ismene"].poses.filter((p) => !p.becomes);
    delete greek.avatars["greek-colonus-keeper"].poses;
    delete greek.items["greek-doom-card"];
    delete greek.items["greek-painting-tiresias"];
    const precinct = greek.places["greek-eleusis-lower-precinct"];
    precinct.backdrop = "assets/greek-drama/repertoire-greek-eleusis-lower-precinct.webp";
    precinct.backdrops = [{
      backdrop: "assets/greek-drama/repertoire-greek-eleusis-lower-precinct-night.webp",
      requires: [{ kind: "daylight", phase: "night" }],
    }];
    greek.routes = greek.routes.filter((r) => !/greek-doom-card|greek-tiresias/.test(JSON.stringify(r)));
    for (const list of ["avatars", "items"])
      greek.release[list] = greek.release[list].filter((id) => !["greek-tiresias", "greek-doom-card", "greek-painting-tiresias"].includes(id));
    const { world } = engine(version, priorContent)({ op: "create", seed: 7 });
    expect(world.actors["greek-tiresias"]).toBeUndefined();
    world.actors.vale.trust["greek-ismene"] = 2;
    world.actors["greek-ismene"].trust.vale = 3;
    const history = structuredClone(world.log);
    const rules = `full-card-world/${version}`;
    const current = engine(version, content);
    const loaded = current({ op: "upgrade", from: rules, to: rules, world });
    expect(loaded.error).toBeUndefined();
    expect(loaded.world.actors["greek-tiresias"]).toBeDefined();
    expect(loaded.world.packs["greek-drama"].revision).toBeGreaterThan(65);
    expect(loaded.world.log).toEqual(history);
    expect(loaded.world.turn).toBe(world.turn);
    expect(loaded.world.actors.vale.trust["greek-ismene"]).toBe(2);
    expect(loaded.world.actors["greek-ismene"].trust.vale).toBe(3);
    expect(current({ op: "validate", world: loaded.world }).error).toBeUndefined();
  });

  it("joins a current shared world as it repacks", () => {
    const { world } = engine(version, content)({ op: "create", seed: 7 });
    expect(world.memories["greek-test-quay"]).toBeUndefined();
    const rules = `full-card-world/${version}`;
    const repack = engine(
      version,
      grown,
    )({
      op: "upgrade",
      from: rules,
      to: rules,
      world,
    });
    expect(repack.error).toBeUndefined();
    filled(repack.world);
    const next = engine(
      version,
      grown,
    )({
      op: "validate",
      world: repack.world,
    });
    expect(next.error).toBeUndefined();
  });

  it("joins an old local save as it loads", () => {
    const save = encodeSave(createWorld());
    const made = engine(version, grown)({ op: "create", seed: 7, save });
    expect(made.error).toBeUndefined();
    filled(made.world);
  });
});
