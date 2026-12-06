import { describe, expect, it } from "vitest";
import {
  addLog,
  createWorld,
  decodeSave,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import { rememberRoutes } from "../v2/card-game/roaming-routes.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";
import { act, reload } from "./helpers/play.mjs";

const charybdis = "greek-ship";
const scylla = "greek-scylla";
const piraeus = "greek-piraeus";
const lemnos = "greek-lemnos";
const thrace = "greek-thrace";
const sicily = "greek-sicily";
const egypt = "greek-egypt-tomb";
const pagasae = "greek-pagasae";

function previousSave(
  dock,
  { phase, destination = null, riders = [], recall = null },
) {
  const world = createWorld();
  world.packs["greek-drama"].revision = 36;
  delete world.transports[scylla];
  world.crossings["pond-greek-harbor"].discovered = true;
  world.transports[charybdis] = {
    ...world.transports[charybdis],
    phase,
    dock,
    destination,
    riders,
    recall,
  };
  world.actors.vale.place = charybdis;
  world.actors.moth.place = thrace;
  world.items.oil.holder = "vale";
  world.items.bell.holder = charybdis;
  world.items.cloth.holder = "bell";
  stowProvisions(world, charybdis);
  rememberRoutes(world, "vale", [
    [charybdis, lemnos],
    [lemnos, charybdis],
    [`sea:${piraeus}`, `sea:${lemnos}`],
    [`sea:${lemnos}`, `sea:${piraeus}`],
    [`sea:${lemnos}`, `sea:${thrace}`],
    ["sea:greek-harbor", "sea:pond"],
  ]);
  return world;
}

const load = (world) => decodeSave(JSON.stringify(world));

describe("the Scylla takes the Charybdis's far ports", () => {
  it("keeps an arrived passenger, cargo and fellow passengers at the transferred berth", () => {
    const previous = previousSave(lemnos, {
      phase: "arrived",
      riders: ["vale"],
      recall: piraeus,
    });
    const world = load(previous);
    expect(world.actors.vale.place).toBe(scylla);
    expect(world.actors.moth.place).toBe(thrace);
    expect(world.transports[scylla]).toMatchObject({
      phase: "arrived",
      dock: lemnos,
      riders: ["vale"],
      recall: null,
    });
    expect(world.transports[charybdis]).toMatchObject({
      phase: "docked",
      dock: piraeus,
    });
    expect(world.items.oil.holder).toBe("vale");
    expect(world.items.bell.holder).toBe(scylla);
    expect(world.items.cloth.holder).toBe("bell");
    expect(world.items["greek-provisions"].holder).toBe(scylla);
    expect(legalActions(world)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: "move", target: lemnos }),
      ]),
    );
    expect(world.routeKnowledge.vale).toEqual([
      ["sea:greek-harbor", "sea:pond"],
      [`sea:${lemnos}`, `sea:${thrace}`],
    ]);
    expect(world.log).toEqual(previous.log);
    expect(reload(world)).toEqual(world);
  });

  it.each(["docked", "arrived"])(
    "lets a boarder disembark after Sicily's former lane is removed from a save with the ship %s",
    (phase) => {
      const riders = phase === "arrived" ? ["moth"] : [];
      const previous = previousSave(sicily, { phase, riders });
      if (riders.length) previous.actors.moth.place = charybdis;
      previous.routeKnowledge.vale = [];
      rememberRoutes(previous, "vale", [
        [sicily, charybdis],
        [`sea:${piraeus}`, `sea:${sicily}`],
        [`sea:${sicily}`, `sea:${piraeus}`],
      ]);

      const world = load(previous);
      expect(world.actors.vale.place).toBe(scylla);
      expect(world.transports[scylla]).toMatchObject({
        phase: "arrived",
        dock: sicily,
        riders: [...riders, "vale"],
      });
      expect(world.routeKnowledge.vale).toEqual([]);
      expect(legalActions(world).filter(({ kind }) => kind === "course")).toEqual([]);
      expect(world.items.bell.holder).toBe(scylla);
      expect(world.items.cloth.holder).toBe("bell");

      const ashore = act(world, { kind: "move", target: sicily });
      expect(ashore.actors.vale.place).toBe(sicily);
      expect(ashore.items.oil.holder).toBe("vale");
      expect(ashore.items.bell.holder).toBe(scylla);
    },
  );

  it("continues a voyage whose lane remains on the Scylla", () => {
    const previous = previousSave(lemnos, {
      phase: "sea",
      destination: thrace,
    });
    const world = load(previous);
    expect(world.actors.vale.place).toBe(scylla);
    expect(world.transports[scylla]).toMatchObject({
      phase: "sea",
      dock: lemnos,
      destination: thrace,
      riders: [],
    });
  });

  it("retains an old deck dispute in history and leaves its passengers together", () => {
    const fresh = createWorld();
    fresh.actors.vale.place = charybdis;
    fresh.actors.moth.place = charybdis;
    const threat = legalActions(fresh).find(
      (action) => action.kind === "threaten" && action.target === "moth",
    );
    expect(threat).toBeDefined();
    const result = play(fresh, threat);
    expect(result.ok).toBe(true);
    const previous = result.state;
    expect(previous.standoffs).toHaveLength(1);
    previous.packs["greek-drama"].revision = 36;
    delete previous.transports[scylla];
    previous.transports[charybdis].dock = lemnos;

    const world = load(previous);
    expect(world.actors.vale.place).toBe(scylla);
    expect(world.actors.moth.place).toBe(scylla);
    expect(world.standoffs).toEqual([]);
    expect(world.log).toEqual(previous.log);
  });

  it.each([
    [piraeus, lemnos, charybdis],
    [sicily, piraeus, scylla],
  ])(
    "lets travelers disembark at %s after a removed voyage to %s",
    (dock, destination, ship) => {
      const previous = previousSave(dock, { phase: "sea", destination });
      const world = load(previous);
      expect(world.actors.vale.place).toBe(ship);
      expect(world.transports[ship]).toMatchObject({
        phase: "arrived",
        dock,
        destination: null,
        riders: ["vale"],
      });
      expect(world.items.bell.holder).toBe(ship);
      expect(legalActions(world)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "move", target: dock }),
        ]),
      );
      expect(world.log).toEqual(previous.log);
    },
  );

  it("rejects a current save with a removed berth", () => {
    const world = createWorld();
    world.transports[charybdis].dock = lemnos;
    expect(() => load(world)).toThrow();
  });

  it("keeps a saved traveler in Egypt and lets them sail back to Pagasae", () => {
    const fresh = createWorld();
    const harbor = "greek-harbor";
    const pilot = "greek-pagasae-pilot";
    fresh.actors.vale.place = harbor;
    fresh.actors.vale.visited.push(harbor);
    fresh.crossings["pond-greek-harbor"].discovered = true;
    fresh.actors.vale.place = "greek-argos-sanctuary";
    const told = act(fresh, { kind: "talk", target: "greek-story-aeschylus-suppliant-women-second" });
    told.actors.vale.place = harbor;
    const previous = act(told, { kind: "talk", target: "greek-shipmaster" });
    expect(previous.packs["greek-drama"].choices["greek-helen-account"]).toBe(
      "egypt",
    );
    previous.actors.vale.place = egypt;
    previous.packs["greek-drama"].revision = 36;
    delete previous.transports[scylla];
    delete previous.actors[pilot];
    delete previous.memories[pilot];
    delete previous.peaceUntil[pilot];
    delete previous.routeKnowledge[pilot];
    for (const actor of Object.values(previous.actors))
      delete actor.trust[pilot];
    rememberRoutes(previous, "vale", [
      [harbor, egypt],
      [egypt, harbor],
    ]);

    let world = load(previous);
    expect(world.actors.vale.place).toBe(egypt);
    expect(world.actors[pilot].place).toBe(pagasae);
    expect(world.actors["greek-helen-egypt"].place).toBe(egypt);
    expect(world.routeKnowledge.vale).not.toContainEqual([egypt, harbor]);
    expect(world.routeKnowledge.vale).not.toContainEqual([harbor, egypt]);
    world = act(world, "wait");
    world = act(world, { kind: "move", target: scylla });
    world = act(world, { kind: "course", target: pagasae });
    world = act(world, "wait");
    world = act(world, { kind: "move", target: pagasae });
    expect(reload(world).actors.vale.place).toBe(pagasae);
  });
});

