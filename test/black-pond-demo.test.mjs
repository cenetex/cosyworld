import { it, expect } from "vitest";
import { act, arrival, passage } from "../v2/card-game/black-pond/route.mjs";

it("opens the pond in light and returns through the attic in darkness", () => {
  const start = arrival();
  const dark = act(start, "flame");
  expect(act(dark, "cross")).toEqual(dark);
  const attic = act(start, "cross");
  expect(attic.room).toBe("attic");
  expect(passage(attic)).toBeNull();
  expect(act(act(attic, "flame"), "cross")).toEqual(dark);
});

it("leaves a grounded lamp in its room and recovers it on return", () => {
  const bank = act(arrival(), "carry");
  const attic = act(bank, "cross");
  expect(attic).toEqual({ room: "attic", lamp: "pond", lit: true });
  for (const action of ["carry", "flame"]) expect(act(attic, action)).toEqual(attic);
  expect(act(act(attic, "cross"), "carry")).toEqual(arrival());
});
