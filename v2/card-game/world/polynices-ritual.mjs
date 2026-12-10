import { levelTier } from "../level-tiers.mjs";
import { runHash } from "../pack-rules.mjs";
import { humanAvatar, sharedEnabled } from "../human-cast.mjs";
import { consumable, entityActive, itemCopies, itemTypeMatches, packThings } from "../pack-registry.mjs";
import { useUp } from "../item-use.mjs";
import { nameOf } from "./catalog.mjs";

export const POLYNICES = "greek-polynices-shade";
export const POLYNICES_GRAVE = "greek-polynices-hollow";
const funeral = ["greek-oil-flask", "greek-shelter-blanket", "greek-shovel"];
const gifts = [
  "greek-antigone-grave-honey", "greek-water-jar", "greek-figs",
  "greek-bread", "greek-wine-skin", "greek-votive-spear",
];
const GREEK = "greek-drama";
const honeyRites = ["greek-polynices-grave-offering", "greek-polynices-returning-offering"];
const burial = (s) => s.packs?.[GREEK]?.flags?.["greek-burial-performed"] === true;

function newRitual(s) {
  const turn = s.actors?.[POLYNICES]?.fate?.buriedAt ?? s.packs[GREEK].receipts?.["greek-bury-polynices"] ?? 0;
  const offerings = [];
  for (let round = 0; round < 3; round++) {
    const ordered = gifts.map((id) => [runHash(s, `polynices:${turn}:${round}:${id}`), id]);
    ordered.sort(([a, x], [b, y]) => a - b || x.localeCompare(y));
    offerings.push(...ordered.map(([, item]) => item));
  }
  return { offerings, deliveries: [], acceptedBy: [] };
}

export function ensurePolynicesRitual(s) {
  if (sharedEnabled(s) && burial(s) && s.polynicesRitual === undefined)
    s.polynicesRitual = newRitual(s);
  return s.polynicesRitual;
}

export const validPolynicesOfferings = (offerings) => Array.isArray(offerings) && offerings.length === 18 &&
  gifts.every((gift) => offerings.filter((id) => id === gift).length === 3);

export function adoptPolynicesRitual(s, offerings) {
  if (!burial(s) || s.polynicesRitual !== undefined || !validPolynicesOfferings(offerings)) return false;
  s.polynicesRitual = { offerings: [...offerings], deliveries: [], acceptedBy: [] };
  return true;
}

export function polynicesRitual(s) {
  const flags = s.packs?.[GREEK]?.flags;
  const ritual = s.polynicesRitual;
  const level = burial(s) ? 3 + (ritual?.deliveries.length ?? 0)
    : flags?.["greek-polynices-veiled"] ? 2 : flags?.["greek-polynices-anointed"] ? 1 : 0;
  const offering = level < 3 ? funeral[level] : ritual?.offerings[level - 3] ?? null;
  return { level, tier: levelTier(level).id, offering, acceptedBy: ritual?.acceptedBy ?? [] };
}

export function validPolynicesRitual(s) {
  const ritual = s.polynicesRitual;
  if (ritual === undefined) return true;
  if (!ritual || !burial(s) || Object.keys(ritual).some((k) => !["offerings", "deliveries", "acceptedBy"].includes(k))) return false;
  const { offerings, deliveries, acceptedBy } = ritual;
  if (!validPolynicesOfferings(offerings)) return false;
  if (!Array.isArray(deliveries) || deliveries.length > offerings.length ||
      !Array.isArray(acceptedBy) || new Set(acceptedBy).size !== acceptedBy.length ||
      !acceptedBy.every((id) => humanAvatar(id)) || (deliveries.length === offerings.length && acceptedBy.length)) return false;
  let last = s.actors?.[POLYNICES]?.fate?.buriedAt ?? -1;
  for (const [i, receipt] of deliveries.entries()) {
    if (!receipt || Object.keys(receipt).length !== 3 || !itemTypeMatches(offerings[i], receipt.item) ||
        !humanAvatar(receipt.by) || !Number.isSafeInteger(receipt.turn) ||
        receipt.turn <= last || receipt.turn > s.turn) return false;
    last = receipt.turn;
  }
  return true;
}

export function polynicesOfferActions(s, actor, shade, offer) {
  if (!s.polynicesRitual || s.actors[actor].fate) return [];
  const { level, offering, acceptedBy } = polynicesRitual(s);
  if (!offering) return [];
  const name = nameOf(offering);
  const make = (kind, item, target, cards, label, text) => {
    const action = offer(kind, actor, item, target, text, cards);
    return { ...action, label, ritual: "polynices", key: `${action.key}:polynices:${level + 1}:${offering}` };
  };
  if (!acceptedBy.includes(actor)) {
    if (shade !== POLYNICES) return [];
    return [make("accept", null, POLYNICES, [POLYNICES], `Accept quest for ${name}`,
      `Polynices asks ${nameOf(actor)} to bring ${name} to his grave at Polynices’s Hollow.`)];
  }
  if (s.actors[actor].place !== POLYNICES_GRAVE) return [];
  return itemCopies(offering)
    .filter((id) => s.items[id]?.holder === actor && entityActive(s, id))
    .map((item) => make("drop", item, POLYNICES_GRAVE, [item, POLYNICES_GRAVE],
      `Offer ${name} at Polynices’s grave`, `${nameOf(actor)} lays ${name} at Polynices’s grave.`));
}

function creditOffering(s, actor, item) {
  const ritual = s.polynicesRitual;
  const { offering, tier } = polynicesRitual(s);
  if (!offering || !ritual?.acceptedBy.includes(actor) || !itemTypeMatches(offering, item) ||
      s.actors[actor].place !== POLYNICES_GRAVE) return false;
  ritual.deliveries.push({ item, by: actor, turn: s.turn });
  if (tier !== polynicesRitual(s).tier) ritual.acceptedBy = [];
  return true;
}

export function finishPolynicesGift(s, gift, scatterOffering) {
  if (gift.choiceId === "greek-bury-polynices") {
    const history = s.items[gift.item].history;
    scatterOffering(s, gift.item, gift.actor);
    if (!s.usedUp.includes(gift.item)) s.items[gift.item].history = history;
  }
  if (honeyRites.includes(gift.choiceId)) creditOffering(s, gift.actor, gift.item);
}

export function offeredThisTurn(s, item) {
  const last = s.polynicesRitual?.deliveries.at(-1);
  if (last?.turn === s.turn && last.item === item) return true;
  return itemTypeMatches("greek-antigone-grave-honey", item) &&
    honeyRites.some((id) => s.packs?.[GREEK]?.receipts?.[id] === s.turn);
}

export function deliverPolynicesOffering(s, actor, item, scatterOffering) {
  if (s.items[item]?.holder !== actor || !creditOffering(s, actor, item)) return false;
  if (consumable(item)) useUp(s, item, packThings[item].holder);
  else scatterOffering(s, item, actor);
  return true;
}
