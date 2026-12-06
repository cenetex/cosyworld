const voidStandingSources = {
  "assets/elysium/void-003.png": "elysium-void-003",
  "assets/elysium/void-008.webp": "elysium-void-008",
  "assets/elysium/void-013.webp": "elysium-void-013",
  "assets/elysium/void-019.webp": "elysium-void-019",
  "assets/elysium/void-021.webp": "elysium-void-021",
};

export function standingEntry(place, backdrop, catalog) {
  const file = backdrop?.replace(/^\.\//, "");
  const entry = catalog[place];
  if (entry) {
    const variant = entry.backdrops?.[file];
    return {
      spots: variant?.spots || entry.spots,
      avatars: variant?.avatars || entry.avatars,
    };
  }
  if (!/^elysium-void-\d{3}$/u.test(place)) return null;
  const source = catalog[voidStandingSources[file]];
  // Reuse the painting's floor coordinates without borrowing its cast assignments.
  return source ? { spots: source.backdrops?.[file]?.spots || source.spots } : null;
}

// Spots use full painting percentages: x, feet y, and portrait size multiplier.
export function preferredLocations(place, backdrop, ids, catalog = {}) {
  const { spots, avatars = {} } = standingEntry(place, backdrop, catalog) ?? {};
  if (!Array.isArray(spots) || spots.length < ids.length) return {};
  const available = new Set(spots.map((_, index) => index));
  const result = {};
  const sorted = [...ids].sort();
  for (const id of sorted) {
    const index = avatars[id];
    if (Number.isInteger(index) && available.has(index)) {
      result[id] = spots[index];
      available.delete(index);
    }
  }
  for (const id of sorted) {
    if (result[id]) continue;
    const index = available.values().next().value;
    result[id] = spots[index];
    available.delete(index);
  }
  return Object.values(result).every(
    (spot) =>
      Array.isArray(spot) &&
      spot.length === 3 &&
      spot.every(Number.isFinite) &&
      spot[0] >= 0 &&
      spot[0] <= 100 &&
      spot[1] >= 0 &&
      spot[1] <= 100 &&
      spot[2] > 0,
  )
    ? result
    : {};
}

// Project a point through the same cropped image box used by the stage.
// Keep it on the visible stage when a narrow screen crops the painting.
export function projectPaintedSpot([x, y], art, cast, stage, floor) {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const left = clamp(
    art.left + (art.width * x) / 100,
    stage.left + 12,
    stage.right - 12,
  );
  const bottom = clamp(art.top + (art.height * y) / 100, stage.top + 12, floor);
  return { left: left - cast.left, bottom: cast.bottom - bottom };
}
