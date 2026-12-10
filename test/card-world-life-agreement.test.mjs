// Rules 100 on the server: the current rules bundle, as the shared host runs
// it with its content, and the browser's own modules must commit the same
// worlds through world life: residents falling asleep and rising across
// dusk and dawn, walking home off-stage, the Gate Guard knocked through and
// barring the way again, with no player gate-guard action.
import { describe, expect, it } from "vitest";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { encodeSave } from "../v2/card-game/world.mjs";
import { holdQuest } from "../v2/card-game/want.mjs";
import { questFor } from "../v2/card-game/talk-quest.mjs";
import { DAY_TURNS, homeOf } from "../v2/card-game/resident-home.mjs";
import { packPeople } from "../v2/card-game/pack-registry.mjs";
import { currentSharedEngine } from "./fixtures/shared-engine.mjs";
import { equipTrailLamp } from "./helpers/greek-travel.mjs";
import { lifeWorld } from "./helpers/world-life.mjs";

const seats = { claimed: ["vale"], present: ["vale"] };
const GUARD = "greek-guard";

function playLife() {
  const engine = currentSharedEngine();
  const both = (request) => {
    const local = dispatchShared(structuredClone(request));
    expect(JSON.parse(engine.cardShared(JSON.stringify(request)))).toEqual(local);
    return local;
  };
  const start = lifeWorld({ seed: 9, turn: 2 * DAY_TURNS + 20, place: "greek-gate" });
  equipTrailLamp(start);
  const creon = start.actors["greek-creon"];
  holdQuest(start, "vale", questFor(start, "greek-creon", creon.want), "quest:from:greek-creon");
  const save = encodeSave(start);
  let world = both({ op: "create", seed: 9, save, actor: "vale" }).world;
  const seen = { asleep: new Set(), homeward: new Set() };
  const run = (pick) => {
    const { actions } = both({ op: "view", world, actor: "vale", ...seats });
    const action = actions.find(pick);
    expect(action, String(pick)).toBeTruthy();
    const done = both({ op: "play", world, actor: "vale", action, ...seats });
    expect(done.ok, done.error).toBe(true);
    world = done.world;
    for (const [id, a] of Object.entries(world.actors)) {
      if (a.sleeping?.until !== undefined) seen.asleep.add(id);
      if (a.homeward) seen.homeward.add(id);
    }
  };
  const wait = () => run((a) => a.kind === "wait" && !a.sleep && !a.guards);
  // Through dusk and into the night at the gate.
  for (let i = 0; i < 14; i++) wait();
  const night = structuredClone(world);
  // Beat the guard at his post: he is knocked onto the battlefield.
  run((a) => a.kind === "threaten" && a.target === GUARD);
  const strike = (a) => a.kind === "attack" && a.target === GUARD;
  for (let i = 0; i < 24 && world.actors[GUARD].place === "greek-gate"; i++) {
    const { actions } = both({ op: "view", world, actor: "vale", ...seats });
    if (actions.some(strike)) run(strike);
    else wait();
  }
  for (let i = 0; i < 6 && world.standoffs.length; i++) wait();
  const knocked = structuredClone(world);
  const view = both({ op: "view", world, actor: "vale", ...seats });
  expect(view.exits).toContain("greek-battlefield");
  expect(view.actions.some((a) => a.guards)).toBe(false);
  const open = structuredClone(world);
  wait();
  // The shieldless guard reclaims the shield and he walks home to lock the way again.
  for (let i = 0; i < 32 && world.actors[GUARD].place !== "greek-gate"; i++)
    wait();
  return { night, knocked, open, world, seen };
}

describe("rules 100 world life on the server", () => {
  it("commits the same worlds as the browser rules", () => {
    const life = playLife();
    // Residents slept on their schedules, at night, where they were.
    expect(life.seen.asleep.size).toBeGreaterThan(5);
    const sleepers = Object.entries(life.night.actors).filter(
      ([id, a]) => packPeople[id] && a.sleeping,
    );
    expect(sleepers.length).toBeGreaterThan(5);
    for (const [id, a] of sleepers) expect(a.sleeping.place, id).toBe(a.place);
    // The beaten guard fell to the palace, returned his shield, and reclaimed his post.
    expect(life.knocked.actors[GUARD].place).toBe("greek-palace");
    expect(life.knocked.items["greek-royal-shield"].holder).toBe("greek-palace");
    expect(life.knocked.actors[GUARD].guarding).toBeUndefined();
    expect(life.seen.homeward.has(GUARD)).toBe(true);
    expect(life.open.actors.vale.guarding).toBeUndefined();
    expect(life.world.actors[GUARD]).toMatchObject({
      place: "greek-gate",
      guarding: "greek-battlefield",
    });
    expect(life.world.actors.vale.guarding).toBeUndefined();
  }, 120_000);
});
