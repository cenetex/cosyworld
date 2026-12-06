import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";
import roster from "../v2/card-game/assets/combat/cast-roster.json" with { type: "json" };
import provenance from "../v2/card-game/assets/combat/guard-pose-provenance.json" with { type: "json" };
import {
  castCombatAssets,
  castCombatFacings,
  castCombatStem,
  spearGuards,
} from "../v2/card-game/cast-combat-art.mjs";

const roles = ["theban", "attic", "argive", "spartan", "oedipus"];
const poses = ["attack", "guard", "hit"];

describe("faction guards without a held spear", () => {
  it.each(roles)(
    "uses %s's own unarmed identity and preserves spear poses",
    (role) => {
      const actor = `greek-${role}-guard`;
      const identity = roster.identities.find((entry) =>
        entry.actorIds.includes(actor),
      );
      expect(identity?.stem).toBe(actor);
      expect(identity?.reference).toBe(`assets/greek-drama/guard-${role}.webp`);
      expect(identity?.nativeFacing).toBe("left");
      expect(castCombatStem(actor, identity.reference)).toBe(actor);
      const spearIdentity = spearGuards.find((entry) => entry.actor === actor);
      expect(
        castCombatStem(actor, `assets/greek-drama/guard-${role}-spear.webp`),
      ).toBe(spearIdentity.stem);
      for (const pose of poses) {
        const unarmed = `assets/combat/${actor}-${pose}.webp`;
        const armed = `assets/combat/${spearIdentity.stem}-${pose}.webp`;
        expect(castCombatAssets).toContain(unarmed);
        expect(castCombatFacings("left")).toContain(unarmed);
        expect(castCombatAssets).toContain(armed);
        expect(castCombatStem(actor, armed)).toBe(spearIdentity.stem);
      }
    },
  );

  it("keeps the corrected Theban spear family through queued pose sources", () => {
    const theban = spearGuards.find(
      (entry) => entry.actor === "greek-theban-guard",
    );
    expect(theban.stem).toBe("greek-guard-theban-spear-v2");
    expect(theban.nativeFacing).toBe("left");
    for (const pose of poses) {
      const source = `assets/combat/${theban.stem}-${pose}.webp`;
      expect(castCombatStem(theban.actor, source)).toBe(theban.stem);
      expect(castCombatFacings("left")).toContain(source);
    }
  });

  it.each(roles)(
    "ships %s's four transparent paintings with recorded provenance",
    async (role) => {
      const records = provenance.generationRecords.filter(
        (entry) => entry.selected && entry.faction === role,
      );
      expect(records.map((entry) => entry.pose).sort()).toEqual(
        [...poses, "sleeping"].sort(),
      );
      for (const record of records) {
        const file = new URL(`../${record.projectPath}`, import.meta.url);
        const bytes = await readFile(file);
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(
          record.webp.sha256,
        );
        expect(record.nativeFacing).toBe("left");
        const metadata = await sharp(bytes).metadata();
        expect(metadata.format).toBe("webp");
        expect([metadata.width, metadata.height]).toEqual([1024, 1536]);
        expect(metadata.hasAlpha).toBe(true);
        const { data, info } = await sharp(bytes)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        let min = 255,
          max = 0,
          edge = 0,
          upper = 0;
        for (let y = 0; y < info.height; y++)
          for (let x = 0; x < info.width; x++) {
            const alpha =
              data[(y * info.width + x) * info.channels + info.channels - 1];
            min = Math.min(min, alpha);
            max = Math.max(max, alpha);
            if (
              x === 0 ||
              y === 0 ||
              x === info.width - 1 ||
              y === info.height - 1
            )
              edge = Math.max(edge, alpha);
            if (y < 650) upper = Math.max(upper, alpha);
          }
        expect(min).toBe(0);
        expect(max).toBeGreaterThanOrEqual(250);
        expect(edge).toBeLessThanOrEqual(1);
        if (record.pose === "sleeping") expect(upper).toBeLessThanOrEqual(1);
      }
    },
  );
});
