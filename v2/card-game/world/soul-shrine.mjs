import { humanAvatars } from "../human-cast.mjs";
import { bearers, houseOf } from "./astrology.mjs";
import { spiritOfferingCount } from "./spirit-offerings.mjs";

const homes = new Map(humanAvatars.map(({ id, home }) => [home.id, id]));

export function soulLights(world, order = bearers(world)) {
  const souls = [];
  for (const id in world.actors) {
    const fate = world.actors[id].fate;
    if (!fate || order.includes(id)) continue;
    const light = (fate.state === "grave" ? 1 : .25) + spiritOfferingCount(world, id);
    souls.push({ id, house: houseOf(world, id, order), light });
  }
  return souls.sort((a, b) =>
    world.actors[a.id].fate.turn - world.actors[b.id].fate.turn || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function shrineLights(world, place) {
  const owner = homes.get(place);
  if (!owner || !world?.actors) return null;
  const order = bearers(world);
  const house = order.indexOf(owner);
  return soulLights(world, order).filter(soul => soul.house === house);
}
