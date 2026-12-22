import { packPlaces } from "../pack-registry.mjs";
export const ACADEMY = "greek-academy";
export const academyRooms = [
  "porch",
  "court",
  "walk",
  "workshop",
  "gallery",
].map((room) => `${ACADEMY}-${room}`);
export const academyHomes = {
  wittgenstein: academyRooms[3],
  baudrillard: academyRooms[4],
};
export const academyRoom = (place) => academyRooms.includes(place);
export const academyDoor = (id) => {
  const ends = packPlaces[id]?.road;
  return ends?.every(academyRoom) ? academyRooms.findLast((room) => ends.includes(room)) : id;
};
export const academyOpen = (world, place) =>
  academyRoom(place) &&
  Boolean(world.academy?.[academyRooms.indexOf(place)]?.opened);
