import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { questFor } from "../v2/card-game/talk-quest.mjs";
import { asideWant, holdQuest, newWant } from "../v2/card-game/want.mjs";
import { valueOf } from "../v2/card-game/motives.mjs";
import { act } from "./helpers/play.mjs";

const goals = (context) => Object.fromEntries(
  context.entities.filter((e) => e.goal).map((e) => [e.id, e.goal]),
);

it("gives each Talk speaker one goal from its own want", () => {
  const lit = act(createWorld(), { kind: "take", item: "lamp" });
  const talk = act(lit, { kind: "talk", target: "keeper" });
  const ship = "call the ship: hold Black cloth at Black pond while Lamp burns on the ground there";
  expect(goals(narrativeContext(structuredClone(talk)))).toEqual({
    keeper: { kind: "want", text: `for you to ${ship}` },
  });
  const taken = structuredClone(talk);
  const keeper = taken.actors.keeper.want;
  holdQuest(taken, "vale", questFor(taken, "keeper", keeper, "vale"), "quest:from:keeper");
  const goal = goals(narrativeContext(taken)).vale;
  expect(goal.kind).toBe("taken");
  expect(goal.text).toMatch(/^call the ship: hold Black cloth at .+ while Lamp burns/);
  expect(goals(narrativeContext(act(lit, { kind: "take", item: "bell" })))).toEqual({});
});

it("keeps a given-up story want as still to do, worth a little more", () => {
  const world = createWorld();
  const id = "greek-ismene", ismene = world.actors[id];
  const token = () => valueOf(world, id, "greek-household-token");
  ismene.want = newWant("item", "greek-household-token", 0);
  const wanted = token();
  ismene.gaveUp = { target: "greek-household-token", turn: 0 };
  expect(asideWant(world, id)).toBeNull();
  ismene.want = newWant("person", "greek-creon", 0);
  expect(asideWant(world, id)).toMatchObject({ kind: "item", target: "greek-household-token" });
  expect(token()).toBe(wanted - 3);
  delete ismene.gaveUp;
  expect(asideWant(world, id)).toBeNull();
  expect(token()).toBe(wanted - 6);
});
