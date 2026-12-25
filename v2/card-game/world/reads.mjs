let scope = null;
export function withReads(read) {
  if (scope) return read();
  scope = new WeakMap();
  try {
    return read();
  } finally {
    scope = null;
  }
}
export function withoutReads(read) {
  const outer = scope;
  scope = null;
  try {
    return read();
  } finally {
    scope = outer;
  }
}
export function forgetReads(world) {
  scope?.delete(world);
}
export function factOf(world, kind, key, read) {
  if (!scope || !world) return read();
  let facts = scope.get(world);
  if (!facts) scope.set(world, (facts = new Map()));
  let kept = facts.get(kind);
  if (!kept) facts.set(kind, (kept = new Map()));
  let fact = kept.get(key);
  if (fact === undefined) kept.set(key, (fact = read()));
  return fact;
}
