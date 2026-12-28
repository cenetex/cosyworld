import { describe, expect, it } from "vitest";
import speech from "../v2/card-game/speech.json" with { type: "json" };
import { sharedContext } from "../v2/card-game/shared-narrator.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { sharedNextLine } from "../v2/card-game/shared.mjs";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";

// A speech occasion may voice only the target (a threat, a refusal, a new
// companion) or only the place. The shared rules must publish those lines,
// and from rules 93 only the voices the committed play named, once each.
describe("shared speech from an occasion's own voices", () => {
  const seat = (actor) => ({ actor, claimed: [actor], present: [actor] });
  const scene = (setup = () => {}) => {
    const world = dispatchShared({ op: "create" }).world;
    world.actors.moth.place = world.actors.rue.place = "station";
    setup(world);
    return world;
  };
  // Rue plays a card; the speech that follows belongs to it.
  const played = (world, kind, target) => {
    const { actions } = dispatchShared({ op: "view", world, ...seat("rue") });
    const action = actions.find((a) => a.kind === kind && a.target === target);
    expect(action, `${kind} ${target}`).toBeTruthy();
    const result = dispatchShared({
      op: "play",
      world,
      ...seat("rue"),
      action,
    });
    expect(result.error).toBeUndefined();
    return result.world;
  };
  const request = (world, lines) => ({
    op: "speech",
    ...seat("rue"),
    world,
    room: "station",
    lines,
  });
  const pip = { actorId: "moth", entityId: "moth", text: "Keep your threats." };

  it("discards imported speaker permissions and plans the next play afresh", () => {
    const save = scene();
    save.speechVoices = { rue: ["rue"], vale: ["moth"] };
    const { world } = dispatchShared({ op: "create", save });
    expect(world).not.toHaveProperty("speechVoices");
    const next = played(world, "threaten", "moth");
    expect(next.speechVoices).toEqual({ rue: ["moth"] });
    expect(dispatchShared(request(next, [pip])).lines).toHaveLength(1);
  });

  it("publishes Pip's lone reply when Rue squares up to him", () => {
    expect(speech.threatened).toEqual(["target"]);
    const result = dispatchShared(
      request(played(scene(), "threaten", "moth"), [pip]),
    );
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatchObject({ actorId: "moth" });
  });

  it("publishes a lone place caption and a full occasion of voices", () => {
    // The opening voices Rue and the place; either may speak alone.
    expect(
      dispatchShared(
        request(scene(), [
          { entityId: "station", text: "Rain ticks on the platform roof." },
        ]),
      ).lines,
    ).toHaveLength(1);
    expect(
      dispatchShared(
        request(scene(), [
          { actorId: "rue", text: "This is my cloth." },
          { entityId: "station", text: "A bell rings once." },
        ]),
      ).lines,
    ).toHaveLength(2);
    expect(
      dispatchShared(
        request(played(scene(), "talk", "moth"), [
          { actorId: "rue", text: "This is my cloth." },
          { actorId: "moth", text: "It shines too well." },
        ]),
      ).lines,
    ).toHaveLength(2);
    const threatened = played(scene(), "threaten", "moth");
    expect(
      dispatchShared(
        request(threatened, [
          pip,
          { entityId: "station", text: "A bell rings once." },
        ]),
      ).lines,
    ).toHaveLength(2);
  });

  it.each([
    ["present", ["vale", "rue", "mara"]],
    ["away", ["vale", "mara"]],
  ])(
    "publishes a direct Talk reply from Rue while her player is %s",
    (_, present) => {
      const room = "elysium-keystone-ledge";
      const claimed = ["vale", "rue", "mara"];
      const world = dispatchShared({
        op: "create",
        save: encodeSave(createWorld({ seed: 17 })),
      }).world;
      for (const id of claimed) world.actors[id].place = room;
      const seat = { actor: "vale", claimed, present };
      const { actions } = dispatchShared({ op: "view", world, ...seat });
      const action = actions.find(
        (a) => a.kind === "talk" && a.target === "rue",
      );
      expect(action).toBeDefined();
      const played = dispatchShared({ op: "play", world, ...seat, action });
      expect(played.ok).toBe(true);
      expect(played.world.speechVoices.vale).toEqual(["vale", "rue"]);

      const scene = { world: played.world, ...seat, action };
      expect(
        sharedContext({ ...scene, revealed: [room, ...claimed] }).speakers,
      ).toEqual(["vale", "rue"]);
      expect(
        sharedContext({ ...scene, revealed: [room, "vale", "mara"] }).speakers,
      ).toEqual(["vale"]);
      const published = dispatchShared({
        op: "speech",
        ...scene,
        room,
        lines: [
          { actorId: "vale", text: "Is this the ledge?" },
          { actorId: "rue", text: "Follow the gold line." },
        ],
      });
      expect(published.lines.map((line) => line.actorId)).toEqual([
        "vale",
        "rue",
      ]);
      const [first, reply] = published.lines;
      const history = [{ room, starts_at: 1, lines: published.lines }];
      for (const actor of present)
        expect(
          sharedNextLine(
            { actor, world: published.world, history },
            room,
            first.seq,
          ),
        ).toEqual(reply);
    },
  );

  it("refuses a voice the play never named, or one voice twice", () => {
    const threatened = played(
      scene((w) => (w.actors.vale.place = "station")),
      "threaten",
      "moth",
    );
    // Vale is present, but the threat voices only Pip and the room.
    for (const lines of [
      [{ actorId: "vale", text: "Both of you, breathe." }],
      [pip, { actorId: "vale", text: "Both of you, breathe." }],
      [{ actorId: "rue", text: "Give it here." }],
      [pip, pip],
      [
        { entityId: "station", text: "A bell rings once." },
        { entityId: "station", text: "A bell rings twice." },
      ],
    ])
      expect(() => dispatchShared(request(threatened, lines))).toThrow(
        "Each voice the play named speaks once.",
      );
  });

  it("records a selected item as narration alongside the room", () => {
    const world = scene((w) => (w.items.lamp.holder = "station"));
    const play = dispatchShared({
      op: "play", world, ...seat("rue"), action: "take:rue:lamp:",
    });
    expect(play.ok).toBe(true);
    const lamp = { entityId: "lamp", text: "Glass rattles softly." };
    const room = { entityId: "station", text: "The echo fades." };
    expect(play.world.speechVoices.rue).toContain("lamp");
    const spoken = dispatchShared(request(play.world, [lamp, room]));
    expect(spoken.lines.map(l => [l.kind, l.actorId, l.entityId])).toEqual([
      ["narration", null, "lamp"], ["narration", null, "station"],
    ]);
    for (const lines of [
      [lamp, lamp],
      [{ ...lamp, actorId: "lamp" }],
      [{ ...lamp, entityId: "bell" }],
    ]) expect(() => dispatchShared(request(play.world, lines))).toThrow("speaks once");
    expect(() => dispatchShared({
      ...request(play.world, [{ ...room, entityId: "pond" }]), room: "pond",
    })).toThrow("speaks once");
  });

  it("keeps a defeat's host after a human enters before its speech", () => {
    const world = dispatchShared({ op: "create", absent: ["mara"] }).world;
    // Behind the station: the station is a sanctuary, where no one attacks.
    world.actors.moth.place = world.actors.rue.place = "behind-station";
    world.actors.mara.place = "station";
    world.items.lamp.holder = "rue";
    world.turn = world.revision = 2;
    const pair = (rue, moth) => ({ rue, moth });
    world.standoffs = [
      {
        ...{ challenger: "moth", defender: "rue", location: "behind-station" },
        ...{ item: "lamp", opened: 1, answered: true, hitBy: { moth: "rue" } },
        resolve: pair(1, 4),
        guarding: pair(false, false),
        struck: pair(true, true),
        steppedBack: pair(false, false),
      },
    ];
    // Rue guards, is struck down and comes to at the station: the keeper hosts.
    const { actions } = dispatchShared({ op: "view", world, ...seat("rue") });
    const guard = actions.find((a) => a.kind === "guard");
    const beaten = dispatchShared({
      op: "play",
      world,
      ...seat("rue"),
      action: guard,
    });
    expect(beaten.world.actors.rue.place).toBe("station");
    // Mara is claimed and arrives before the defeat's words come back.
    const both = { claimed: ["rue", "mara"], present: ["rue", "mara"] };
    const joined = dispatchShared({
      op: "join",
      world: beaten.world,
      actor: "mara",
      ...both,
    }).world;
    const result = dispatchShared({
      op: "speech",
      world: joined,
      actor: "rue",
      ...both,
      room: "station",
      lines: [{ actorId: "keeper", text: "Rest here a while." }],
    });
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]).toMatchObject({ actorId: "keeper" });
  });

  it("still refuses an absent speaker or a fifth line", () => {
    expect(() =>
      dispatchShared(
        request(
          scene((w) => (w.actors.moth.place = "pond")),
          [pip],
        ),
      ),
    ).toThrow("speaks once");
    expect(() =>
      dispatchShared(
        request(scene(), Array(5).fill({ actorId: "rue", text: "Again." })),
      ),
    ).toThrow("one to four lines");
  });
});
