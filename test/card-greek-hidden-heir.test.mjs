import { expect, it } from "vitest";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { claimant, crownFor, hiddenHeirs, learnHeirs, rivalries } from "../v2/card-game/world/office.mjs";

const shade = "greek-polynices-shade";
const claims = (s) => Object.fromEntries(rivalries().map((r) => [r.id, r.rivals.map((line) => claimant(s, line))]));

it("brings the hidden heir of Polynices into play once he is buried, not before", () => {
  const { veiled, buried } = funeralJourney();
  expect(veiled.actors[shade].fate).toBeUndefined();
  expect(hiddenHeirs(veiled)).toEqual([]);
  expect(claims(veiled)["greek-creons-thebes"][1]).toEqual({ id: shade, hidden: false });

  expect(buried.actors[shade].fate).toMatchObject({ state: "grave" });
  const [[of, heir], ...more] = hiddenHeirs(buried);
  expect(more).toEqual([]);
  expect(of).toBe(shade);
  expect(heir).not.toBe(shade);
  expect(claims(buried)).toEqual({
    "greek-creons-thebes": [{ id: "greek-creon", hidden: false }, { id: heir, hidden: true }],
    "greek-house-of-oedipus": [{ id: "greek-colonus-keeper", hidden: false }, { id: "greek-creon", hidden: false }],
  });

  const thebes = rivalries().find((r) => r.id === "greek-creons-thebes");
  const elder = "greek-elder";
  buried.actors[elder].trust = { [shade]: 3 };
  expect(crownFor(buried, elder, thebes).to).toBeNull();
  learnHeirs(buried, elder);
  expect(crownFor(buried, elder, thebes).to).toBe(heir);
});