describe("Ajax's landing moves off the Northern Road", () => {
  const harbor = "greek-harbor";
  const north = "greek-road-north";
  const landing = "greek-ajax-landing";
  const surviving = [harbor, "greek-road-thebes"];

  it("returns an older traveler and their cargo to Harbor and keeps its road history", () => {
    const previous = createWorld();
    previous.packs["greek-drama"].revision = 37;
    previous.crossings["pond-greek-harbor"].discovered = true;
    previous.actors.vale.place = north;
    previous.actors.vale.visited.push(north);
    previous.actors.moth.place = north;
    previous.items.oil.holder = "vale";
    previous.items.bell.holder = north;
    previous.items.cloth.holder = "bell";
    const former = [
      [harbor, north],
      [north, harbor],
      [landing, north],
      [north, landing],
    ];
    rememberRoutes(previous, "vale", [...former, surviving]);
    rememberRoutes(previous, "greek-rhapsode", former);
    addLog(previous, "Vale", "Vale arrives on the Northern Road.", {
      kind: "action",
      verb: "move",
      actorId: "vale",
      targetId: north,
      fromLocationId: harbor,
      locationId: north,
      witnesses: ["moth"],
    });

    const world = load(previous);
    expect(world.actors.vale.place).toBe(harbor);
    expect(world.actors.moth.place).toBe(harbor);
    expect(world.actors.vale.visited).toContain(north);
    expect(world.items.oil.holder).toBe("vale");
    expect(world.items.bell.holder).toBe(harbor);
    expect(world.items.cloth.holder).toBe("bell");
    expect(world.routeKnowledge.vale).toEqual([surviving]);
    expect(world.routeKnowledge["greek-rhapsode"].flat()).not.toContain(north);
    expect(world.log).toEqual(previous.log);
    expect(reload(world)).toEqual(world);
  });

  it("rejects revision 38 route knowledge pointing into the retired road", () => {
    const world = createWorld();
    rememberRoutes(world, "vale", [[harbor, north]]);
    expect(() => load(world)).toThrow();
  });
});

