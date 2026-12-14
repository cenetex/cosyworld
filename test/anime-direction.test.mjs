import { expect, it } from "vitest";
import {
  generate,
  project,
  direct,
  frameCount,
  fps,
} from "../v2/card-game/black-pond/ink/anime-story.mjs";
import { rate, score } from "../v2/card-game/black-pond/ink/anime-score.mjs";

it("reserves a chosen partner and adapts dialogue to shots", () => {
  const film = generate({
    partner: "vale",
    cue: "Vale and Mara at dawn\nMara: What is it?\nVale: Look!",
  });
  expect(film).toMatchObject({ lead: "mara", partner: "vale", light: "dawn" });
  expect(film.cuts.slice(1, -1)).toMatchObject([
    { role: "lead", emotion: "wonder", line: "What is it?" },
    { role: "partner", emotion: "joy", line: "Look!" },
  ]);
  expect(() =>
    generate({ cue: "Mara: Wait.\nVale: What?\nNell: Hold on." }),
  ).toThrow();
  expect(() => generate({ cue: "Vale: A\n".repeat(23) })).toThrow();
});

it("interpolates the lens, lamp and dialogue within an editable cut", () => {
  const film = generate({ seed: 49 });
  film.cuts = [
    {
      ...film.cuts[0],
      frames: 6,
      role: "lead",
      line: "Hi!",
      shot: "wide",
      action: "lift",
      move: "push",
      setting: "shrine",
      lighting: "night",
    },
  ];
  const scene = project(film);
  const samples = Array.from({ length: 6 }, (_, i) => direct(scene, i));
  expect(samples[0]).toMatchObject({
    light: "night",
    place: "shrine",
    zoom: 1,
  });
  expect(samples[5].zoom).toBeGreaterThan(1);
  expect(samples[0].actors[0].progress).toBe(1);
  expect(samples[5].actors[0].progress).toBe(0);
  expect(samples.some((s) => s.actors[0].talk > 0)).toBe(true);
  expect(samples.every((s) => s.actors[1].talk === 0)).toBe(true);
  film.cuts[0].move = "pan outside the frame";
  expect(() => project(film)).toThrow();
});

it("scores exactly the current cut length in mono samples", () => {
  const film = generate({ seed: 106 });
  film.cuts.length = 1;
  const audio = score(film);
  expect(audio.length).toBe((frameCount(film) * rate) / fps);
  expect(audio.some((x) => Math.abs(x) > 0.03)).toBe(true);
  expect(audio.every((x) => Math.abs(x) <= 1)).toBe(true);
  expect(
    Buffer.from(audio.buffer).equals(Buffer.from(score(film).buffer)),
  ).toBe(true);
});

it("keeps direction separate from the characters' words", () => {
  const film = generate({
    seed: "54",
    cue: "A farewell at the harbor at night. Fireflies.\nAda: The last train?\nOrin: Meet me at the station at dusk. I'll bring the bird home.",
  });
  expect(film).toMatchObject({
    place: "harbor",
    light: "night",
    lead: "ada",
    partner: "orin",
    arc: "farewell",
    motif: "firefly",
  });
  expect(film.cuts[2].line).toMatch(/station at dusk/);
});
