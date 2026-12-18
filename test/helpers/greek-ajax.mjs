import { scatterTheDead } from "../../v2/card-game/world/death-scatter.mjs";
import { bindSoul } from "../../v2/card-game/world/astrology.mjs";
import { legalActions, play } from "../../v2/card-game/world.mjs";
import { greekStart, playGreek as playOpenDoor } from "./open-door.mjs";
import { greekTravelTargets } from "./greek-travel.mjs";
import { packDefinition } from "../../v2/card-game/pack-registry.mjs";
import { MAX_DWELL, startDwell } from "../../v2/card-game/world/dwell.mjs";
import { DAY_TURNS, homeOf } from "../../v2/card-game/resident-home.mjs";
import { openGreekGate } from "./greek-gate.mjs";
import { beside, findPerson, RETURN_TURNS } from "./find-person.mjs";

export const AJAX_RESIDENT_WAIT = Math.max(4 * (MAX_DWELL + DAY_TURNS / 2), RETURN_TURNS);

export const ajaxState = (world) => world.packs["greek-drama"];
export const ODYSSEUS = "greek-odysseus";
export function bringOdysseus(world, actor = "vale") {
  const next = structuredClone(world);
  next.actors[ODYSSEUS].place = next.actors[actor].place;
  delete next.actors[ODYSSEUS].sleeping;
  startDwell(next, ODYSSEUS);
  return next;
}
export function ajaxChoice(world, id) {
  const choiceId = `greek-ajax-${id}`;
  const {
    on,
    subject: target,
    requires,
  } = packDefinition("greek-drama").choices.find((c) => c.id === choiceId);
  const item =
    on === "give" ? requires.find((c) => c.kind === "holding").item : null;
  const fields =
    on === "give" ? { item, target } : on === "talk" ? { target } : on === "bury" ? { choiceId } : {};
  if (target === ODYSSEUS) world = bringOdysseus(world);
  if (on === "give" || on === "talk") {
    const canAct = () => legalActions(world).some((action) =>
      action.kind === on && !action.guards &&
      Object.entries(fields).every(([key, value]) => action[key] === value),
    );
    for (let n = 0; n < AJAX_RESIDENT_WAIT && !canAct(); n++)
      world = playOpenDoor(world, "wait");
  }
  const next = playOpenDoor(world, on, fields);
  if (ajaxState(next).receipts[choiceId] !== next.turn)
    throw new Error(`Missing Ajax receipt for ${choiceId}`);
  return next;
}
export const ajaxMove = (world, ...places) =>
  places.reduce(
    (state, place) =>
      greekTravelTargets(state.actors.vale.place, place).reduce(
        (next, target) => playOpenDoor(next, "move", { target }),
        state,
      ),
    world,
  );

let start;
export function ajaxStart() {
  start ||= openGreekGate(greekStart({ full: true }));
  return structuredClone(start);
}

export function ajaxTalk(
  world,
  topicId,
  { actor = "vale", target = "greek-ajax-teucer" } = {},
) {
  if (target === ODYSSEUS) world = bringOdysseus(world, actor);
  if (world.actors[target] && !beside(world, target, actor))
    world =
      homeOf(target, world) === world.actors[actor].place
        ? waitBeside(world, target, actor)
        : findPerson(world, target, actor);
  const action = legalActions(world, actor).find(
    (a) => a.kind === "talk" && a.target === target,
  );
  if (!action) throw new Error(`Missing ${target} Talk for ${actor}`);
  const result = play(world, action, world.revision, actor);
  if (!result.ok) throw new Error(result.error);
  const heard = result.state.log.filter((e) => e.turn === result.state.turn)
    .flatMap((e) => e.exchanged ?? [])
    .filter((e) => e.from === target && e.to === actor).flatMap((e) => e.cards).find((c) => c.factId);
  if (heard?.factId !== topicId || !result.state.knowledge.known[actor]?.[topicId])
    throw new Error(`Expected ${topicId}, heard ${heard?.factId}`);
  return result.state;
}

