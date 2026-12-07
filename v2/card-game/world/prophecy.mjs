import { burialPlace, dormant, entityActive, homeUnlockedByShade, packGiveChoice, packPeople } from "../pack-registry.mjs";
import { humanAvatarIds } from "../human-cast.mjs";
import { isForm } from "../pack-schema-forms.mjs";
import { DAYLIGHT_TURNS } from "../pack-rules.mjs";
import { fateComing, fateFits, isFateAvatar, layFate } from "./fate-cards.mjs";
import { hiddenHeirs } from "./office.mjs";

export { burialPlace, homeUnlockedByShade };
export const DOOM_WANTS = 3;
const FORESIGHT_LIMIT = 5;
const fateOf = (s, id) => s.actors[id]?.fate?.state;
const night = (s) => Math.floor((s.turn ?? 0) / DAYLIGHT_TURNS) % 2 === 1;
export const shadeUnseen = (s, id) => fateOf(s, id) === "shade" && !night(s);
export const corpseAt = (s, id, place) => {
  const a = s?.actors?.[id];
  if (a?.fate?.state !== "shade" || !place || burialPlace(s, id) !== place) return false;
  return a.place !== place || Boolean(a.fate.heard && shadeUnseen(s, id));
};
export const shadeOnly = (s, actor, a) =>
  fateOf(s, actor) !== "grave" && fateOf(s, a.target) !== "grave" &&
  (!shadeUnseen(s, a.target) ||
    (corpseAt(s, a.target, s.actors[actor]?.place) &&
      (a.kind === "bury" || (a.kind === "give" && Boolean(packGiveChoice(s, a)))))) &&
  (fateOf(s, actor) !== "shade" || (night(s) ? ["talk", "wait"] : ["wait"]).includes(a.kind)) &&
  (!["attack", "threaten", "intercept"].includes(a.kind) || fateOf(s, a.target) !== "shade");

export const doomable = (s, id, prophet) => fateFits(s, id, prophet, "death");

export function tickDoom(s, id) {
  const a = s.actors?.[id];
  if (!a?.doom || a.fate) return;
  const left = a.doom.remaining ?? DOOM_WANTS;
  if (left > 0) a.doom.remaining = left - 1;
}

export function doomDue(s, id) {
  const a = s.actors[id], doom = a?.doom;
  if (!doom || a.fate) return false;
  return (doom.remaining ?? DOOM_WANTS) <= 0;
}

export function applyDeathCurse(s, actor, prophet, card = packPeople[prophet]?.doomCard) {
  const taker = s.actors[actor];
  if (taker && actor !== prophet && !isFateAvatar(actor) && !taker.fate && !taker.doom) {
    taker.doom = { by: prophet, turn: s.turn, remaining: DOOM_WANTS, ...(card ? { card } : {}) };
    (taker.curses ??= {}).death ??= { by: prophet, turn: s.turn };
    (taker.fateCards ??= {}).death ??= s.turn;
  }
}

export function takeDoomCard(s, id) {
  const card = s.items[packPeople[id]?.doomCard];
  if (card) applyDeathCurse(s, card.holder, id, packPeople[id].doomCard);
}

export const doomCount = (s, percent) =>
  Math.max(1, Math.round((Object.keys(s.actors).filter((id) => !dormant(s, id)).length * percent) / 100));

export function settleProphecy(s, { level, rank, home }) {
  for (const [id, a] of Object.entries(s.actors)) {
    const shares = packPeople[id]?.prophesies;
    if (!shares || a.fate || dormant(s, id)) continue;
    takeDoomCard(s, id);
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
    if (!doomDue(s, id)) continue;
    const bodyAt = home(s, id) ?? a.place;
    a.fate = { state: "shade", place: a.place, home: bodyAt, turn: s.turn };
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
    .map((other) => {
      if (!wanting(s, other, id)) return `I know ${nameOf(other)} will die at home.`;
      const left = s.actors[other].doom?.remaining ?? DOOM_WANTS;
      return `I know ${nameOf(other)} will die after ${left === 1 ? "one more want" : `${left} wants`}.`;
    })
    .concat(hiddenHeirs(s).map(([of, heir]) => `I know ${nameOf(heir)} is the heir of ${nameOf(of)}.`));
}
