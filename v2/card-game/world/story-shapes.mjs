import { earnedTrust, hostileByNature } from "./company.mjs";
import { entityTierOf } from "./ecosystem.mjs";
import table from "./story-shapes.json" with { type: "json" };

export const SHAPES = table.shapes;
export const SHAPE_BUDGET = 3;
const SWING = 2, BAND = 512, DAY = 48;
const DIR = { rise: 1, fall: -1 };
const resentment = (s, holder, other) => Math.min(3, (s.motives?.grievances?.[holder] ?? [])
  .filter((g) => g.other === other && !g.repaired && !g.space && s.turn - (g.lastTouched ?? g.turn) < 24)
  .reduce((n, g) => n + g.weight, 0));
export const shapeOf = (id) => SHAPES[table.holders[id]] ?? null;

export function shapePhase(s, id) {
  const shape = shapeOf(id);
  return shape ? (shape[s.shapes?.[id]?.phase ?? 0] ?? null) : null;
}

export function fortune(s, id) {
  const a = s.actors?.[id];
  if (!a) return 0;
  let up = 0, down = 0;
  for (const other of Object.keys(s.actors)) {
    if (other === id) continue;
    up += earnedTrust(s, other, id);
    down += resentment(s, other, id);
  }
  const met = s.turn - (a.metTurn ?? -DAY) < DAY ? 1 : 0;
  const cursed = 2 * Object.keys(a.curses ?? {}).length + (a.doom ? 2 : 0);
  return Math.min(6, up) - Math.min(6, down) + entityTierOf(s, id) + met - cursed - (s.defeats?.[id] ?? 0);
}

export function shapeBeat(s, id) {
  const shape = shapeOf(id);
  if (!shape || s.actors?.[id]?.fate) return;
  const f = fortune(s, id), st = s.shapes?.[id] ?? { phase: 0, base: f, beats: 0 };
  const phase = shape[st.phase];
  if (!phase) return;
  const beats = st.beats + 1, swing = f - st.base, dir = DIR[phase];
  const turned = dir ? swing * dir >= SWING : phase === "overreach" && Math.abs(swing) >= SWING;
  s.shapes = { ...s.shapes, [id]: beats >= SHAPE_BUDGET || turned ? { phase: st.phase + 1, base: f, beats: 0 } : { ...st, beats } };
}

function lean(s, id, c, selfTier, phase) {
  const a = s.actors[id], t = c.target, person = c.kind === "person", up = c.tier - selfTier;
  const trusted = person && Math.max(a.trust?.[t] ?? 0, s.actors[t]?.trust?.[id] ?? 0) >= 2;
  const mutual = person && s.actors[t]?.want?.target === id;
  const sought = Object.entries(s.actors).some(([o, x]) => o !== id && x.want?.target === t);
  const sore = person && resentment(s, t, id) > 0, danger = person && hostileByNature(t);
  const gain = (up >= 1) + trusted + mutual + (person && sought && !danger);
  const risk = (c.kind === "item" && sought) + (up >= 2) + sore + danger;
  if (phase === "rise") return gain - risk;
  if (phase === "fall") return risk;
  if (phase === "overreach") return gain + risk;
  if (phase === "develop") return gain;
  if (phase === "twist") return Number(Boolean(c.selfNovel && c.worldNovel));
  return Number(!c.selfNovel);
}

export function shapeLean(s, id, selfTier) {
  const phase = shapePhase(s, id);
  return phase ? (c) => lean(s, id, c, selfTier, phase) : null;
}

export function shapeOrder(s, id, scored, selfTier) {
  const leanOf = shapeLean(s, id, selfTier);
  if (!leanOf || scored.length < 2) return;
  const top = scored[0].score, band = Math.max(BAND, Math.abs(top) >> 2);
  const cut = scored.findIndex((x) => top - x.score > band), k = cut < 0 ? scored.length : cut;
  if (k < 2) return;
  const head = scored.slice(0, k).map((x) => ({ x, w: leanOf(x.c) }));
  head.sort((p, q) => q.w - p.w || q.x.score - p.x.score || p.x.tie - q.x.tie);
  head.forEach((h, i) => { scored[i] = h.x; });
}

export function validShapes(s) {
  return s.shapes === undefined || (Boolean(s.shapes) && typeof s.shapes === "object" && !Array.isArray(s.shapes) &&
    Object.values(s.shapes).every((st) => Boolean(st) && typeof st === "object" &&
      Object.keys(st).sort().join() === "base,beats,phase" && Number.isSafeInteger(st.base) &&
      Number.isInteger(st.beats) && st.beats >= 0 && st.beats < SHAPE_BUDGET &&
      Number.isInteger(st.phase) && st.phase >= 0 && st.phase <= 8));
}
