import { locationWeather, transports } from "./rules.mjs";
import { soundJitter, voice } from "./combat-sfx.mjs";

const ships = new Map(Object.entries(transports).map(([id, t]) => [t.place, id]));
const stone = new Set(["court", "shelter", "underground", "coast"]);

function footing(world, from, to) {
  if (ships.has(from) || ships.has(to)) return "gangway";
  if ((from === "attic" && to === "pond") || (from === "pond" && to === "attic")) return "mirror";
  if (to === "station" || to === "behind-station" || to === "loft") return "wood";
  return stone.has(locationWeather(world, to)?.exposure) ? "stone" : "trail";
}

export function journeyTracker() {
  let last;
  return (world, actor, scope) => {
    const place = world.actors[actor]?.place;
    const ship = world.transports?.[ships.get(place)];
    const { turn, eventSeq: seq } = world;
    const prev = last;
    last = { turn, seq, place, phase: ship?.phase, actor, scope, seed: world.run?.seed };
    if (!prev || prev.scope !== scope || prev.actor !== actor || prev.seed !== last.seed ||
        !place || !prev.place || turn !== prev.turn + 1 || seq <= prev.seq) return null;
    if (place === prev.place) {
      if (ship?.since !== turn) return null;
      if (ship.phase === "sea" && prev.phase !== "sea") return "cast-off";
      if (prev.phase === "sea" && ship.phase === "arrived") return "dock";
      return null;
    }
    for (let i = world.log.length - 1; i >= 0 && world.log[i].seq > prev.seq; i--) {
      const e = world.log[i];
      if (e.generated || e.turn !== turn || e.kind !== "action" || e.actorId !== actor ||
          e.fromLocationId !== prev.place || e.locationId !== place || e.accepted === false) continue;
      if (e.verb === "move" || e.verb === "expedition" || (e.verb === "accompany" && e.accepted))
        return footing(world, prev.place, place);
    }
    return null;
  };
}

const board = [
  ["tone", "sine", 168, 114, .28, .006, .22],
  ["tone", "sine", 405, 362, .095, .003, .1],
  ["noise", "bandpass", 1700, 680, .28, .003, .07, .8],
];
const steps = {
  wood: board, gangway: board,
  trail: [
    ["noise", "bandpass", 1260, 380, .38, .013, .22, .54],
    ["noise", "highpass", 3200, 5500, .065, .034, .135],
  ],
  stone: [
    ["tone", "sine", 256, 103, .23, .003, .115],
    ["noise", "bandpass", 2900, 1470, .34, .002, .09, 1.1],
  ],
};
const wash = ["noise", "lowpass", 540, 1830, .32, .14, .32, .68];

export function playJourney(context, out, cue, random) {
  const layer = (delay, ...specs) => {
    const jitter = soundJitter(random);
    for (const spec of specs) voice(context, out, context.currentTime + delay, jitter, spec);
  };
  if (steps[cue]) {
    layer(.08, ...steps[cue]);
    layer(.37 + random() * .045, ...steps[cue]);
    if (cue === "gangway") layer(.26, wash);
  } else if (cue === "mirror") {
    layer(.04, ["tone", "sine", 780, 798, .085, .05, .52]);
    layer(.14, ["tone", "sine", 1200, 1170, .05, .07, .58], wash);
  } else if (cue === "cast-off") {
    layer(.02, ["noise", "bandpass", 330, 960, .34, .054, .17, 6]);
    layer(.15, ["noise", "bandpass", 810, 330, .26, .068, .23, 8]);
    layer(.22, wash);
    layer(.41, ["noise", "lowpass", 1880, 340, .29, .08, .36, .64]);
  } else if (cue === "dock") {
    layer(.02, wash);
    layer(.19, ["tone", "sine", 142, 68, .3, .012, .31],
      ["noise", "bandpass", 740, 290, .4, .022, .26, 1.6]);
  }
}
