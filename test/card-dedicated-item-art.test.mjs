import { describe, expect, it } from "vitest";
import { imageUrl } from "../v2/card-game/images.mjs";
import { itemCopies, packMedia, packThings } from "../v2/card-game/pack-registry.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";

const art = {
  "greek-loom": "greek-drama/loom.webp",
  "greek-agora-cheese": "greek-drama/agora-cheese.webp",
  "greek-ember-pot": "greek-drama/ember-pot.webp",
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
    expect(itemCopies("greek-agora-cheese")).toHaveLength(6);
  });
});
