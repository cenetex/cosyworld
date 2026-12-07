// A Wait played aboard reads Wait, docked or under way, whichever cards are
// chosen. A transport cannot rename it: the schema refuses wait words.
import { describe, expect, it } from "vitest";
import {
  cardActions,
  playLabel,
  playText,
  restPlays,
} from "../v2/card-game/cards.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import {
  hub,
  packDefinition,
  packDefinitions,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";

const mounted = packDefinitions.flatMap((p) => Object.keys(p.places));
const avatars = packDefinitions.flatMap((p) => Object.keys(p.avatars || {}));
const problems = (pack) => packProblems(pack, hub, mounted, packDefinitions.flatMap((p) => Object.keys(p.items || {})), [], avatars);

describe("transport wait words in the pack schema", () => {
  it("accepts the Greek ship as it is and refuses a renamed Wait", () => {
    const pack = structuredClone(packDefinition("greek-drama"));
    expect(problems(pack)).toEqual([]);
    for (const words of [
      { waitVerb: "Sail" },
      { waitSentence: "{actor} sails on." },
      { waitVerb: "Sail", waitSentence: "{actor} sails on." },
    ]) {
      const renamed = structuredClone(pack);
      Object.assign(renamed.transports["greek-ship"], words);
      expect(problems(renamed).join(" ")).toContain("transport greek-ship");
    }
  });
});

describe("the table's Wait aboard", () => {
  const shown = (world, cards) =>
    restPlays(world, cardActions(world, cards).actions, false, cards);
  function voyage() {
    let world = createWorld();
    world.crossings["pond-greek-harbor"].discovered = true;
    world.actors.vale.place = "greek-harbor";
    const step = (pick) =>
      (world = play(world, legalActions(world).find(pick)).state);
    step((a) => a.kind === "move" && a.target === "greek-ship");
    const docked = world;
    step((a) => a.target === "pond" && a.kind !== "wait");
    return { docked, atSea: world };
  }
  it("reads Wait docked and at sea, with the rules' own sentence", () => {
    const { docked, atSea } = voyage();
    expect(shown(docked, ["greek-ship"]).map(playLabel)).toEqual(["Wait"]);
    const [wait] = shown(atSea, ["greek-ship"]);
    expect([playLabel(wait), playText(wait), wait.kind]).toEqual([
      "Wait",
      wait.text,
      "wait",
    ]);
  });
  it("reads Wait for Vale alone and with the ship's card", () => {
    const { atSea } = voyage();
    expect(shown(atSea, ["vale"]).map(playLabel)).toEqual(["Wait"]);
    expect(shown(atSea, ["vale", "greek-ship"]).map(playLabel)).toEqual([
      "Wait",
    ]);
  });
});
