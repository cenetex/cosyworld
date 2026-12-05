import { conditionsMet, packPeople } from "../pack-registry.mjs";
import { isForm } from "../pack-schema-forms.mjs";
import { curseForm, turnForm } from "./fates.mjs";

export function residentForm(world, id) {
  const person = packPeople[id];
  if (!world?.packs || !person?.poses) return null;
  return (
    person.poses.find(
      (pose) =>
        isForm(pose) &&
        conditionsMet(world, person.packId, pose.requires, id),
    ) || null
  );
}
export const fateOf = (world, id) => world?.actors?.[id]?.fate?.state ?? "alive";
export const formHome = (world, id) => {
  const a = world?.actors?.[id];
  if (a?.fate?.place) return a.fate.place;
  return a && Object.hasOwn(a, "exile") ? a.exile : residentForm(world, id)?.home ?? null;
};
export const homeless = (world, id) => world?.actors?.[id]?.exile === null && !world.actors[id].fate;
export const fateTraits = (world, id) => ({ ...curseForm(world, id), ...residentForm(world, id) });
export const voiced = (world, id, profile) => {
  const expression = fateTraits(world, id).expression;
  return expression && profile ? { ...profile, expression } : profile;
};
export const unbelieved = (world, id) => fateTraits(world, id).unbelieved === true;
export const formSenses = (world, id) => fateTraits(world, id).senses ?? [];

export function settleForms(s, nextWant) {
  for (const [id, a] of Object.entries(s.actors)) {
    if (!packPeople[id]?.poses || a.fate) continue;
    const form = residentForm(s, id);
    const index = form ? packPeople[id].poses.indexOf(form) : -1;
    if ((a.form ?? -1) !== index) {
      if (index < 0) delete a.form;
      else a.form = index;
      if (form?.want) nextWant(a, id);
      if (form) turnForm(s, id, a, form);
    }
    if (form?.fate === "shade" && a.place === form.home) {
      a.fate = { state: "shade", place: a.place, turn: s.turn };
      a.want = null;
      delete a.homeward;
    }
  }
}

