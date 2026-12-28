import "./helpers/no-dwell.mjs"; // ships and roads, not residents walking: the played Agora start is long
import { atticOpening } from "./fixtures/card-attic-opening.mjs";
import { describe, it, expect } from "vitest";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { settleGuards } from "../v2/card-game/resident-guard.mjs";
import { visibleExits } from "../v2/card-game/world/geography.mjs";
import { greekTravelTargets } from "./helpers/greek-travel.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  exits,
  humanAvatarIds,
  legalActions,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  packDefinition,
  entityActive,
  localRoadEnds,
  transports,
} from "../v2/card-game/pack-registry.mjs";
import { travelCard } from "../v2/card-game/scene.mjs";
import { lanePath, lanesFrom, learnLane } from "../v2/card-game/pack-transport.mjs";
import { openDoorStart, openSeas } from "./helpers/open-door.mjs";
import { ajaxCamp } from "./helpers/greek-ajax.mjs";
import { stowProvisions } from "./helpers/provisions.mjs";

const docks = ["pond", "greek-harbor", "greek-piraeus"];
const players = ["vale", "mara"];
const pack = packDefinition("greek-drama");
function shared(dock, seas = false, ajax = false) {
  // These journeys cover ships and road ordering with the gate guards away.
  // Ajax's roads still open only with his story.
  const local = ajax
    ? ajaxCamp()
    : seas
      ? openSeas()
      : createWorld({ packScopes: { "greek-drama": "full" } });
  const world = dispatchShared({ op: "create", save: encodeSave(local) }).world;
  world.crossings["pond-greek-harbor"].discovered = true;
  // The ship lies empty at the dock, whatever errand it was on.
  Object.assign(world.transports["greek-ship"], {
    phase: "docked",
    dock: docks.includes(dock) ? dock : "greek-harbor",
    destination: null,
    riders: [],
    since: world.turn,
    recall: null,
  });
  // Patroclus is a sealed card aboard until the quay invites him; he stays.
  for (const [id, actor] of Object.entries(world.actors))
    if (actor.place === "greek-ship" && id !== "greek-patroclus")
      actor.place = world.transports["greek-ship"].dock;
  for (const id of players) world.actors[id].place = dock;
  // Residents' errands (BoardyAI's introductions, a rhapsode bound for
  // Athens Harbor) are tested on their own; here nobody calls the ship.
  for (const [id, actor] of Object.entries(world.actors))
    if (!players.includes(id)) {
      actor.want = null;
      delete actor.under;
    }
  // These travellers have heard every lane from Myrto.
  const ship = transports["greek-ship"];
  for (const id of players)
    for (const from of ship.docks)
      for (const to of lanesFrom(ship, from)) learnLane(world, id, from, to);
  // The Travel Provisions and the jetty's spool ride on deck: Piraeus and the
  // Signal Jetty each see a thing for their lane.
  stowProvisions(world, "greek-ship");
  world.items["hoppycat-red-thread-spool"].holder = "greek-ship";
  // The gate stands open for this journey; it never gains a lasting latch.
  if (ajax) openGreekGate(world);
  for (const id of gateGuardIds()) {
    world.actors[id].place = "greek-courtyard";
    world.packs["greek-drama"].met[id] = 0;
  }
  settleGuards(world);
  return world;
}
const ask = (world, actor, extra = {}) =>
  dispatchShared({
    world,
    actor,
    op: "view",
    claimed: humanAvatarIds,
    present: players,
    ...extra,
  });
function play(world, actor, kind, fields) {
  // A standoff locks the room; the walkthrough talks its way out first.
  const fight = world.standoffs.find(
    (c) => c.location === world.actors[actor].place,
  );
  const party =
    fight &&
    players.find((id) => [fight.challenger, fight.defender].includes(id));
  if (party && kind !== "talk")
    world = play(world, party, "talk", {
      target: fight.challenger === party ? fight.defender : fight.challenger,
    });
  const action = ask(world, actor).actions.find(
    (a) =>
      a.kind === kind && Object.entries(fields).every(([k, v]) => a[k] === v),
  );
  expect(action, `${actor}: ${kind} ${JSON.stringify(fields)}`).toBeDefined();
  const result = ask(world, actor, { op: "play", action });
  expect(result.ok, result.error).toBe(true);
  return decodeSave(encodeSave(result.world));
}
const move = (w, actor, target) => play(w, actor, "move", { target });
const deckExits = (w, actor) =>
  ask(w, actor).exits.filter((d) => d !== "willows-landing");

