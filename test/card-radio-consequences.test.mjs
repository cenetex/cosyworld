import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  createWorld,
  encodeSave,
  holdChoice,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { endStandoff } from "./helpers/standoff.mjs";
import { act, reload } from "./helpers/world-life.mjs";
import { talkCard } from "../v2/card-game/rules.mjs";

const key = "ratiradio-station-key",
  kitchen = "ratiradio-staff-kitchen",
  entrancePlace = "behind-station";
const route = [
  ["move", "pond"],
  ["take", key],
  ["move", "station"],
  ["move", entrancePlace],
  ["move", kitchen],
  ["drop", key],
  ["move", entrancePlace],
];
const fields = (kind, target) => ({
  [kind === "move" ? "target" : "item"]: target,
});
// Today's route has one more room between the two locations in old traces.
const needsEntranceLeg = (world, actor, action) => {
  if (action?.kind !== "move") return false;
  const from = world.actors[actor].place;
  return (from === "station" && action.target === kitchen) ||
    (from === kitchen && action.target === "station");
};

for (const opening of [false, true])
  it(`opens the Radio entrance only while the key is carried or inside (opening ${opening})`, () => {
    let world = createWorld({ seed: 17, opening });
    world.items[key].holder = "pond";
    if (opening)
      holdChoice(world, "vale", { item: null, revision: world.revision });
    if (!opening) world = act(world, "take", { item: "lamp" });
    const initial = structuredClone(world),
      trace = [];
    let firstMet;
    for (const [kind, target] of route) {
      const before = structuredClone(world);
      const next = act(world, kind, fields(kind, target));
      expect(world).toEqual(before);
      validateWorld(structuredClone(next)); // Never trust encodeSave's cached validity.
      trace.push([kind, target]);
      world = next;
      if (world.opening?.met.keeper !== undefined) {
        firstMet ??= world.opening.met.keeper;
        expect(world.opening.met.keeper).toBe(firstMet);
      }
      if (kind === "take") expect(world.items[key].holder).toBe("vale");
    }
    expect(trace).toEqual(route);
    expect(world.packs.ratiradio.flags).toEqual({});
    expect(world.items[key].holder).toBe(kitchen);
    // The key lies inside the station, so the entrance stays open from
    // outside; carried off, it shuts.
    const enter = (w) =>
      legalActions(w).some((a) => a.kind === "move" && a.target === kitchen);
    expect(enter(world)).toBe(true);
    const away = structuredClone(world);
    away.items[key].holder = "pond";
    expect(enter(away)).toBe(false);
    expect(world.items[key].history.some((s) => s.includes("Vale takes"))).toBe(
      true,
    );
    expect(world.packs.ratiradio.flags["raven-awake"]).toBeUndefined();
    // The next gate still needs its condition; station entry alone is no full return.
    expect(
      legalActions(world).some(
        (a) => a.kind === "move" && a.target === "ratiradio-dispatch-window",
      ),
    ).toBe(false);
    const saved = encodeSave(world);
    for (const action of [
      { kind: "give", item: key, target: "ratiradio-rati" },
      { kind: "drop", item: key },
      { kind: "move", target: "ratiradio-dispatch-window" },
    ]) {
      expect(play(world, action, world.revision).ok).toBe(false);
      expect(encodeSave(world)).toBe(saved);
    }
    expect(play(world, legalActions(world)[0], world.revision - 1).ok).toBe(
      false,
    );
    expect(encodeSave(world)).toBe(saved);
    let replay = initial;
    for (const [kind, target] of trace)
      replay = act(replay, kind, fields(kind, target));
    expect(replay).toEqual(world);
  });

