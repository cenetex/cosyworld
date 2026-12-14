import { it, expect } from "vitest";
import { places, crossings, transports } from "../v2/card-game/rules.mjs";
import { canonicalPlace } from "../v2/card-game/pack-registry.mjs";
import { realmPlaces, realmPaths, passage } from "../v2/card-game/realm-routes.mjs";

it("maps active locations, exits, crossings and berths without reviving retired roads", () => {
  expect(realmPlaces.size).toBe(233);
  const known = id => canonicalPlace(id) === id && Object.hasOwn(places, id);
  for (const id of Object.keys(places)) expect(realmPlaces.has(id)).toBe(known(id));
  const check = (a,b) => {
    if (!known(a) || !known(b) || a === b) return;
    expect(realmPaths.has([a,b].sort().join("/"))).toBe(true);
    expect(passage(a,b)).toBe(passage(b,a));
  };
  for (const [id, place] of Object.entries(places)) for (const to of place.exits) check(id, to);
  for (const gate of crossings) if (!gate.retired) check(gate.from,gate.to);
  for (const {place,docks} of Object.values(transports)) for (const to of docks) check(place,to);
  expect(passage("pond","pond")).toBeNull();
  expect(passage("pond","missing")).toBeNull();
  expect(passage("behind-station","boardyai-parlour")).toBe("door");
});
