import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { levelOf, rankXp } from "../v2/card-game/want.mjs";
import { rankOf, tiers } from "../v2/card-game/level-tiers.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import {
  portrait,
  residentPose,
  sceneStaging,
} from "../v2/card-game/scene.mjs";
import { combatPortrait } from "../v2/card-game/combat-portraits.mjs";
import { sleepingPortrait } from "../v2/card-game/sleep-portraits.mjs";
import {
  nativePortraitFacing,
  flipStagePortrait,
  portraitFraming,
} from "../v2/card-game/portrait-facing.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { imageUrl } from "../v2/card-game/images.mjs";
import {
  tiresiasArt,
  tiresiasPortraitAssets,
} from "../v2/card-game/tiresias-art.mjs";

const id = "greek-tiresias";
const file = (tier, role = "neutral") =>
  `assets/greek-drama/tiresias-${tier}-${role}.png`;
const atLevel = (level) => {
  level = Math.max(1, level);
  const world = createWorld({ packScopes: { "greek-drama": "full" } });
  world.turn = world.revision = 80;
  world.became = { "greek-ismene": id };
  Object.assign(world.actors[id], {
    level: rankOf(level),
    xp: rankXp(rankOf(level)),
    want: null,
  });
  world.actors[id].place = homeOf(id, world);
  world.actors.vale.place = world.actors[id].place;
  delete world.actors[id].content;
  world.packs["greek-drama"].met[id] = 0;
  return world;
};

describe("Tiresias tier art", () => {
  it.each(tiers)(
    "changes at both edges of $label and survives a save",
    (tier) => {
      const next = tiers[tier.rank + 1]?.minLevel ?? 22;
      for (const level of [Math.max(1, tier.minLevel), next - 1]) {
        const world = atLevel(level);
        expect(levelOf(world, id)).toBe(level);
        expect(portrait(id, null, world)).toBe(`./${file(tier.id)}`);
        expect(portrait(id, "right", decodeSave(encodeSave(world)))).toBe(
          `./${file(tier.id)}`,
        );
        const staged = sceneStaging(world, { cast: [id] }).actors.find(
          (a) => a.id === id,
        );
        expect(staged.cutout).toBe(`./${file(tier.id)}`);
      }
    },
  );

  it.each(tiers)(
    "uses moods and sleep within $label without changing the blind form",
    (tier) => {
      const world = atLevel(tier.minLevel);
      const actor = world.actors[id];
      if (tier.minLevel >= 6)
        expect(residentPose(world, id).senses).toEqual(["blind"]);
      actor.content = true;
      actor.metTurn = world.turn;
      expect(portrait(id, null, world)).toBe(`./${file(tier.id, "happy")}`);
      delete actor.content;
      delete actor.metTurn;
      actor.gaveUp = { turn: world.turn, target: "greek-creon" };
      expect(portrait(id, null, world)).toBe(`./${file(tier.id, "sad")}`);
      actor.sleeping = {
        since: world.turn,
        place: actor.place,
        until: world.turn + 12,
      };
      expect(sleepingPortrait(world, id)).toBe(file(tier.id, "sleep"));
      expect(portrait(id, null, world)).toBe(`./${file(tier.id, "sleep")}`);
      expect(portrait(id, null, decodeSave(encodeSave(world)))).toBe(
        `./${file(tier.id, "sleep")}`,
      );
    },
  );

  it.each(tiers)(
    "keeps $label through queued combat poses from mood art",
    (tier) => {
      for (const sourceRole of ["neutral", "happy", "sad"]) {
        let source = `./${file(tier.id, sourceRole)}`;
        for (const [pose, role] of [
          ["attack", "strike"],
          ["guard", "brace"],
          ["hit", "hit"],
        ]) {
          source = combatPortrait(id, pose, source, "left");
          expect(source).toBe(`./${file(tier.id, role)}`);
          expect(portraitFraming(source)).toBe("wide");
        }
      }
    },
  );

  it("uses the road portrait away from home and restores tier art on return", () => {
    const world = atLevel(12);
    const actor = world.actors[id];
    const away = "./assets/greek-drama/tiresias-exile.webp";
    actor.place = world.actors.vale.place = "greek-road-thebes";
    expect(portrait(id, null, decodeSave(encodeSave(world)))).toBe(away);
    expect(sceneStaging(world, { cast: [id] }).actors.find((person) => person.id === id)?.cutout).toBe(away);
    expect(nativePortraitFacing(away)).toBe("left");
    actor.place = homeOf(id, world);
    expect(portrait(id, null, world)).toBe(`./${file("rare")}`);
    actor.exile = null;
    expect(portrait(id, null, world)).toBe(away);
  });

  it("publishes every pose with matching variants and left-facing metadata", () => {
    const published = new Set(publicAssets.map((a) => a.file));
    expect(new Set(tiresiasPortraitAssets).size).toBe(42);
    for (const path of tiresiasPortraitAssets) {
      expect(published.has(path), path).toBe(true);
      expect(nativePortraitFacing(path), path).toBe("left");
      expect(flipStagePortrait(path, "left"), path).toBe(false);
      expect(flipStagePortrait(path, "right"), path).toBe(true);
      for (const size of ["stage", "card", "phone"])
        expect(new URL(imageUrl(`./${path}`, size)).pathname, path).toContain(
          `/optimized/${size}/`,
        );
    }
  });

  it("keeps ordinary previews and other residents separate", () => {
    expect(portrait(id)).toBe(`./${file("common")}`);
    expect(tiresiasArt(id, 0)).toBe(file("common"));
    expect(tiresiasArt("greek-elder", 21)).toBeNull();
    expect(tiresiasArt(id, 21, "missing")).toBeNull();
    expect(
      combatPortrait(id, "attack", "./assets/greek-drama/chthonic-elder.png"),
    ).toBeNull();
    expect(combatPortrait(id, "talk", `./${file("rare")}`)).toBeNull();
    expect(portrait("greek-elder")).toBe(
      "./assets/greek-drama/chthonic-elder.png",
    );
  });
});
