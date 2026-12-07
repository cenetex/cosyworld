import { endStandoff } from "../helpers/standoff.mjs";
import { atticOpening, selectLamp } from "./card-attic-opening.mjs";
import { funeralJourney } from "../helpers/greek-funeral.mjs";
import {
  createWorld,
  legalActions,
  play,
  encodeSave,
  decodeSave,
} from "../../v2/card-game/world.mjs";
import { enableMotives } from "../../v2/card-game/motives.mjs";
import { learnLane } from "../../v2/card-game/pack-transport.mjs";
import { sailTo } from "../helpers/voyage.mjs";
import { act } from "./card-branch-ways.mjs";
import {
  narrativeContext,
  applyGeneratedText,
} from "../../v2/card-game/narrative.mjs";

export function playCard(world, kind, item, target) {
  world = endStandoff(world);
  const action = legalActions(world).find(
    (candidate) =>
      candidate.kind === kind &&
      (!item || candidate.item === item) &&
      (!target || candidate.target === target),
  );
  if (!action)
    throw new Error(`Missing fixture action: ${kind} ${item} ${target}`);
  const result = play(world, action);
  if (!result.ok) throw new Error(`Rejected fixture action: ${kind}`);
  return result.state;
}

export function hearFirstEcho() {
  let world = enableMotives(createWorld());
  world.actors.vale.place = "pond";
  world.actors.moth.place = "attic";
  world.actors.keeper.place = "pond";
  world.items.bell.holder = "vale";
  world.items.cloth.holder = "vale";
  world.turn = 7;
  world.revision = 7;
  world = playCard(world, "ring", "bell");
  const context = narrativeContext(world);
  return applyGeneratedText(world, context, {
    revision: context.revision,
    model: "contract-fixture",
    entries: context.entities.map(({ id }) => ({
      id,
      text: "A fixture response.",
    })),
  });
}

// These use the real rules, save codec and browser request builder. They are
// also sent through the Rust HTTP route by the contract smoke.
export function narrativeContractCases() {
  const echoed = hearFirstEcho();
  const secondRing = playCard(echoed, "ring", "bell");
  const clearing = playCard(secondRing, "move", null, "clearing");
  const opening = enableMotives(atticOpening());
  // The opening starts lit; dousing opens the mirror, relit on the shore.
  const doused = selectLamp(opening);
  const pond = selectLamp(playCard(doused, "move", null, "pond"), "lamp");
  const signalStart = structuredClone(pond);
  signalStart.items.cloth.holder = "vale";

  // A placed lamp and selected cloth reveal the ship without special plays.
  const placedLamp = playCard(signalStart, "drop", "lamp");
  const ship = selectLamp(placedLamp, "cloth");
  const aboard = playCard(ship, "move", null, "greek-ship");
  const harbor = sailTo(aboard, "greek-harbor");
  const road = playCard(harbor, "move", null, "greek-road-thebes");
  const courtyard = playCard(road, "move", null, "greek-courtyard");
  const gate = playCard(courtyard, "move", null, "greek-gate");
  // Meeting the guard tells the decree; handing him the shovel reports it.
  const reported = playCard(
    playCard(gate, "take", "greek-shovel"),
    "give",
    "greek-shovel",
    "greek-guard",
  );
  const legacyHarbor = structuredClone(harbor);
  legacyHarbor.packs["greek-drama"].scope = "full";
  legacyHarbor.actors.vale.place = "greek-argos-sanctuary";
  const songs = playCard(
    playCard(legacyHarbor, "wait"),
    "talk",
    null,
    "greek-story-aeschylus-suppliant-women-second",
  );
  songs.actors.vale.place = "greek-harbor";
  const egypt = act(songs, "talk", (a) => a.target === "greek-shipmaster");
  const atPagasae = structuredClone(egypt);
  atPagasae.actors.vale.place = "greek-pagasae";
  learnLane(atPagasae, "vale", "greek-pagasae", "greek-egypt-tomb");
  const helen = sailTo(
    playCard(atPagasae, "move", null, "greek-scylla"),
    "greek-egypt-tomb",
  );
  const worlds = [
    ["opening", opening],
    ["first dousing", doused],
    ["arrival at pond", pond],
    ["first ring", echoed],
    ["wait after echo", playCard(echoed, "wait")],
    ["second ring after echo", secondRing],
    ["enter clearing", clearing],
    ["return to echo's location", playCard(clearing, "move", null, "pond")],
    ["lamp placed on shore", placedLamp],
    ["ship summoned", ship],
    ["reload summoned ship", decodeSave(encodeSave(ship))],
    ["Steam Clock return bell", playCard(clearing, "ring", null, "clearing")],
    ["Greek harbor crossing", harbor],
    ["Theban gate cast", gate],
    ["Theban decree through Talk", playCard(gate, "talk", null, "greek-guard")],
    ["Theban report", reported],
    ["Helen history choice", egypt],
    ["Helen in Egypt", helen],
    ["reload Greek history", decodeSave(encodeSave(helen))],
  ];
  // Give and Trade always record their answer, accepted or refused.
  const gifts = enableMotives(createWorld());
  gifts.actors.moth.place = "station";
  gifts.actors.keeper.place = "station";
  gifts.items.lamp.holder = "vale";
  gifts.items.cloth.holder = "vale";
  gifts.items.bell.holder = "vale";
  gifts.items.oil.holder = "keeper";
  worlds.push(
    ["accepted give", playCard(gifts, "give", "lamp", "moth")],
    ["refused give", playCard(gifts, "give", "bell", "moth")],
    ["refused trade", playCard(gifts, "trade", "cloth", "keeper")],
  );
  // The Theban-response branches are gone; the funeral is the one path, so
  // the Bard meets Vale once the burial is done.
  for (const branch of ["burial"]) {
    const earned = funeralJourney().buried;
    // The Bard follows its own want; the case meets it where Vale stands.
    const arrival = playCard(earned, "wait");
    arrival.actors["greek-rhapsode"].place = arrival.actors.vale.place;
    // Meeting him there, as the stage does when Vale and he share a place.
    if (arrival.opening) arrival.opening.met["greek-rhapsode"] ??= arrival.turn;
    arrival.packs["greek-drama"].met["greek-rhapsode"] ??= arrival.turn;
    worlds.push([`${branch} bard arrival`, arrival]);
    worlds.push([
      `${branch} bard conversation`,
      playCard(arrival, "talk", null, "greek-rhapsode"),
    ]);
    const earlier = structuredClone(arrival);
    earlier.packs["greek-drama"].recitals["greek-return-water-jar"].actor = null;
    worlds.push([
      `${branch} bard conversation with an earlier traveler`,
      playCard(decodeSave(encodeSave(earlier)), "talk", null, "greek-rhapsode"),
    ]);
  }
  return worlds.map(([name, world]) => ({
    name,
    world,
    context: narrativeContext(world),
  }));
}
