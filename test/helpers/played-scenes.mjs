import { fileURLToPath } from "node:url";
import {
  narrativeContext,
  voicesNobody,
} from "../../v2/card-game/narrative.mjs";
import { newWant } from "../../v2/card-game/want.mjs";
import {
  createWorld,
  currentActor,
  legalActions,
  play,
} from "../../v2/card-game/world.mjs";

const act = (world, pick) => {
  const action = legalActions(world).find(pick);
  if (!action) throw new Error("That play is not offered");
  const result = play(world, action, world.revision);
  if (!result.ok) throw new Error(result.error);
  return { action, world: result.state };
};
const scene = (name, { action, world }) => [
  name,
  narrativeContext(world, action),
];

function meeting() {
  const world = createWorld({ seed: 7 });
  for (const id of ["vale", "moth", "keeper"])
    Object.assign(world.actors[id], {
      place: "station",
      want: null,
      metTurn: 0,
    });
  Object.assign(world.actors.vale.trust, { moth: 1, keeper: 1 });
  return world;
}

export function selfWant() {
  const asked = act(meeting(), (a) => a.kind === "ask");
  asked.world.actors.vale.want = newWant("person", "vale", 0);
  return asked;
}

export function shieldedFriend() {
  const { world } = act(
    meeting(),
    (a) => a.kind === "threaten" && a.target === "moth",
  );
  return act(world, (a) => a.kind === "intercept");
}

function everyPlay() {
  const scenes = new Map();
  const world = meeting();
  world.items.lamp.holder = currentActor(world);
  for (const { kind } of legalActions(world))
    if (kind !== "pack" && !scenes.has(kind))
      scenes.set(
        kind,
        act(world, (a) => a.kind === kind),
      );
  return [...scenes];
}

export const playedScenes = () =>
  [
    scene("a want that points at its owner", selfWant()),
    scene("intercept", shieldedFriend()),
    ...everyPlay().map(([kind, played]) => scene(kind, played)),
  ].filter(([, context]) => !voicesNobody(context));

if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log(JSON.stringify(playedScenes()));
