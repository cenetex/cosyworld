import { describe, expect, it } from "vitest";
import {
  direct,
  frameCount,
  generate,
  project,
  shots,
} from "../v2/card-game/black-pond/ink/anime-story.mjs";

describe("Anime direction", () => {
  it("casts named travellers, recognizes visual cues and respects overrides", () => {
    const cue = "Nell and Rue meet at a harbor at dawn with fireflies";
    const film = generate({ cue, seed: "tide" });
    expect(film).toMatchObject({
      lead: "nell",
      partner: "rue",
      light: "dawn",
      motif: "firefly",
      place: "harbor",
      arc: "reunion",
    });
    expect(generate({ cue, place: "station", lead: "ada" })).toMatchObject({
      lead: "ada",
      place: "station",
    });
    expect(generate({ cue, seed: "tide" })).toEqual(film);
  });
  it("samples every cut at either edge and reproduces a seek without history", () => {
    const frames = new Set();
    for (let i = 0; i < 32; i++) {
      const film = generate({ seed: i });
      expect(project(JSON.parse(JSON.stringify(film)))).toEqual(film);
      expect(film.lead).not.toEqual(film.partner);
      let start = 0;
      for (const [index, c] of film.cuts.entries()) {
        const a = direct(film, start),
          b = direct(film, start + c.frames - 1);
        expect(a.index).toEqual(index);
        expect(b.u).toBe(1);
        expect(direct(film, start)).toEqual(a);
        expect(a.actors).toHaveLength(
          c.shot === "vista" ? 0 : ["wide", "pair"].includes(c.shot) ? 2 : 1,
        );
        start += c.frames;
        frames.add(c.shot);
      }
      expect(frameCount(film)).toBe(start);
      expect(direct(film, start).frame).toBe(start - 1);
    }
    expect(frames).toEqual(new Set(shots));
  });
  it("rejects unsafe project sizes, actors and bad timings", () => {
    const film = generate();
    expect(() => project({ ...film, lead: "unknown" })).toThrow();
    expect(() =>
      project({ ...film, cuts: Array(25).fill(film.cuts[0]) }),
    ).toThrow();
    film.cuts[0].frames = Infinity;
    expect(() => project(film)).toThrow();
    expect(() => direct(generate(), NaN)).toThrow();
  });
});
