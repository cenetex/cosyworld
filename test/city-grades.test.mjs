import { expect, it } from "vitest";
import { cityGrade, cityOf } from "../v2/card-game/city-grades.mjs";
import { inkPainterChosen } from "../v2/card-game/ink-painter.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { realmPlaces } from "../v2/card-game/realm-routes.mjs";
import { sceneBuilder, skyFor } from "../v2/card-game/realms/stage-meta.mjs";

const plain = cityGrade("pond");
const woodland = sceneBuilder("willows-camp");
const places = Object.keys(packDefinition("greek-drama").places).filter(id => realmPlaces.has(id));

it("inks the scene on every host unless the address turns it off", () => {
  for (const hostname of ["lonelyforest.com", "cosyworld.fly.dev", "localhost"]) {
    expect(inkPainterChosen({ hostname, search: "" }), hostname).toBe(true);
    expect(inkPainterChosen({ hostname, search: "?ink=0" }), hostname).toBe(false);
  }
});

it("gives every city and world its own colours and leaves the hub plain", () => {
  const seen = new Map();
  for (const id of places) {
    expect(cityOf(id), id).toBeTruthy();
    seen.set(cityOf(id), cityGrade(id).join());
  }
  expect(new Set(seen.values()).size).toBe(seen.size);
  const worlds = ["forest-oak", "wilderness-mirror-tarn", "willows-camp", "clearing", "ruby-high-library",
    "ratiradio-broadcast-booth", "hoppycat-signal-jetty", "solar-sun-gate", "elysium-observatory"];
  expect(new Set(worlds.map(id => cityGrade(id).join())).add(plain.join()).size).toBe(worlds.length + 1);
  for (const id of ["pond", "station", "behind-station"]) expect(cityGrade(id), id).toBe(plain);
});

it("keeps one city's places in one grade", () => {
  expect(cityGrade("greek-courtyard")).toEqual(cityGrade("greek-seven-gates"));
  expect(cityGrade("greek-athens")).toEqual(cityGrade("greek-acropolis"));
  expect(cityGrade("greek-ion-court")).toEqual(cityGrade("greek-delphi"));
});

it("eases from one city to the next along the walk", () => {
  const [from, to] = ["greek-cithaeron", "greek-eleusis"];
  const a = cityGrade(from), b = cityGrade(to);
  expect(cityGrade(to, from, 0)).toEqual(a);
  cityGrade(to, from, 1).forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
  cityGrade(to, from, .5).forEach((v, i) => expect(v).toBeCloseTo((a[i] + b[i]) / 2, 6));
});

it("drains the Willows and clouds its sky by day, and leaves night and other woods as they were", () => {
  const day = cityGrade("willows-camp"), night = cityGrade("willows-camp", "willows-camp", 1, true);
  expect(day[4]).toBeLessThan(night[4]);
  expect(cityGrade("forest-oak")).toEqual(cityGrade("forest-oak", "forest-oak", 1, true));
  expect(skyFor(woodland, false, "willows-camp")).not.toBe(skyFor(woodland, false, "forest-oak"));
  expect(skyFor(woodland, true, "willows-camp")).toBe(skyFor(woodland, true, "forest-oak"));
});
