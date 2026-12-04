import { createWorld } from "../../v2/card-game/world.mjs";
import { isNight } from "../../v2/card-game/daylight.mjs";
import { packDefinition } from "../../v2/card-game/pack-registry.mjs";
import { paintedStep } from "./painted-travel.mjs";
import { findPerson } from "./find-person.mjs";

export function argosPaintingWorld(place, account, night) {
  let world = createWorld({ packScopes: { "greek-drama": "full" } });
  const choice = packDefinition("greek-drama").choices.find(
    (c) => c.id === `greek-atreid-${account}`,
  );
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = "greek-argolid-road";
  world = paintedStep(world, "wait");
  world.actors.vale.place = choice.at;
  world = paintedStep(findPerson(world, choice.subject), "talk", {
    target: choice.subject,
  });
  world.actors.vale.place = place;
  while (isNight(world) !== night) world = paintedStep(world, "wait");
  return world;
}
