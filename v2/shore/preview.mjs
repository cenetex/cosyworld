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
import { ismeneOpening } from "./ismene.mjs";
const region = new URL(location.href).searchParams.get("region");
const landing = new Map([
  ["thebes", ["greek-drama", 17]],
  ["wilderness", ["wilderness", 23]],
  ["forest", ["lonely-forest", 23]],
]).get(region);
const take = new URL(location.href).searchParams.get("take");
const escort = region === "ismene" || region === "gate";
const table = escort
  ? region + "-preview" + (/^[1-9]\d?$/u.test(take) ? "-" + take : "")
  : landing
    ? region + "-preview"
    : "shore-preview";
const key = "cosyworld.reflected-shore.v1." + table;
if (localStorage.getItem(key) === null) {
  if (landing || escort) {
    const start = escort
      ? ismeneOpening(region === "gate")
      : createLandingWorld(packDefinition(landing[0]), landing[1]);
    localStorage.setItem(key, encodeSave(start));
    localStorage.setItem(key + ".seen", JSON.stringify(availableCards(start)));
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
