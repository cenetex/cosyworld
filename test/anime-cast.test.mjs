import { expect, it } from "vitest";
import {
  actorCue,
  createCast,
  flutter,
  portraitWeights,
} from "../v2/card-game/black-pond/ink/anime-cast.mjs";
import { performanceLayer } from "../v2/card-game/black-pond/motion.mjs";

it("samples the same actor, cloth and eyes after seeking backwards", () => {
  for (const id of [
    "vale",
    "ada",
    "mara",
    "ash",
    "nell",
    "rue",
    "orin",
    "tavi",
  ]) {
    const request = { id, time: 2.39, emotion: "joy", progress: 0.4 };
    const s = actorCue(request);
    expect(s.here).toBe(true);
    expect(s.lower).toBe(1);
    const hem = flutter(s.time, s.yaw).slice();
    const later = actorCue({ id, time: 3.15 });
    expect(later.here).toBe(false);
    expect(flutter(later.time, later.yaw)).not.toEqual(hem);
    expect(actorCue(request)).toEqual(s);
    expect(flutter(s.time, s.yaw)).toEqual(hem);
    expect(hem.slice(0, 8).every((x) => x === 0)).toBe(true);
  }
});

it("directs the facial tracks independently of idle blinks and hand contact", () => {
  const pose = (options) =>
    portraitWeights(actorCue({ id: "vale", blink: 0, ...options }));
  const expression = pose({ emotion: "sad", talk: 1, look: -1 });
  expect(expression[0]).toBeLessThan(pose({ emotion: "joy" })[0]);
  expect(expression[2]).toBeLessThan(pose({ talk: 0 })[2]);
  expect(expression[6]).toBeLessThan(pose({ look: 1 })[6]);
  expect(pose({ blink: 1 }).slice(7)).toEqual([1, 1]);
  const clip = [0.3, 0.3, 0.1, 0.2, 0, 0, 0, 1, 1, 0.7];
  const face = clip.slice();
  performanceLayer(face, { anime: true }, false);
  expect(face).toEqual(clip);
  performanceLayer(face, { anime: true, portraitWeights: expression }, false);
  expect(face.slice(0, 9)).toEqual(expression);
  expect(face[9]).toBe(0.7);
});

it("keeps the actor list finite and refuses work after disposal", async () => {
  const cast = createCast();
  await expect(cast.prepare(["ghost"])).rejects.toThrow("Unknown traveller");
  cast.dispose();
  cast.dispose();
  await expect(cast.prepare(["vale"])).rejects.toThrow("disposed");
  expect(() => cast.draw(null, { id: "vale" })).toThrow("disposed");
});
