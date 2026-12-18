import ritual from "../polynices.json" with { type: "json" };
import { controlledByHuman, currentActor, humanAvatar } from "../human-cast.mjs";
import { runHash } from "../run-hash.mjs";

const gifts = ritual?.spiritGifts ?? [];
const ajax = ritual?.ajax?.actor;
const ajaxGifts = Object.entries(ritual?.ajax?.offerings ?? {});
const ordinary = (id) => id !== ajax && id !== ritual?.shade;

// A buried player's grave levels up to 21: the three rites, then 18 gifts the
// living bring to it. Each gift after the first three is drawn from the pool
// for that grave and step, and goes back into the world once given, so the
// living must find it again. Only the dead know what the grave wants next.
export const GRAVE_LEVELS = 21;
const PLAYER_GIFTS = GRAVE_LEVELS - 3;
const pool = [...new Set([...gifts, ...(ritual?.graveGifts ?? [])])];
const player = (id) => Boolean(humanAvatar(id));
const giftCount = (id) => (player(id) ? PLAYER_GIFTS : gifts.length);
export function graveGift(s, id, step) {
  if (!player(id)) return gifts[step] ?? null;
  if (step >= PLAYER_GIFTS) return null;
  return gifts[step] ?? pool[runHash(s, `grave-gift:${id}:${step}`) % pool.length];
}
// The rites done plus the gifts given; 21 at most.
export function graveLevel(s, id) {
  const fate = s.actors?.[id]?.fate;
  if (fate?.state !== "grave") return 0;
  return Math.min(GRAVE_LEVELS, 3 + (fate.offerings?.length ?? 0));
}
// A buried player's gifts go back into the world once given.
export const giftReturns = (s, shade) => player(shade) && s.actors?.[shade]?.fate?.state === "grave";

export function spiritOfferingCount(s, id) {
  if (id === ajax) return ajaxGifts.filter(([, { by }]) => s.ajaxGrave?.[by]).length;
  if (id === ritual?.shade) return s.polynicesRitual?.deliveries?.length ?? 0;
  return s.actors?.[id]?.fate?.offerings?.length ?? 0;
}

export function spiritWant(s, id) {
  const count = spiritOfferingCount(s, id);
  if (id === ritual?.shade) return s.polynicesRitual?.offerings?.[count] ?? null;
  if (s.actors?.[id]?.fate?.state !== "grave") return null;
  if (id === ajax) return ajaxGifts.find(([, { by }]) => !s.ajaxGrave?.[by])?.[0] ?? null;
  return graveGift(s, id, count);
}

export function spiritRequest(s, id, nameOf) {
  const item = ordinary(id) && spiritWant(s, id);
  if (!item || !s.items[item]) return null;
  return `I long for ${nameOf(item)}. Leave it at my grave in ${nameOf(s.actors[id].fate.place)}.`;
}

export function recordSpiritOffering(s, { actor, item }, type) {
  const giver = s.actors[actor];
  if (!humanAvatar(actor) || giver.fate || s.items[item]?.holder !== actor ||
      (actor !== currentActor(s) && !controlledByHuman(s, actor)) || !pool.includes(type)) return null;
  const shade = Object.keys(s.actors).filter((id) =>
    ordinary(id) && s.actors[id].fate?.place === giver.place && spiritWant(s, id) === type,
  ).sort()[0];
  if (!shade) return null;
  const fate = s.actors[shade].fate;
  if ((fate.offerings?.at(-1)?.turn ?? fate.buriedAt ?? fate.turn) >= s.turn) return null;
  (fate.offerings ??= []).push({ item: type, by: actor, turn: s.turn });
  return shade;
}

export function validSpiritOfferings(s, id, recorded) {
  const fate = s.actors[id].fate;
  if (fate?.offerings === undefined) return true;
  const rows = fate.offerings;
  if (!ordinary(id) || fate.state !== "grave" || !Array.isArray(rows) || rows.length > giftCount(id)) return false;
  let last = fate.buriedAt ?? fate.turn;
  for (const [i, row] of rows.entries()) {
    if (!row || Object.keys(row).length !== 3 || row.item !== graveGift(s, id, i) ||
        !humanAvatar(row.by) || row.by === id || !s.actors[row.by] ||
        !Number.isSafeInteger(row.turn) || row.turn <= last || row.turn > s.turn || recorded.has(row.turn)) return false;
    recorded.add(row.turn);
    last = row.turn;
  }
  return true;
}
