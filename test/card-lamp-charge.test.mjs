import { describe, expect, it } from "vitest";
import { lampCharge } from "../v2/card-game/lamp-charge.mjs";
import { LAMP_ROOM_LIMIT } from "../v2/card-game/lamp-room-fuel.mjs";

// A stand-in for the table's node factory: enough of an element to read.
const node = (tag, text, className) => {
  const el = { tag, text, className, dataset: {}, children: [], attributes: {} };
  el.append = (...kids) => el.children.push(...kids);
  el.setAttribute = (key, value) => (el.attributes[key] = value);
  return el;
};

describe("the Lamp's charge moons", () => {
  it("shows one full moon per room of oil left and crescents for the rest", () => {
    for (let rooms = 0; rooms <= LAMP_ROOM_LIMIT; rooms++) {
      const row = lampCharge(node, rooms);
      expect(row.className).toBe("lamp-charge");
      expect(row.attributes["aria-hidden"]).toBe("true");
      expect(row.dataset.charges).toBe(String(rooms));
      expect(row.children.map((moon) => moon.dataset.full)).toEqual(
        Array.from({ length: LAMP_ROOM_LIMIT }, (_, i) => String(i < rooms)),
      );
    }
  });
});
