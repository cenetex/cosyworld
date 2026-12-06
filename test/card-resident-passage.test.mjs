import { afterEach, beforeEach, expect, it } from "vitest";
import { endStandoff } from "./helpers/standoff.mjs";
import { act, lifeWorld, reload } from "./helpers/world-life.mjs";
import { exits, legalActions } from "../v2/card-game/world.mjs";
import {
  packDefinition,
  packPeople,
  validatePackDefinition,
} from "../v2/card-game/pack-registry.mjs";
import { settleGuards } from "../v2/card-game/resident-guard.mjs";

const guard = "greek-argive-guard",
  gate = "greek-road-sacred-way",
  beyond = "greek-delphi",
  previous = packPeople[guard].passWhen;
const passage = [{ kind: "trusted", actor: guard, min: 1 }];
beforeEach(() => {
  packPeople[guard].passWhen = passage;
});
afterEach(() => {
  if (previous === undefined) delete packPeople[guard].passWhen;
  else packPeople[guard].passWhen = previous;
});
const frontier = () => {
  const s = lifeWorld({ place: gate });
  s.packs["greek-drama"].met["greek-adrastus"] = 0;
  s.packs["greek-drama"].met[guard] = 0;
  s.items["greek-argive-shield"].holder = guard;
  const owner = "greek-story-euripides-medea-first";
  s.actors[owner].place = beyond;
  s.items["greek-shovel"].holder = owner;
  s.actors[guard].place = gate;
  // The forbidden Writ keeps faction standing from masking passWhen.
  s.packs["greek-drama"].receipts["greek-creon-grants-writ"] = 1;
  s.guardLoans = { "greek-creon-writ": "vale" };
  s.items["greek-creon-writ"].holder = "vale";
  return settleGuards(s);
};

it("lets a party through when the traveller passes, and keeps the guard posted", () => {
  const authored = structuredClone(packDefinition("greek-drama"));
  authored.avatars[guard].passWhen = passage;
  expect(() => validatePackDefinition(authored)).not.toThrow();
  let s = frontier();
  s.sharedVersion = 1;
  s.controlledActors = s.presentActors = ["vale", "rue"];
  s.actors.rue.place = s.actors["greek-ismene"].place = gate;
  s.actors[guard].trust.vale = 1;
  expect(s.actors[guard].guarding).toBe(beyond);
  expect(exits(s, gate, "vale")).toContain(beyond);
  expect(exits(s, gate, "rue")).not.toContain(beyond);
  // A way is the party's (rules 133): open for the traveller, open for the
  // resident asked along, whatever the guard thinks of her alone.
  expect(legalActions(s)).toContainEqual(
    expect.objectContaining({
      kind: "accompany",
      target: "greek-ismene",
      destination: beyond,
    }),
  );
  s.actors[guard].trust["greek-ismene"] = 1;
  expect(legalActions(s)).toContainEqual(
    expect.objectContaining({
      kind: "accompany",
      target: "greek-ismene",
      destination: beyond,
    }),
  );
  s = act(s, "move", { target: beyond });
  expect(s.log).toContainEqual(
    expect.objectContaining({
      actorId: "vale",
      verb: "move",
      text: expect.stringContaining("lets Vale through"),
    }),
  );
  expect(reload(s)).toEqual(s);
});

it("gives a real grievance priority over positive trust", () => {
  let s = frontier();
  s.actors[guard].trust.vale = 2;
  s.actors[guard].place = gate;
  settleGuards(s);
  s = endStandoff(act(s, "threaten", { target: guard }));
  // A threat takes the guard's trust (rules 133); even trust given back
  // later loses to the standing grievance.
  expect(s.actors[guard].trust.vale).toBe(0);
  s.actors[guard].trust.vale = 2;
  expect(s.motives.grievances[guard]).toContainEqual(
    expect.objectContaining({ other: "vale", kind: "threat" }),
  );
  expect(exits(s, gate, "vale")).not.toContain(beyond);
  expect(reload(s)).toEqual(s);
});

it("requires a physical guard to leave before either traveller or their party passes", () => {
  const s = lifeWorld({ place: "greek-gate" });
  const royal = "greek-guard", field = "greek-battlefield";
  s.sharedVersion = 1;
  s.controlledActors = s.presentActors = ["vale", "rue"];
  s.actors.rue.place = s.actors["greek-ismene"].place = "greek-gate";
  s.actors[royal].trust.vale = 2;
  for (const actor of ["vale", "rue"]) {
    expect(exits(s, "greek-gate", actor)).not.toContain(field);
    expect(exits(s, field, actor)).toContain("greek-gate");
  }
  const trip = () => legalActions(s).some((a) =>
    a.kind === "accompany" && a.target === "greek-ismene" && a.destination === field);
  expect(trip()).toBe(false);
  s.actors[royal].place = "greek-courtyard";
  settleGuards(s);
  for (const actor of ["vale", "rue"])
    expect(exits(s, "greek-gate", actor)).toContain(field);
  expect(trip()).toBe(true);
});

it("walks a carried meal to its quest place through ordinary resident plays", () => {
  let s = lifeWorld({ place: "greek-courtyard" });
  const resident = "mara",
    wine = "greek-wine-skin",
    mealPlace = "greek-gate";
  s.sharedVersion = 1;
  s.controlledActors = s.presentActors = ["vale"];
  s.actors[resident].place = "greek-courtyard";
  s.items[wine].holder = resident;
  s.actors[resident].want = {
    kind: "item",
    target: wine,
    since: s.turn,
    refusals: 0,
    step: { verb: "eat", at: mealPlace },
  };
  s = act(s, "wait");
  expect(s.actors[resident].place).toBe(mealPlace);
  s = act(s, "move", { target: mealPlace });
  s = act(s, "wait");
  expect(s.log).toContainEqual(
    expect.objectContaining({
      actorId: resident,
      verb: "eat",
      itemId: wine,
      fromLocationId: mealPlace,
    }),
  );
  expect(reload(s)).toEqual(s);
});