describe("the Scylla keeps three lanes at each port", () => {
  const aulis = "greek-aulis", tauris = "greek-tauris", beach = "greek-troy-beach";
  const sea = (a, b) => [`sea:${a}`, `sea:${b}`];

  it("stops a voyage on a lane that moved and trades old lanes for their new ones", () => {
    const old = createWorld();
    old.packs["greek-drama"].revision = 84;
    old.actors.vale.place = scylla;
    old.transports[scylla] = {
      ...old.transports[scylla],
      phase: "course",
      dock: pagasae,
      destination: aulis,
      riders: [],
      recall: null,
    };
    rememberRoutes(old, "vale", [
      sea(pagasae, aulis), sea(aulis, pagasae),
      sea(lemnos, beach), sea(beach, lemnos),
      sea(pagasae, lemnos),
    ]);
    const save = JSON.stringify(old);
    const shared = dispatchShared({ op: "create", save });
    expect(shared.ok, shared.error).toBe(true);
    for (const world of [decodeSave(save), shared.world]) {
      expect(world.transports[scylla]).toMatchObject({
        phase: "arrived", dock: pagasae, destination: null, riders: ["vale"],
      });
      const known = world.routeKnowledge.vale;
      for (const edge of [sea(pagasae, aulis), sea(aulis, pagasae), sea(lemnos, beach), sea(beach, lemnos)])
        expect(known).not.toContainEqual(edge);
      for (const edge of [sea(tauris, aulis), sea(aulis, tauris), sea(thrace, beach), sea(beach, thrace), sea(pagasae, lemnos)])
        expect(known).toContainEqual(edge);
      expect(legalActions(world).some((a) => a.kind === "move" && a.target === pagasae)).toBe(true);
    }
  });
});
