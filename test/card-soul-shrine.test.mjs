import { expect, it } from "vitest";
import { humanAvatars } from "../v2/card-game/human-cast.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { FAR_BANK, aetherShade } from "../v2/card-game/world/aether.mjs";
import { houses, houseOf } from "../v2/card-game/world/astrology.mjs";
import { shrineLights, soulLights } from "../v2/card-game/world/soul-shrine.mjs";
import { act, legal, lifeIn, reload } from "./helpers/play.mjs";
import { greekStart } from "./helpers/open-door.mjs";

it("shows the same resident at the trusted traveler's home and in their constellation", () => {
  for (const { id, home } of humanAvatars) {
    const actors = { moth: { trust: { [id]: 3 }, fate: { state: "shade", turn: 1 } } };
    const s = { run: { seed: 8 }, actors };
    const light = { id: "moth", house: houseOf(s, id), light: .25 };
    expect(shrineLights(s, home.id)).toEqual([light]);
    expect(soulLights(s)).toEqual([light]);
    expect(shrineLights(s, "wilderness-highland-monolith")).toBeNull();
    for (const other of humanAvatars.filter(other => other.id !== id))
      expect(shrineLights(s, other.home.id)).toEqual([]);
  }
});

it("keeps a stable place for each soul in death order and excludes the travelers", () => {
  const grave = turn => ({ fate: { state: "grave", turn, soulBearer: "vale" } });
  const s = { actors: { moth: grave(5), vale: { fate: { state: "shade" } }, keeper: grave(1), baker: grave(5) } };
  expect(shrineLights(s, "attic").map(x => x.id)).toEqual(["keeper", "baker", "moth"]);
});

lifeIn(false);
it("brightens the home shrine through an offering at the original grave", () => {
  let s = greekStart({ full: true });
  s.actors.vale.place = "pond";
  s.actors.moth.place = "pond";
  s.actors.moth.fate = { state: "grave", place: "pond", turn: 0, buriedAt: 0, soulBearer: "mara" };
  s.items.cloth.holder = "pond";
  s.actors.moth.heldItem = null;
  const water = "greek-water-jar";
  s.items[water].holder = "vale";
  s.usedUp = s.usedUp.filter(item => item !== water);
  const before = shrineLights(s, "theatre").find(x => x.id === "moth");
  expect(before.light).toBe(1);
  s = reload(act(s, { kind: "drop", item: water }));
  expect(shrineLights(s, "theatre")).toContainEqual({ ...before, light: 2 });
  expect(s.actors.moth.fate.place).toBe("pond");
  expect(s.items[water].holder).toBe("pond");
  s.actors.vale.place = FAR_BANK;
  s.actors.vale.visited.push(FAR_BANK);
  s = act(s, { kind: "expedition", phase: "enter-aether" });
  while (!aetherShade(s, "vale")) s = act(s, { kind: "expedition", phase: "descend" });
  const talk = legal(s, { kind: "talk", target: "moth" });
  const facts = narrativeContext(act(s, { key: talk.key }), talk).entities.find(e => e.id === "moth").facts;
  expect(facts).toContain(`My star shines in the ${houses[before.house]} with Mara.`);
});
