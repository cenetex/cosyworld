import { smoothStep } from "./surfaces.mjs";

// Places whose way out to a neighbour lies through a gate in the back of the
// stage. The walk goes in through the gate before it turns for the road, so
// an opened gate is the way the traveller actually leaves.
// `x` and `z` place the gate's middle on the stage (a town's own drawing is
// scaled and set back on its stage, so its gate moves with it).
// Each gate opens onto the one route its place's open backdrop names.
const gates = new Map([
  ["greek-eleusis-lower-precinct", { z: -3.24, to: new Set(["greek-road-descent"]) }],
  ["greek-north-gate", { z: -3.8, to: new Set(["greek-city-road-fork"]) }],
  ["greek-mycenae-palace", { x: .6, z: -7.34, to: new Set(["greek-argive-jury"]),
    stands: [[-8, 8, -9.8, -5.3], [-4.8, -4, -4.4, -3.6]] }],
  ["greek-troy", { z: -3.06, to: new Set(["greek-trojan-camp"]) }],
  // Corinth lies far to the east, so the walk out of the shrine's gate bends
  // gently onto the Corinth road well clear of the stage (`join` units on).
  ["greek-argos-sanctuary", { x: -.52, z: -3.91 - 1.07, join: 14, to: new Set(["greek-road-argos-corinth"]) }],
]);

export function gateway(from, to) {
  const out = gates.get(from), into = gates.get(to);
  if (out?.to.has(to)) return { place: from, ...out };
  if (into?.to.has(from)) return { place: to, ...into };
}

// A Willows set is drawn round its own walk: the tent, fire, canoe, trees and
// reeds on both sides of the lane stay, and only the lane itself is cleared.
const island = [[-7.5, 7.5, -6, -.35], [-7.5, 7.5, .35, 4]];
const posts = new Map([["greek-corinth", [[.6, 8, -11.6, -1.6], [10, 22, -19, -11.5], [-13, -8, -18, -13], [-8.6, -4, -6.6, -2.8]]],
  ["greek-pagasae", [[1.2, 7, -7.5, -3.7]]],
  ...["landing", "camp", "thicket", "bank"].map(place => ["willows-" + place, island])]);
export const standing = id => gates.get(id)?.stands ?? posts.get(id) ?? [];

// The walk between standing point `stand` at the gated place and `far` at the
// other place, given the gated stage's own origin. Returned from `stand` to `far`.
export function throughGate(stand, far, origin, { x: across = 0, z: depth, join: reach = 6 }, road) {
  const x = origin[0] + across, z = origin[2], y = stand[1];
  // Straight on through the gate until the camera behind is through it too, then turn.
  const gate = z + depth, beyond = gate - 6.5;
  const points = [stand];
  const line = (to, n) => {
    const from = points.at(-1);
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = smoothStep(t);
      points.push([from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t]);
    }
  };
  const curve = (a, c1, c2, d, n) => {
    for (let i = 1; i <= n; i++) {
      const t = i / n, s = 1 - t;
      const at = k => s ** 3 * a[k] + 3 * s * s * t * c1[k] + 3 * s * t * t * c2[k] + t ** 3 * d[k];
      points.push([at(0), a[1] + (d[1] - a[1]) * smoothStep(t), at(2)]);
    }
  };
  line([x, y, z - 1.1], 5);
  line([x, y, gate], 4);
  // A place that lies straight behind the gate is walked into, with no road round.
  if (Math.abs(far[0] - x) < 4 && far[2] < gate - 4) {
    line([x, y, gate - 2.5], 3);
    line(far, Math.max(6, Math.round((gate - 2.5 - far[2]) * 1.4)));
    return points;
  }
  line([x, y, beyond], 8);
  // Out beyond the wall, swing out past the end of the stage, so the building
  // never stands between the camera and the traveller, then rejoin the road
  // the walk would otherwise have taken, `road`, from the gated place to `far`.
  const side = Math.sign(far[0] - x) || 1;
  const clear = [x + side * 7.4, y, beyond - 1.6];
  curve(points.at(-1), [x, y, beyond - 2.4], [clear[0] - side * 3, y, clear[2]], clear, 12);
  let join = road.findIndex(p => (p[0] - clear[0]) * side > reach);
  if (join < 0) join = road.length - 1;
  const meet = road[join], next = road[Math.min(join + 1, road.length - 1)];
  const heading = Math.hypot(next[0] - meet[0], next[2] - meet[2]) || 1;
  const n = Math.max(10, Math.round(Math.hypot(meet[0] - clear[0], meet[2] - clear[2]) * 1.4));
  curve(clear, [clear[0] + side * 3, y, clear[2]],
    [meet[0] - 3 * (next[0] - meet[0]) / heading, meet[1], meet[2] - 3 * (next[2] - meet[2]) / heading], meet, n);
  for (const p of road.slice(join + 1)) points.push([...p]);
  return points;
}

// A place whose gate leads out of the back of its stage.
export const gatedPlace = id => gates.has(id);
