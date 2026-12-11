import { afterEach, describe, expect, it } from "vitest";
import {
  emojiParts,
  expressionOf,
  expressionLabel,
  validExpression,
} from "../v2/card-game/expression.mjs";
import { packDefinitions, hub } from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { profiles } from "../v2/card-game/memory.mjs";
import {
  people,
  createWorld,
  encodeSave,
  decodeSave,
  addLog,
  legalActions,
  play,
} from "../v2/card-game/world.mjs";
import {
  narrativeContext,
  applyGeneratedText,
} from "../v2/card-game/narrative.mjs";
import { isSceneText } from "../v2/card-game/scene.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";

afterEach(() => {
  delete profiles.moth.expression;
  delete people.moth.expression;
});

describe("authored character expression", () => {
  it.each([
    ["movement", "Pip tilts his head toward the lamp."],
    ["emoji", "🌳👀"],
  ])(
    "keeps a %s reply in its authored form when the resident knows news",
    (form, text) => {
      profiles.moth.expression = people.moth.expression = form;
      const world = createWorld();
      for (const id of ["vale", "moth", "keeper"])
        world.actors[id].place = "station";
      addLog(world, "World", "Pip found a shell beside the pond.", {
        kind: "action",
        verb: "give",
        actorId: "moth",
        locationId: "station",
        witnesses: ["moth"],
      });
      const action = legalActions(world).find(
        (entry) => entry.kind === "talk" && entry.target === "moth",
      );
      const result = play(world, action);
      expect(result.ok).toBe(true);
      const context = narrativeContext(result.state, action);
      expect(context.disclosures || []).toEqual([]);
      const next = applyGeneratedText(result.state, context, {
        revision: context.revision,
        model: "expression-news-fixture",
        entries: context.entities.map(({ id }) => ({
          id,
          text: id === "moth" ? text : "I am glad to be here.",
        })),
      });
      expect(
        next.log.findLast(
          (entry) => entry.generated && entry.actorId === "moth",
        ).text,
      ).toBe(text);
      expect(decodeSave(encodeSave(next))).toEqual(next);
    },
  );

  it("accepts the three authored types and keeps speech as the default", () => {
    expect(expressionOf({})).toBe("speech");
    for (const expression of ["speech", "movement", "emoji"]) {
      const pack = structuredClone(packDefinitions[0]);
      pack.avatars.badger.expression = expression;
      expect(packProblems(pack, hub)).toEqual([]);
    }
    const pack = structuredClone(packDefinitions[0]);
    pack.avatars.badger.expression = "anything";
    expect(packProblems(pack, hub).join(" ")).toContain("expression needs");
  });

  it("gives emoji replies the exact English names of their visible symbols", () => {
    const profile = { name: "Whiskerwind", expression: "emoji" };
    expect(emojiParts("🌧️ 🐾🏠☕")).toEqual(["🌧️", "🐾", "🏠", "☕"]);
    expect(expressionLabel(profile, "🌧️🐾🏠☕")).toBe(
      "Whiskerwind shows rain, paw prints, a house, a warm cup.",
    );
    for (const text of ["hello 🌳", "🌳", "🌳👀🏠☕🌙⭐", "🌳<script>"])
      expect(validExpression(profile, text)).toBe(false);
  });

  it("keeps a muted avatar's physical reply as narration through generation and reload", () => {
    const world = createWorld();
    world.actors.moth.curses = { mute: { by: "vale", turn: 0 } };
    world.actors.moth.place = world.actors.vale.place = "station";
    const context = narrativeContext(world);
    context.speakers = ["vale", "moth"];
    const response = {
      revision: context.revision,
      model: "fixture",
      entries: context.entities.map(({ id }) => ({
        id,
        text:
          id === "moth"
            ? "Pip nods."
            : "I am glad to be here.",
      })),
    };
    const next = applyGeneratedText(world, context, response);
    const line = next.log.findLast(
      (entry) => entry.generated && entry.actorId === "moth",
    );
    expect(line).toMatchObject({ kind: "narration", text: "Pip nods." });
    expect(isSceneText(line)).toBe(true);
    expect(context.entities.find(({ id }) => id === "moth").expression).toBe("movement");
    const loaded = decodeSave(encodeSave(next));
    expect(loaded.log.find((entry) => entry.seq === line.seq)).toEqual(line);
    response.entries.find((entry) => entry.id === "moth").text =
      "I will tell you.";
    const quiet = applyGeneratedText(world, context, response);
    expect(
      quiet.log.some((entry) => entry.generated && entry.actorId === "moth"),
    ).toBe(false);
    expect(
      quiet.log.some((entry) => entry.generated && entry.actorId === "vale"),
    ).toBe(true);
  });

  it("loads the Mute courier as a movement voice and accepts plain gestures", () => {
    for (const profile of [people["fate-mute"], profiles["fate-mute"]]) {
      expect(expressionOf(profile)).toBe("movement");
      for (const gesture of ["nods.", "points at the lamp.", "shakes their head.",
        "signs to Vale.", "gestures toward the door."])
        expect(validExpression(profile, `Mute ${gesture}`), gesture).toBe(true);
      for (const line of ["Mute says hello.", "Mute points and mutters a greeting.",
        "Mute signs: \"Hello.\"", "Mute shakes the lamp. I have it now."])
        expect(validExpression(profile, line), line).toBe(false);
    }
  });

  it("checks shared replies against the trusted profile and preserves their form", () => {
    profiles.moth.expression = "emoji";
    const created = dispatchShared({ op: "create" }).world;
    created.actors.moth.place = created.actors.vale.place = "station";
    // Vale talks to Pip; the replies that follow belong to that play.
    const seat = { actor: "vale", claimed: ["vale"], present: ["vale"] };
    const { actions } = dispatchShared({ op: "view", world: created, ...seat });
    const { world } = dispatchShared({
      op: "play",
      world: created,
      ...seat,
      action: actions.find((a) => a.kind === "talk" && a.target === "moth"),
    });
    const request = {
      op: "speech",
      actor: "vale",
      claimed: ["vale"],
      present: ["vale"],
      world,
      lines: [
        { actorId: "vale", text: "I see the tree." },
        { actorId: "moth", text: "🌳👀", expression: "speech" },
      ],
    };
    const result = dispatchShared(request);
    expect(result.lines[1]).toMatchObject({
      actorId: "moth",
      text: "🌳👀",
      kind: "dialogue",
    });
    request.lines[1].text = "🌧️🐾❤️";
    expect(dispatchShared(request).lines[1].text).toBe("🌧️🐾❤️");
    expect(profiles.whiskerwind.expression).toBe("emoji");
    expect(validExpression(profiles.whiskerwind, "🌧️🐾❤️")).toBe(true);
    request.lines[1].text = "I see it too.";
    expect(() => dispatchShared(request)).toThrow("clear text");
    profiles.moth.expression = "movement";
    request.lines[1].text = "Pip lowers his head.";
    expect(dispatchShared(request).lines[1].kind).toBe("narration");
  });
});
