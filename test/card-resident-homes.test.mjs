import { expect, it } from "vitest";
import { people, places } from "../v2/card-game/world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { hub, packDefinitions } from "../v2/card-game/pack-registry.mjs";

it("gives every character a real home", () => {
  const homeless = Object.keys(people).filter(
    (id) => !Object.hasOwn(places, homeOf(id) ?? ""),
  );
  expect(homeless).toEqual([]);
});

it("refuses a pack resident without a home", () => {
  const pack = structuredClone(
    packDefinitions.find((p) => Object.keys(p.avatars || {}).length),
  );
  const [id] = Object.keys(pack.avatars);
  delete pack.avatars[id].home;
  const all = (k) => packDefinitions.flatMap((p) => Object.keys(p[k] || {}));
  expect(packProblems(pack, hub, all("places"), all("items"))).toContain(`${pack.id}: avatar ${id} needs a home place in this pack`);
});
