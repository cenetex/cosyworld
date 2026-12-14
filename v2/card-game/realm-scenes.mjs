import { realmPlaces, roomCamera, passage, joinSites } from "./realm-routes.mjs";
import { scenes, sceneLink, shorePlace } from "./shore-scenes.mjs";
import { backdrop } from "./scene.mjs";
import { places } from "./rules.mjs";

// A room is a local coordinate frame. Resident placement and the walking
// camera use the same grade as the room builder, in metres.
const rooms = {
  id: "realm",
  streamed: true,
  mark(id) {
    return { x: id === "vale" ? -.9 : id === "keeper" ? .22 : 1.34, y: .65, z: 0, heading: 0, length: 0 };
  },
  camera(shot, w, h, floor) {
    return roomCamera(this.mark("vale"), w, h, floor);
  },
  describe({ id, world, painting, night, lamp, oak }) {
    return {
      seed: world?.run?.seed ?? 143, id, painting, night, lit: lamp, oak,
      scenery: world?.elysiumCoordinates?.[id]?.scenery,
      lights: [], materials: {},
    };
  },
};
const cells = new Map([...realmPlaces].map(id => [id, { id, region: rooms, leg: 0, u: 0 }]));

export function realmSite(input) {
  const { id, painting, world, blocked, overlay } = input;
  if (blocked || !realmPlaces.has(id)) return null;
  if (id !== "forest-cottage" && shorePlace(input)) return scenes.get(id);
  if (overlay || input.upgrade || input.resident || input.rites) return null;
  if (scenes.has(id) && id !== "forest-cottage" &&
    !scenes.get(id).region.available?.(input) && scenes.get(id).region.available) return null;
  if (painting !== "./" + places[id].backdrop && painting !== backdrop(id, world)) return null;
  return cells.get(id);
}

export const isCompany = site => site?.region.streamed || site?.region.pack === "greek-drama";
export function crossing(previous, site, move, reduced) {
  if (!previous || reduced || !move) return false;
  const local = previous.region === site.region && !site.region.streamed && sceneLink(previous.id, site.id);
  const route = !local && joinSites(previous.site, site);
  if (!local && !route) return false;
  return {
    ...(local || {leg:0, reverse:false, route, source:previous.local}),
    companion: move.verb === "accompany" ? move.targetId : null,
    from: new Set(previous.actors.map(({id}) => id)),
  };
}

export function offeredRoute(id, selected, closed, actions) {
  if (selected.some(closed)) return null;
  const action = actions().actions[0];
  const target = action?.kind === "move" ? action.target :
    action?.kind === "accompany" && action.accepted !== false ? action.destination : null;
  return target && !closed(target) && passage(id, target) ? target : null;
}
