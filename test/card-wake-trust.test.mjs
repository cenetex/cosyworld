import { expect, it } from "vitest";
import { legalActions, play } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { speechOccasions } from "../v2/card-game/speech-occasions.mjs";
import { dialogueCast } from "../v2/card-game/scene-cast.mjs";
import { resentment } from "../v2/card-game/motives.mjs";
import { lifeWorld, reload, wait } from "./helpers/world-life.mjs";

function atBedtime(trust) {
  const s = wait(lifeWorld({ turn: 86, place: "station" }), 2);
  expect(s.actors.keeper.sleeping?.until).toBeGreaterThan(s.turn + 2);
  s.actors.keeper.trust.vale = trust;
  return s;
}
const wake = (s, who) => legalActions(s).find(a => a.kind === "wake" && a.target === who);

it("costs the sleeper one trust once, survives reload and leaves them awake", () => {
  const s = atBedtime(2);
  const before = s.actors.vale.trust.keeper;
  const choice = wake(s, "keeper");
  expect(choice.text).toContain("−1 trust");
  const result = play(s, choice);
  expect(result.ok).toBe(true);
  expect(speechOccasions(result.state, dialogueCast(result.state))).toMatchObject({
    occasion: "wake", speakers: expect.arrayContaining(["keeper"]),
  });
  const next = reload(result.state);
  expect(next.turn).toBe(s.turn + 1);
  expect(next.actors.keeper.trust.vale).toBe(1);
  expect(next.actors.vale.trust.keeper).toBe(before);
  expect(resentment(next, "keeper", "vale")).toBe(0);
  expect(next.actors.keeper.sleeping).toBeUndefined();
  expect(wake(next, "keeper")).toBeUndefined();
  expect(play(next, choice).ok).toBe(false);
  expect(wait(next).actors.keeper.sleeping).toBeUndefined();
  s.actors.vale.place = "attic";
  expect(play(s, choice).ok).toBe(false);
});

it("leaves a grievance at zero trust, while natural waking is free", () => {
  const s = atBedtime(0);
  const choice = wake(s, "keeper");
  expect(choice.text).toContain("grudge");
  const next = reload(play(s, choice).state);
  expect(next.actors.keeper.trust.vale).toBe(0);
  expect(resentment(next, "keeper", "vale")).toBe(1);
  const rested = wait(s, s.actors.keeper.sleeping.until - s.turn);
  expect(rested.actors.keeper.sleeping).toBeUndefined();
  expect(resentment(rested, "keeper", "vale")).toBe(0);
});

it("lets another present player wake a sleeping traveller without charging self-wake", () => {
  const seat = { actor: "rue", present: ["vale", "rue"], claimed: ["vale", "rue"] };
  const { world } = dispatchShared({ op: "create" });
  const vale = world.actors.vale;
  world.actors.rue.place = vale.place;
  vale.sleeping = { since: world.turn, place: vale.place, present: ["rue", "vale"] };
  vale.trust.rue = 2;
  const view = dispatchShared({ ...seat, op: "view", world });
  const action = view.actions.find(a => a.kind === "wake" && a.target === "vale");
  expect(action).toBeDefined();
  const next = dispatchShared({ ...seat, op: "play", world, action }).world;
  expect(next.actors.vale.sleeping).toBeUndefined();
  expect(next.actors.vale.trust.rue).toBe(1);
});
