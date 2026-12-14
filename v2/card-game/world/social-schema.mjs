export const FACTION_BRAIN_IDS = ["natural", "crowned", "uncrowned"];
export const SOCIAL_ACTIONS = ["ask", "trade", "accompany", "give", "talk", "wait"];
export const SOCIAL_FEATURES = [
  ...SOCIAL_ACTIONS, "escortGoal", "selected", "alreadyTalking", "recentRefusal",
  "recentReverse", "repeatedExchange", "goalProgress", "deliveryCost",
  "samples", "local", "estimate", "lastFailure", "turnsSinceAttempt",
  "offeredForWant", "targetHere", "heldCount", "ownTrust", "paymentValue", "goalValue", "bias",
];
export const CURRICULUM_FEATURES = [
  ...SOCIAL_FEATURES,
  "delivery", "recipientHere", "priorAttempt", "attemptAge", "interveningTrial",
  "changedIntent", "lastReward", "lastApproach", "priorContact",
];
export const V7_FEATURES = [
  ...CURRICULUM_FEATURES, ...FACTION_BRAIN_IDS,
  "reciprocalAsk", "claimants", "paymentClaimants", "knownPayment", "knownDestination", "recentRefusals",
];
export const FEATURES_V8 = [
  ...V7_FEATURES, "tradeKnownPayment", "giveKnownPayment", "tradeOtherWhenKnown", "askHighValueCold",
];
export const defaultRankerSlot = { factory: null };
export function registerDefaultPlanRanker(factory) {
  defaultRankerSlot.factory = factory || null;
}
export const defaultDesireRankerSlot = { factory: null };
export function registerDefaultDesireRanker(factory) {
  defaultDesireRankerSlot.factory = factory || null;
}
