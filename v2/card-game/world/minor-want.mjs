import { minorCard } from "../minor-arcana.mjs";

// Read only the disclosed objective. The same step can serve a different
// purpose after a choice, on a personal return, or during a public hearing.
export function minorForWant(want, context = {}) {
  if (context.knownGoal === false || typeof want?.target !== "string" || !want.target) return null;
  const { kind, step } = want, verb = step?.verb;
  const { phase, contested, shared, shelter, publicHearing, responseSuit } = context;
  if (phase === "rest") return kind === "place" ? minorCard("Batons", "Four") : null;
  if (phase === "personal") {
    if (kind === "place" && !step) return minorCard("Batons", "Six");
    if (kind === "item" && verb === "bring" && step.at) return minorCard("Coins", "Six");
    if (kind === "person" && verb === "meet" && step.at) return minorCard("Cups", "Six");
    return null;
  }

  if (kind === "item") {
    if (contested && (!step || verb === "give")) return minorCard("Swords", "Two");
    if (responseSuit === "Coins" && (!step || verb === "give")) return minorCard("Coins", "Five");
    if (!step) return minorCard("Coins", "Ace");
    if (verb === "find") return minorCard("Coins", "Seven");
    if (verb === "give" && step.to) {
      const requested = context.kind === "avatar" && context.source === step.to;
      return requested ? minorCard("Cups", "Two") : minorCard("Coins", "Knight");
    }
    if (verb === "bring" && step.at)
      return minorCard("Coins", step.to ? "Knight" : "Six");
    if (verb === "eat") return step.with ? minorCard("Cups", "Three") : minorCard("Coins", "Ten");
    if (verb === "trade") return minorCard("Coins", "Two");
    if (verb === "keep") return minorCard("Coins", "Nine");
  }

  if (kind === "place") {
    if (verb === "lay" && Array.isArray(step.items) && step.items.length) {
      // One provision can support competing gifts and a shared placement.
      // The caller distinguishes the decision from the cooperative play.
      if (contested) return minorCard("Swords", "Two");
      if (shared) return minorCard("Coins", "Three");
      if (shelter) return minorCard("Coins", "Four");
      if (step.finish || step.items.length > 1) return minorCard("Coins", "Ten");
      return minorCard("Coins", "Queen");
    }
    if (verb === "call" && step.crossing) return minorCard("Batons", "Ten");
    if (verb === "rest" || (!step && shelter)) return minorCard("Batons", "Four");
    if (!step && responseSuit === "Batons") return minorCard("Batons", "Seven");
    if (!step) return minorCard("Batons", context.kind === "route" ? "Six" : "Ace");
  }

  if (kind === "person") {
    // A resident's Talk can become a Bring-to-person request when offered.
    if (!step || verb === "talk" || (verb === "bring" && step.to)) {
      if (responseSuit === "Cups") return minorCard("Cups", "Queen");
      if (responseSuit === "Swords" || context.followUp) return minorCard("Swords", "Page");
    }
    if (verb === "bring" && (step.at || step.to)) {
      if (publicHearing) return minorCard("Swords", "Knight");
      if (step.at) {
        if (shelter) return minorCard("Batons", "Queen");
        return minorCard("Batons", responseSuit === "Batons" ? "Seven" : "Knight");
      }
      return minorCard("Cups", context.source === want.target ? "Knight" : "Three");
    }
    if (verb === "meet") return minorCard("Cups", shelter ? "Four" : "Three");
    if (verb === "talk") return minorCard("Cups", "Page");
    if (!step) return minorCard("Cups", "Ace");
  }
  return null;
}
