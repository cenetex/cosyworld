import { it, expect } from "vitest";
import { places, people } from "../v2/card-game/world.mjs";
import { preferredLocations, standingEntry } from "../v2/card-game/preferred-locations.mjs";
import core from "../v2/card-game/assets/staging/core.json" with { type: "json" };
import greek from "../v2/card-game/assets/staging/greek.json" with { type: "json" };
import worlds from "../v2/card-game/assets/staging/worlds.json" with { type: "json" };

it("covers each current place with valid painted standing spots", () => {
  const catalog = { ...core.places, ...greek.places, ...worlds.places };
  const missing = Object.entries(places)
    .filter(([id, place]) => !standingEntry(id, place.backdrop, catalog))
    .map(([id]) => id);
  expect(missing).toEqual([]);
  for (const [place, entry] of Object.entries(catalog)) {
    for (const variant of [entry, ...Object.values(entry.backdrops || {})]) {
      expect(variant.spots).toHaveLength(6);
      for (const [x, y, scale] of variant.spots) {
        expect([x, y, scale].every(Number.isFinite)).toBe(true);
        expect(x >= 0 && x <= 100 && y >= 0 && y <= 100 && scale > 0).toBe(
          true,
        );
      }
      for (const [id, index] of Object.entries(variant.avatars || {})) {
        if (places[place]) expect(people[id]).toBeDefined();
        expect(Number.isInteger(index) && index >= 0 && index < 6).toBe(true);
      }
    }
  }
});

it("reuses matching Void paintings and respects room-specific staging", () => {
  const catalog = worlds.places;
  const nine = "elysium-void-009", ten = "elysium-void-010";
  const nineBackdrop = `./${places[nine].backdrop}`;
  const tenBackdrop = `./${places[ten].backdrop}`;
  expect(standingEntry(nine, nineBackdrop, catalog)).toEqual({
    spots: catalog["elysium-void-003"].spots,
  });
  const resident = "elysium-frontier-resident-010";
  const source = catalog["elysium-void-021"];
  expect(preferredLocations(ten, tenBackdrop, [resident, "vale"], catalog)).toEqual({
    [resident]: source.spots[0],
    vale: source.spots[1],
  });
  const custom = { ...catalog, [ten]: { ...source, avatars: { [resident]: 2 } } };
  expect(preferredLocations(ten, tenBackdrop, [resident, "vale"], custom)).toEqual({
    [resident]: source.spots[2],
    vale: source.spots[0],
  });
});
