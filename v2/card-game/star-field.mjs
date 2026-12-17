import { houseOf, starReading } from "./world/astrology.mjs";
import { spiritOfferingCount } from "./world/spirit-offerings.mjs";

const phase = { living: 0, doomed: 1, shade: 2, grave: 3 };
const light = (s, id) => Number(s.actors[id].fate?.state === "grave") + spiritOfferingCount(s, id);

export function starField(world, viewer) {
  const field = new Float32Array(8);
  field[0] = -1;
  if (!world?.actors?.[viewer]) return field;
  const { house, progress, state } = starReading(world, viewer);
  field.set([house, progress, light(world, viewer), phase[state]]);
  for (const id in world.actors) {
    if (id !== viewer && world.actors[id].fate)
      field[4 + houseOf(world, id)] += light(world, id) || .25;
  }
  return field;
}
