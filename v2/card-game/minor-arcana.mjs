import { LEVEL_CAP, levelTier } from "./level-tiers.mjs";

const costs = [1, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73];

const thresholds = [0];
for (const cost of costs) thresholds.push(thresholds.at(-1) + cost);
export const copiesForLevel = level => thresholds[level];

export function minorProgress(copies) {
  let level = 0, progress = copies;
  while (level < LEVEL_CAP && progress >= costs[level]) {
    progress -= costs[level];
    level++;
  }
  const needed = costs[level] ?? 0;
  return { copies, level, tier: levelTier(level), progress: needed ? progress : 0, needed };
}

const suits = {
  Moth: { plural: "Moths", reason: "Intention" },
  Lamp: { plural: "Lamps", reason: "Experience" },
  Scarf: { plural: "Scarves", reason: "Relationships" },
  Bell: { plural: "Bells", reason: "Expression" },
};

const rows = [
  ["Ace", "Begin", {
    Moth: "Where does that path lead?",
    Lamp: "What could I pick up for someone else?",
    Scarf: "Who here might like to talk?",
    Bell: "Whose account could I hear first?",
  }],
  ["Two", "Bond", {
    Moth: "Who might walk the next stretch with me?",
    Lamp: "What would make this a fair trade?",
    Scarf: "Whose request can I take on?",
    Bell: "If only one can go first, who should it be?",
  }],
  ["Three", "Together", {
    Moth: "How far can we travel together?",
    Lamp: "Could I set this down for both of them?",
    Scarf: "Who could I bring together for a talk?",
    Bell: "Who else was there?",
  }],
  ["Four", "Shelter", {
    Moth: "Where could I stop for the night?",
    Lamp: "What would keep the hearth alight?",
    Scarf: "Who could I meet by the hearth?",
    Bell: "Who gets a say in giving shelter?",
  }],
  ["Five", "Loss", {
    Moth: "Is there another way around?",
    Lamp: "What else could serve in its place?",
    Scarf: "Where might I find a friend I miss?",
    Bell: "Who would still vouch for me?",
  }],
  ["Six", "Return", {
    Moth: "What might I notice on the way back?",
    Lamp: "Where could I take this back?",
    Scarf: "Who would I like to see again?",
    Bell: "Would I choose the same way again?",
  }],
  ["Seven", "Search", {
    Moth: "Which turn have I yet to try?",
    Lamp: "Where did I last see it?",
    Scarf: "Who might know where my friend went?",
    Bell: "How could I check what I heard?",
  }],
  ["Eight", "Practice", {
    Moth: "Could I find my way by lamplight?",
    Lamp: "What do I still need to make it?",
    Scarf: "Is it a good time to talk again?",
    Bell: "What would I change before asking again?",
  }],
  ["Nine", "Vigil", {
    Moth: "Is the crossing worth waiting for?",
    Lamp: "What should I hold on to for someone?",
    Scarf: "Shall I stay until they wake?",
    Bell: "Can this choice wait until morning?",
  }],
  ["Ten", "Community", {
    Moth: "Who else could use this crossing?",
    Lamp: "What could I add to the table?",
    Scarf: "Who could I bring to join the others?",
    Bell: "Shall I stay to hear what they decide?",
  }],
  ["Page", "News", {
    Moth: "Who could tell me the way?",
    Lamp: "Who could use what I’m carrying?",
    Scarf: "What might they ask of me?",
    Bell: "How would someone else tell it?",
  }],
  ["Knight", "Escort", {
    Moth: "Can I show someone the way across?",
    Lamp: "Whose hands should this gift reach?",
    Scarf: "Who might like company on the way home?",
    Bell: "Who could I bring to speak for themselves?",
  }],
  ["Queen", "Care", {
    Moth: "Who could I help reach shelter?",
    Lamp: "What’s missing that I could put back?",
    Scarf: "What could I offer to make amends?",
    Bell: "Have I heard both sides?",
  }],
  ["King", "Stewardship", {
    Moth: "Which road could I open for everyone?",
    Lamp: "How could we share what’s left?",
    Scarf: "Where could we all meet?",
    Bell: "What would be fair to everyone involved?",
  }],
];

export const MINOR_SUITS = Object.freeze(Object.keys(suits));
export const SUIT_FOR = Object.freeze(Object.fromEntries(MINOR_SUITS.map(suit => [suits[suit].reason, suit])));
export const MINOR_RANKS = Object.freeze(rows.map(([rank]) => rank));
export const MINOR_ARCANA = Object.freeze(rows.flatMap(([rank, beat, prompts]) =>
  MINOR_SUITS.map(suit => Object.freeze({
    id: `${rank}-of-${suits[suit].plural}`.toLowerCase(),
    suit, rank, beat, reason: suits[suit].reason, prompt: prompts[suit], title: `${rank} of ${suits[suit].plural}`,
  })),
));

export function minorCard(suit, rank) {
  return MINOR_ARCANA.find(card => card.suit === suit && card.rank === rank) ?? null;
}
