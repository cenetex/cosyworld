import { describe, it, expect } from "vitest";
import { silentSpeakers } from "../v2/card-game/narrative.mjs";
import { groupBeats } from "../v2/card-game/beats.mjs";
import { sharedSilentLines } from "../v2/card-game/shared.mjs";

const talk = { seq: 1, turn: 2, kind: "action", verb: "talk", actorId: "vale", targetId: "moth", text: "Vale talks with Pip." };
const line = (id, seq) => ({ seq, turn: 2, kind: "dialogue", generated: true, actorId: id, entityId: id, text: "Hello there.", locationId: "pond" });
const world = (log) => ({ turn: 2, log });
const context = { speakers: ["vale", "moth", "keeper"] };

describe("silence coalescing", () => {
  it("shows at most one … for a failed turn, preferring the Talk partner", () => {
    expect(silentSpeakers(context, world([talk]))).toEqual(["moth"]);
    expect(silentSpeakers(context, world([{ ...talk, verb: "wait" }]))).toEqual(["moth"]);
    expect(silentSpeakers({ speakers: ["keeper", "vale"] }, world([{ ...talk, verb: "wait", targetId: null }]))).toEqual(["vale"]);
  });

  it("drops the opener's … once the partner replied, and bystanders always", () => {
    expect(silentSpeakers(context, world([talk, line("moth", 2)]))).toEqual([]);
    expect(silentSpeakers(context, world([talk, line("vale", 2)]))).toEqual(["moth"]);
  });

  it("collapses back-to-back … beats and keeps their cards", () => {
    const quiet = (id, seq) => ({ ...line(id, seq), silent: true, text: "…" });
    const cards = [{ kind: "want", id: "lamp", owner: "vale", dir: "give" }];
    const beats = groupBeats([quiet("vale", 2), quiet("moth", 3)], { viewer: "vale", here: "pond" });
    expect(beats.length).toBe(1);
    const exchanged = { ...talk, locationId: "pond", fromLocationId: "pond", exchanged: [{ from: "vale", to: "moth", cards: [{ kind: "want", id: "lamp", owner: "vale" }] }] };
    const merged = groupBeats([exchanged, quiet("vale", 2), quiet("moth", 3)], { viewer: "vale", here: "pond", players: [] });
    expect(merged.filter((beat) => beat.silent)).toHaveLength(1);
    expect(merged.at(-1).cards).toEqual(cards);
  });

  it("shares at most one … and only for the latest scene in the room", () => {
    const scene = (play, starts_at, silent) => ({ play, actor: "vale", room: "pond", turn: 4, lines: [], silent, after: starts_at, starts_at, until_at: starts_at });
    const state = { history: [scene("a", 5, ["vale", "moth"]), scene("b", 9, ["vale", "keeper"])] };
    expect(sharedSilentLines(state, "pond").map((l) => [l.actorId, l.seq])).toEqual([["keeper", 9.1]]);
  });
});
