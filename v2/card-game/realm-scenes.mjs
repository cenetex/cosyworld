import { realmPlaces, roomCamera, passage, joinSites } from "./realm-routes.mjs";
import { projectFoot } from "./shore-route.mjs";
import { scenes, sceneLink, shorePlace, valleyJourney } from "./shore-scenes.mjs";
import { backdrop } from "./scene.mjs";
import { places, frontierLayout, voidNumber } from "./rules.mjs";

const rooms = {
  id: "realm",
  streamed: true,
  mark(id) {
    return { x: id === "vale" ? -0.9 : id === "keeper" ? 0.22 : 1.34, y: 0.65, z: 0, heading: 0, length: 0 };
  },
  camera(shot, w, h, floor) {
    return roomCamera(this.mark("vale"), w, h, floor);
  },
  describe({ id, world, painting, night, lamp, oak }) {
    return {
      seed: world?.run?.seed ?? 143,
      id,
      painting,
      night,
      lit: lamp,
      oak,
      scenery: world?.elysiumCoordinates?.[id]?.scenery,
      lights: [],
      materials: {},
    };
  },
};
const chamber = {
  ...rooms,
  mark(id) {
    return { ...rooms.mark(id), ...this.seat(id === "vale" ? 0 : 1) };
  },
  seat(slot) {
    const row = Math.floor(slot / 4);
    const x = [-1.23, 1.23, -.41, .41][slot % 4];
    return { x: x + row * .35, z: slot < 2 ? 0 : -.62 - .94 * row };
  },
  camera(shot, w, h, floor) {
    const lens = rooms.camera(shot, w, h, floor);
    const crown = projectFoot({ x: 0, y: 6.1, z: -6.3 }, lens, w, h, floor);
    const retreat = Math.min(.8, Math.max(0, .065 * h - crown.top) / (.7 * crown.pixels));
    lens[1] += retreat * 1.51 / lens[2];
    lens[2] += retreat;
    return lens;
  },
};
const cells = new Map([...realmPlaces].map((id) => {
  const number = voidNumber(id);
  const region = frontierLayout.numbers.has(number) && ![13, 19, 21].includes(number) ? chamber : rooms;
  return [id, { id, region, leg: 0, u: 0 }];
}));

export function realmSite(input) {
  const { id, painting, world, blocked, overlay } = input;
  if (blocked || !realmPlaces.has(id)) return null;
  if (id !== "forest-cottage" && shorePlace(input)) return scenes.get(id);
  if (overlay || input.upgrade || input.resident) return null;
  if (id === "pond" || !painting) return null;
  if ((!places[id].backdrop || painting !== "./" + places[id].backdrop) && painting !== backdrop(id, world))
    return null;
  return cells.get(id);
}

export const isCompany = (site) => site?.region.streamed || site?.region.pack === "greek-drama";
export function travelEvent(world, actor, from, to) {
  if (!from || from === to) return;
  return world.log.findLast(e =>
    e.turn === world.turn && e.actorId === actor && e.fromLocationId === from && e.locationId === to &&
    (e.verb === "move" || (e.verb === "accompany" && e.accepted) ||
      (e.verb === "expedition" && e.kind === "action" && e.accepted !== false &&
        world.actors[actor]?.place === to && scenes.get(from)?.region.pack === "wilderness" &&
        scenes.get(to)?.region === scenes.get(from).region)));
}

export function crossing(previous, site, move, reduced) {
  if (!previous || reduced || !move) return false;
  const expedition = move.verb === "expedition";
  const local = previous.site.region === site.region && !site.region.streamed &&
    (expedition ? valleyJourney(previous.id, site.id) : sceneLink(previous.id, site.id));
  if (expedition && !local) return false;
  const route = !local && joinSites(previous.site, site, move.actorId === "ada" || move.targetId === "ada");
  if (!local && !route) return false;
  return {
    ...(local || { leg: 0, reverse: false, route, source: previous.local }),
    companion: move.verb === "accompany" ? move.targetId : null,
    from: new Set(previous.actors.map(({ id }) => id)),
  };
}

export function offeredRoute(id, selected, closed, actions) {
  if (!selected.length || selected.some(closed)) return null;
  const action = actions().actions[0];
  const target =
    action?.kind === "move"
      ? action.target
      : action?.kind === "accompany" && action.accepted !== false
        ? action.destination
        : null;
  return target && !closed(target) && passage(id, target) ? target : null;
}
