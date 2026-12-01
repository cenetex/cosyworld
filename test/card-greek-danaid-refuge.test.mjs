import { expect, it } from "vitest";
import { entityActive, packGiveChoice, packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { greekTravelTargets } from "./helpers/greek-travel.mjs";
import { needsVoyage, sailTo } from "./helpers/voyage.mjs";
import { transportPlace } from "../v2/card-game/pack-transport.mjs";
import { greekStart, traveler } from "./helpers/open-door.mjs";
import "./helpers/still-cast.mjs";

const PACK = "greek-drama";
const ALTAR = "greek-argos-sanctuary";
const BREAD = "greek-bread";
const WATER = "greek-water-jar";
const WELL = "greek-well";
const BAKE = "greek-danaids-bake-for-road";
const STEM = "greek-story-aeschylus-suppliant-women";
const LEADER = `${STEM}-second`;
const PELASGUS = `${STEM}-first`;
const JURY = "greek-argive-jury";
const VOTE = `${STEM}-first-answer`;
const KEEP = `${STEM}-second-answer`;
const EMBERS = "greek-hearth-charcoal";

const speaker = { [VOTE]: PELASGUS, [KEEP]: LEADER };
const offered = (t, id) =>
  packTalkChoice(t.s, { actor: "vale", target: speaker[id] })?.choiceId === id;
const outcome = (t) => t.s.packs[PACK].choices[`${STEM}-outcome`];
const heard = () => traveler(greekStart()).move(ALTAR).talk(PELASGUS);

it("settles the Danaids' plea when Pelasgus walks to the Jury Yard for the vote", () => {
  const t = heard();
  expect(t.s.journeyProgress[PELASGUS]).toEqual({ agreement: `${STEM}-hear`, step: 0 });
  expect(offered(t, VOTE)).toBe(false);
  expect(offered(t, KEEP)).toBe(false);
  t.act("accompany", { target: PELASGUS, destination: JURY });
  expect(t.s.actors[PELASGUS].place).toBe(JURY);
  expect(offered(t, VOTE)).toBe(true);
  t.act("talk", { target: PELASGUS });
  expect(outcome(t)).toBe("first");
  expect(entityActive(t.s, "greek-argos-sanctuary-grain")).toBe(true);
  expect(decodeSave(encodeSave(t.s)).packs[PACK].choices[`${STEM}-outcome`]).toBe("first");
});

it("lets the Danaids keep the altar once their leader trusts the traveler", () => {
  const t = heard();
  expect(offered(t, KEEP)).toBe(false);
  t.move("greek-corinth").take(EMBERS).move(ALTAR).drop(EMBERS);
  expect(t.s.actors[LEADER].trust.vale).toBeGreaterThan(0);
  expect(offered(t, KEEP)).toBe(false);
  t.act("talk", { target: LEADER });
  expect(t.s.packs[PACK].receipts["greek-helen-hear-two-songs"]).toBe(t.s.turn);
  expect(offered(t, KEEP)).toBe(true);
  t.act("talk", { target: LEADER });
  expect(outcome(t)).toBe("second");
  expect(offered(t, VOTE)).toBe(false);
  t.act("accompany", { target: PELASGUS, destination: JURY });
  expect(offered(t, VOTE)).toBe(false);
});

it("gives a revision 56 save that heard Pelasgus his walk to the Jury Yard", () => {
  const t = heard();
  delete t.s.journeyProgress[PELASGUS];
  t.s.packs[PACK].revision = 56;
  const loaded = traveler(decodeSave(JSON.stringify(t.s)));
  expect(loaded.s.journeyProgress[PELASGUS].step).toBe(0);
  loaded.act("accompany", { target: PELASGUS, destination: JURY });
  loaded.act("talk", { target: PELASGUS });
  expect(outcome(loaded)).toBe("first");
});

it("feeds a traveler bound for Corinth before the Danaids' civic decision", () => {
  const vale = traveler(greekStart()).move(WELL).take(WATER).move(ALTAR);
  const created = dispatchShared({ op: "create", save: encodeSave(vale.s) });
  expect(created.ok, created.error).toBe(true);
  let world = created.world;
  const harbor = "greek-harbor";
  world.actors.mara.place = harbor;
  world.actors.mara.visited.push(harbor);
  const seats = ["vale", "mara"];
  const request = (actor, data) =>
    dispatchShared({ world, actor, claimed: seats, present: seats, ...data });
  const actions = (actor) => request(actor, { op: "view" }).actions;
  const act = (actor, kind, fields) => {
    const action = actions(actor).find(
      (entry) =>
        entry.kind === kind &&
        Object.entries(fields).every(([key, value]) => entry[key] === value),
    );
    expect(action, `${actor} ${kind} ${JSON.stringify(fields)}`).toBeDefined();
    const result = request(actor, { op: "play", action });
    expect(result.ok, result.error).toBe(true);
    world = result.world;
  };
  const walk = (actor, destination) => {
    const step = (w, action) => {
      const result = dispatchShared({
        world: w,
        actor,
        claimed: seats,
        present: seats,
        op: "play",
        action,
      });
      expect(result.ok, result.error).toBe(true);
      return result.world;
    };
    const legal = (w) =>
      dispatchShared({
        world: w,
        actor,
        claimed: seats,
        present: seats,
        op: "view",
      }).actions;
    for (const target of greekTravelTargets(
      world.actors[actor].place,
      destination,
      world,
    )) {
      if (needsVoyage(world, actor, target, legal))
        world = sailTo(world, target, { actor, step, actions: legal });
      else {
        for (
          let turn = 0;
          turn < 40 &&
          transportPlace(target) &&
          !actions(actor).some((a) => a.kind === "move" && a.target === target);
          turn++
        )
          act(actor, "wait", { sleep: undefined });
        act(actor, "move", { target });
      }
    }
  };
  const bakeOffer = () => {
    const seen = request("vale", { op: "view" });
    return seen.actions.find(
      (action) =>
        action.kind === "give" &&
        action.item === WATER &&
        action.target === LEADER &&
        packGiveChoice(seen.world, action)?.choiceId === BAKE,
    );
  };
  const expectOpenDecision = () => {
    const { choices, flags, receipts } = world.packs[PACK];
    expect(choices[`${STEM}-outcome`]).toBeUndefined();
    expect(flags[`${STEM}-heard`]).toBeUndefined();
    expect(receipts["greek-danaids-altar-bread-supply"]).toBeUndefined();
    expect(entityActive(world, "greek-argos-sanctuary-grain")).toBe(false);
    expect(world.items[`${STEM}-object`]).toBeUndefined();
  };

  expectOpenDecision();
  expect(bakeOffer()).toBeDefined();
  act("vale", "give", { item: WATER, target: LEADER });
  const firstBaking = world.packs[PACK].receipts[BAKE];
  expect(firstBaking).toBe(world.turn);
  expect(world.items[WATER].holder).toBe(WELL);
  expect(world.items[BREAD].holder).toBe(ALTAR);

  walk("mara", ALTAR);
  act("mara", "take", { item: BREAD });
  walk("mara", "greek-corinth");
  walk("vale", WELL);
  act("vale", "take", { item: WATER });
  walk("vale", ALTAR);
  expect(world.items[BREAD].holder).toBe("mara");
  expect(bakeOffer()).toBeUndefined();
  expectOpenDecision();

  act("mara", "eat", { item: BREAD, target: null });
  expect(bakeOffer()).toBeDefined();
  act("vale", "give", { item: WATER, target: LEADER });
  expect(world.packs[PACK].receipts[BAKE]).toBeGreaterThan(firstBaking);
  expect(world.items[BREAD].holder).toBe(ALTAR);
  expectOpenDecision();
}, 30_000);
