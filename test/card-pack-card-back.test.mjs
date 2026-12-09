import { describe, expect, it } from "vitest";
import { artBack, artProblems } from "../v2/card-game/pack-art-schema.mjs";
import { packBack } from "../v2/card-game/scene.mjs";
import { packDefinitions } from "../v2/card-game/pack-registry.mjs";

const DEFAULT = "./assets/card-back.webp";
const synthetic = {
  id: "lantern-marsh",
  places: { reeds: { name: "Reeds" } },
  items: { lamp: { name: "Lamp" } },
};

describe("a pack declares its card back", () => {
  it("gives the declared back and no other", () => {
    const own = { ...synthetic, art: { back: "assets/card-back-marsh.webp" } };
    expect(artBack(own, DEFAULT)).toBe("./assets/card-back-marsh.webp");
    expect(artBack(synthetic, DEFAULT)).toBe(DEFAULT);
    expect(artBack(undefined, DEFAULT)).toBe(DEFAULT);
  });

  it("accepts a back in assets and rejects anything else", () => {
    const art = (back) => ({ ...synthetic, art: { back } });
    expect(artProblems(art("assets/card-back-marsh.webp"))).toEqual([]);
    for (const bad of ["../x.webp", "http://x/y.webp", "assets/x.png", 3, ""])
      expect(artProblems(art(bad))).toHaveLength(1);
    expect(artProblems({ ...synthetic, art: { backs: "x" } })).toHaveLength(1);
  });

  it("gives Ruby High cards its back and every other pack the default", () => {
    const back = (pack) =>
      packDefinitions.find(({ id }) => id === pack).art?.back;
    expect(back("ruby-high")).toBe("assets/card-back-ruby-high.webp");
    expect(packBack("ruby-high-courtyard", DEFAULT)).toBe(
      "./assets/card-back-ruby-high.webp",
    );
    expect(packBack("ruby-high-hall-pass", DEFAULT)).toBe(
      "./assets/card-back-ruby-high.webp",
    );
    const others = packDefinitions.filter(({ id }) => id !== "ruby-high");
    expect(others.filter(({ art }) => art?.back)).toEqual([]);
    expect(packBack("pond", DEFAULT)).toBe(DEFAULT);
    expect(packBack("not-a-card", DEFAULT)).toBe(DEFAULT);
  });
});
