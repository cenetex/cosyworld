import sea from "../sea-story.json" with { type: "json" };
import rite from "../polynices.json" with { type: "json" };
import { entityActive, packDefinitions, packPeople, packThings } from "../pack-registry.mjs";
import { humanAvatar } from "../human-cast.mjs";
import { openGateOnTalk } from "../gate-presence.mjs";
import { guardAuthority } from "../guard-shields.mjs";
import { installKnowledge, witnessKnowledge } from "../knowledge.mjs";
import { nameOf } from "./catalog.mjs";
import { LEGACY_CASE, lawCases } from "./law-state.mjs";
export { judgedIn, lawJudged, lawSeen } from "./law-state.mjs";

const THEBES = "greek-creons-thebes", SHOVEL = "greek-shovel", CASE_LIMIT = 32;
let table;
export const realms = () => (table ??= packDefinitions.flatMap((pack) =>
  Object.entries(pack.factions || {}).filter(([, f]) => f.lands?.length).map(([id, f]) => ({ id, ...f }))));
export const realmOf = (place) => realms().find((f) => f.lands.includes(place)) ?? null;
const realm = (id) => realms().find((f) => f.id === id) ?? null;
const alive = (s, id) => Boolean(s.actors?.[id]) && entityActive(s, id) && !s.actors[id].fate;
export function rulerOf(s, f) {
  const ruler = f.guard && guardAuthority(s, f.guard);
  return ruler ?? (alive(s, f.leader) ? f.leader : null);
}
const seatOf = (f) => packThings[f.want]?.office ?? f.shieldHome ?? null;
const flags = (s) => s?.packs?.[rite.pack]?.flags || {};
const at = (s, id, place) => s.actors?.[id]?.place === place && alive(s, id);
const here = (s, place) => Object.keys(s.actors).filter((id) => at(s, id, place));
const rivals = (f) => (f.rivals || []).flat();
const homeIn = (f, id) => f.lands.includes(packPeople[id]?.home ?? packPeople[id]?.place);
export const ownDead = (s, f, id) => f.members.includes(id) || (homeIn(f, id) && !rivals(f).includes(id));
const turns = (s, record, within) => record === undefined || (Boolean(record) && typeof record === "object" &&
  Object.entries(record).every(([id, t]) => within.includes(id) && Number.isSafeInteger(t) && t >= 0 && t <= s.turn));
const validCase = (s, c) => Boolean(c) && typeof c === "object" &&
  Object.keys(c).every((k) => ["dead", "place", "realm", "by", "seen", "judged"].includes(k)) &&
  Boolean(s.actors?.[c.dead]) && Boolean(realm(c.realm)) && realm(c.realm).lands.includes(c.place) &&
  Array.isArray(c.by) && c.by.length > 0 && new Set(c.by).size === c.by.length &&
  c.by.every((id) => s.actors?.[id]) && turns(s, c.seen, c.by) && turns(s, c.judged, c.by);

export function validBurialLaw(s) {
  const law = s.burialLaw;
  if (law === undefined) return true;
  if (!law || typeof law !== "object") return false;
  if (!Array.isArray(law.cases)) return flags(s)[rite.buried] === true && validCase(s, { ...LEGACY_CASE, ...law });
  return Object.keys(law).join() === "cases" && law.cases.length <= CASE_LIMIT && law.cases.every((c) => validCase(s, c));
}

function hasLeave(s, f, id) {
  const ruler = rulerOf(s, f);
  return f.members.includes(id) || s.items?.[f.want]?.holder === id ||
    (f.want === sea.writ && flags(s)["greek-writ-carried"] === true) ||
    (Boolean(ruler) && (s.actors[ruler]?.trust?.[id] ?? 0) >= 2);
}

function buriers(s, before, dead) {
  if (dead === rite.shade) {
    const giver = before.items?.[SHOVEL]?.holder;
    return [giver, sea.antigone].filter((id, i, all) =>
      id && all.indexOf(id) === i && before.actors?.[id]?.place === rite.grave);
  }
  return [...new Set(s.log.filter((e) => e.turn === s.turn && e.verb === "bury" && e.targetId === dead &&
    !e.generated && s.actors[e.actorId]).map((e) => e.actorId))];
}

