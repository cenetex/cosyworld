import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { enableMotives, resentment, validMotives } from "../v2/card-game/motives.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { fateKeeper, cutFate, fateCardIds, handOver } from "../v2/card-game/world/fate-cards.mjs";
import { rivalKnot, turnOnScapegoat } from "../v2/card-game/world/scapegoat.mjs";

const OIL = { kind: "item", target: "oil", since: 0, refusals: 0 };
const rival = (world, id, other, weight = 1) =>
  world.motives.grievances[id].push({
    other,
    kind: "rival",
    reason: "They want what I want.",
    turn: world.turn,
    weight,
    lastTouched: world.turn,
    item: "oil",
  });
// The keeper, Pip and Wittgenstein all want the Oil flask at the pond. The
// keeper and Wittgenstein each hold a rivalry against Pip and against one
// another; Pip holds one against Wittgenstein.
function knot(room = "pond") {
  const world = enableMotives(createWorld());
  for (const id of ["keeper", "moth", "wittgenstein"]) {
    world.actors[id].place = room;
    world.actors[id].want = { ...OIL };
    for (const other of ["keeper", "moth", "wittgenstein"]) if (other !== id) world.actors[id].trust[other] = 2;
  }
  world.items.oil.holder = "vale";
  rival(world, "keeper", "moth");
  rival(world, "wittgenstein", "moth");
  rival(world, "wittgenstein", "keeper");
  rival(world, "moth", "wittgenstein");
  return world;
}
const queued = (world) => world.actors[fateKeeper(world)].fateQueue ?? [];

describe("the scapegoat", () => {
  it("finds the knot of residents tied by rivalry", () => {
    const world = knot();
    expect(rivalKnot(world, ["keeper", "listener", "moth", "wittgenstein"])).toEqual(["keeper", "moth", "wittgenstein"]);
  });

  it("turns three rivals on the one they resent most, with Exile", () => {
    const world = knot();
    const turned = turnOnScapegoat(world);
    expect(turned).toEqual([
      { room: "pond", victim: "moth", text: "The keeper and Wittgenstein turn on Pip." },
    ]);
    expect(queued(world)).toEqual([
      expect.objectContaining({ fate: "exile", for: "moth", turn: world.turn }),
    ]);
    expect(["keeper", "wittgenstein"]).toContain(queued(world)[0].by);
    expect(validMotives(world)).toBe(true);
  });

  it("makes peace among the crowd and costs the victim their trust", () => {
    const world = knot();
    turnOnScapegoat(world);
    expect(resentment(world, "wittgenstein", "keeper")).toBe(0);
    expect(resentment(world, "keeper", "moth")).toBe(1);
    expect(resentment(world, "wittgenstein", "moth")).toBe(1);
    expect(world.actors.keeper.trust.moth).toBe(1);
    expect(world.actors.wittgenstein.trust.moth).toBe(1);
    expect(world.actors.keeper.trust.wittgenstein).toBe(2);
  });

  it("needs three in the knot", () => {
    const world = knot();
    world.actors.wittgenstein.place = "loft";
    expect(turnOnScapegoat(world)).toEqual([]);
    expect(queued(world)).toEqual([]);
  });

  it("happens at most once a game day in a world", () => {
    const world = knot();
    expect(turnOnScapegoat(world)).toHaveLength(1);
    world.actors[fateKeeper(world)].fateQueue = [];
    const reknot = () => {
      rival(world, "wittgenstein", "keeper");
      rival(world, "keeper", "wittgenstein");
    };
    world.turn += 2;
    reknot();
    expect(turnOnScapegoat(world)).toEqual([]);
    world.turn = 2 * DAYLIGHT_TURNS;
    reknot();
    rival(world, "moth", "keeper");
    expect(turnOnScapegoat(world)).toHaveLength(1);
  });

  it("never happens at a sanctuary or in the wilderness", () => {
    expect(turnOnScapegoat(knot("station"))).toEqual([]);
    const wild = knot("pond");
    wild.wilderness = { ...(wild.wilderness ?? {}), foundSanctuaries: ["pond"] };
    expect(turnOnScapegoat(wild)).toEqual([]);
  });

  it("never picks a player, and skips a resident who already carries Exile", () => {
    const world = knot();
    world.actors.vale.place = "pond";
    rival(world, "keeper", "vale", 3);
    rival(world, "wittgenstein", "vale", 3);
    expect(turnOnScapegoat(world)[0].victim).toBe("moth");

    const fated = knot();
    fated.actors.moth.curses = { exile: { by: "keeper", turn: 0 } };
    const turned = turnOnScapegoat(fated);
    expect(turned.map((one) => one.victim)).not.toContain("moth");
  });

  it("lays a curse the shears can cut", () => {
    const world = knot();
    turnOnScapegoat(world);
    handOver(world, queued(world)[0]);
    expect(world.actors.moth.curses.exile).toBeDefined();
    world.sharedVersion = 1;
    world.items.shears.holder = "moth";
    world.actors.moth.heldItem = "shears";
    const [card] = fateCardIds(world, "moth");
    expect(cutFate(world, "moth", card)).toBe(true);
    expect(world.actors.moth.curses?.exile).toBeUndefined();
    expect(world.actors.moth.exile).toBeUndefined();
  });
});
