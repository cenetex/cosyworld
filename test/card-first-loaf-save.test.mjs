import { expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import life from "../v2/card-game/world-life.json" with { type: "json" };
import { act } from "./helpers/play.mjs";

const shared = (world, op, extra = {}) =>
  dispatchShared({
    world: structuredClone(world), op, actor: "vale",
    claimed: ["vale"], present: ["vale"], ...extra,
  });

function offer() {
  const s = act(createWorld({ seed: 7 }), "wait");
  s.firstLoaf = { phase: "offer", since: s.turn, model: "vale", source: s.eventSeq };
  return s;
}

it("keeps earlier worlds free of First Loaf history on load and upgrade", () => {
  const s = createWorld({ seed: 7 });
  expect(decodeSave(encodeSave(s))).not.toHaveProperty("firstLoaf");
  expect(shared(s, "upgrade", { seed: 7 }).world).not.toHaveProperty("firstLoaf");
});

it("keeps the model and source through a local save, shared upgrade and replay", () => {
  const s = offer();
  const restored = decodeSave(encodeSave(s));
  expect(restored.firstLoaf).toEqual(s.firstLoaf);
  const upgraded = shared(restored, "upgrade", { seed: 7 }).world;
  expect(upgraded.firstLoaf).toEqual(s.firstLoaf);
  const checkpoint = shared(upgraded, "presence", { trusted: true }).world;
  expect(checkpoint.firstLoaf).toEqual(s.firstLoaf);
  const action = shared(checkpoint, "view").actions.find(a => a.kind === "wait" && !a.sleep);
  const replay = shared(checkpoint, "play", { action, trusted: true });
  expect(replay.ok).toBe(true);
  expect(replay.world.firstLoaf).toEqual(shared(upgraded, "play", { action }).world.firstLoaf);
});

it("preserves the custom's teacher and witnesses across a disconnect", () => {
  const { baker, elder } = life.firstLoaf;
  const s = act(offer(), "wait");
  s.firstLoaf = {
    phase: "done", since: s.turn, model: "vale", source: 1,
    taught: { by: baker, kind: "welcome", seen: [elder], seq: s.eventSeq },
  };
  const restored = decodeSave(encodeSave(s));
  const away = shared(restored, "presence", { trusted: true, present: [] }).world;
  expect(shared(away, "presence", { trusted: true }).world.firstLoaf).toEqual(s.firstLoaf);
});

it.each([
  ["a future source", s => { s.firstLoaf.source = s.eventSeq + 1; }],
  ["a repeated witness", s => { s.firstLoaf.witnesses = ["vale", "vale"]; }],
  ["a custom without a model", s => { s.firstLoaf.practice = "outside"; }],
  ["a premature return", s => { s.firstLoaf.joined = true; }],
  ["a null record", s => { s.firstLoaf = null; }],
])("refuses %s in local saves and trusted shared views", (_, corrupt) => {
  const s = offer();
  corrupt(s);
  const fault = expect.objectContaining({ check: "first-loaf" });
  expect(() => encodeSave(s)).toThrow(fault);
  expect(() => decodeSave(JSON.stringify(s))).toThrow(fault);
  expect(() => shared(s, "view", { trusted: true })).toThrow(fault);
});
