export function questIdeaId(actor, want) {
  const step = want?.step;
  if (step?.verb === "lay")
    return JSON.stringify(["lay", want.target, [...step.items].sort(), Boolean(want.lit), step.finish ?? null]);
  if (step?.verb === "talk" && want.kind === "person")
    return JSON.stringify(["talk", ...[actor, want.target].sort()]);
  if (want?.kind === "item" && typeof want.lit === "boolean" && (!step || step.verb === "give"))
    return JSON.stringify(["hold", step?.to ?? actor, want.target, want.lit]);
  return null;
}

const named = (id) => typeof id === "string" && /^[a-z0-9][a-z0-9_.:-]{0,159}$/iu.test(id);
export function validQuestIdeaId(id) {
  if (typeof id !== "string" || id.length > 4096 || id[0] !== "[") return false;
  let terms;
  try {
    terms = JSON.parse(id);
  } catch {
    return false;
  }
  if (!Array.isArray(terms) || JSON.stringify(terms) !== id) return false;
  const [kind, first, second, lit, finish] = terms;
  if (!named(first)) return false;
  if (kind === "talk") return terms.length === 3 && named(second) && first < second;
  if (typeof lit !== "boolean") return false;
  if (kind === "hold") return terms.length === 4 && named(second);
  return kind === "lay" && terms.length === 5 &&
    Array.isArray(second) && second.length > 0 &&
    second.every((item, i) => named(item) && (!i || second[i - 1] <= item)) &&
    (finish === null || named(finish));
}
