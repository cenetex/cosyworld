// A seeded number from the run seed and a key (FNV-1a), never Math.random,
// so the browser and the shared server roll alike and journals replay.
export function runHash(s, key) {
  let h = 2166136261;
  for (const ch of `${s.run?.seed ?? 0}:${key}`)
    h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
