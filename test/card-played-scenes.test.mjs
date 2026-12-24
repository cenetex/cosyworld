import { expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import {
  playedScenes,
  selfWant,
  shieldedFriend,
} from "./helpers/played-scenes.mjs";

it("never sends an avatar as its own desire", () => {
  const { action, world } = selfWant();
  const context = narrativeContext(world, action);
  expect(context.speakers.length).toBeGreaterThan(0);
  expect(
    context.entities.find(({ id }) => id === "vale").desire.avatars,
  ).toEqual([]);
  world.actors.vale.want.target = "moth";
  expect(
    narrativeContext(world, action).entities.find(({ id }) => id === "vale")
      .desire.avatars,
  ).toEqual(["moth"]);
});

it("names each play of a scene in one plain word", () => {
  const { action, world } = shieldedFriend();
  expect(narrativeContext(world, action).outcome.card.kind).toBe("intercept");
  for (const [play, { outcome }] of playedScenes())
    expect(outcome.card.kind, play).toMatch(/^[a-z_]{1,24}$/);
});
