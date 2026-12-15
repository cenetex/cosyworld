import assert from "node:assert/strict";
import {
  applyGeneratedText,
  narrativeContext,
} from "../../v2/card-game/narrative.mjs";

export function pipClue(world) {
  const factId = "quest:keeper:pond";
  assert.equal(world.knowledge.known.vale?.[factId]?.teller, "moth");
  return { text: world.knowledge.facts[factId].text };
}

export function publishPipReply(
  world,
  context = narrativeContext(world),
  reply = pipClue(world),
) {
  return applyGeneratedText(world, context, {
    revision: context.revision,
    model: "pip-test",
    entries: [{ id: "moth", ...reply }],
  });
}
