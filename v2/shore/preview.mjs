import { availableCards } from "./cards.mjs";
import {
  createWorld,
  encodeSave,
  holdChoice,
  legalActions,
  play,
} from "./world.mjs";

import { createLandingWorld } from "./pack-landing.mjs";
import { packDefinition } from "./pack-registry.mjs";
const sea = new URL(location.href).searchParams.get("region") === "thebes";
const table = sea ? "thebes-preview" : "shore-preview";
const key = "cosyworld.reflected-shore.v1." + table;
if (localStorage.getItem(key) === null) {
  if (sea) {
    const harbor = createLandingWorld(packDefinition("greek-drama"), 17);
    localStorage.setItem(key, encodeSave(harbor));
    localStorage.setItem(key + ".seen", JSON.stringify(availableCards(harbor)));
  } else {
    const start = createWorld({ seed: 23, opening: true });
    holdChoice(start, "vale", { item: null, revision: start.revision });
    const move = legalActions(start).find(
      (a) => a.kind === "move" && a.target === "pond",
    );
    const { state } = play(start, move);
    localStorage.setItem(key, encodeSave(state));
    localStorage.setItem(
      key + ".seen",
      JSON.stringify([...availableCards(state), "attic"]),
    );
  }
}
location.replace("/?table=" + table + "&shore=3d");
