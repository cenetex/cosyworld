import { describe, expect, it } from "vitest";
import roster from "../v2/card-game/assets/combat/cast-roster.json" with { type: "json" };
import {
  castCombatAssets,
  castCombatFacings,
  castCombatStem,
} from "../v2/card-game/cast-combat-art.mjs";

const roles = ["theban", "attic", "argive", "spartan", "oedipus"];
const poses = ["attack", "guard", "hit"];

describe("faction guards without a held spear", () => {
  it.each(roles)("uses %s's own unarmed identity and preserves spear poses", (role) => {
    const actor = `greek-${role}-guard`;
    const identity = roster.identities.find((entry) => entry.actorIds.includes(actor));
    expect(identity?.stem).toBe(actor);
    expect(identity?.reference).toBe(`assets/greek-drama/guard-${role}.webp`);
    expect(identity?.nativeFacing).toBe("left");
    expect(castCombatStem(actor, identity.reference)).toBe(actor);
    expect(castCombatStem(actor, `assets/greek-drama/guard-${role}-spear.webp`))
      .toBe(`greek-guard-${role}-spear`);
    for (const pose of poses) {
      const unarmed = `assets/combat/${actor}-${pose}.webp`;
      const armed = `assets/combat/greek-guard-${role}-spear-${pose}.webp`;
      expect(castCombatAssets).toContain(unarmed);
      expect(castCombatFacings("left")).toContain(unarmed);
      expect(castCombatAssets).toContain(armed);
      expect(castCombatStem(actor, armed)).toBe(`greek-guard-${role}-spear`);
    }
  });
});
