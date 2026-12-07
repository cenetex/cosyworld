import { LEVEL_CAP, tiers } from "./level-tiers.mjs";
import { fateAvatars, humanAvatarIds } from "./human-cast.mjs";
const castIds = [...humanAvatarIds, ...fateAvatars.map((a) => a.id)];
export const castListOk = (ids, known) => Array.isArray(ids) && ids.length >= 1 && ids.length <= 8 &&
  new Set(ids).size === ids.length && ids.every((id) => known(id) || castIds.includes(id));
export const FORM_KEYS = ["home", "seed", "want", "senses", "fate", "expression", "exile", "unbelieved", "curses", "next", "becomes", "lastWalk", "lays", "laysOn"];
const LAID = ["blind", "death", "mute", "exile", "raving", "mad"];
export const FATES = ["alive", "shade", "grave"];
export const FORM_SENSES = ["blind"];
export const idListOk = (list, max, ok) =>
  Array.isArray(list) && list.length >= 1 && list.length <= max && new Set(list).size === list.length && list.every(ok);
export const heirloomOk = (a, item, kin) => [undefined, true].includes(a.exile) &&
  (a.heirloom === undefined || idListOk(a.heirloom, 5, item)) && (a.heirloomKin === undefined || (a.heirloom && idListOk(a.heirloomKin, 5, kin)));
export const isForm = (pose) => FORM_KEYS.some((key) => pose?.[key] !== undefined);

export function formConditionOk(c, keysOk, actorOk) {
  if (c.kind === "fate")
    return keysOk(c, ["kind", "actor", "state"]) && actorOk(c.actor) && FATES.includes(c.state);
  return (
    keysOk(c, ["kind", "actor", "min", "tier"]) &&
    actorOk(c.actor) &&
    (c.min === undefined) !== (c.tier === undefined) &&
    (c.min === undefined || (Number.isInteger(c.min) && c.min >= 0 && c.min <= LEVEL_CAP)) &&
    (c.tier === undefined || tiers.some((tier) => tier.id === c.tier))
  );
}

const laidEntryOk = (item, avatar) =>
  item && typeof item === "object" && !Array.isArray(item) &&
  Object.keys(item).every((k) => k === "fate" || k === "on") &&
  LAID.includes(item.fate) && (item.on === undefined || avatar(item.on));

export function poseFormOk(p, { place, seed, want, avatar }) {
  if (!isForm(p)) return true;
  return (
    p.at === undefined &&
    Array.isArray(p.requires) &&
    p.requires.length > 0 &&
    (p.home === undefined || place(p.home)) &&
    (p.seed === undefined || seed(p.seed)) &&
    (p.want === undefined || want(p.want)) &&
    (p.senses === undefined ||
      (Array.isArray(p.senses) &&
        p.senses.length > 0 &&
        new Set(p.senses).size === p.senses.length &&
        p.senses.every((sense) => FORM_SENSES.includes(sense)))) &&
    (p.fate === undefined || (p.fate === "shade" && p.home !== undefined)) &&
    (p.expression === undefined || ["emoji", "movement"].includes(p.expression)) &&
    (p.next === undefined || p.next === true) &&
    (p.becomes === undefined || avatar(p.becomes)) &&
    (p.lays === undefined || LAID.includes(p.lays) ||
      (Array.isArray(p.lays) && p.lays.length > 0 && p.lays.length <= 4 && p.lays.every((item) => laidEntryOk(item, avatar)))) &&
    (p.laysOn === undefined || (typeof p.lays === "string" && avatar(p.laysOn))) &&
    (p.curses === undefined || (Array.isArray(p.curses) && p.curses.length > 0 &&
      new Set(p.curses).size === p.curses.length && p.curses.every((fate) => LAID.includes(fate)))) &&
    ["exile", "unbelieved"].every((key) => p[key] === undefined || p[key] === true) &&
    (p.lastWalk === undefined || (p.lastWalk === true && p.exile === true)) &&
    !(p.exile && (p.home !== undefined || p.fate !== undefined))
  );
}

const countsOk = (counts) =>
  counts === undefined ||
  (Array.isArray(counts) && counts.length >= 1 && counts.length <= 5 &&
    counts.every((n) => Number.isInteger(n) && n >= 1 && n <= 100));
export const prophesiesOk = (a, id, items) =>
  countsOk(a.prophesies) &&
  (a.doomCard === undefined || (a.prophesies !== undefined && items[a.doomCard]?.holder === id));
