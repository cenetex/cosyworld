export const FEELINGS = ["calm", "warm", "amused", "guarded", "angry", "afraid", "sad", "shocked"];
export const STRENGTHS = ["slight", "clear", "strong"];

const FACTS = {
  refusal: { feeling: "guarded", reaction: "sad", strength: "clear" },
  gift: { feeling: "warm", reaction: "warm", strength: "clear" },
  meeting: { feeling: "warm", reaction: "warm", strength: "slight" },
  threat: { feeling: "angry", reaction: "afraid", strength: "strong" },
  threatened: { feeling: "guarded", reaction: "angry", strength: "clear" },
  granted: { feeling: "warm", reaction: "warm", strength: "clear" },
};
const WORDS = [
  ["sad", /\b(sorry|dead|grave|weep|mourn|ash|alone|forgive|buried)\b/i],
  ["angry", /\b(how dare|stop|warn(ed|ing)?|blade|blood|sworn|never|enemy|mind your|get out|leave me)\b/i],
  ["afraid", /\b(look out|beware|run|hide|afraid|scared)\b/i],
  ["amused", /\b(ha+|haha|joke|jest|laugh|funny)\b/i],
  ["warm", /\b(welcome|glad|friend|thanks?|well met)\b/i],
  ["guarded", /…|\.{3}|\b(careful|doubt|secret|hush)\b/i],
];

export const lineMood = (text = "") => WORDS.find(([, words]) => words.test(text))?.[0] ?? "calm";

export function validPick(pick) {
  if (!pick || !FEELINGS.includes(pick.feeling)) return null;
  return {
    feeling: pick.feeling,
    ...(FEELINGS.includes(pick.reaction) && { reaction: pick.reaction }),
    ...(STRENGTHS.includes(pick.strength) && { strength: pick.strength }),
  };
}

export function factsPick(fact, text = "") {
  const feeling = lineMood(text);
  if (FACTS[fact] && (fact !== "meeting" || feeling === "calm")) return { ...FACTS[fact] };
  return { feeling, reaction: fact === "question" || feeling === "angry" ? "guarded" : "calm", strength: feeling === "calm" ? "slight" : "clear" };
}

export const pickFor = (line, fact) => ({ ...factsPick(fact, line?.text), ...validPick(line?.feeling) });

export function keepFeeling(world, { id, turn, text, pick }) {
  const feeling = validPick(pick);
  const at = feeling ? world.log.findLastIndex(e => e.generated && e.actorId === id && e.turn === turn && e.text === text) : -1;
  if (at < 0 || world.log[at].feeling) return null;
  return { ...world, log: world.log.with(at, { ...world.log[at], feeling }) };
}

export const sharedFeeling = (state, line) => line?.feeling ??
  state?.history?.flatMap(scene => scene.lines ?? []).find(e => e.feeling && e.seq === line?.seq && e.text === line.text)?.feeling;

export function bondsOf(world, ids, cursesOf) {
  const pairs = ids.map(id => [id, Object.fromEntries(ids.flatMap(other =>
    Number.isInteger(world.actors[id]?.trust?.[other]) ? [[other, world.actors[id].trust[other]]] : []))]);
  const curses = ids.map(id => [id, cursesOf(world, id)]).filter(([, held]) => held.length);
  return { trust: Object.fromEntries(pairs), curses: Object.fromEntries(curses) };
}
