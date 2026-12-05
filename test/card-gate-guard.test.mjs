import { describe, expect, it } from "vitest";
import { lockText } from "./helpers/lock-text.mjs";
import { encodeSave, exits, legalActions, play, questOffers, sealedWays } from "../v2/card-game/world.mjs";
import { cardActions, sealedReason } from "../v2/card-game/cards.mjs";
import { placeBackdrop } from "../v2/card-game/scene.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  act,
  lifeWorld,
  reload,
  settleGate,
  wait,
} from "./helpers/world-life.mjs";

const GUARD = "greek-guard",
  GATE = "greek-gate",
  FIELD = "greek-battlefield";
// Beat the guard at his post: threaten, then strike until he yields.
function beatGuard(s) {
  s = act(s, "threaten", { target: GUARD });
  for (let i = 0; i < 24 && s.actors[GUARD].place === GATE; i++) {
    const strike = legalActions(s).find(
      (a) => a.kind === "attack" && a.target === GUARD,
    );
    const done = play(s, strike || legalActions(s)[0], s.revision);
    expect(done.ok, done.error).toBe(true);
    s = done.state;
  }
  // Anyone else at the gate joined in; a round of waits ends it.
  for (let i = 0; i < 6 && s.standoffs.length; i++) s = wait(s);
  return s;
}

describe("the Gate Guard", () => {
  it("bars the battlefield as a locked way whose button names him", () => {
    const s = lifeWorld({ place: GATE });
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(exits(s, GATE, "greek-antigone")).not.toContain(FIELD);
    expect(exits(s, GATE, GUARD)).toContain(FIELD);
    expect(lockText(s, FIELD)).toBe("Talk with the Gate Guard");
    expect(
      questOffers(s).find((o) => o.id === `quest:box:${FIELD}`),
    ).toBeTruthy();
    const far = structuredClone(s);
    far.actors.vale.place = FIELD;
    far.actors.vale.visited.push(GATE);
    const field = reload(far);
    expect(exits(field, FIELD, "vale")).not.toContain(GATE);
    expect(lockText(field, GATE)).toBe("Talk with the Gate Guard");
    expect(exits(field, FIELD, GUARD)).toContain(GATE);
  });

  it("shows the gate open while he is away from his post", () => {
    let s = lifeWorld({ place: GATE });
    expect(placeBackdrop(s, GATE)).toMatch(/city-gate-closed/);
    s = beatGuard(s);
    expect(s.actors[GUARD].place).not.toBe(GATE);
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(placeBackdrop(s, GATE)).toMatch(/city-gate-(day|night)\.webp$/);
    for (let i = 0; i < 40 && s.actors[GUARD].guarding !== FIELD; i++)
      s = wait(s);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(placeBackdrop(s, GATE)).toMatch(/city-gate-closed/);
  });

  it("keeps guarding through a Talk", () => {
    let s = lifeWorld({ place: GATE });
    s = act(s, "talk", { target: GUARD });
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(lockText(s, FIELD)).toBe("Talk with the Gate Guard");
  });

  it("is knocked through on defeat, holds a grudge, walks back and bars again", () => {
    let s = beatGuard(lifeWorld({ place: GATE }));
    expect(s.actors[GUARD].place).toBe(FIELD);
    expect(s.actors[GUARD].guarding).toBeUndefined();
    expect(s.log.some((e) => /knocked through/u.test(e.text))).toBe(true);
    const grudge = s.motives.grievances[GUARD].find((g) => g.other === "vale");
    expect(grudge).toMatchObject({ kind: "threat" });
    expect(grudge.weight).toBeGreaterThanOrEqual(1);
    // The way is open while he is away.
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(sealedReason(s, FIELD)).toBe(null);
    // After the peace he walks home, off-stage, and bars the way again.
    s = act(s, "move", { target: "greek-courtyard" });
    for (let i = 0; i < 8 && s.actors[GUARD].place !== GATE; i++) s = wait(s);
    expect(s.actors[GUARD].place).toBe(GATE);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    s = act(s, "move", { target: GATE });
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    expect(lockText(s, FIELD)).toBe("Talk with the Gate Guard");
  });

  it("keeps the gate locked while he holds the writ at his post", () => {
    const s = lifeWorld({ place: GATE });
    s.items["greek-creon-writ"].holder = GUARD;
    settleGuards(s);
    expect(s.actors[GUARD].guarding).toBe(FIELD);
    expect(exits(s, GATE, "vale")).not.toContain(FIELD);
    s.actors[GUARD].place = "greek-courtyard";
    expect(exits(s, GATE, "vale")).toContain(FIELD);
  });
});

describe("players at an open gate", () => {
  it("offers Move without a guard action in a shared world", () => {
    const s = lifeWorld({ place: GATE });
    s.actors[GUARD].place = "greek-courtyard";
    const seats = { claimed: ["vale", "mara"], present: ["vale", "mara"] };
    let world = dispatchShared({ op: "create", seed: 7, save: encodeSave(s) }).world;
    world = dispatchShared({ op: "join", world, actor: "mara", ...seats }).world;
    world.actors.mara.place = GATE;
    for (const actor of seats.present) {
      const view = dispatchShared({ op: "view", world, actor, ...seats });
      expect(view.actions.some((a) => a.guards)).toBe(false);
      expect(view.exits).toContain(FIELD);
      expect(cardActions({ ...world, playerActorId: actor }, [actor, FIELD]).actions[0]).toMatchObject({ kind: "move", target: FIELD });
    }
  });
});

// The battlefield's ways out are the always-open Cithaeron road and the
// guarded City Gate. Personal passage to the Hollow remains separately gated.
const waysOut = (s) =>
  [
    ...new Set([
      ...exits(s, FIELD, "vale"),
      ...sealedWays(s, "vale").map((r) => r.to),
    ]),
  ].sort();
const ROAD = "greek-cithaeron";
describe("the Exposed Battlefield", () => {
  it("keeps the road open while the City Gate and Hollow keep their gates", () => {
    let s = lifeWorld({ place: FIELD });
    expect(waysOut(s)).toEqual([ROAD, GATE, "greek-polynices-hollow"]);
    expect(lockText(s, GATE)).toBe("Talk with the Gate Guard");
    expect(sealedReason(s, ROAD)).toBe(null);
    // The guard leaves the City Gate; the road stays open.
    s.actors[GUARD].place = "greek-courtyard";
    s = settleGate(reload(s));
    expect(exits(s, FIELD, "vale").sort()).toEqual([
      ROAD,
      GATE,
    ]);
    expect(lockText(s, "greek-polynices-hollow")).toMatch(/Polynices.*Shade/);
    expect(exits(s, GATE, "vale")).toContain(FIELD);
    expect(waysOut(s)).toEqual([ROAD, GATE, "greek-polynices-hollow"]);
  });

});
