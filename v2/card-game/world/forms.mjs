import { conditionsMet, packPeople } from "../pack-registry.mjs";
import { isForm } from "../pack-schema-forms.mjs";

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
export const formHome = (world, id) =>
  world?.actors?.[id]?.fate?.place ?? residentForm(world, id)?.home ?? null;
export const formSenses = (world, id) => residentForm(world, id)?.senses ?? [];

export function settleForms(s, nextWant) {
  for (const [id, a] of Object.entries(s.actors)) {
    if (!packPeople[id]?.poses || a.fate) continue;
    const form = residentForm(s, id);
    const index = form ? packPeople[id].poses.indexOf(form) : -1;
    if ((a.form ?? -1) !== index) {
      if (index < 0) delete a.form;
      else a.form = index;
      if (form?.want) nextWant(a, id);
    }
    if (form?.fate === "shade" && a.place === form.home) {
      a.fate = { state: "shade", place: a.place, turn: s.turn };
      a.want = null;
      delete a.homeward;
    }
  }
}

