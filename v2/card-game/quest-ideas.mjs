export function questIdeaId(actor, want) {
  const step = want?.step;
  if (step?.verb === "lay")
    return JSON.stringify(["lay", want.target, [...step.items].sort(), Boolean(want.lit), step.finish ?? null]);
  if (step?.verb === "talk" && want.kind === "person")
    return JSON.stringify(["talk", ...[actor, want.target].sort()]);
  if (want?.kind === "item" && !want.tag && (!step || step.verb === "give")) {
    const terms = ["hold", step?.to ?? actor, want.target];
    if (typeof want.lit === "boolean") terms.push(want.lit);
    return JSON.stringify(terms);
  }
  if (want?.kind === "place" && !step && !want.from)
    return JSON.stringify(["visit", actor, want.target]);
  if (step?.verb === "bring" && step.at && !step.to) {
    if (want.kind === "person") return JSON.stringify(["visit", want.target, step.at]);
    if (want.kind === "item" && want.lit === undefined)
      return JSON.stringify(["carry", actor, want.target, step.at]);
  }
  return null;
}

function witnessedOutcome(want, ideaId, event, layItemCopies, hands) {
  if (want.kind === "item" && want.step?.verb === "bring") {
    const { actorId, fromLocationId, locationId, destinationId, verb, accepted, items } = event;
    return event.kind === "action" && !event.generated && fromLocationId && fromLocationId !== locationId && accepted !== false &&
      (verb === "move" || (verb === "accompany" && accepted === true && destinationId === locationId)) &&
      ideaId === JSON.stringify(["carry", actorId, want.target, locationId]) &&
      hands?.[want.target] === actorId && items?.some(item => item.id === want.target && item.holder === actorId);
  }
  if (want.step?.verb === "lay")
    return event.verb === "drop" && event.locationId === want.target &&
      want.step.items.some((item) => layItemCopies(want, item).includes(event.itemId));
  if (want.step?.verb === "talk")
    return event.verb === "talk" && questIdeaId(event.actorId, {
      kind: "person", target: event.targetId, step: { verb: "talk" },
    }) === ideaId;
  if (event.verb === "accompany" && event.accepted)
    return ideaId === JSON.stringify(["visit", event.targetId, event.destinationId]);
  return (event.verb === "give" || event.verb === "trade") && event.accepted === true &&
    questIdeaId(event.targetId, { kind: "item", target: event.itemId, lit: want.lit }) === ideaId;
}

export function witnessedQuestIdeas(met, event, layItemCopies, hands) {
  const ideas = new Set();
  for (const { actorId, want } of met) {
    const id = questIdeaId(actorId, want);
    if (id && witnessedOutcome(want, id, event, layItemCopies, hands)) ideas.add(id);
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
  if (kind === "visit") return terms.length === 3 && named(second);
  if (kind === "carry") return terms.length === 4 && named(second) && named(terms[3]);
  if (kind === "hold") return named(second) &&
    (terms.length === 3 || (terms.length === 4 && typeof lit === "boolean"));
  if (typeof lit !== "boolean") return false;
  return kind === "lay" && terms.length === 5 &&
    Array.isArray(second) && second.length >= 1 && second.length <= 3 &&
    second.every((item, i) => named(item) && (!i || second[i - 1] < item)) &&
    (finish === null || named(finish));
}
