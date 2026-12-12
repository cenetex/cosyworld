// Social choices are evaluated in reward units. Learning stays in the actor's trial history.
export const SOCIAL_FORMAT = "cw-social-prior-v5";
export const SOCIAL_HIDDEN = 24;
export const SOCIAL_ACTIONS = ["ask", "trade", "accompany", "give", "talk", "wait"];
export const SOCIAL_FEATURES = [
  ...SOCIAL_ACTIONS, "escortGoal", "selected", "alreadyTalking", "recentRefusal",
  "recentReverse", "repeatedExchange", "goalProgress", "deliveryCost",
  "samples", "local", "estimate", "lastFailure", "turnsSinceAttempt",
  "offeredForWant", "targetHere", "heldCount",
];
