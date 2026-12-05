import { dormant, packPeople, wasOf } from "../pack-registry.mjs";
import { canonicalFate, CURSES } from "./fates.mjs";
import { residentForm } from "./forms.mjs";

function formFates(form) {
  if (!form) return [];
  const fates = [];
  if (form.senses?.includes("blind")) fates.push("blind");
  if (form.fate === "shade" || form.lastWalk) fates.push("death");
  if (form.expression === "movement") fates.push("mute");
  if (form.exile) fates.push("exile");
  if (form.expression === "emoji" || form.unbelieved) fates.push("raving");
  if (form.mad) fates.push("mad");
  return fates;
}

function activeFates(world, id) {
  const actor = world.actors[id];
  const fates = formFates(residentForm(world, id));
  if (actor.curse?.landed !== undefined) fates.push(canonicalFate(actor.curse.fate));
  if (actor.doom || actor.fate) fates.push("death");
  return fates;
}

export function settleFateCards(world, before) {
  for (const [id, actor] of Object.entries(world.actors)) {
    if (dormant(world, id) || (!packPeople[id]?.poses && !actor.curse && !actor.doom && !actor.fate)) continue;
    const priorId = wasOf(world, id).find((from) => from !== id && !before?.became?.[from]) ?? id;
    const prior = before?.actors[priorId];
    if (prior && actor.place !== prior.place) continue;
    const missing = activeFates(world, id).filter((fate) => !Object.hasOwn(actor.fateCards ?? {}, fate));
    if (!missing.length) continue;
    const previous = prior && (actor.metTurn ?? -1) <= (prior.metTurn ?? -1) ? activeFates(before, priorId) : [];
    for (const fate of missing) {
      if (!previous.includes(fate)) (actor.fateCards ??= {})[fate] = world.turn;
    }
  }
}

export function validFateCards(world, id) {
  const cards = world.actors[id].fateCards;
  if (cards === undefined) return true;
  if (!cards || typeof cards !== "object" || Array.isArray(cards)) return false;
  const active = activeFates(world, id);
  return Object.entries(cards).every(([fate, turn]) =>
    CURSES.includes(fate) && Number.isSafeInteger(turn) && turn >= 0 && turn <= world.turn &&
    (active.includes(fate) || wasOf(world, id).some((source) =>
      packPeople[source]?.poses?.some((pose) => formFates(pose).includes(fate)),
    )),
  );
}
