import { humanAvatar } from "./human-cast.mjs";
import { levelTier } from "./level-tiers.mjs";
import { levelOf } from "./want.mjs";
import { residentForm } from "./world/forms.mjs";
import { POLYNICES_GRAVE } from "./world/polynices-ritual.mjs";
import { people, things, places } from "./world/catalog.mjs";
import authoredForms from "./rarity-forms.json" with { type: "json" };

function earnedForm(before, after, card) {
  const prior = levelTier(levelOf(before, card));
  const tier = levelTier(levelOf(after, card));
  return tier.rank > prior.rank ? tier.id : null;
}

export function earnedTierArt(before, after) {
  const earned = [];
  function add(card, kind, definition, field, fallback) {
    if (!definition) return;
    const tier = earnedForm(before, after, card);
    if (!tier) return;
    if (kind === "avatar" &&
        (levelOf(after, card) >= (authoredForms[card]?.level ?? Infinity) ||
          residentForm(after, card))) return;
    const { name, text, packId = "core" } = definition;
    const art = definition[field] || fallback;
    earned.push({ card, kind, pack: packId, tier, definition: { name, text, [field]: art } });
  }

  for (const [id, actor] of Object.entries(after.actors)) {
    if (!before.actors[id] || actor.fate || !people[id]) continue;
    add(id, "avatar", people[id], "portrait", humanAvatar(id)?.image ?? `assets/${id}.png`);
  }
  const items = new Set([
    ...Object.keys(after.ecosystem?.itemLevel ?? {}),
    ...Object.keys(after.items ?? {}).filter((id) => after.items[id].level !== undefined),
  ]);
  for (const id of items)
    add(id, "item", things[id], "art", `assets/${id}-card.png`);

  const locations = new Set([
    ...Object.keys(after.ecosystem?.placeLevel ?? {}),
    ...Object.keys(after.placeMet ?? {}),
  ]);
  for (const id of locations) {
    if (id !== POLYNICES_GRAVE)
      add(id, "location", places[id], "backdrop", `assets/${id}.png`);
  }
  return earned;
}
