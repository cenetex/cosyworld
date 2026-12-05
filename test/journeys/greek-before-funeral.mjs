import "../helpers/still-cast.mjs";
import { createWorld } from "../../v2/card-game/world.mjs";

// The traveller steps ashore at the Wine-Dark Harbor with the ship signal
// already seen and the lamp out. Getting here has its own journey tests
// (card-ship-ritual, card-greek-drama), so this start is the world they
// leave, as `funeralJourney` in test/helpers/greek-funeral.mjs also starts.
export const ashore = (scope) => {
  const world = createWorld(
    scope ? { packScopes: { "greek-drama": scope } } : undefined,
  );
  world.crossings["pond-greek-harbor"].discovered = true;
  world.actors.vale.place = "greek-harbor";
  world.actors.vale.visited.push("pond", "greek-harbor");
  // She carries the lamp, out; the cloth lies where she left it at the harbor.
  world.items.lamp.holder = "vale";
  world.items.lamp.lit = false;
  world.items.cloth.holder = "greek-harbor";
  return world;
};

const toCourtyard = [{ walk: "courtyard" }, { at: "arrival" }];

// Dione's water jar and her bread, her Household Token for Ismene, Ismene's
// walk to Creon, Creon's writ and the open gate: the errands that come
// before the funeral.
const errands = [
    ...toCourtyard,
    { walk: "well" },
    { kind: "take", item: "greek-water-jar" },
    { walk: "courtyard" },
    { at: "waterOffer" },
    { kind: "give", item: "greek-water-jar", target: "greek-baker" },
    { at: "water" },
    { walk: "gate" },
    { at: "decree" },
    { walk: "courtyard" },
    { kind: "ask", item: "greek-household-token", target: "greek-baker" },
    { walk: "sanctuary" },
    { kind: "give", item: "greek-household-token", target: "greek-ismene" },
    { kind: "talk", target: "greek-ismene" },
    { at: "traded" },
    { kind: "accompany", target: "greek-ismene", destination: "greek-palace" },
    { kind: "talk", target: "greek-creon" },
    { at: "writ" },
    { walk: "gate" },
    { kind: "give", item: "greek-creon-writ", target: "greek-guard" },
    { waitForWay: "greek-battlefield" },
    { at: "opened" },
];
export const greekBeforeFuneral = {
  name: "greek-before-funeral",
  start: ashore,
  steps: errands,
};

// The same errands, then the walk to the battlefield where the shade of
// Polynices keeps its hours. Tests that need the gate open and the road to
// the battlefield behind them start here; `full` is the older whole-pack scope.
const toBattlefield = [{ walk: "battlefield" }, { at: "battlefield" }];
export const greekGateOpen = {
  name: "greek-gate-open",
  start: () => ashore(),
  steps: [...errands, ...toBattlefield],
};
export const greekGateOpenFull = {
  name: "greek-gate-open-full",
  start: () => ashore("full"),
  steps: [...errands, ...toBattlefield],
};

// The traveller who skips Dione's water goes straight to the gate.
export const greekBeforeFuneralDry = {
  name: "greek-before-funeral-dry",
  start: ashore,
  steps: [...toCourtyard, { walk: "gate" }, { at: "decree" }],
};
