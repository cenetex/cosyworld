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

function witnessedOutcome(want, ideaId, event, layItemCopies) {
  if (want.step?.verb === "lay")
    return event.verb === "drop" && event.locationId === want.target &&
      want.step.items.some((item) => layItemCopies(want, item).includes(event.itemId));
  if (want.step?.verb === "talk")
    return event.verb === "talk" && questIdeaId(event.actorId, {
      kind: "person", target: event.targetId, step: { verb: "talk" },
    }) === ideaId;
  return (event.verb === "give" || event.verb === "trade") && event.accepted === true &&
    questIdeaId(event.targetId, { kind: "item", target: event.itemId, lit: want.lit }) === ideaId;
}

export function witnessedQuestIdeas(met, event, layItemCopies) {
  const ideas = new Set();
  for (const { actorId, want } of met) {
    const id = questIdeaId(actorId, want);
    if (id && witnessedOutcome(want, id, event, layItemCopies)) ideas.add(id);
  }
  return [...ideas].sort();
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
    Array.isArray(second) && second.length >= 1 && second.length <= 3 &&
    second.every((item, i) => named(item) && (!i || second[i - 1] < item)) &&
    (finish === null || named(finish));
}
