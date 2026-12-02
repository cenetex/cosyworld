import { describe, expect, it } from "vitest";
import { factions } from "../v2/card-game/faction.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { guardOf } from "../v2/card-game/resident-guard.mjs";
import { lifeWorld } from "./helpers/world-life.mjs";
import { openGreekGate } from "./helpers/greek-gate.mjs";
import { decodeSave, encodeSave, exits } from "../v2/card-game/world.mjs";

const pack = packDefinition("greek-drama");
const HARBOR = "greek-harbor", GATE = "greek-gate", FIELD = "greek-battlefield";
const roadPairs = [
  ["greek-road-athens-eleusis", "greek-colonus"],
  ["greek-seven-gates", "greek-road-oeta-pass"],
  ["greek-road-oeta-pass", "greek-trachis"],
  ["greek-road-athens-piraeus", "greek-road-troezen-coast"],
  ["greek-road-troezen-coast", "greek-troezen"],
];
const guards = factions().filter((f) => f.posts.length);
const assignments = guards.reduce(
  (sets, f) => sets.flatMap((set) =>
    [null, ...f.posts].map((post) => [...set, [f.guard, post]])),
  [[]],
);
const isGate = (from, to) => from === GATE && to === FIELD;
const land = (gateOpen) => [
  ...Object.entries(pack.places).flatMap(([from, p]) => p.exits.map((to) => [from, to])),
  ...pack.routes.filter((r) => !r.requires?.length || (gateOpen && isGate(r.from, r.to)))
    .map((r) => [r.from, r.to]),
].filter(([from, to]) =>
  !pack.places[from].retired && !pack.places[to].retired &&
  // The authored gate order blocks both directions while it is closed.
  (gateOpen || (!isGate(from, to) && !isGate(to, from))),
);
function reached(edges, start) {
  const seen = new Set([start]), queue = [start];
  for (let i = 0; i < queue.length; i++)
    for (const [from, to] of edges)
      if (from === queue[i] && !seen.has(to)) {
        seen.add(to);
        queue.push(to);
      }
  return seen;
}
function posted(s, assignment, gateOpen) {
  const w = structuredClone(s);
  w.packs["greek-drama"].flags["greek-open-door-colonus-daughters-heard"] = true;
  if (gateOpen) w.items["greek-creon-writ"].holder = "greek-guard";
  for (const [id, post] of assignment) {
    const actor = w.actors[id];
    delete actor.guarding;
    delete actor.sleeping;
    if (!post || (gateOpen && isGate(post.from, post.to))) continue;
    actor.place = post.from;
    actor.guarding = post.to;
  }
  return w;
}
const essential = [
  "greek-oil-flask", "greek-olive-sprig", "greek-wool-bale",
  "greek-grapes", "greek-acharnae-olives", "greek-bread", "greek-figs",
  "greek-press", "greek-loom", "greek-corinth-olives", "greek-corinth-amphora",
  "greek-shovel",
];

describe("contested Greek geography", () => {
  it("opens reciprocal bypasses without increasing any affected place beyond three exits", () => {
    const s = lifeWorld({ place: HARBOR });
    for (const [a, b] of roadPairs) {
      expect(exits(s, a, "vale"), a).toContain(b);
      expect(exits(s, b, "vale"), b).toContain(a);
    }
    const edges = land(true);
    for (const id of new Set(roadPairs.flat()))
      expect(new Set(edges.filter(([a]) => a === id).map(([, b]) => b)).size, id)
        .toBeLessThanOrEqual(3);
  });

  it("keeps the authored Theban gate closed until its papers open it", () => {
    const s = lifeWorld({ place: GATE });
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, FIELD, "vale")).not.toContain(GATE);
    expect(reached(land(false), HARBOR)).not.toContain("greek-athens");
    openGreekGate(s);
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(exits(s, FIELD, "vale")).toContain(GATE);
  });

  it("preserves land access and resource homes under every simultaneous posting", () => {
    const s = lifeWorld({ place: HARBOR });
    expect(assignments).toHaveLength(125);
    for (const gateOpen of [false, true]) {
      const edges = land(gateOpen);
      for (const start of [HARBOR, "greek-athens", "greek-piraeus"]) {
        const baseline = reached(edges, start);
        for (const assignment of assignments) {
          const w = posted(s, assignment, gateOpen);
          const open = edges.filter(([a, b]) => !guardOf(w, a, b, "vale"));
          const available = reached(open, start);
          expect([...baseline].filter((id) => !available.has(id)), JSON.stringify(assignment)).toEqual([]);
          if (gateOpen)
            for (const id of essential)
              expect(available, id).toContain(pack.items[id].home ?? pack.items[id].holder);
        }
      }
    }
  });

  it("keeps old junction locations valid across pack revision upgrades", () => {
    const s = lifeWorld({ place: "greek-road-athens-piraeus" });
    const old = structuredClone(s);
    old.packs["greek-drama"].revision = pack.revision - 1;
    const loaded = decodeSave(JSON.stringify(old));
    expect(loaded.actors.vale.place).toBe(s.actors.vale.place);
    expect(loaded.packs["greek-drama"].revision).toBe(pack.revision);
    expect(decodeSave(encodeSave(loaded))).toEqual(loaded);
  });
});
