// A card offers a question about a play. It grants no action or reward.
const reasons = {
  Cups: "Trust & belonging",
  Coins: "Objects & care",
  Batons: "Travel & discovery",
  Swords: "Truth & choices",
};

const rows = [
  ["Ace", "Begin", {
    Cups: "Who here might like to talk?",
    Coins: "What could I pick up for someone else?",
    Batons: "Where does that path lead?",
    Swords: "Whose account could I hear first?",
  }],
  ["Two", "Bond", {
    Cups: "Whose request can I take on?",
    Coins: "What would make this a fair trade?",
    Batons: "Who might walk the next stretch with me?",
    Swords: "If only one can go first, who should it be?",
  }],
  ["Three", "Together", {
    Cups: "Who could I bring together for a talk?",
    Coins: "Could I set this down for both of them?",
    Batons: "How far can we travel together?",
    Swords: "Who else was there?",
  }],
  ["Four", "Shelter", {
    Cups: "Who could I meet by the hearth?",
    Coins: "What would keep the hearth alight?",
    Batons: "Where could I stop for the night?",
    Swords: "Who gets a say in giving shelter?",
  }],
  ["Five", "Loss", {
    Cups: "Where might I find a friend I miss?",
    Coins: "What else could serve in its place?",
    Batons: "Is there another way around?",
    Swords: "Who would still vouch for me?",
  }],
  ["Six", "Return", {
    Cups: "Who would I like to see again?",
    Coins: "Where could I take this back?",
    Batons: "What might I notice on the way back?",
    Swords: "Would I choose the same way again?",
  }],
  ["Seven", "Search", {
    Cups: "Who might know where my friend went?",
    Coins: "Where did I last see it?",
    Batons: "Which turn have I yet to try?",
    Swords: "How could I check what I heard?",
  }],
  ["Eight", "Practice", {
    Cups: "Is it a good time to talk again?",
    Coins: "What do I still need to make it?",
    Batons: "Could I find my way by lamplight?",
    Swords: "What would I change before asking again?",
  }],
  ["Nine", "Vigil", {
    Cups: "Shall I stay until they wake?",
    Coins: "What should I hold on to for someone?",
    Batons: "Is the crossing worth waiting for?",
    Swords: "Can this choice wait until morning?",
  }],
  ["Ten", "Community", {
    Cups: "Who could I bring to join the others?",
    Coins: "What could I add to the table?",
    Batons: "Who else could use this crossing?",
    Swords: "Shall I stay to hear what they decide?",
  }],
  ["Page", "News", {
    Cups: "What might they ask of me?",
    Coins: "Who could use what I’m carrying?",
    Batons: "Who could tell me the way?",
    Swords: "How would someone else tell it?",
  }],
  ["Knight", "Escort", {
    Cups: "Who might like company on the way home?",
    Coins: "Whose hands should this gift reach?",
    Batons: "Can I show someone the way across?",
    Swords: "Who could I bring to speak for themselves?",
  }],
  ["Queen", "Care", {
    Cups: "What could I offer to make amends?",
    Coins: "What’s missing that I could put back?",
    Batons: "Who could I help reach shelter?",
    Swords: "Have I heard both sides?",
  }],
  ["King", "Stewardship", {
    Cups: "Where could we all meet?",
    Coins: "How could we share what’s left?",
    Batons: "Which road could I open for everyone?",
    Swords: "What would be fair to everyone involved?",
  }],
];

export const MINOR_SUITS = Object.freeze(Object.keys(reasons));
export const MINOR_RANKS = Object.freeze(rows.map(([rank]) => rank));
export const MINOR_ARCANA = Object.freeze(rows.flatMap(([rank, beat, prompts]) =>
  MINOR_SUITS.map(suit => Object.freeze({
    id: `${rank}-of-${suit}`.toLowerCase(),
    suit, rank, beat, reason: reasons[suit], prompt: prompts[suit], title: `${rank} of ${suit}`,
  })),
));

export function minorCard(suit, rank) {
  return MINOR_ARCANA.find(card => card.suit === suit && card.rank === rank) ?? null;
}