function openCases(s, before) {
  for (const [dead, a] of Object.entries(s.actors)) {
    if (a.fate?.state !== "grave" || before.actors?.[dead]?.fate?.state === "grave") continue;
    const place = a.fate.place ?? a.place, f = realmOf(place);
    if (!f || ownDead(s, f, dead)) continue;
    const by = buriers(s, before, dead).filter((id) => !hasLeave(s, f, id));
    if (!by.length) continue;
    const cases = (s.burialLaw ??= { cases: [] }).cases;
    cases.push({ dead, place, realm: f.id, by });
    if (cases.length > CASE_LIMIT) cases.shift();
  }
}

function scene(s, log, place, actorId, text, fact, also = []) {
  installKnowledge(s);
  const present = here(s, place);
  log(s, "World", text, { kind: "narration", actorId, locationId: place, cast: present,
    witnesses: [...new Set([...present, ...also])].sort(), consequence: true });
  witnessKnowledge(s, { ...s.log.at(-1), text: fact });
}

const known = (s, ruler, c, id) => Object.hasOwn(c.seen || {}, id) ||
  Object.keys(s.knowledge?.known?.[ruler] || {}).some((fact) => {
    const source = s.knowledge.facts[fact]?.source;
    return source?.actorId === id && source.locationId === c.place;
  });

function sighting(s, log, c, f, id, guard, post, ruler) {
  const name = nameOf(id), trust = ruler && (s.actors[ruler].trust ??= {});
  (c.seen ??= {})[id] = s.turn;
  if (trust) trust[id] = Math.max(1, trust[id] ?? 0);
  openGateOnTalk(s, guard, id);
  const to = ruler ? nameOf(ruler) : f.name;
  const text = f.id === THEBES
    ? `The guard steps into ${name}'s way and sees fresh earth on ${name}'s hands. “Nobody goes out to the dead.” ` +
      `He sends a boy running to the palace, and stands aside to let ${name} in.`
    : `${nameOf(guard)} steps into ${name}'s way, sees fresh earth on ${name}'s hands, sends word to ${to}, ` +
      `and stands aside to let ${name} in.`;
  scene(s, log, post, id, text, `${nameOf(guard)} saw fresh earth on ${name}'s hands and sent word to ${to}.`,
    ruler ? [ruler] : []);
}

function judgement(s, log, c, f, id, ruler, seat) {
  const name = nameOf(id), judge = nameOf(ruler), player = humanAvatar(id);
  (c.judged ??= {})[id] = s.turn;
  if (!player) {
    for (const item of Object.values(s.items)) if (item.holder === id) item.holder = seat;
    delete s.actors[id].heldItem;
  }
  const thebes = f.id === THEBES && ruler === "greek-creon";
  const end = player
    ? `“You will not pass ${thebes ? "my gate" : "our gates"} again.” The guards walk ${name} out.`
    : thebes ? `“Take ${name} to the rock.” The guards lead ${name} out, and the doors close behind them.`
      : `“Leave these lands, and do not come back.” The guards lead ${name} away.`;
  const opening = thebes
    ? `Creon's guards bring ${name} before him. “You knew my order.” “Everyone in Thebes knew it,” says ${name}. ` +
      `“It was yours, not the gods'.” Creon looks at ${name} a long time, and the court is silent.`
    : `${judge}'s guards bring ${name} before ${judge}. “You buried ${nameOf(c.dead)} without leave.” ` +
      `${judge} hears ${name} out, and the room is silent.`;
  scene(s, log, seat, id, `${opening} ${end}`, player
    ? `${judge} judged ${name} for burying ${nameOf(c.dead)} and barred ${name} from ${f.name}'s gates.`
    : thebes ? `Creon judged ${name} for the burial and sent ${name} to the rock.`
      : `${judge} judged ${name} for burying ${nameOf(c.dead)} and sent ${name} out of ${f.name}'s lands.`);
}

export function settleBurialLaw(s, before, log) {
  if (s.burialLaw && !Array.isArray(s.burialLaw.cases)) s.burialLaw = { cases: lawCases(s).map((c) => ({ ...c })) };
  openCases(s, before);
  for (const c of lawCases(s)) {
    const f = realm(c.realm), ruler = rulerOf(s, f), seat = seatOf(f);
    for (const id of c.by) {
      const who = s.actors[id];
      const post = !Object.hasOwn(c.seen || {}, id) && f.guard && at(s, f.guard, who?.place) &&
        (f.posts || []).find((p) => p.from === who.place && who.cameFrom === p.to);
      if (post) sighting(s, log, c, f, id, f.guard, post.from, ruler);
      if (!Object.hasOwn(c.judged || {}, id) && ruler && seat && who?.place === seat && at(s, ruler, seat) &&
          known(s, ruler, c, id))
        judgement(s, log, c, f, id, ruler, seat);
    }
  }
}
