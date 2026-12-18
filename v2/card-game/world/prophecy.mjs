import { burialPlace, dormant, entityActive, homeUnlockedByShade, packGiveChoice, packPeople } from "../pack-registry.mjs";
import { humanAvatarIds } from "../human-cast.mjs";
import { isForm } from "../pack-schema-forms.mjs";
import { DAYLIGHT_TURNS } from "../pack-rules.mjs";
import { fateComing, fateFits, isFateAvatar, layFate } from "./fate-cards.mjs";
import { bindSoul, DOOM_WANTS, houseOf, houses } from "./astrology.mjs";
import { hiddenHeirs } from "./office.mjs";

export { burialPlace, homeUnlockedByShade };
export { DOOM_WANTS };
const FORESIGHT_LIMIT = 5;
const fateOf = (s, id) => s.actors[id]?.fate?.state;
const night = (s) => Math.floor((s.turn ?? 0) / DAYLIGHT_TURNS) % 2 === 1;
export const shadeUnseen = (s, id) => fateOf(s, id) === "shade" && !night(s);
export const corpseAt = (s, id, place) => {
  const a = s?.actors?.[id];
  if (a?.fate?.state !== "shade" || !place || burialPlace(s, id) !== place) return false;
  return packPeople[id]?.burialPlace === place || a.place !== place || Boolean(a.fate.heard && shadeUnseen(s, id));
};
// A buried player waits among the dead, and once the Obols reach them they
// cross the river and wander the Aether: its paths and its shades are theirs,
// nothing of the living world is. After oblivion, only waiting is left.
const buriedWait = (a) => a.kind === "wait" && !a.sleep;
const buriedPlay = (a) => buriedWait(a) || a.kind === "expedition" ||
  (a.kind === "talk" && a.phase === "hear-shade");
export const shadeOnly = (s, actor, a) =>
  (fateOf(s, actor) !== "grave" || (humanAvatarIds.includes(actor) &&
    (s.actors[actor].fate.oblivion ? buriedWait(a) : buriedPlay(a)))) &&
  (fateOf(s, a.target) !== "grave" || (a.kind === "talk" && a.phase === "hear-shade")) &&
  (!shadeUnseen(s, a.target) ||
    (corpseAt(s, a.target, s.actors[actor]?.place) &&
      (a.kind === "bury" || (a.kind === "give" && Boolean(packGiveChoice(s, a)))))) &&
  (fateOf(s, actor) !== "shade" || (night(s) ? ["talk", "wait"] : ["wait"]).includes(a.kind)) &&
  (!["attack", "threaten", "intercept"].includes(a.kind) || fateOf(s, a.target) !== "shade");

export const doomable = (s, id, prophet) => fateFits(s, id, prophet, "death");
export const isDoomCard = (id) =>
  Boolean(id) && Object.values(packPeople).some((p) => p.doomCard === id);

export function tickDoom(s, id) {
  const a = s.actors?.[id];
  if (!a || a.fate) return;
  a.starSteps = (a.starSteps ?? 0) + 1;
  if (!a.doom) return;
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

const OTHER_FATES = ["blind", "mute", "exile", "raving", "mad"];

function prophecyFates(id, made, count, totalTiers, rank) {
  const mixedTiers = Math.max(1, totalTiers - 2);
  if (made >= mixedTiers) return Array(count).fill("death");
  const order = [...OTHER_FATES].sort(
    (a, b) => rank(`fate:${id}:${a}`) - rank(`fate:${id}:${b}`) || a.localeCompare(b),
  );
  const start = made === 0 ? 0 : Math.max(1, count - 1) * made;
  const includeDeath = made === 0 || count > 3;
  return Array.from({ length: count }, (_, idx) =>
    includeDeath && idx === 0
      ? "death"
      : order[(start + (includeDeath ? idx - 1 : idx)) % order.length],
  );
}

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
    const made = seen.made++;
    const count = doomCount(s, shares[made]);
    const fates = prophecyFates(id, made, count, shares.length, rank);
    const picked = new Set();
    for (const [slot, fate] of fates.entries()) {
      const target = Object.keys(s.actors)
        .filter((other) => !picked.has(other) && fateFits(s, other, id, fate))
        .map((other) => [rank(`doom:${id}:${made}:${slot}:${other}`), other])
        .sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]))[0]?.[1];
      if (!target) continue;
      picked.add(target);
      layFate(s, target, id, fate);
    }
  }
  for (const [id, a] of Object.entries(s.actors)) {
    if (!doomDue(s, id)) continue;
    const bodyAt = home(s, id) ?? a.place;
    a.fate = { state: "shade", place: a.place, home: bodyAt, turn: s.turn };
    bindSoul(s, id);
    delete a.homeward;
    if (!humanAvatarIds.includes(id)) a.want = null;
  }
}

const fated = (s, id) =>
  !s.actors[id].fate && (packPeople[id]?.poses || []).some((p) => isForm(p) && p.fate === "shade");

const bereaved = (s, id) => fateComing(s, id, "death") && !s.actors[id].fate;
const wanting = (s, id, prophet) => !s.actors[id].fate && s.actors[id].doom?.by === prophet || bereaved(s, id);

export function foresight(s, id, nameOf, listener = null) {
  if (!packPeople[id]?.prophesies) return [];
  return Object.keys(s.actors)
    .filter((other) => other !== id && !dormant(s, other) && (other === listener && s.actors[other].doom && !s.actors[other].fate || wanting(s, other, id) || entityActive(s, other) && fated(s, other)))
    .sort((x, y) => Number(y === listener) - Number(x === listener) || entityActive(s, y) - entityActive(s, x) || x.localeCompare(y))
    .slice(0, FORESIGHT_LIMIT)
    .map((other) => {
      if (!s.actors[other].doom && !wanting(s, other, id)) return `I know ${nameOf(other)} will die at home.`;
      const left = s.actors[other].doom?.remaining ?? DOOM_WANTS;
      const sign = other === listener && s.actors[other].doom ? `I hear the ${houses[houseOf(s, other)]}. ` : "";
      return `${sign}I know ${nameOf(other)} will die after ${left === 1 ? "one more want" : `${left} wants`}.`;
    })
    .concat(hiddenHeirs(s).map(([of, heir]) => `I know ${nameOf(heir)} is the heir of ${nameOf(of)}.`));
}
