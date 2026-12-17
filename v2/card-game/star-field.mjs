import { bearers, houseOf, starReading } from "./world/astrology.mjs";
import { spiritOfferingCount } from "./world/spirit-offerings.mjs";

const phase = { living: 0, doomed: 1, shade: 2, grave: 3 };
const light = (s, id) => Number(s.actors[id].fate?.state === "grave") + spiritOfferingCount(s, id);

export function starField(world, viewer) {
  const order = bearers(world ?? {});
  const field = new Float32Array(4 + 4 * order.length);
  field[0] = -1;
  if (!world?.actors?.[viewer]) return field;
  const { house, progress, state } = starReading(world, viewer, order);
  field.set([house, progress, light(world, viewer), phase[state]]);
  for (const id in world.actors) {
    if (id === viewer) continue;
    const player = order.indexOf(id);
    if (player >= 0) {
      const other = starReading(world, id, order);
      field.set([other.progress, light(world, id), phase[other.state] + 1], 5 + 4 * player);
    } else if (world.actors[id].fate) {
      field[4 + 4 * houseOf(world, id, order)] += light(world, id) || .25;
    }
  }
  return field;
}
