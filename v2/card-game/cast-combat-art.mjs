// Painted combat poses for the wider cast. Account aliases share their
// identity's paintings; Oak's backdrop edits are not portrait sprites.
import roster from "./assets/combat/cast-roster.json" with { type: "json" };
import { packPeople } from "./rules.mjs";

const portraits = roster.identities.filter(
  (i) => i.presentation !== "backdrop",
);
const stems = new Map(
  portraits.flatMap((i) => i.actorIds.map((id) => [id, i.stem])),
);
const portraitStems = new Map(
  [...stems].filter(([id]) => packPeople[id]?.portrait)
    .map(([id, stem]) => [packPeople[id].portrait, stem]),
);
export const spearGuards = [
  "royal",
  "theban",
  "argive",
  "attic",
  "spartan",
  "oedipus",
  "shieldless",
].map((role) => ({
  actor: role === "royal" ? "greek-guard" : `greek-${role}-guard`,
  stem: `greek-guard-${role}-spear${role === "theban" ? "-v2" : ""}`,
  reference: `assets/greek-drama/guard-${role}-spear.webp`,
  nativeFacing: "left",
  poses: ["attack", "guard", "hit"],
}));
export function castCombatStem(id, source) {
  const armed = spearGuards.find(
    (g) =>
      g.actor === id &&
      (source?.endsWith(g.reference) ||
        source?.includes(`assets/combat/${g.stem}-`)),
  );
  return armed?.stem ?? stems.get(id) ?? portraitStems.get(packPeople[id]?.portrait) ?? null;
}
// Publish the landscape sources without selecting them as portrait sprites.
export const castCombatAssets = [...roster.identities, ...spearGuards].flatMap(
  (i) => i.poses.map((pose) => `assets/combat/${i.stem}-${pose}.webp`),
);
export const castCombatFacings = (facing) =>
  [...portraits, ...spearGuards].flatMap((i) =>
    i.poses
      .filter((pose) => (i.poseFacings?.[pose] ?? i.nativeFacing) === facing)
      .map((pose) => `assets/combat/${i.stem}-${pose}.webp`),
  );
