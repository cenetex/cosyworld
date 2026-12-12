import { minorCard } from "../minor-arcana.mjs";

export function minorForWant(want, context = {}) {
  if (context.knownGoal === false || typeof want?.target !== "string" || !want.target) return null;
  const { kind, step } = want, verb = step?.verb;
  const { phase, contested, shared, shelter, publicHearing, responseSuit } = context;
  if (phase === "rest") return kind === "place" ? minorCard("Moth", "Four") : null;
  if (phase === "personal") {
    if (kind === "place" && !step) return minorCard("Moth", "Six");
    if (kind === "item" && verb === "bring" && step.at) return minorCard("Lamp", "Six");
    if (kind === "person" && verb === "meet" && step.at) return minorCard("Scarf", "Six");
    return null;
  }

  if (kind === "item") {
    if (contested && (!step || verb === "give")) return minorCard("Bell", "Two");
    if (responseSuit === "Lamp" && (!step || verb === "give")) return minorCard("Lamp", "Five");
    if (!step) return minorCard("Lamp", "Ace");
    if (verb === "find") return minorCard("Lamp", "Seven");
    if (verb === "give" && step.to) {
      const requested = context.kind === "avatar" && context.source === step.to;
      return requested ? minorCard("Scarf", "Two") : minorCard("Lamp", "Knight");
    }
    if (verb === "bring" && step.at)
      return minorCard("Lamp", step.to ? "Knight" : "Six");
    if (verb === "eat") return step.with ? minorCard("Scarf", "Three") : minorCard("Lamp", "Ten");
    if (verb === "trade") return minorCard("Lamp", "Two");
    if (verb === "keep") return minorCard("Lamp", "Nine");
  }

  if (kind === "place") {
    if (verb === "lay" && Array.isArray(step.items) && step.items.length) {
      if (contested) return minorCard("Bell", "Two");
      if (shared) return minorCard("Lamp", "Three");
      if (shelter) return minorCard("Lamp", "Four");
      if (step.finish || step.items.length > 1) return minorCard("Lamp", "Ten");
      return minorCard("Lamp", "Queen");
    }
    if (verb === "call" && step.crossing) return minorCard("Moth", "Ten");
    if (verb === "rest" || (!step && shelter)) return minorCard("Moth", "Four");
    if (!step && responseSuit === "Moth") return minorCard("Moth", "Seven");
    if (!step) return minorCard("Moth", context.kind === "route" ? "Six" : "Ace");
  }

  if (kind === "person") {
    if (!step || verb === "talk" || (verb === "bring" && step.to)) {
      if (responseSuit === "Scarf") return minorCard("Scarf", "Queen");
      if (responseSuit === "Bell" || context.followUp) return minorCard("Bell", "Page");
    }
    if (verb === "bring" && (step.at || step.to)) {
      if (publicHearing) return minorCard("Bell", "Knight");
      if (step.at) {
        if (shelter) return minorCard("Moth", "Queen");
        return minorCard("Moth", responseSuit === "Moth" ? "Seven" : "Knight");
      }
      return minorCard("Scarf", context.source === want.target ? "Knight" : "Three");
    }
    if (verb === "meet") return minorCard("Scarf", shelter ? "Four" : "Three");
    if (verb === "talk") return minorCard("Scarf", "Page");
    if (!step) return minorCard("Scarf", "Ace");
  }
  return null;
}
