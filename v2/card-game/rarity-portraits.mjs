import forms from "./rarity-forms.json" with { type: "json" };
export const rarityForms = Object.freeze(forms);
export const rarityForm = (id, level) =>
  level >= rarityForms[id]?.level ? rarityForms[id] : null;
export const crossedPortraitTier = (id, from, to) =>
  Number.isSafeInteger(from) && !rarityForm(id, from) && !!rarityForm(id, to);
export function portraitFormForSource(id, source) {
  const form = rarityForms[id],
    path = source?.replace(/^\.\//, "");
  return form &&
    (path === form.portrait ||
      ["attack", "hit", "guard"].some(
        (pose) => path === `${form.combat}-${pose}.webp`,
      ))
    ? form
    : null;
}
export const rarityPortraitAssets = Object.values(rarityForms).flatMap(
  (form) => [
    form.portrait,
    ...["attack", "hit", "guard"].map((pose) => `${form.combat}-${pose}.webp`),
  ],
);
