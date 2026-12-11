import cast from "./shared-cast.json" with { type: "json" };

export const humanAvatars = cast.avatars;
export const lamplessPlaces = cast.lampless;
export const humanAvatarIds = humanAvatars.map((a) => a.id);
export const fateAvatars = cast.fates;
export const carriesCurse = (world, id) => {
  const a = world.actors?.[id];
  return fateAvatars.some((f) => f.id === id) &&
    (a?.fateStack?.length > 0 || (a?.want?.kind === "person" && Boolean(world.actors[a.want.target]?.fateQueue?.length)));
};
const avatarById = new Map();
for (const a of humanAvatars)
  if (!avatarById.has(a.id)) avatarById.set(a.id, a);
export const humanAvatar = (id) => avatarById.get(id) || null;
export const currentActor = (world) => world.playerActorId || "vale";
export const controlledByHuman = (world, id) =>
  world.controlledActors ? world.controlledActors.includes(id) : id === "vale";
export const humanPresent = (world, id) =>
  controlledByHuman(world, id) &&
  (!world.presentActors || world.presentActors.includes(id));
export const sharedEnabled = (world) => world.sharedVersion === 1;
// Passkey v2 (#1846): present humans steer their avatars and the rest act as residents.
// `heldActors` keeps the claims for all eight seats.
export function seatActors(world, claimed, present) {
  world.heldActors = [...claimed];
  world.controlledActors = [...present];
  world.presentActors = [...present];
  return world;
}
export const heldByHuman = (world, id) =>
  (world.heldActors || world.controlledActors || ["vale"]).includes(id);
// An avatar living as a resident of a shared world. One still locked for the
// world's creator is absent until someone claims it (#1936).
export const residentAvatar = (world, id) =>
  sharedEnabled(world) &&
  Boolean(humanAvatar(id)) &&
  !controlledByHuman(world, id) &&
  !world.absent?.includes(id);
export const unplayedAvatar = (world, id) =>
  residentAvatar(world, id) &&
  !heldByHuman(world, id) &&
  world.hidden?.actor !== id;
export const awayAvatar = (world, id) =>
  residentAvatar(world, id) &&
  heldByHuman(world, id) &&
  world.hidden?.actor !== id;
export const roomHumanCount = (world, place) =>
  humanAvatarIds.filter(
    (id) => humanPresent(world, id) && world.actors[id]?.place === place,
  ).length;
export const humanRoomAvailable = (world, actor, place, count = 1) =>
  !sharedEnabled(world) ||
  !controlledByHuman(world, actor) ||
  world.actors[actor]?.place === place ||
  roomHumanCount(world, place) + count <= 4;

// The seven visitor homes join the shore away from Vale's pond.
// The hub supplies Vale, the station, attic, pond and lamp.
export const visitors = humanAvatars.filter((a) => a.id !== "vale");
export const humanHomeGates = Object.fromEntries(
  visitors.map((a) => [a.home.id, true]),
);
export const humanHomePack = {
  schemaVersion: 1,
  id: "shared-homes",
  packId: "cosyworld.shared-homes",
  revision: 2,
  name: "Homes beside the shore",
  description:
    "Seven visitors bring their belongings and homes to the existing shore.",
  entry: visitors[0].home.id,
  bridge: {
    id: "shared-homes-shore",
    description: "A visitor's belonging opens the way to their home.",
  },
  choices: [],
  places: Object.fromEntries(
    visitors.map((a) => [
      a.home.id,
      {
        name: a.home.name,
        text: a.home.text,
        persona: a.home.text,
        requires: [{ kind: "shared_world" }],
        exits: [],
        backdrop: a.home.image,
      },
    ]),
  ),
  avatars: Object.fromEntries([
    ...visitors.map((a) => [
      a.id,
      {
        name: a.name,
        text: a.text,
        place: a.home.id,
        home: a.home.id,
        seed: a.seed,
        requires: [{ kind: "shared_world" }],
        portrait: a.image,
        tastes: {
          likes: a.pleasure,
          sore: "Someone deciding for them",
          reason: a.pleasure,
        },
        values: { [a.item.id]: 8 },
      },
    ]),
    ...fateAvatars.map((a) => [
      a.id,
      {
        name: a.name,
        text: a.seed,
        place: a.home,
        home: a.home,
        seed: a.seed,
        ...(a.expression && { expression: a.expression }),
        portrait: a.image,
        tastes: { likes: a.pleasure, sore: "Someone deciding for them", reason: a.pleasure },
      },
    ]),
  ]),
  items: Object.fromEntries(
    visitors.map((a) => [
      a.item.id,
      {
        name: a.item.name,
        text: `${a.item.verb}. ${a.home.entrance.text}`,
        requires: [{ kind: "shared_world" }],
        persona: `${a.item.name}. ${a.item.effect}.`,
        // Keep the local-save seed stable; sharing settles unused items at home.
        holder: a.id,
        art: a.item.image,
      },
    ]),
  ),
  // Each home's door opens at one of its authored places, the world's
  // seeded pick (`doors`, homecoming.mjs), and only for its own belonging.
  crossings: visitors.flatMap((a) =>
    a.home.doors.flatMap((door) => {
      const here = { kind: "home_door", home: a.home.id, place: door };
      return [
        {
          id: `${door}-${a.home.id}`,
          from: door,
          to: a.home.id,
          travelers: "player",
          requires: [
            { kind: "shared_world" },
            here,
            { kind: "item_near", item: a.item.id, place: door },
          ],
          travel: `through ${a.home.entrance.name.toLowerCase()}`,
          scenery: { open: a.home.entrance.text, cardArt: a.home.image },
          // Shown as a shut card at its door in a shared world (rules 133).
          sealed: {},
        },
        {
          id: `${a.home.id}-${door}`,
          from: a.home.id,
          to: door,
          travelers: "player",
          requires: [
            { kind: "shared_world" },
            here,
            { kind: "item_near", item: a.item.id, place: a.home.id },
            {
              kind: "not",
              condition: { kind: "item_at", item: a.item.id, place: a.home.id },
            },
          ],
          travel: "back outside",
        },
      ];
    }),
  ),
};