it("replays the reachable shared Radio entry trace", () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL("./fixtures/radio-entry-rules-130.json", import.meta.url),
    ),
  );
  const start = createWorld({ opening: true, seed: 17 });
  start.items[key].holder = "pond";
  let world = dispatchShared({
    op: "create",
    seed: 17,
    save: encodeSave(start),
  }).world;
  const replay = (request) => {
    const before = structuredClone(request);
    const result = dispatchShared(request);
    expect(request).toEqual(before);
    expect(result.ok, result.error).toBe(true);
    validateWorld(structuredClone(result.world));
    world = result.world;
  };
  let entranceLegs = 0;
  for (const [index, step] of fixture.steps.entries()) {
    const { actor } = step.request;
    let { action: recorded } = step.request;
    // Mara's recorded Perform with the mask is no longer a play: she waits.
    if (index === 9) {
      expect(recorded).toMatchObject({ kind: "use", actor: "mara", item: "mask" });
      recorded = dispatchShared({ ...step.request, op: "view", world }).actions.find(
        (a) => a.kind === "wait" && !a.sleep && !a.guards,
      );
      expect(recorded).toBeDefined();
    }
    let action = recorded;
    if (index === 3) {
      const leaveLight = dispatchShared({ ...step.request, op: "view", world }).actions.find(
        (a) => a.kind === "drop" && a.item === "lamp" && a.target === "pond",
      );
      expect(leaveLight).toBeDefined();
      replay({ ...step.request, world, action: leaveLight });
    }
    // The recorded journey re-entered without the key. The key still lies
    // inside RATiRadio, so the door stays open without a saved flag.
    if ([7, 14].includes(index)) {
      expect(action.target).toBe(kitchen);
      expect(world.items[key].holder).toBe(kitchen);
    }
    if (needsEntranceLeg(world, actor, recorded)) {
      const actions = () => dispatchShared({ ...step.request, op: "view", world }).actions;
      const via = actions().find((a) => a.kind === "move" && a.target === entrancePlace);
      expect(via).toBeDefined();
      replay({ ...step.request, world, action: via });
      action = actions().find((a) => a.key === recorded.key);
      expect(action).toBeDefined();
      entranceLegs++;
    }
    replay({ ...step.request, world, ...(action && { action }) });
  }
  expect(entranceLegs).toBe(4);
  expect(world.items[key].holder).toBe(kitchen);
  expect(world.packs.ratiradio.flags).toEqual({});
  expect(world.actors.mara.place).toBe(kitchen);
});

// Replay seed 92 with the original keepsake placements and the local resident order.
const ravenTrace = JSON.parse(
  readFileSync(
    new URL("./fixtures/raven-return-rules-131.json", import.meta.url),
  ),
);
const home = "ratiradio-listening-room",
  raven = "ratiradio-raven";
const figurine = "ratiradio-raven-figurine";
const receipt = "ratiradio-return-things";
// The recorded doors used to latch. Today the Station Key stays in the
// kitchen, the Thermos stays at the Dispatch Window, and Vale shows the
// figurine to RATi for the Booth. The route also needs a lamp and oil for
// each visit to the pond. Count added turns while replaying the old commands.
const thermos = "ratiradio-thermos",
  beanie = "ratiradio-red-beanie",
  stationKey = "ratiradio-station-key",
  glass = "ratiradio-glass";
// These bell rings and inventory plays are replaced by the route below.
const skipped = new Set([4, 5, 34, 37, 44, 45]);
const localRoutePlays = (index) =>
  ({
    3: [["hold", "lamp"]],
    6: [["hold", "bell"]],
    8: [["hold", "lamp"]],
    11: [["move", "station"]],
    12: [["talk", "keeper"]],
    13: [["hold", "lamp"], ["move", "pond"]],
    // Refill after the cottage trip so the signal can light the shore.
    22: [["hold", "lamp"], ["move", "station"], ["take", "oil"], ["hold", "lamp"],
      ["move", "pond"], ["hold", "cloth"]],
    // Carry the Thermos to the station first. That leaves room for the
    // key and lamp on the last trip from the shore.
    33: [["take", "lamp"], ["take", thermos], ["hold", "lamp"], ["move", "station"], ["drop", thermos],
      ["hold", "lamp"], ["move", "pond"]],
    // Vale keeps the lamp and stores the Glass in the kitchen until the
    // Thermos reaches the window, and leave the Station Key inside the door.
    36: [["move", entrancePlace], ["move", kitchen], ["drop", glass], ["move", entrancePlace],
      ["move", "station"], ["take", thermos]],
    38: [["drop", stationKey]],
    42: [["drop", thermos], ["move", kitchen], ["take", glass], ["move", "ratiradio-dispatch-window"]],
    49: [["take", "oil"], ["hold", "lamp"]],
    55: [["talk", "ratiradio-rati"]],
    57: [["drop", beanie]],
    59: [["take", beanie]],
    62: [["hold", "lamp"]],
  })[index] ?? [];
