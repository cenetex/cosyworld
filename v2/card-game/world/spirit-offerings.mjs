import ritual from "../polynices.json" with { type: "json" };
import { controlledByHuman, currentActor, humanAvatar } from "../human-cast.mjs";

const gifts = ["greek-water-jar", "greek-bread", "greek-figs"];
const ajax = ritual?.ajax?.actor;
const ajaxGifts = Object.entries(ritual?.ajax?.offerings ?? {});
const ordinary = (id) => id !== ajax && id !== ritual?.shade;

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
  return gifts[count] ?? null;
}

export function spiritRequest(s, id, nameOf) {
  const item = ordinary(id) && spiritWant(s, id);
  if (!item || !s.items[item]) return null;
  return `I long for ${nameOf(item)}. Leave it at my grave in ${nameOf(s.actors[id].fate.place)}.`;
}

export function recordSpiritOffering(s, { actor, item }, type) {
  const giver = s.actors[actor];
  if (!humanAvatar(actor) || giver.fate || s.items[item]?.holder !== actor ||
      (actor !== currentActor(s) && !controlledByHuman(s, actor)) || !gifts.includes(type)) return null;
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
  if (!ordinary(id) || fate.state !== "grave" || !Array.isArray(rows) || rows.length > gifts.length) return false;
  let last = fate.buriedAt ?? fate.turn;
  for (const [i, row] of rows.entries()) {
    if (!row || Object.keys(row).length !== 3 || row.item !== gifts[i] ||
        !humanAvatar(row.by) || row.by === id || !s.actors[row.by] ||
        !Number.isSafeInteger(row.turn) || row.turn <= last || row.turn > s.turn || recorded.has(row.turn)) return false;
    recorded.add(row.turn);
    last = row.turn;
  }
  return true;
}
