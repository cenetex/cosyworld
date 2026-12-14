import { expect, it } from "vitest";
import {
  visitFilm,
  visitFrame,
  frameCount,
} from "../v2/card-game/visit-film.mjs";
const words = (speakerId, text) => ({ speakerId, line: { text }, actions: [] });
function scene(input = {}) {
  const beats = input.beats ?? [words("pip", "Look!"), words("vale", "Where?")];
  const ids = input.slots ?? ["vale", "pip"];
  return visitFilm({
    seed: 42,
    title: "Attic",
    place: "attic",
    viewer: "vale",
    light: "dusk",
    actor: (id) =>
      ids.includes(id) ? { id, name: id, src: id + ".png" } : null,
    slots: ids,
    beats,
    front: beats.at(-1),
    frontIndex: beats.length - 1,
    ...input,
  });
}
it("cuts at the reader's front card and uses its displayed version", () => {
  const beats = [
    words("pip", "Before"),
    words("pip", "Concealed"),
    words("unseen", "Later"),
  ];
  const film = scene({
    beats,
    frontIndex: 1,
    front: words("pip", "Shown instead"),
  });
  expect(film.cuts.map((c) => c.text).filter(Boolean)).toEqual([
    "Before",
    "Shown instead",
  ]);
  expect(JSON.stringify(film)).not.toMatch(/Concealed|unseen|Later/);
});
it("leaves hidden actors off screen and omits pending, dream and silent lines", () => {
  const film = scene({
    slots: [],
    beats: [
      { ...words("pip", "Dream"), dream: true },
      { ...words("pip", "Unheard"), silent: true },
      { ...words("pip", "Waiting"), pending: true },
      words("unknown", "The door opens."),
    ],
  });
  expect(film.actors).toEqual([]);
  expect(JSON.stringify(film)).not.toMatch(/pip|unknown|Dream|Waiting|Unheard/);
  expect(film.cuts.every((c) => c.shot === "vista")).toBe(true);
  expect(visitFrame(film, 30).actors).toEqual([]);
});
it("directs the right speaker, retains action text without lip sync, and seeks both ways", () => {
  const film = scene({
    beats: [
      words("pip", "Here!"),
      words("vale", "What?"),
      {
        speakerId: "vale",
        actions: [{ actorId: "vale", kind: "move", text: "Vale arrived." }],
      },
    ],
  });
  const at = (i) =>
    film.cuts.slice(0, i).reduce((a, c) => a + c.frames, 0) + 13;
  const first = visitFrame(film, at(1));
  expect(first.actors.filter((a) => a.talk > 0).map((a) => a.id)).toEqual([
    "pip",
  ]);
  expect(visitFrame(film, at(2)).actors[0].id).toBe("vale");
  const action = visitFrame(film, at(3));
  expect(action.actors.every((a) => !a.talk)).toBe(true);
  expect(action.subtitle).toBe("Vale arrived.");
  expect(visitFrame(film, frameCount(film)).cut.shot).toBe("vista");
  expect(visitFrame(film, at(1))).toEqual(first);
});
it("bounds a long visit and never splits a Unicode scalar", () => {
  const film = scene({ beats: [words("vale", "🌿".repeat(2000))] });
  expect(film.cuts.length).toBeLessThanOrEqual(18);
  expect(film.cuts.every((c) => c.text.isWellFormed())).toBe(true);
});
