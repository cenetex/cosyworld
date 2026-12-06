import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { chooseHeldItem } from "../v2/card-game/held-item.mjs";
import { existsSync } from "node:fs";
import { portrait } from "../v2/card-game/scene.mjs";
import { combatPortrait } from "../v2/card-game/combat-portraits.mjs";
import { sleepingPortrait } from "../v2/card-game/sleep-portraits.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { imageUrl } from "../v2/card-game/images.mjs";
import { nativePortraitFacing, flipStagePortrait, portraitFraming } from "../v2/card-game/portrait-facing.mjs";
import {
  bowIdentities, bowPortrait, bowCombatArt, bowEmbeddedProp,
  bowPortraitAssets, heroBowItem,
} from "../v2/card-game/bow-art.mjs";

function fixture(id) {
  const world = createWorld({ opening: false, packScopes: { "greek-drama": "full" } });
  if (!world.actors[id]) world.actors[id] = structuredClone(world.actors["greek-ajax-odysseus"]);
  world.items[heroBowItem].holder = id;
  chooseHeldItem(world, id, heroBowItem);
  return world;
}

describe("held hero bow art", () => {
  it.each(bowIdentities.flatMap((row) => row.actorIds.map((id) => [id, row.reference])))(
    "follows %s's actual hand through an empty hand, another item and a transfer",
    (id, reference) => {
      const world = fixture(id);
      expect(bowPortrait(world, id)).toBe(reference);
      expect(bowEmbeddedProp(world, id, heroBowItem)).toBe(true);
      chooseHeldItem(world, id, null);
      expect(bowPortrait(world, id)).toBeNull();
      world.items.cloth.holder = id;
      chooseHeldItem(world, id, "cloth");
      expect(bowPortrait(world, id)).toBeNull();
      chooseHeldItem(world, id, heroBowItem);
      world.items[heroBowItem].holder = world.actors[id].place;
      expect(bowPortrait(world, id)).toBeNull();
      world.items[heroBowItem].holder = "vale";
      expect(bowPortrait(world, id)).toBeNull();
      expect(bowPortrait(world, "vale")).toBeNull();
    },
  );

  it("keeps sleep and nested custody out of the armed wardrobe", () => {
    const id = "greek-story-euripides-alcestis-second", world = fixture(id);
    world.actors[id].sleeping = { since: 0, place: world.actors[id].place, until: 10 };
    expect(bowPortrait(world, id)).toBeNull();
    expect(bowEmbeddedProp(world, id, heroBowItem)).toBe(false);
    delete world.actors[id].sleeping;
    world.items.cloth.holder = id;
    world.items[heroBowItem].holder = "cloth";
    expect(bowPortrait(world, id)).toBeNull();
  });

  it("uses Heracles from Alcestis and shares only the two Odysseus aliases", () => {
    const heracles = bowIdentities.find((row) => row.id === "heracles");
    expect(heracles.actorIds).toEqual(["greek-story-euripides-alcestis-second"]);
    expect(bowPortrait(fixture("greek-story-euripides-heracles-second"), "greek-story-euripides-heracles-second")).toBeNull();
    expect(bowPortrait(fixture("greek-ajax-odysseus"), "greek-ajax-odysseus"))
      .toBe(bowPortrait(fixture("greek-odysseus"), "greek-odysseus"));
  });

  it.each(bowIdentities)("keeps $id's bow across queued combat paintings", (identity) => {
    for (const id of identity.actorIds)
      for (const source of [identity.reference, ...Object.values(identity.files)])
        for (const pose of identity.poses)
          expect(bowCombatArt(id, pose, `./${source}`)).toBe(identity.files[pose]);
    expect(bowCombatArt(identity.actorIds[0], "walk", identity.reference)).toBeNull();
    expect(bowCombatArt(identity.actorIds[0], "attack", identity.identityReference)).toBeNull();
    expect(bowCombatArt("greek-guard", "attack", identity.reference)).toBeNull();
  });

  it("declares eight distinct sprites and leaves unrelated props visible", () => {
    expect(new Set(bowPortraitAssets).size).toBe(8);
    expect(bowEmbeddedProp(fixture("greek-ajax-odysseus"), "greek-ajax-odysseus", "cloth")).toBe(false);
    expect(bowPortrait(null, "greek-ajax-odysseus")).toBeNull();
  });

  it.each(bowIdentities)("stages $id's bow only until the item is released, preserving sleep", (identity) => {
    const id = identity.actorIds[0], world = fixture(id);
    expect(portrait(id, null, world)).toBe(`./${identity.reference}`);
    for (const pose of identity.poses)
      expect(combatPortrait(id, pose, portrait(id, null, world), "left")).toBe(`./${identity.files[pose]}`);
    world.actors[id].sleeping = { since: 0, place: world.actors[id].place, until: 10 };
    const asleep = sleepingPortrait(world, id);
    expect(portrait(id, null, world)).toBe(`./${asleep || identity.identityReference}`);
    delete world.actors[id].sleeping;
    world.items[heroBowItem].holder = world.actors[id].place;
    expect(portrait(id, null, world)).toBe(`./${identity.identityReference}`);
  });

  it.each(bowPortraitAssets)("publishes %s at all sizes with complete phone framing", (file) => {
    const published = new Set(publicAssets.map((asset) => asset.file));
    expect(published.has(file)).toBe(true);
    expect(nativePortraitFacing(file)).toBe("left");
    expect(flipStagePortrait(file, "right")).toBe(true);
    expect(portraitFraming(file)).toBe("wide");
    for (const size of ["stage", "card", "phone"]) {
      const url = new URL(imageUrl(`./${file}`, size));
      const path = url.pathname.split("/card-game/").at(-1);
      expect(published.has(path), `${size}: ${path}`).toBe(true);
      expect(existsSync(url)).toBe(true);
      if (size !== "stage") expect(path).toContain(`/optimized/${size}/`);
    }
  });
});
