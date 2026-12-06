import { dormant, entityActive, packPeople } from "../pack-registry.mjs";
import { humanAvatarIds } from "../human-cast.mjs";
import { levelTier } from "../level-tiers.mjs";
import { isForm } from "../pack-schema-forms.mjs";
import { DAYLIGHT_TURNS } from "../pack-rules.mjs";
import { fateComing, fateFits, layFate } from "./fate-cards.mjs";
import { hiddenHeirs } from "./office.mjs";

const FORESIGHT_LIMIT = 5;
const fateOf = (s, id) => s.actors[id]?.fate?.state;
const day = (turn) => Math.floor(turn / (2 * DAYLIGHT_TURNS));
const night = (s) => Math.floor((s.turn ?? 0) / DAYLIGHT_TURNS) % 2 === 1;
export const shadeUnseen = (s, id) => fateOf(s, id) === "shade" && !night(s);
export const shadeOnly = (s, actor, a) =>
  fateOf(s, actor) !== "grave" && fateOf(s, a.target) !== "grave" &&
  !shadeUnseen(s, a.target) &&
  (fateOf(s, actor) !== "shade" || (night(s) ? ["talk", "wait"] : ["wait"]).includes(a.kind)) &&
  (!["attack", "threaten", "intercept"].includes(a.kind) || fateOf(s, a.target) !== "shade");

export const doomable = (s, id, prophet) => fateFits(s, id, prophet, "death");

const tierRank = (level) => levelTier(level).rank;
export function doomDue(s, id, level) {
  const a = s.actors[id], doom = a?.doom;
  if (!doom || a.fate) return false;
  if (doom.card) return level(s, id) > doom.level;
  if (doom.want) return (a.metTurn ?? -1) > doom.turn || day(s.turn) > day(doom.turn);
  return tierRank(level(s, id)) > doom.tier;
}

export function takeDoomCard(s, id, level) {
  const card = s.items[packPeople[id]?.doomCard], taker = card && s.actors[card.holder];
  if (taker && card.holder !== id && !taker.fate && !taker.doom)
    taker.doom = { by: id, turn: s.turn, tier: tierRank(level(s, card.holder)), level: level(s, card.holder), card: packPeople[id].doomCard };
}

export const doomCount = (s, percent) =>
  Math.max(1, Math.round((Object.keys(s.actors).filter((id) => !dormant(s, id)).length * percent) / 100));

export function settleProphecy(s, { level, rank, home }) {
  for (const [id, a] of Object.entries(s.actors)) {
    const shares = packPeople[id]?.prophesies;
    if (!shares || a.fate || dormant(s, id)) continue;
    takeDoomCard(s, id, level);
    const now = level(s, id);
    const seen = (a.foretold ??= { level: now, made: 0 });
    if (now <= seen.level) continue;
    seen.level = now;
    if (s.items[packPeople[id].doomCard]) s.items[packPeople[id].doomCard].holder = id;
    if (shares[seen.made] === undefined) continue;
    const count = doomCount(s, shares[seen.made]);
    const doomed = Object.keys(s.actors)
      .filter((other) => doomable(s, other, id))
      .map((other) => [rank(`doom:${id}:${seen.made}:${other}`), other])
      .sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]))
      .slice(0, count);
    seen.made++;
    for (const [, other] of doomed) layFate(s, other, id, "death");
  }
  for (const [id, a] of Object.entries(s.actors)) {
    const at = home(s, id);
    if (!doomDue(s, id, level) || (at && a.place !== at)) continue;
    a.fate = { state: "shade", place: a.place, turn: s.turn };
    delete a.homeward;
    if (!humanAvatarIds.includes(id)) a.want = null;
  }
}

const fated = (s, id) =>
  !s.actors[id].fate && (packPeople[id]?.poses || []).some((p) => isForm(p) && p.fate === "shade");

const bereaved = (s, id) => fateComing(s, id, "death") && !s.actors[id].fate;
const wanting = (s, id, prophet) => !s.actors[id].fate && s.actors[id].doom?.by === prophet || bereaved(s, id);

export function foresight(s, id, nameOf) {
  if (!packPeople[id]?.prophesies) return [];
  return Object.keys(s.actors)
    .filter((other) => other !== id && !dormant(s, other) && (wanting(s, other, id) || entityActive(s, other) && fated(s, other)))
    .sort((x, y) => entityActive(s, y) - entityActive(s, x) || x.localeCompare(y))
    .slice(0, FORESIGHT_LIMIT)
    .map((other) => !wanting(s, other, id)
      ? `I know ${nameOf(other)} will die at home.`
      : s.actors[other].doom?.by === id && s.actors[other].doom.card
        ? `I know ${nameOf(other)} will die at home after rising once more.`
        : `I know ${nameOf(other)} will go home to die at the next dawn, or sooner if they get what they want.`)
    .concat(hiddenHeirs(s).map(([of, heir]) => `I know ${nameOf(heir)} is the heir of ${nameOf(of)}.`));
}
