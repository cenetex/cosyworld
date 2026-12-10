import { levelTier } from "../level-tiers.mjs";
import { runHash } from "../pack-rules.mjs";
import { humanAvatar } from "../human-cast.mjs";

export const POLYNICES = "greek-polynices-shade";
export const POLYNICES_GRAVE = "greek-polynices-hollow";
const funeral = ["greek-oil-flask", "greek-shelter-blanket", "greek-shovel"];
const gifts = [
  "greek-antigone-grave-honey", "greek-water-jar", "greek-figs",
  "greek-bread", "greek-wine-skin", "greek-votive-spear",
];
const GREEK = "greek-drama";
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
  if (burial(s) && s.polynicesRitual === undefined) s.polynicesRitual = newRitual(s);
  return s.polynicesRitual;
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
  if (!Array.isArray(offerings) || offerings.length !== 18 ||
      !gifts.every((gift) => offerings.filter((id) => id === gift).length === 3)) return false;
  if (!Array.isArray(deliveries) || deliveries.length > offerings.length ||
      !Array.isArray(acceptedBy) || new Set(acceptedBy).size !== acceptedBy.length ||
      !acceptedBy.every((id) => humanAvatar(id)) || (deliveries.length === offerings.length && acceptedBy.length)) return false;
  let last = s.actors?.[POLYNICES]?.fate?.buriedAt ?? -1;
  for (const [i, receipt] of deliveries.entries()) {
    if (!receipt || Object.keys(receipt).length !== 3 || receipt.item !== offerings[i] ||
        !humanAvatar(receipt.by) || !Number.isSafeInteger(receipt.turn) ||
        receipt.turn <= last || receipt.turn > s.turn) return false;
    last = receipt.turn;
  }
  return true;
}
