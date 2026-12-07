import { conditionsMet, packPeople, residentForm } from "./rules.mjs";
import variants from "./image-variants.json" with { type: "json" };

const actor = "greek-colonus-keeper";
const roles = ["sleep", "attack", "guard", "hit"];
const families = [
  ["king", "repertoire-greek-story-sophocles-oedipus-tyrannus-second.png"],
  ["blind", "oedipus-blind.webp"],
  ["exile", "oedipus-exile.webp"],
].map(([id, reference]) => ({
  id,
  reference: `assets/greek-drama/${reference}`,
  files: Object.fromEntries(roles.map((role) => [
    role, `assets/greek-drama/oedipus-${id}-${role}.png`,
  ])),
}));
const sources = new Map(families.flatMap((family) =>
  [family.reference, ...Object.values(family.files)].map((file) => [file, family]),
));
const clean = (source) => source?.replace(/^\.\//u, "");
const available = (family, role) =>
  variants.images[family.files[role]]?.stage ? family.files[role] : family.reference;

export const oedipusPoseAssets = families.flatMap((family) => Object.values(family.files));
export const oedipusCombatIdentities = families.map((family) => ({
  id: family.id,
  stem: `oedipus-${family.id}`,
  actorIds: [actor],
  reference: family.reference,
  nativeFacing: "left",
  poses: ["attack", "guard", "hit"],
  files: Object.fromEntries(["attack", "guard", "hit"].map((pose) => [pose, family.files[pose]])),
}));

export function oedipusBlindArt(world, id) {
  const person = world?.actors?.[id];
  if (id !== actor || !person?.curses?.blind || residentForm(world, id)) return null;
  return families[1].reference;
}

const JOCASTA = "greek-story-euripides-phoenician-women-first";
const JOCASTA_TIRED = "assets/greek-drama/repertoire-greek-story-sophocles-oedipus-tyrannus-first.png";
export function jocastaWearyArt(world, id) {
  const person = world?.actors?.[id];
  return id === JOCASTA && Boolean(person?.curses?.death || person?.doom || person?.fate)
    ? JOCASTA_TIRED
    : null;
}

const CHTHONIC = {
  "greek-electra-aeschylus": "assets/greek-drama/chthonic-electra.png",
  "greek-orestes-aeschylus": "assets/greek-drama/chthonic-orestes.png",
  "solar-flit": "assets/greek-drama/chthonic-helen.png",
  "greek-menelaus-egypt": "assets/greek-drama/chthonic-menelaus.png",
};
export function cursedAtreidArt(world, id) {
  const person = world?.actors?.[id];
  return CHTHONIC[id] && (Object.keys(person?.curses ?? {}).length > 0 || Boolean(person?.doom || person?.fate))
    ? CHTHONIC[id]
    : null;
}

export function oedipusSleepArt(world, id) {
  const person = world?.actors?.[id];
  if (id !== actor || !person?.sleeping) return null;
  const resident = packPeople[id];
  const form = residentForm(world, id);
  const placed = form && resident.poses.find((pose) =>
    pose.at === person.place && conditionsMet(world, resident.packId, pose.requires, id),
  );
  const family = sources.get(placed?.portrait ?? form?.portrait ?? oedipusBlindArt(world, id) ?? resident.portrait);
  return family ? available(family, "sleep") : null;
}

export function oedipusCombatArt(id, pose, source) {
  if (id !== actor || !["attack", "guard", "hit"].includes(pose)) return null;
  const family = sources.get(clean(source));
  return family ? available(family, pose) : null;
}
