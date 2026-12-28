import { describe, expect, it } from "vitest";
import { addLog, encodeSave, decodeSave } from "../v2/card-game/world.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { profiles } from "../v2/card-game/memory.mjs";
import {
  pondWithBell, playCard,
  narrativeContractCases,
} from "./fixtures/card-narrative-contexts.mjs";

describe("browser dialogue history contract", () => {
  it("profiles describe a voice in prose, with no authored example lines", () => {
    // Characters speak from the world state (#1537), not from samples.
    for (const [id, profile] of Object.entries(profiles))
      expect(profile.lines, id).toBeUndefined();
  });

  it.each(narrativeContractCases())(
    "keeps avatar history valid after $name",
    ({ context }) => {
      const sent = JSON.parse(JSON.stringify(context));
      expect(sent.conversation.length).toBeLessThanOrEqual(6);
      for (const line of sent.conversation) {
        expect(typeof line.actorId).toBe("string");
        expect(profiles[line.actorId]?.kind).toBe("avatar");
      }
    },
  );

  it("sends each Give and Trade with its recorded answer", () => {
    const cards = Object.fromEntries(
      narrativeContractCases()
        .filter(({ name }) => /give|trade/.test(name))
        .map(({ name, context }) => [name, context.outcome.card]),
    );
    expect(cards["accepted give"]).toMatchObject({
      kind: "give",
      accepted: true,
    });
    expect(cards["refused give"]).toMatchObject({
      kind: "give",
      accepted: false,
    });
    expect(cards["refused trade"]).toMatchObject({
      kind: "trade",
      receive: "oil",
      accepted: false,
    });
  });

  it("retains a witnessed agreement across eight exchanges and a reload", () => {
    const world = narrativeContractCases().find(c => c.name === "accepted give").world;
    const lines = ["Earlier.", "Shall we walk?", "Gladly, Vale—though I’m keeping the lamp."];
    for (let i = 0; i < 14; ++i) lines.push(`Later remark ${i}.`);
    for (const [i, text] of [...lines, "Private."].entries()) {
      const actorId = i % 2 ? "vale" : "moth";
      addLog(world, actorId === "vale" ? "Vale" : "Pip", text, {
        kind: "dialogue", generated: true, actorId, locationId: world.actors.vale.place,
        witnesses: text === "Private." ? [actorId] : ["vale", "moth"],
      });
    }
    const next = playCard(decodeSave(encodeSave(world)), "talk", null, "moth");
    expect(narrativeContext(next).conversation.map(l => l.text)).toEqual(lines.slice(1));
  });

  it("selects the last six actual avatar lines before applying the history limit", () => {
    const world = pondWithBell();
    for (let i = 0; i < 7; i++) {
      addLog(world, "Vale", `Avatar line ${i}`, {
        kind: "dialogue",
        generated: true,
        actorId: "vale",
        locationId: "pond",
      });
      for (const actorId of [null, "echo", "pond"])
        addLog(world, "A sound", "A remembered sound.", {
          kind: "dialogue",
          generated: true,
          actorId,
          locationId: "pond",
        });
    }
    world.turn++;
    world.revision++;
    expect(narrativeContext(world).conversation).toEqual(
      [1, 2, 3, 4, 5, 6].map((i) => ({
        actorId: "vale",
        text: `Avatar line ${i}`,
        // Whoever is at the pond hears it; the cast follows its own wants.
        witnesses: expect.arrayContaining(["vale", "moth"]),
      })),
    );
  });
});
