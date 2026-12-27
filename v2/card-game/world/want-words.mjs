import { consumable } from "../pack-registry.mjs";
import { nameOf, people, places } from "./catalog.mjs";
import { callWords } from "../want-talk.mjs";

export const UNKNOWN = {
  item: "something you haven't found",
  person: "someone you haven't met",
  place: "somewhere you haven't discovered",
};
const ANY = {
  item: "something",
  person: "someone",
  place: "somewhere",
  quest: "a quest",
};
export const SEEK = {
  item: "find something",
  person: "meet someone",
  place: "discover somewhere",
};
export const kindOf = (id) =>
  people[id] ? "person" : places[id] ? "place" : "item";
const TABLE = {
  name: nameOf,
  kind: kindOf,
  drink: (id) => consumable(id) === "drink",
};

// Several wants said together: the first begins the sentence, the rest
// follow "and". `say(want)` words one, capitalized.
export const joinWants = (wants, say) =>
  wants
    .map((want, i) => {
      const words = say(want);
      return i ? words[0].toLowerCase() + words.slice(1) : words;
    })
    .join(" and ");

export function questWords(want, known = () => true, options) {
  if (want?.kind === "person" && (!want.step || want.step.verb === "talk"))
    return want.target && known(want.target) ? `meet ${nameOf(want.target)}` : SEEK.person;
  return wantWords(want, known, options);
}

export function wantWords(
  want,
  known = () => true,
  { approach = null, cards = TABLE, here = null } = {},
) {
  if (!want) return "nothing in particular";
  if (want.kind === "connect") return "introduce two people";
  const name = (id, kind) =>
    id == null
      ? ANY[kind]
      : known(id)
        ? cards.name(id)
        : UNKNOWN[cards.kind(id)];
  const list = (ids) => [...new Set(ids.map(name))].join(", ");
  const near = (word, id) =>
    id != null && id === here
      ? "here"
      : id == null || known(id) || cards.kind(id) !== "place"
        ? `${word} ${name(id, "place")}`
        : name(id);
  const step = want.step,
    what = want.tag && want.kind === "item" ? `something ${want.tag}` : name(want.target, want.kind),
    cold = want.target != null && !want.tag && !known(want.target),
    verb = step?.verb === "attack" ? "strike" : step?.verb,
    act =
      cold && SEEK[want.kind]?.startsWith(`${verb} `)
        ? SEEK[want.kind]
        : `${verb} ${what}`;
  if (step?.verb === "lay")
    return `lay ${want.lit ? "the lit " : ""}${list(step.items)} ${near("in", want.target)}`;
  if (step?.verb === "call")
    return callWords(want, name);
  if (step?.verb === "give")
    return `give ${cold || want.lit === undefined ? "" : want.lit ? "the lit " : "the dark "}${what} to ${name(step.to, "person")}`;
  if (step?.verb === "trade")
    return `trade ${what} for ${name(step.for, "item")}`;
  if (step?.verb === "eat")
    return `${cards.drink(want.target) ? "drink" : "eat"} ${what}${step.with !== undefined ? ` with ${name(step.with, "person")}` : ""}${step.at ? ` ${near("at", step.at)}` : ""}`;
  if (step?.verb === "bring" && want.kind === "person")
    return `bring ${what} ${near("to", step.at ?? step.to)}`;
  if (step?.verb === "bring")
    return `${cold ? `${SEEK.item}, and bring it` : `bring ${what}`} ${
      step.to
        ? `to ${name(step.to)} ${near("at", step.at)}`
        : near("to", step.at)
    }`;
  if (step?.at) return `${act} ${near("at", step.at)}`;
  if (step?.verb === "wait") return `wait ${near("at", want.target)}`;
  if (step?.verb === "rest")
    return approach && !cold
      ? `${approach} ${what} and rest there`
      : `rest ${near("at", want.target)}`;
  if (step?.verb === "talk") return `talk with ${what}`;
  if (step?.verb === "depart") return `see ${what} depart`;
  if (step) return act;
  if (cold) return SEEK[want.kind] ?? SEEK.person;
  if (want.kind === "item")
    return `hold ${want.lit === undefined ? "" : want.lit ? "the lit " : "the dark "}${what}`;
  if (want.kind === "place") return `${approach ?? "go to"} ${what}`;
  return `talk with ${what}`;
}

