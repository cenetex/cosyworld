import { afterEach, describe, expect, it } from "vitest";
import { factionData } from "../v2/card-game/faction.mjs";
import { settleGuardShields } from "../v2/card-game/guard-shields.mjs";
import {
  entityActive,
  packDefinition,
} from "../v2/card-game/pack-registry.mjs";
import { guardOf } from "../v2/card-game/resident-guard.mjs";
import { createWorld, exits } from "../v2/card-game/world.mjs";
import requested from "./fixtures/greek-factions-requested.json" with { type: "json" };
import { openGreekGate } from "./helpers/greek-gate.mjs";

const greek = packDefinition("greek-drama");
const gate = "greek-gate";
const field = "greek-battlefield";
const starts = ["greek-harbor", "greek-athens", "greek-piraeus"];
const ships = new Set(
  Object.values(greek.transports).map(({ place }) => place),
);

function land(world) {
  const places = Object.keys(greek.places).filter(
    (id) => entityActive(world, id) && !ships.has(id),
  );
  const graph = new Map(places.map((id) => [id, []]));
  for (const id of places)
    graph.set(
      id,
      exits(world, id, "vale").filter((to) => graph.has(to)),
    );
  return graph;
}

function reachable(graph, start) {
  const seen = new Set([start]);
  for (const from of seen)
    for (const to of graph.get(from))
      seen.add(to);
  return seen;
}

const factions = requested
  .filter(({ posts }) => posts.length)
  .map(({ id, posts }) => ({ ...greek.factions[id], id, posts }));
const assignments = factions.reduce(
  (previous, faction) =>
    previous.flatMap((set) =>
      [null, ...faction.posts].map((post) => [...set, post]),
    ),
  [[]],
);

afterEach(() => {
  factionData.override = null;
});

describe("land access around the faction posts", () => {
  it.each([false, true])(
    "ordinary faction posts preserve routes beside physical gates, initially open = %s",
    (open) => {
      const world = createWorld();
      world.packs["greek-drama"].met["greek-adrastus"] = 0;
      world.items["greek-argive-shield"].holder = "greek-argive-guard";
      settleGuardShields(world);
      if (open) openGreekGate(world);
      const graph = land(world);
      expect(graph.get(gate).includes(field)).toBe(open);
      expect(graph.get(field)).toContain(gate);
      const baseline = starts.map((start) => reachable(graph, start));
      expect(baseline[0].has("greek-athens")).toBe(open);
      for (const id of [
        "greek-colonus",
        "greek-corinth",
        "greek-delphi",
        "greek-piraeus",
      ])
        expect(baseline[1], id).toContain(id);

      factionData.override = factions;
      expect(assignments).toHaveLength(32);
      const homes = factions.map(({ guard }) => world.actors[guard].place);
      for (const assignment of assignments) {
        for (const [index, post] of assignment.entries()) {
          const actor = world.actors[factions[index].guard];
          actor.place = homes[index];
          delete actor.guarding;
          if (!post || (post.from === gate && open)) continue;
          actor.place = post.from;
          actor.guarding = post.to;
        }
        for (const post of assignment) {
          if (!post || post.from === gate) continue;
          expect(
            guardOf(world, post.from, post.to, "vale"),
            JSON.stringify(post),
          ).toBeTruthy();
          expect(guardOf(world, post.to, post.from, "vale")).toBeNull();
        }
        // Physical gates still close wherever a guard stands. Compare the
        // ordinary frontier markers against those same physical positions.
        const markers = Object.values(world.actors).map((actor) => [
          actor,
          actor.guarding,
        ]);
        for (const [actor] of markers) delete actor.guarding;
        const physical = land(world);
        for (const [actor, guarding] of markers)
          if (guarding !== undefined) actor.guarding = guarding;
        const guarded = land(world);
        for (const start of starts)
          expect(
            reachable(guarded, start),
            start + " " + JSON.stringify(assignment),
          ).toEqual(reachable(physical, start));
      }
    },
  );
});
