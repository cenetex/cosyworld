import { clamp, smooth } from "./math.mjs";
import { berth } from "./landscape/gangplank.mjs";

const lasts = { out: 4600, sea: 2600, in: 5000 };
const mooring = terrain => terrain?.neighbors.find(n => n.route.link?.form === "gangway");

export function voyageFor({ id, sea, terrain }, now, reduced) {
  if (reduced || id !== now.id || sea === undefined || now.sea === undefined || sea === now.sea) return null;
  if (!now.sea) return { kind: "in", dock: now.dock };
  return { kind: mooring(terrain) ? "out" : "sea", dock: now.dock };
}

// While she casts off the scene still shows the harbour she is leaving.
export function atBerth(input, { kind, dock }) {
  if (kind !== "out") return input;
  const { id, world } = input;
  const ship = { ...world.transports[id], phase: "docked", dock, destination: null };
  return { ...input, world: { ...world, transports: { ...world.transports, [id]: ship } } };
}

export const landfall = (voyage, terrain) => voyage?.kind === "in" && !mooring(terrain) ? null : voyage;

export function filmVoyage({ kind, dock, start, skip }, ship, now) {
  const t = skip ? 1 : clamp((now - start) / lasts[kind]);
  if (kind === "sea") {
    const s = 1 - smooth(t);
    return { done: t === 1, drift: [0, 0, 0], plank: 1, rest: 1 - s,
      camera: ([x, y, z, yaw, ...rest]) => [x - 3.4 * s, y + 1.1 * s, z + 4.6 * s, yaw + .22 * s, ...rest] };
  }
  const out = kind === "out";
  const s = out ? clamp((t - .14) / .86) ** 2 : (1 - clamp(t / .84)) ** 2;
  const { fairway, beside = .3 } = berth(ship, dock);
  const [x, z] = fairway.map(n => n * s);
  return {
    done: t === 1,
    drift: [x, 0, z],
    rest: 1 - Math.sqrt(s),
    plank: out ? 1 - smooth(clamp(t / .16)) : smooth(clamp((t - .84) / .16)),
    camera: ([a, b, c, yaw, ...rest]) =>
      [a + beside * x, b + 1.9 * s, c + .3 * z + 1.2 * s, yaw + .8 * Math.atan2((1 - beside) * x, 5 + 1.2 * s - .7 * z), ...rest],
  };
}
