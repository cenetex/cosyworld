import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { geometry } from "../v2/card-game/black-pond/ink/pond-world.mjs";
import { roomsWorld } from "../v2/card-game/black-pond/ink/rooms-world.mjs";

const places = [
  "ruby-high-courtyard",
  "ruby-high-homeroom",
  "ruby-high-science-lab",
  "ruby-high-cafeteria",
  "ruby-high-library",
  "ruby-high-greenhouse",
  "ratiradio-staff-kitchen",
  "ratiradio-dispatch-window",
  "ratiradio-listening-room",
  "ratiradio-broadcast-booth",
  "boardyai-parlour",
  "theatre",
  "train",
  "pavilion",
  "loft",
];
const draw = (id, painting = "") => {
  const g = geometry();
  roomsWorld(g, { id, painting, seed: 261 });
  return g.pack();
};

describe("CosyWorld interior and urban sets", () => {
  it.each(places)(
    "builds a grounded %s with finite strokes and a clear acting area",
    (id) => {
      const { vertices, strokes, count } = draw(id);
      expect(vertices.length % 21).toBe(0);
      expect(strokes.length % 11).toBe(0);
      expect(vertices.every(Number.isFinite)).toBe(true);
      expect(strokes.every(Number.isFinite)).toBe(true);
      expect(count).toBeGreaterThan(40);
      let floor = false;
      for (let i = 0; i < vertices.length; i += 7) {
        const x = vertices[i],
          y = vertices[i + 1],
          z = vertices[i + 2];
        if (Math.abs(y - 0.65) < 0.001) floor = true;
        if (Math.abs(x) < 1.33 && z > -0.5 && y > 0.68 && y < 2.75)
          throw Error("Obstruction at " + [x, y, z]);
      }
      expect(floor).toBe(true);
    },
  );
  it("distinguishes every set and rebuilds the same stroke paths from its seed", () => {
    const signatures = places.map((id) => {
      const m = draw(id);
      expect(draw(id).strokes).toEqual(m.strokes);
      return createHash("sha256")
        .update(m.vertices)
        .update(m.strokes)
        .digest("hex");
    });
    expect(new Set(signatures).size).toBe(places.length);
  });
  it.each([
    [
      "ratiradio-listening-room",
      "assets/ratiradio/listening-room-booth-open.webp",
    ],
    ["ruby-high-greenhouse", "assets/ruby-high/greenhouse-night.webp"],
    ["ruby-high-library", "assets/ruby-high/library-night.webp"],
  ])("rebuilds %s for its alternate artwork", (id, painting) => {
    expect(draw(id, painting).vertices.length).not.toBe(
      draw(id).vertices.length,
    );
  });
});
