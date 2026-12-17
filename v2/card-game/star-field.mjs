import { starReading } from "./world/astrology.mjs";

const phase = { living: 0, doomed: 1, shade: 2, grave: 3 };

export function starField(world, viewer) {
  const field = new Float32Array(8);
  field[0] = -1;
  if (!world?.actors?.[viewer]) return field;
  const { house, progress, pace, state } = starReading(world, viewer);
  field.set([house, progress, pace, phase[state]]);
  for (const id in world.actors) {
    if (id !== viewer && world.actors[id].fate?.state === "grave")
      field[4 + starReading(world, id).house]++;
  }
  return field;
}
