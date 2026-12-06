import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const real = await importOriginal();
  const spot = (name, exits) => ({
    name,
    text: `${name}.`,
    persona: `${name}.`,
    exits,
    backdrop: "assets/stale-pack/p.png",
  });
  const item = (name, holder) => ({
    name,
    text: `${name}.`,
    holder,
    persona: `${name}.`,
    art: "assets/stale-pack/i.png",
  });
  const stalePack = {
    schemaVersion: 1,
    id: "stale-pack",
    packId: "cosyworld.stale-pack",
    revision: 1,
    name: "Stale Place Pack",
    description: "Invented pack for stale place record tests.",
    entry: "stale-hall",
    places: {
      "stale-hall": spot("Stale Hall", ["stale-cellar"]),
      "stale-cellar": spot("Stale Cellar", ["stale-hall"]),
    },
    avatars: {
      "stale-keeper": {
        name: "Keeper",
        text: "Keeper.",
        place: "stale-hall",
        home: "stale-hall",
        seed: "Keeper.",
        portrait: "assets/stale-pack/a.png",
        tastes: { likes: "quiet", sore: "noise", reason: "Quiet." },
      },
    },
    items: {
      "stale-compass": item("Stale Compass", "stale-cellar"),
      "stale-key": item("Stale Key", "stale-cellar"),
      "stale-rope": item("Stale Rope", "stale-keeper"),
      "stale-button": item("Stale Button", "stale-hall"),
    },
    crossings: [
      {
        id: "station-stale-hall",
        from: "station",
        to: "stale-hall",
        travelers: "any",
        travel: "through the gate",
        requires: [],
      },
      {
        id: "stale-hall-station",
        from: "stale-hall",
        to: "station",
        travelers: "any",
        travel: "back to station",
        requires: [],
      },
    ],
    choices: [],
    bridge: { id: "shore-stale-pack", description: "Invented." },
  };
  return {
    default: {
      ...real.default,
      packs: [...real.default.packs, stalePack],
    },
  };
});

const { createWorld, decodeSave } = await import("../v2/card-game/world.mjs");

describe("a save whose place records name a moved item", () => {
  it("loads and keeps only the records that still hold", () => {
    const s = createWorld({ seed: 3 });
    s.placeMet = { station: ["stale-compass"] };
    s.placeCard = {
      pond: "stale-key",
      "stale-cellar": "stale-rope",
      "stale-hall": "stale-button",
    };
    const loaded = decodeSave(JSON.stringify(s));
    expect(loaded.placeMet).toBeUndefined();
    expect(loaded.placeCard).toEqual({ "stale-hall": "stale-button" });
  });
});
