import { packThings } from "../pack-registry.mjs";
import { bringBack, useUp } from "../item-use.mjs";
import { heldItem } from "../held-item.mjs";
import { levelTier } from "../level-tiers.mjs";
import { levelOf } from "../want.mjs";
import { holdsFate } from "./fate-cards.mjs";
import { leaveStandoff } from "./standoffs.mjs";

const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);
const capital = (text) => text[0].toUpperCase() + text.slice(1);

export function strikeWords(weapon, actor, other) {
  if (weapon === "spear") return { text: `${actor} pierces ${other} with the spear.`, label: "Pierce" };
  if (weapon === "bow") return { text: `${actor} looses an arrow at ${other}.`, label: "Shoot" };
  return { text: `${actor} attacks ${other}.` };
}

export function unstring(s, id, to) {
  const [bow] = packThings[id].locked?.consumes ?? [];
  useUp(s, id, packThings[id].holder);
  if (bow) bringBack(s, bow, to);
  return packThings[id].locked?.consumes.slice(1) ?? [];
}

export function arrowDeath(s, c, actor, hit, nameOf) {
  const a = s.actors[hit], strung = heldItem(s, actor);
  if (!a || a.fate || holdsFate(s, hit, "death")) return null;
  const level = levelOf(s, hit);
  (a.curses ??= {}).death = { by: actor, turn: s.turn };
  (a.fateCards ??= {}).death = s.turn;
  a.doom = { by: actor, turn: s.turn, tier: levelTier(level).rank, level, card: strung };
  const snapped = unstring(s, strung, actor).map((id) => ` ${capital(the(nameOf(id)))} snaps.`).join("");
  const ends = leaveStandoff(s, c, hit) ? " The battle ends." : "";
  return {
    text: ` The arrow finds its mark. Death is owed.${snapped}${ends}`,
    outcome: "yield",
    lossCount: s.defeats?.[hit] || 0,
    droppedItemIds: [],
    to: null,
  };
}
