import { expect, it } from "vitest";
import { advanceResidents, companyHome, residentCast } from "../v2/card-game/shore-company.mjs";
import { scenes } from "../v2/card-game/shore-scenes.mjs";
import { routeSite } from "../v2/card-game/realm-scenes.mjs";
import { placement, groupClose } from "../v2/card-game/shore-route.mjs";
import { cutLink, worldOrigin } from "../v2/card-game/realm-routes.mjs";

const ridge = routeSite("greek-battlefield");
const pass = routeSite("greek-polynices-hollow");
const guard = "greek-spartan-guard";
const actor = { id: guard, slot: 1, facing: "left" };
const input = {
  residents: id => id === pass.id ? [actor] : [],
  residentFigure: () => ({ dataset: {} }),
};
const state = {
  site: ridge, traveler: "vale", actors: [],
  terrain: { neighbors: [{ site: pass, offset: worldOrigin(pass).map((v,i) => v - worldOrigin(ridge)[i]) }] },
};
const open = () => false;

it.each([[960,680], [390,844]])("anchors the same resident from a region in view and on arrival at %i × %i", (width, height) => {
  const residents = residentCast(null, state, input, scenes, open);
  const next = residentCast({ residents }, state, input, scenes, open);
  expect(next).toHaveLength(1);
  expect(next[0].figure).toBe(residents[0].figure);
  expect(next[0]).toMatchObject({ lamp: false, lit: false });
  const home = companyHome(pass, actor, groupClose(width, height, .84));
  expect(cutLink(ridge.id, pass.id)).toBe(false);
  const camera = ["x","y","z"].map((k, i) => home[k] + state.terrain.neighbors[0].offset[i] + [0, 2, 8][i]);
  for (const t of [0,.25,.5,.95,1]) {
    advanceResidents({ residents }, [...camera, 0], .84, t, { width, height });
    const pose = placement.get(residents[0].figure);
    expect(pose.presence).toBe(1);
    for (const [i,k] of ["x","y","z"].entries())
      expect(pose.point[k] + worldOrigin(ridge)[i]).toBeCloseTo(home[k] + worldOrigin(pass)[i]);
  }
});

it("never duplicates a local, covered or departing resident", () => {
  expect(residentCast(null, state, input, scenes, id => id === pass.id)).toEqual([]);
  expect(residentCast(null, { ...state, actors: [actor] }, input, scenes, open)).toEqual([]);
  expect(residentCast(null, { ...state, actors: [{...actor,leaving:true}] }, input, scenes, open)).toEqual([]);
});

it("keeps a neighboring baker on her mark when another resident joins the courtyard", () => {
  const site = routeSite("greek-road-thebes");
  const road = { ...state, site, terrain: { neighbors: [] } };
  const baker = { id: "greek-baker" }, guest = { id: "greek-ismene" };
  const group = [baker];
  const view = { ...input, residents: id => id === "greek-courtyard" ? group : [] };
  const residents = residentCast(null, road, view, scenes, open);
  group.unshift(guest);
  const next = residentCast({ residents }, road, view, scenes, open);
  expect(next.map(a => a.slot)).toEqual([2, 1]);
  expect(next[1].figure).toBe(residents[0].figure);
});
