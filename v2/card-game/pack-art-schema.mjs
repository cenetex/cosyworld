const record = (v) => v && typeof v === "object" && !Array.isArray(v);
const revisionOk = (v) => Number.isInteger(v) && v >= 0 && v <= 1e6;

export function artProblems(pack) {
  const art = pack.art;
  if (art === undefined) return [];
  const own = (id) =>
    [pack.avatars, pack.items, pack.places].some((cards) => record(cards) && Object.hasOwn(cards, id));
  const ok =
    record(art) &&
    Object.keys(art).every((key) => ["revision", "cards", "reference", "back"].includes(key)) &&
    (art.reference === undefined || art.reference === true) &&
    (art.back === undefined || (typeof art.back === "string" && /^assets\/[a-z0-9-]+\.webp$/.test(art.back))) &&
    (art.revision === undefined || revisionOk(art.revision)) &&
    (art.cards === undefined ||
      (record(art.cards) && Object.entries(art.cards).every(([id, n]) => own(id) && revisionOk(n))));
  return ok ? [] : [`${pack.id}: art needs a revision from 0, cards that name its own cards, and reference true or absent, and a back that names a card back in assets`];
}

export const artRevision = (pack, id) => pack?.art?.cards?.[id] ?? pack?.art?.revision ?? 0;
export const artBack = (pack, fallback = null) => (pack?.art?.back ? `./${pack.art.back}` : fallback);
