import { afterEach, expect, it, vi } from "vitest";
import { bondsOf, factsPick, FEELINGS, keepFeeling, STRENGTHS, validPick } from "../v2/card-game/feelings.mjs";
import { requestNarrative } from "../v2/card-game/narrative.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";

afterEach(() => vi.unstubAllGlobals());
const pick = { feeling: "sad", reaction: "guarded", strength: "strong" };
const said = { seq: 2, turn: 3, generated: true, actorId: "ash", text: "Gone." };

it("fills every fact with a feeling from the one list", () => {
  for (const fact of ["refusal", "gift", "meeting", "threat", "threatened", "granted", "question", null]) {
    const made = factsPick(fact, "The tide is out.");
    expect(FEELINGS).toContain(made.feeling);
    expect(FEELINGS).toContain(made.reaction);
    expect(STRENGTHS).toContain(made.strength);
  }
  expect(factsPick("meeting", "Mind your words.").feeling).toBe("angry");
});

it("drops what is not on the list", () => {
  expect(validPick({ feeling: "smug", reaction: "sad" })).toBeNull();
  expect(validPick({ ...pick, reaction: "smug", strength: "loud", trust: 9 })).toEqual({ feeling: "sad" });
  expect(validPick(null)).toBeNull();
});

it("keeps one pick on its own line and changes nothing else", () => {
  const world = { revision: 5, actors: { ash: {} }, log: [{ seq: 1, turn: 3 }, said] };
  const next = keepFeeling(world, { id: "ash", turn: 3, text: "Gone.", pick });
  expect(next).toEqual({ ...world, log: [world.log[0], { ...said, feeling: pick }] });
  expect(world.log[1]).toBe(said);
  expect(keepFeeling(next, { id: "ash", turn: 3, text: "Gone.", pick: { feeling: "warm" } })).toBeNull();
  for (const wrong of [{ turn: 4 }, { id: "birch" }, { text: "Go." }, { pick: { feeling: "smug" } }])
    expect(keepFeeling(world, { id: "ash", turn: 3, text: "Gone.", pick, ...wrong })).toBeNull();
});

it("plays and speaks the same with or without a saved pick, and loads an old save", () => {
  const world = createWorld({ seed: 7 });
  const actor = world.playerActorId ?? "vale";
  world.log.push({ seq: ++world.eventSeq, turn: world.turn, speaker: "Someone", text: "Gone.", kind: "dialogue", generated: true,
    actorId: actor, entityId: actor, locationId: world.actors[actor].place, cast: [actor] });
  const felt = keepFeeling(world, { id: actor, turn: world.turn, text: "Gone.", pick });
  const [plain, kept] = [world, felt].map(w => decodeSave(encodeSave(w)));
  expect(kept.log.find(e => e.feeling).feeling).toEqual(pick);
  expect(plain.log.some(e => e.feeling)).toBe(false);
  expect(narrativeContext(kept)).toEqual(narrativeContext(plain));
  const act = legalActions(plain)[0];
  expect(legalActions(kept)).toEqual(legalActions(plain));
  const bare = w => ({ ...w, log: w.log.map(({ feeling: _, ...e }) => e) });
  expect(bare(play(kept, act).state)).toEqual(bare(play(plain, act).state));
});

it("names only trust and curses for the people in the talk", () => {
  const world = { actors: { ash: { trust: { birch: 2, cedar: 1 } }, birch: { trust: {} } } };
  expect(bondsOf(world, ["ash", "birch"], (_, id) => id === "birch" ? ["mute"] : []))
    .toEqual({ trust: { ash: { birch: 2 }, birch: {} }, curses: { birch: ["mute"] } });
});

const frame = value => `data: ${JSON.stringify(value)}\n\n`;
function stream() {
  let control;
  const cancel = vi.fn();
  const body = new ReadableStream({ start: c => { control = c; }, cancel });
  vi.stubGlobal("fetch", async () => new Response(body, { headers: { "content-type": "text/event-stream" } }));
  return { send: (...values) => control.enqueue(new TextEncoder().encode(values.map(frame).join(""))), close: () => control.close(), cancel };
}
const context = { turn: 3, speakers: ["ash"] };
const delta = { type: "delta", text: `${JSON.stringify({ id: "ash", text: "Gone. " })}\n` };
const feeling = { type: "feeling", id: "ash", pick };

it.each([["before", [delta, feeling, { type: "complete" }], []], ["with", [delta, { type: "complete" }, feeling], []],
  ["after", [delta, { type: "complete" }], [feeling]]])("hands over a pick that comes %s the end", async (_, early, late) => {
  const wire = stream(), feel = vi.fn(), controller = new AbortController();
  wire.send(...early);
  await expect(requestNarrative(context, controller.signal, () => {}, feel)).resolves.toMatchObject({ type: "complete" });
  controller.abort();
  if (late.length) {
    expect(feel).not.toHaveBeenCalled();
    wire.send(...late);
  }
  await vi.waitFor(() => expect(feel).toHaveBeenCalledWith({ id: "ash", turn: 3, text: "Gone.", pick }));
  wire.close();
});

it("returns the words at once when no pick ever comes, and lets the stream go", async () => {
  vi.useFakeTimers();
  const wire = stream(), feel = vi.fn();
  wire.send(delta, { type: "complete" });
  await expect(requestNarrative(context, undefined, () => {}, feel)).resolves.toMatchObject({ type: "complete" });
  await vi.advanceTimersByTimeAsync(4_100);
  vi.useRealTimers();
  expect(wire.cancel).toHaveBeenCalled();
  expect(feel).not.toHaveBeenCalled();
});
