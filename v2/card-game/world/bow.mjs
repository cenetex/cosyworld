import { packThings } from "../pack-registry.mjs";
import { bringBack, useUp } from "../item-use.mjs";
import { heldItem } from "../held-item.mjs";
import { holdsFate, isFateAvatar } from "./fate-cards.mjs";
import { DOOM_WANTS } from "./prophecy.mjs";
import { leaveStandoff } from "./standoffs.mjs";
import { isWildernessMonster } from "./wilderness.mjs";

const the = (name) => (/^(the|a|an) /iu.test(name) ? name : `the ${name}`);
const capital = (text) => text[0].toUpperCase() + text.slice(1);

export const WEAPON_PROFILES = Object.freeze({
  spear: Object.freeze({
    label: "Pierce",
    damageBonus: 1,
    bypassesCover: false,
    bypassesGuard: false,
    strikeText: (actor, other) => `${actor} pierces ${other} with the spear.`,
  }),
  bow: Object.freeze({
    label: "Shoot",
    damageBonus: 0,
    bypassesCover: true,
    bypassesGuard: true,
    strikeText: (actor, other) => `${actor} looses an arrow at ${other}.`,
    onDefeat: arrowDeath,
  }),
});

export const weaponProfile = (weapon) => WEAPON_PROFILES[weapon] ?? null;

export function strikeWords(weapon, actor, other) {
  const profile = weaponProfile(weapon);
  if (!profile) return { text: `${actor} attacks ${other}.` };
  return { text: profile.strikeText(actor, other), label: profile.label };
}

export function unstring(s, id, to) {
  const [bow] = packThings[id].locked?.consumes ?? [];
  useUp(s, id, packThings[id].holder);
  if (bow) bringBack(s, bow, to);
  return packThings[id].locked?.consumes.slice(1) ?? [];
}

export function arrowDeath(s, c, actor, hit, nameOf) {
  const a = s.actors[hit], strung = heldItem(s, actor);
  if (!a || a.fate || isFateAvatar(hit) || isWildernessMonster(hit) || holdsFate(s, hit, "death"))
    return null;
  (a.curses ??= {}).death = { by: actor, turn: s.turn };
  (a.fateCards ??= {}).death = s.turn;
  a.doom = { by: actor, turn: s.turn, remaining: DOOM_WANTS, card: strung };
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
