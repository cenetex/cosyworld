import { expect, it } from "vitest";
import { humanAvatarIds } from "../v2/card-game/human-cast.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { createWorld, decodeSave, validateWorld } from "../v2/card-game/world.mjs";
import { bearers, houseOf, soulBearer } from "../v2/card-game/world/astrology.mjs";
import { act, reload } from "./helpers/play.mjs";

it("fixes a resident's star at death using their trust in travelers, through burial and reload", () => {
  let s = createWorld({ seed: 17 });
  const home = homeOf("moth", s);
  s.turn = s.revision = 28;
  s.actors.vale.place = s.actors.moth.place = home;
  s.actors.vale.trust.moth = 3;
  Object.assign(s.actors.moth.trust, { vale: 1, mara: 2, "greek-baker": 3 });
  s.actors.moth.doom = { by: "greek-tiresias", turn: 0, remaining: 0 };
  s = act(s, "wait");
  expect(s.actors.moth.fate).toMatchObject({ state: "shade", soulBearer: "mara" });
  Object.assign(s.actors.moth.trust, { vale: 3, mara: 0 });
  for (const item of ["greek-oil-flask", "greek-shelter-blanket", "greek-shovel"]) s.items[item].holder = home;
  for (const rite of ["anoint", "shroud", undefined]) s = reload(act(s, { kind: "bury", target: "moth", rite }));
  expect(s.actors.moth.fate).toMatchObject({ state: "grave", soulBearer: "mara" });
  expect(soulBearer(s, "moth")).toBe("mara");
  expect(houseOf(s, "moth", bearers(s))).toBe(houseOf(s, "mara"));
});

it("settles ties by seed, including residents who never met any traveler", () => {
  const seen = new Set(), ties = new Set();
  for (let seed = 0; seed < 128; seed++) {
    const actor = { trust: {}, fate: { state: "shade" } };
    const s = { run: { seed }, actors: { moth: actor } };
    seen.add(soulBearer(s, "moth"));
    actor.trust = { rue: 3, ash: 3, vale: 2 };
    const winner = soulBearer(s, "moth");
    actor.trust = { ash: 3, vale: 2, rue: 3 };
    expect(soulBearer({ ...s, turn: 200 }, "moth")).toBe(winner);
    ties.add(winner);
  }
  expect(ties).toEqual(new Set(["ash", "rue"]));
  expect(seen).toEqual(new Set(humanAvatarIds));
});

it("adopts old graves once, rejects invalid bearers and keeps each traveler's own sign", () => {
  const old = createWorld({ seed: 5 });
  const moth = old.actors.moth;
  moth.fate = { state: "grave", place: moth.place, turn: 0, buriedAt: 0 };
  old.items.cloth.holder = moth.place;
  moth.heldItem = null;
  moth.trust.nell = 3;
  const s = decodeSave(JSON.stringify(old));
  expect(s.actors.moth.fate.soulBearer).toBe("nell");
  s.actors.moth.trust.nell = 0;
  s.actors.moth.trust.rue = 3;
  expect(soulBearer(reload(s), "moth")).toBe("nell");
  s.actors.moth.fate.soulBearer = "greek-baker";
  expect(() => validateWorld(s)).toThrow();
  s.actors.moth.fate.soulBearer = "nell";
  s.actors.vale.fate = { state: "shade", place: s.actors.vale.place, turn: 0 };
  expect(soulBearer(s, "vale")).toBe("vale");
  s.actors.vale.fate.soulBearer = "ash";
  expect(() => validateWorld(s)).toThrow();
});