const recordedPlacement = {
  [stationKey]: "pond",
  [beanie]: "station",
  [thermos]: "clearing",
  [figurine]: "forest-cottage",
  [glass]: "greek-harbor",
};
it("reaches a local Raven return using the local NPC route and reloads every play", () => {
  let world = createWorld({ seed: 92 }),
    met,
    awakened,
    added = 0;
  for (const [id, place] of Object.entries(recordedPlacement))
    world.items[id].holder = place;
  const settleFight = () => {
    const before = world.turn;
    world = endStandoff(world);
    added += world.turn - before;
  };
  for (const [index, recorded] of ravenTrace.localRoute.commands.entries()) {
    if (skipped.has(index)) continue;
    settleFight();
    let command = recorded;
    // Recorded stair and ship moves carried a button word; a move has none now.
    if (command.action?.kind === "move" && command.action.label) {
      const action = { ...command.action };
      delete action.label;
      command = { ...command, action };
    }
    for (const [kind, to] of localRoutePlays(index)) {
      settleFight();
      if (kind === "hold") {
        holdChoice(world, "vale", { item: to, revision: world.revision });
        continue;
      }
      const action = legalActions(world).find(
        (a) => a.kind === kind && (a.item === to || a.target === to),
      );
      expect(action, `leg ${index} at ${world.actors.vale.place}: ${kind} ${to}`).toBeDefined();
      const result = play(world, action, world.revision);
      expect(result.ok, result.error).toBe(true);
      world = reload(result.state);
      added++;
    }
    settleFight();
    if (needsEntranceLeg(world, "vale", recorded.action)) {
      world = reload(act(world, "move", { target: entrancePlace }));
      settleFight();
      const action = legalActions(world).find((a) => a.key === recorded.action.key);
      expect(action, `detour for leg ${index}: ${recorded.action.key}`).toBeDefined();
      command = { ...recorded, action };
      added++;
    }
    // Residents dwell where they arrive (rules 133), so a recorded play can
    // come before the resident it needs is in place: Wait until it is
    // offered, never for a fixed number of turns.
    for (
      let waits = 0;
      command.op === "play" &&
      waits < 120 &&
      !legalActions(world).some(
        (a) => JSON.stringify(a) === JSON.stringify(command.action),
      );
      waits++
    ) {
      const rest = legalActions(world).find(
        (a) => a.kind === "wait" && !a.sleep,
      );
      world = reload(play(world, rest, world.revision).state);
      added++;
    }
    const before = structuredClone(world),
      request = structuredClone(command);
    if (command.op === "play")
      expect(legalActions(world), `command ${index}`).toContainEqual(
        command.action,
      );
    let result;
    if (command.op === "hold") {
      const next = structuredClone(world);
      holdChoice(
        next,
        "vale",
        command.choice.revision === undefined
          ? command.choice
          : { ...command.choice, revision: world.revision },
      );
      result = { ok: true, state: next };
    } else
      result = play(
        world,
        command.action,
        command.revision === undefined ? undefined : world.revision,
      );
    expect(result.ok, result.error).toBe(true);
    expect(world).toEqual(before);
    expect(command).toEqual(request);
    validateWorld(structuredClone(result.state));
    world = reload(result.state);
    expect(world).toEqual(result.state);
    expect(legalActions(world)).toEqual(legalActions(result.state));
    const radio = world.packs.ratiradio;
    expect(!!radio.flags["raven-awake"]).toBe(index >= 57);
    if (index >= 57) {
      awakened ??= radio.receipts[receipt];
      met ??= radio.met[raven];
      expect([radio.receipts[receipt], radio.met[raven]]).toEqual([
        awakened,
        met,
      ]);
    }
  }
  expect(ravenTrace.localRoute.commands).toHaveLength(67);
  // A traveler brings the lamp for Raven's last stretch from the station.
  // Follow the same corridor back after she reaches the shore.
  const way = ["ratiradio-dispatch-window", kitchen, entrancePlace, "station", "pond"];
  const extra = (kind, fields) => {
    world = reload(act(world, kind, fields));
    added++;
  };
  extra("drop", { item: beanie });
  holdChoice(world, "vale", { item: "lamp", revision: world.revision });
  for (const destination of way) {
    settleFight();
    if (destination === "pond" && world.items.lamp.fuelRooms === 0) {
      extra("take", { item: "oil" });
      holdChoice(world, "vale", { item: "lamp", revision: world.revision });
    }
    if (world.actors[raven].place === world.actors.vale.place) {
      if (world.actors[raven].sleeping) {
        expect(talkCard(world, "vale", raven)).toMatchObject({ state: "locked", lock: "Asleep" });
        expect(legalActions(world).some((a) => a.kind === "talk" && a.target === raven)).toBe(false);
        for (let waits = 0; world.actors[raven].sleeping && waits < 48; waits++) extra("wait", {});
        expect(world.actors[raven].sleeping).toBeUndefined();
      }
      extra("accompany", { target: raven, destination });
      expect(world.actors[raven].place, destination).toBe(destination);
    } else {
      extra("move", { target: destination });
    }
  }
  for (const target of [...way.slice(0, -1).reverse(), home]) {
    settleFight();
    extra("move", { target });
  }
  expect(world.turn).toBeGreaterThanOrEqual(63 + added - skipped.size);
  expect(world.items[glass].holder).toBe("vale");
  expect(world.items[figurine].holder).toBe(home);
  expect(world.actors.vale.place).toBe(home);
  expect(world.actors[raven].visited).toContain("pond");
});
