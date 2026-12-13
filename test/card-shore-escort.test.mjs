import { expect, it } from "vitest";
import { ismeneOpening } from "../v2/shore/ismene.mjs";
import { cardActions } from "../v2/card-game/cards.mjs";
import { decodeSave, encodeSave, play } from "../v2/card-game/world.mjs";
import { witnessedChange } from "../v2/card-game/ismene-scene.mjs";

const maiden = "greek-ismene",
  token = "greek-household-token";
const stops = [
  "palace",
  "well",
  "courtyard",
  "gate",
  "battlefield",
  "cithaeron",
  "cithaeron-shrine",
  "seven-gates",
  "cadmea-street",
  "oedipus-court",
].map((id) => "greek-" + id);

it("takes Ismene home one accepted card play at a time, including the gate and the final change", () => {
  let world = decodeSave(encodeSave(ismeneOpening()));
  const take = (cards, expected) => {
    const action = cardActions(world, cards).actions[0];
    expect(action).toMatchObject(expected);
    const result = play(world, action);
    expect(result.ok, result.error).toBe(true);
    world = decodeSave(encodeSave(result.state));
  };
  expect(world.actors.vale.place).toBe("greek-sanctuary");
  expect(world.items[token].holder).toBe(maiden);
  for (const destination of stops) {
    if (destination === "greek-battlefield") {
      expect(
        cardActions(world, [maiden, destination]).actions.some(
          (a) => a.kind === "accompany",
        ),
      ).toBe(false);
      take(["greek-wine-skin", "greek-guard"], { kind: "give", target: "greek-guard" });
      take(["greek-gate"], { kind: "wait" });
      take(["greek-gate"], { kind: "wait" });
    }
    const before = world;
    take([maiden, destination], {
      kind: "accompany",
      target: maiden,
      destination,
    });
    expect(world.actors.vale.place).toBe(destination);
    if (destination === stops.at(-1)) {
      expect(witnessedChange(before, world, () => false)).toMatchObject({
        gift: true,
        court: true,
      });
    } else {
      expect(world.actors[maiden].place).toBe(destination);
      expect(world.items[token].holder).toBe(maiden);
    }
  }
  expect(world.turn).toBe(24);
  expect(world.became[maiden]).toBe("greek-tiresias");
  expect(world.items[token].holder).toBe("greek-colonus-keeper");
});
