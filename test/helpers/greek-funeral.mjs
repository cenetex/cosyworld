import { createWorld, legalActions, play } from "../../v2/card-game/world.mjs";
import { worldLife } from "../../v2/card-game/resident-home.mjs";
import { greekTravelTargets } from "./greek-travel.mjs";
import { endStandoff } from "./standoff.mjs";
import { findPerson } from "./find-person.mjs";
import { askCreonWithIsmene } from "./b-thebes.mjs";

export function funeralJourney(world = null) {
  if (!world) {
    world = createWorld();
    world.crossings["pond-greek-harbor"].discovered = true;
    world.actors.vale.place = "greek-courtyard";
    world.actors.vale.visited.push("pond", "greek-harbor", "greek-courtyard");
    world.items.lamp.lit = false;
  }
  const life = worldLife.on;
  worldLife.on = false;
  const states = {};
  const act = (kind, fields = {}) => {
    world = endStandoff(world);
    if (world.actors[fields.target] && kind !== "move" && kind !== "accompany")
      world = findPerson(world, fields.target);
    const action = legalActions(world).find(
      (a) =>
        a.kind === kind &&
        Object.entries(fields).every(([key, value]) => a[key] === value),
    );
    if (!action)
      throw new Error(
        `Missing funeral action: ${kind} ${JSON.stringify(fields)} at ${world.actors.vale.place}`,
      );
    const result = play(world, action);
    if (!result.ok) throw new Error(result.error);
    world = result.state;
  };
  const move = (place) => {
    for (const target of greekTravelTargets(
      world.actors.vale.place,
      `greek-${place}`,
    ))
      act("move", { target });
  };
  try {
    if (world.items.lamp.holder === "vale")
      act("drop", { item: "lamp", target: "greek-courtyard" });
    move("well");
    act("take", { item: "greek-water-jar" });
    move("courtyard");
    act("give", { item: "greek-water-jar", target: "greek-baker" });
    act("ask", { item: "greek-household-token" });
    move("gate");
    act("talk", { target: "greek-antigone" });
    move("sanctuary");
    act("give", { item: "greek-household-token", target: "greek-ismene" });
    world = askCreonWithIsmene(world);
    move("gate");
    act("take", { item: "greek-shovel" });
    move("courtyard");
    act("take", { item: "greek-oil-flask" });
    move(world.actors["greek-guard"].place.replace("greek-", ""));
    worldLife.on = true;
    act("give", { item: "greek-creon-writ", target: "greek-guard" });
    world.items.cloth.holder = "vale";
    move("gate");
    for (let n = 0; n < 16 && !legalActions(world).some(
      (a) => a.kind === "move" && a.target === "greek-battlefield",
    ); n++) act("wait");
    states.supplied = world;
    world.actors["greek-antigone"].trust.vale = 2;
    act("accompany", { target: "greek-antigone", destination: "greek-battlefield" });
    for (let turns = 0; turns < 48 && !legalActions(world).some(
      (a) => a.kind === "talk" && a.target === "greek-polynices-shade",
    ); turns++) act("wait");
    world.actors["greek-polynices-shade"].trust.vale = 1;
    act("talk", { target: "greek-polynices-shade" });
    if (legalActions(world).some((a) => a.kind === "accept"))
      act("accept", { target: "greek-polynices-shade" });
    move("polynices-hollow");
    const target = "greek-antigone";
    const canOfferOil = () =>
      legalActions(world).some(
        (a) =>
          a.kind === "give" &&
          a.target === target &&
          a.item === "greek-oil-flask",
      );
    for (let turns = 0; turns < 48 && !canOfferOil(); turns++) act("wait");
    while (
      world.actors.vale.want &&
      world.actors.vale.want.step?.verb !== "lay" &&
      [world.actors.vale.want, ...(world.actors.vale.under || [])].some(
        (w) => w.step?.verb === "lay",
      )
    ) {
      const drop = legalActions(world).find(
        (a) => a.kind === "drop" && !a.item,
      );
      world = play(world, drop).state;
    }
    states.beforeAnoint = world;
    for (const [state, item] of [
      ["anointed", "greek-oil-flask"],
      ["veiled", "cloth"],
      ["buried", "greek-shovel"],
    ]) {
      act("give", { item, target });
      states[state] = world;
    }
    return states;
  } finally {
    worldLife.on = life;
  }
}