const NUMBERS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty",
  "twenty-one",
];
export const numberWord = (n) => NUMBERS[n] ?? String(n);
const many = (n, one, more) => `${numberWord(n)} ${n === 1 ? one : more}`;
const TRUST_WORDS = { 1: "", 2: " well", 3: " deeply" };
const COUNT_WORDS = {
  carried: {
    max: (n) =>
      n ? `carry no more than ${many(n, "thing", "things")}` : "carry nothing",
  },
  visited: {
    min: (n, c) =>
      `visit ${c.more ? `${numberWord(n)} more ${n === 1 ? "new place" : "new places"}` : many(n, "new place", "new places")}`,
  },
  heard: {
    min: (n) => `hear the wants of ${many(n, "more person", "more people")}`,
  },
  helped: {
    min: (n, c) =>
      `help ${numberWord(n)}${c.more ? " more" : ""} ${n === 1 ? "person complete their goal" : "people complete their goals"}`,
  },
  trusting: {
    min: (n, c) =>
      `be trusted${TRUST_WORDS[c.level ?? 1] ?? ""} by ${numberWord(n)} more`,
  },
  opened: {
    min: (n, c) =>
      c.box === "resident"
        ? `free ${n === 1 ? "someone" : numberWord(n)} shut away`
        : n === 1
          ? `open ${c.more ? "one more locked box" : "a locked box"}`
          : `open ${numberWord(n)}${c.more ? " more" : ""} locked boxes`,
  },
};
const WANT_KINDS = ["item", "place", "person", "quest"];
const TIMES = { day: "walk by day", night: "walk at night" };
const together = (words, last) =>
  words.length < 2
    ? (words[0] ?? null)
    : `${words.slice(0, -1).join(", ")} ${last} ${words.at(-1)}`;

export function conditionWords(
  terms,
  known = () => true,
  { cards = TABLE, home = null } = {},
) {
  const shown = (id) => id === home || known(id);
  const table = {
    ...cards,
    name: (id) => (id === home ? "home" : cards.name(id)),
  };
  const name = (id) => (shown(id) ? table.name(id) : UNKNOWN[table.kind(id)]);
  const words = (term) => {
    if (WANT_KINDS.includes(term?.kind))
      return wantWords(term, shown, { cards: table });
    if (term?.kind === "unburdened-arrival") return "enter a place new to you with empty hands";
    if (term?.kind === "count") {
      const bound = term.min === undefined ? "max" : "min";
      return COUNT_WORDS[term.of]?.[bound]?.(term[bound], term) ?? null;
    }
    if (term?.kind === "actor_at") return `be at ${name(term.place)}`;
    if (term?.kind === "not" && term.condition?.kind === "actor_at")
      return `be away from ${name(term.condition.place)}`;
    if (term?.kind === "company")
      return term.invited ? "travel with them" : "travel with a companion";
    if (term?.kind === "daylight") {
      const light = (id) =>
        shown(id) ? `the lit ${table.name(id)}` : "a light";
      const walk = TIMES[term.phase]?.replace(
        "walk",
        term.alone ? "walk alone" : "walk",
      );
      if (!walk) return null;
      if (term.with) return `${walk} holding ${light(term.with)}`;
      if (term.dark) return `${walk} with no light`;
      return walk;
    }
    if (term?.kind === "all" || term?.kind === "any") {
      const parts = (term.conditions || []).map(words);
      return parts.length && parts.every(Boolean)
        ? together(parts, term.kind === "all" ? "and" : "or")
        : null;
    }
    return null;
  };
  const parts = (terms || []).map(words);
  return parts.length && parts.every(Boolean)
    ? together(parts, "and").replace(/ to home\b/gu, " home")
    : null;
}
