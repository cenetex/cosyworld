import { fateTraits } from "./rules.mjs";
import { seenAs } from "./player-fate-art.mjs";

const regalia = Object.entries({ death: "mourning-veil", mad: "red-cord", raving: "laurel-wreath", exile: "carried-oar" });
const has = (curses, ...names) => names.some(name => Object.hasOwn(curses, name));

export function actorFates(world, id) {
  const actor = world?.actors?.[id];
  if (!actor) return null;
  const curses = actor.curses ?? {}, traits = fateTraits(world, id);
  return {
    blind: has(curses, "blind") || !!traits.senses?.includes("blind"),
    exile: has(curses, "exile") || !!traits.exile || Object.hasOwn(actor, "exile"),
    mute: has(curses, "mute"),
    mad: has(curses, "mad"),
    raving: has(curses, "raving", "unbelieved") || !!traits.unbelieved,
    death: has(curses, "death"),
    doomed: has(curses, "death") || !!actor.doom,
    shade: seenAs(world, id) ?? null,
  };
}

export function wornAccessories(id, fates, held) {
  const worn = [];
  if (fates?.blind || id === "fate-blind") worn.push("blindfold");
  if (fates?.blind && !held) worn.push("walking-staff");
  if (fates?.mute && id !== "fate-mute") worn.push("mouth-wrap");
  for (const [curse, piece] of regalia) if (fates?.[curse] && id !== `fate-${curse}`) worn.push(piece);
  return worn;
}