function reachCamp() {
  let world = ajaxMove(ajaxStart(), "greek-harbor");
  world = ajaxChoice(world, "invitation");
  world = ajaxMove(world, "greek-pagasae");
  world = ajaxTalk(world, "lane:greek-pagasae>greek-lemnos", {
    target: "greek-pagasae-pilot",
  });
  return ajaxMove(world, "greek-scylla", "greek-ajax-landing", "greek-greek-camp");
}

export function waitBeside(world, id, actor = "vale", limit = AJAX_RESIDENT_WAIT) {
  for (let n = 0; n < limit && !beside(world, id, actor); n++) {
    const wait = legalActions(world, actor).find(
      (a) => a.kind === "wait" && !a.sleep && !a.guards,
    );
    const result = play(world, wait, world.revision, actor);
    if (!result.ok) throw new Error(result.error);
    world = result.state;
  }
  if (!beside(world, id, actor)) throw new Error(`${id} never came`);
  return world;
}

let camp;
export function ajaxCamp() {
  camp ||= reachCamp();
  return structuredClone(camp);
}

export function ajaxShieldKeeper(world) {
  return ajaxTalk(world, "greek-ajax-shield-teucer");
}

function deliverPlea() {
  let world = ajaxShieldKeeper(ajaxCamp());
  world = playOpenDoor(world, "take", { item: "greek-ajax-shield" });
  world = ajaxMove(world, "greek-ajax-household");
  world = ajaxChoice(world, "deliver-shield");
  world = ajaxMove(world, "greek-greek-camp");
  world = ajaxTalk(world, "greek-ajax-plea");
  return ajaxChoice(world, "deliver-plea");
}

let deliveredPlea;
export function ajaxPlea(route = "public") {
  deliveredPlea ||= deliverPlea();
  let world = structuredClone(deliveredPlea);
  if (route === "household") world = ajaxMove(world, "greek-ajax-household");
  world = ajaxChoice(world, `choose-${route}`);
  if (route !== "household") return world;
  return ajaxMove(world, "greek-greek-camp");
}

export const AJAX_LINEN = "greek-shelter-blanket";
export function carryLinen(world) {
  const next = structuredClone(world);
  next.items[AJAX_LINEN].holder = "vale";
  next.usedUp = next.usedUp.filter((id) => id !== AJAX_LINEN);
  return next;
}

export function ajaxGrave(route = "public", witness = true) {
  let world = ajaxPlea(route);
  if (route === "appeal" && witness)
    world = ajaxChoice(world, "witness-appeal");
  world = carryLinen(playOpenDoor(world, "take", { item: "greek-ajax-tools" }));
  world = ajaxMove(world, "greek-ajax-grave");
  for (const item of ["greek-ajax-tools", AJAX_LINEN])
    world = playOpenDoor(world, "drop", { item, target: "greek-ajax-grave" });
  return ajaxDead(world);
}

export function ajaxDead(world) {
  const next = structuredClone(world), ajax = next.actors["greek-ajax"];
  ajax.fate = { state: "shade", place: ajax.place, turn: next.turn };
  bindSoul(next, "greek-ajax");
  ajax.want = null;
  scatterTheDead(next, world);
  return next;
}

export function ajaxBuried(route = "public") {
  return ajaxChoice(ajaxGrave(route), `bury-${route}`);
}

export function ajaxAccount(route = "public") {
  const world = ajaxMove(ajaxBuried(route), "greek-greek-camp");
  return ajaxTalk(world, `greek-ajax-account-${route}`);
}

export function ajaxJourney(route = "public") {
  let world = ajaxMove(
    ajaxAccount(route),
    "greek-ajax-landing",
    "greek-scylla",
    "greek-pagasae",
    "greek-courtyard",
  );
  return ajaxChoice(world, `return-${route}`);
}
