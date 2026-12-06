import { describe, expect, it } from "vitest";
import { imageUrl } from "../v2/card-game/images.mjs";
import { itemCopies, packMedia, packPlaces, packThings } from "../v2/card-game/pack-registry.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";

const art = {
  "elysium-ring-inner": "elysium/ring-inner.webp",
  "elysium-ring-middle": "elysium/ring-middle.webp",
  "elysium-ring-outer": "elysium/ring-outer.webp",
  "greek-agora-cheese": "greek-drama/agora-cheese.webp",
  "greek-agora-olives": "greek-drama/agora-olives.webp",
  "greek-doom-card": "greek-drama/doom-card.webp",
  "greek-ember-pot": "greek-drama/ember-pot.webp",
  "greek-grapes": "greek-drama/grapes.webp",
  "greek-healing-earth": "greek-drama/healing-earth.webp",
  "greek-hearth-charcoal": "greek-drama/hearth-charcoal.webp",
  "greek-heralds-wand": "greek-drama/heralds-wand.webp",
  "greek-honey-cake": "greek-drama/honey-cake.webp",
  "greek-loom": "greek-drama/loom.webp",
  "greek-muster-seal": "greek-drama/muster-seal.webp",
  "greek-olive-sprig": "greek-drama/olive-sprig.webp",
  "greek-painting-tiresias": "greek-drama/tiresias-sanctuary-painting.webp",
  "greek-pitch-jar": "greek-drama/pitch-jar.webp",
  "greek-spare-oar": "greek-drama/spare-oar.webp",
  "greek-story-aristophanes-birds-speaking-sprig": "greek-drama/story-aristophanes-birds-speaking-sprig.webp",
  "greek-story-aristophanes-frogs-chorus-staff": "greek-drama/story-aristophanes-frogs-chorus-staff.webp",
  "greek-story-aristophanes-peace-rimstone-wedge": "greek-drama/story-aristophanes-peace-rimstone-wedge.webp",
  "greek-story-aristophanes-wasps-impounded-plate": "greek-drama/story-aristophanes-wasps-impounded-plate.webp",
  "greek-story-aristophanes-wasps-licked-bowl": "greek-drama/story-aristophanes-wasps-licked-bowl.webp",
  "hoppycat-name-tag": "hoppycat-archive/hoppycat-name-tag.webp",
  "hoppycat-sketch": "hoppycat-archive/hoppycat-sketch.webp",
};
const published = new Set(publicAssets.map(({ file }) => file));

describe("dedicated item art", () => {
  it.each(Object.entries(art))("publishes %s and its copies at each size", (id, image) => {
    const source = `assets/${image}`;
    expect(packThings[id].art).toBe(source);
    expect(published.has(source)).toBe(true);
    for (const copy of itemCopies(id)) {
      expect(packMedia(copy, "art")).toBe(`./${source}`);
    }
    for (const size of ["stage", "card", "phone"]) {
      const url = new URL(imageUrl(`./${source}`, size));
      const file = url.pathname.split("/card-game/").at(-1);
      expect(published.has(file), `${size}: ${file}`).toBe(true);
      if (size !== "stage") expect(file).toContain(`/optimized/${size}/`);
    }
  });

  it("keeps the borrowed illustrations on their original items", () => {
    expect(packThings["greek-ajax-tools"].art).toBe("assets/greek-drama/ajax-tools.png");
    expect(packThings["greek-gold-cup"].art).toBe("assets/greek-drama/libation-cup.png");
    expect(packThings["greek-household-token"].art).toBe("assets/greek-drama/household-token.png");
    expect(itemCopies("greek-agora-cheese")).toEqual(["greek-agora-cheese"]);
    expect(itemCopies("greek-agora-olives")).toEqual(["greek-agora-olives"]);
  });
  it.each(["wine", "olive"])("publishes day and night place art for the %s press", (kind) => {
    const place = packPlaces[`greek-${kind}-press`];
    expect(place.backdrop).toBe(`assets/greek-drama/${kind}-press-day.webp`);
    expect(place.backdrops).toEqual([{
      backdrop: `assets/greek-drama/${kind}-press-night.webp`,
      requires: [{ kind: "daylight", phase: "night" }],
    }]);
    for (const source of [place.backdrop, place.backdrops[0].backdrop]) {
      expect(published.has(source)).toBe(true);
      for (const size of ["stage", "card", "phone"]) {
        const file = new URL(imageUrl(`./${source}`, size), new URL("../v2/card-game/", import.meta.url)).pathname.split("/card-game/").at(-1);
        expect(published.has(file), `${size}: ${file}`).toBe(true);
        if (size !== "stage") expect(file).toContain(`/optimized/${size}/`);
      }
    }
    expect(packThings["greek-press"]).toBeUndefined();
  });
});