describe("Greek ports and fixed roads", () => {
  it("plans a live detour around a physically guarded direct exit", () => {
    const w = shared("greek-road-athens-piraeus");
    w.items["greek-provisions"].holder = "vale";
    w.actors["greek-attic-guard"].place = "greek-road-athens-piraeus";
    settleGuards(w);
    expect(pack.places["greek-road-athens-piraeus"].exits).toContain(
      "greek-piraeus",
    );
    expect(exits(w, "greek-road-athens-piraeus", "vale")).not.toContain(
      "greek-piraeus",
    );
    const path = greekTravelTargets(
      "greek-road-athens-piraeus",
      "greek-piraeus",
      w,
    );
    expect(path.length).toBeGreaterThan(1);
    let from = "greek-road-athens-piraeus";
    for (const to of path) {
      expect(exits(w, from, "vale"), `${from} → ${to}`).toContain(to);
      from = to;
    }
    expect(from).toBe("greek-piraeus");
  });

  it.each(
    docks.flatMap((from) =>
      docks.filter((to) => to !== from).map((to) => [from, to]),
    ),
  )(
    "carries two travelers from %s to %s through the shared ship",
    (from, to) => {
      let w = shared(from, true);
      w.items.lamp.holder = "vale";
      w = move(w, "vale", "greek-ship");
      w = move(w, "mara", "greek-ship");
      // The boarding port stays open until a course is set, beside its lanes.
      // The cargo on deck opens every leg beyond the harbor, on to
      // Piraeus and the Signal Jetty.
      expect(deckExits(w, "vale").sort()).toEqual(
        [from, ...lanesFrom(transports["greek-ship"], from)]
          .filter((d) => entityActive(w, d))
          .sort(),
      );
      const path = lanePath(w, "greek-ship", from, to);
      for (const lane of path.slice(1)) {
        const stale = ask(w, "mara").actions.find(
          (a) => a.kind === "course" && a.target !== lane,
        );
        w = play(w, "vale", "course", { target: lane });
        if (stale)
          expect(ask(w, "mara", { op: "play", action: stale }).ok).toBe(false);
        expect(deckExits(w, "mara")).toEqual([]);
        w = play(w, "mara", "wait", {});
        expect(w.transports["greek-ship"]).toMatchObject({
          phase: "arrived",
          dock: lane,
        });
      }
      expect(ask(w, "mara").exits).toContain(to);
      w = move(w, "vale", to);
      expect(ask(w, "mara").exits).toContain(to);
      w = move(w, "mara", to);
      expect(w.transports["greek-ship"]).toMatchObject({
        dock: to,
        destination: null,
        recall: null,
      });
      expect(w.items.lamp.holder).toBe("vale");
      expect(w.actors.vale.place).toBe(to);
      expect(w.actors.mara.place).toBe(to);
    },
  );
  it("opens both new port stops with Dione's invitation", () => {
    const before = atticOpening();
    before.actors.vale.place = "greek-ship";
    before.transports["greek-ship"].destination = "pond";
    expect(exits(before, "greek-ship", "vale").sort()).toEqual(["greek-harbor", "pond"]);
    const after = openDoorStart();
    // Athens Harbor has joined Piraeus, whose Long Walls lead to the city.
    expect(entityActive(after, "greek-athens-harbor")).toBe(false);
    expect(entityActive(after, "greek-road-athens-piraeus")).toBe(true);
    // The Coast Road retired (#2049). The Long Walls are open from the
    // quay, the sea route to Athens, and the ship home is free.
    expect(visibleExits(after, "greek-piraeus", "vale")).toEqual([
      "greek-road-athens-piraeus",
      "greek-road-saronic",
    ]);
    expect(visibleExits(after, "greek-harbor", "vale")).toContain("greek-road-thebes");
    expect(exits(after, "greek-harbor", "vale")).not.toContain(
      "greek-courtyard",
    );
    expect(exits(after, "greek-harbor", "vale")).not.toContain("greek-athens");
    expect(exits(after, "greek-harbor", "vale")).not.toContain("greek-piraeus");
  });
  it.each(
    Object.entries(pack.places).filter(
      ([id, p]) => p.road && !localRoadEnds(id),
    ),
  )(
    "keeps the two ends of %s in the same order from either direction",
    (id, road) => {
      for (const from of road.road) {
        // A gated road opens from its end once a story has opened it.
        let w = shared(
          from,
          pack.routes.some((r) => r.to === id),
          pack.sections.some(
            (section) =>
              section.id === "greek-ajax" && section.places.includes(id),
          ),
        );
        if (id === "greek-road-descent") w.opened = { ...w.opened, [id]: ["vale"] };
        if (id === "greek-road-academy-passage") {
          w.turn = Math.max(w.turn, 4);
          w.revision = Math.max(w.revision, w.turn);
          w.academy = ["pip-to-station", "neighbor-to-avenue", "cover-at-agora", "meal-at-marathon"]
            .map((quest, n) => ({ quest, opened: n + 1 }));
        }
        const other = road.road.find((end) => end !== from);
        expect(travelCard(ask(w, "vale").world, id).name).toBe(
          `Road to ${pack.places[other].name}`,
        );
        w = move(w, "vale", id);
        expect(ask(w, "vale").exits).toEqual(road.road);
        w = move(w, "mara", id);
        expect(w.actors.mara.place).toBe(w.actors.vale.place);
        w = move(w, "vale", other);
        w = move(w, "mara", from);
        expect(w.actors.vale.place).toBe(other);
        expect(w.actors.mara.place).toBe(from);
      }
    },
  );

  const near = docks;
  it.each(near)("brings an empty ship to a traveler waiting at %s", (port) => {
    let w = shared(near.find((p) => p !== port));
    w.actors.vale.place = port;
    for (
      let n = 0;
      n < near.length && w.transports["greek-ship"].dock !== port;
      n++
    )
      w = play(w, "vale", "wait", {});
    expect(w.transports["greek-ship"].dock).toBe(port);
    w = move(w, "vale", "greek-ship");
    expect(w.actors.boardyai.place).toBe("boardyai-parlour");
    expect(w.actors.vale.place).toBe("greek-ship");
  });
  it("gives a human aboard the first choice of port ahead of resident passengers", () => {
    let w = shared("greek-harbor");
    w.actors.moth.place = "greek-ship";
    w = move(w, "vale", "greek-ship");
    expect(
      legalActions(ask(w, "vale").world, "moth").filter(
        (a) =>
          ["move", "course"].includes(a.kind) && a.target !== "willows-landing",
      ),
    ).toEqual([]);
    w = play(w, "vale", "course", { target: "greek-piraeus" });
    w = play(w, "vale", "wait", {});
    w = move(w, "vale", "greek-piraeus");
    expect(w.actors.moth.place).toBe("greek-piraeus");
    expect(w.actors.boardyai.place).toBe("boardyai-parlour");
    expect(w.transports["greek-ship"].destination).toBe(null);
  });

  });
