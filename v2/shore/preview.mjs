import { availableCards } from "./cards.mjs";
import {
  createWorld,
  encodeSave,
  holdChoice,
  legalActions,
  play,
} from "./world.mjs";

const table = "shore-preview";
const key = "cosyworld.reflected-shore.v1." + table;
if (localStorage.getItem(key) === null) {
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
location.replace("/?table=" + table + "&shore=3d");
