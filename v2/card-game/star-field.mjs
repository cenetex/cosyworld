import { soulPoint } from "./black-pond/ink/constellations.mjs";
import { soulLights } from "./world/soul-shrine.mjs";
import { bearers, starReading } from "./world/astrology.mjs";
import { spiritOfferingCount } from "./world/spirit-offerings.mjs";

export const soulCapacity = 512;
const phase = { living: 0, doomed: 1, shade: 2, grave: 3 };
const light = (s, id) => Number(s.actors[id].fate?.state === "grave") + spiritOfferingCount(s, id);

export function starField(world, viewer) {
  const order = bearers(world ?? {});
  const start = 4 + 4 * order.length;
  const field = new Float32Array(start + soulCapacity);
  const souls = order.map(() => []);
  field[0] = -1;
  if (!world?.actors?.[viewer]) return field;
  const { house, progress, state } = starReading(world, viewer, order);
  field.set([house, progress, light(world, viewer), phase[state]]);
  for (const [player, id] of order.entries()) {
    if (id === viewer || !world.actors[id]) continue;
    const other = starReading(world, id, order);
    field.set([other.progress, light(world, id), phase[other.state] + 1], 5 + 4 * player);
  }
  for (const soul of soulLights(world, order)) souls[soul.house].push(soul.light);
  let offset = 0;
  for (const [i, lights] of souls.entries()) {
    if (!lights.length) continue;
    if (offset + lights.length > soulCapacity) throw new RangeError("Too many souls for the sky");
    field[4 + 4 * i] = offset * 1024 + lights.length;
    for (const [slot, glow] of lights.entries()) {
      field[start + offset++] = soulPoint(i, slot) + ((glow * 4) << 18);
    }
  }
  return field;
}
