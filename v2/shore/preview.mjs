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
const take = new URL(location.href).searchParams.get("take");
const sea = region === "thebes",
  escort = region === "ismene";
const table = escort
  ? "ismene-preview" + (/^[1-9]\d?$/u.test(take) ? "-" + take : "")
  : sea
    ? "thebes-preview"
    : "shore-preview";
const key = "cosyworld.reflected-shore.v1." + table;
if (localStorage.getItem(key) === null) {
  if (sea || escort) {
    const start = escort
      ? ismeneOpening()
      : createLandingWorld(packDefinition("greek-drama"), 17);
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
