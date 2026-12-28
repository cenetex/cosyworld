// What each avatar has lived through: shared experiences, keepsakes given to
// it, and company it promised to keep. No rule here names an avatar, item or
// place. The avatar's want lives in want.mjs.
import { profiles } from "./memory.mjs";
import { grievanceActive } from "./knowledge.mjs";

export const LIFE_VERSION = 3;
export const COMPANY_TURNS = 3;
const EXPERIENCE_LIMIT = 16;
const experienceKinds = ["help", "gift", "journey", "care", "talk", "trade"];

export const lifeOf = (s, actor) => s.life?.actors?.[actor];
const rootOwner = (s, item) => {
  let holder = s.items[item]?.holder;
  const seen = new Set([item]);
  while (s.items[holder] && !seen.has(holder)) {
    seen.add(holder);
    holder = s.items[holder].holder;
  }
  return holder;
};
export function nameIn(s, id) {
  return (
    s.actors?.[id]?.name ||
    s.items?.[id]?.name ||
    s.places?.[id]?.name ||
    profiles[id]?.name ||
    (typeof id === "string" ? id[0].toUpperCase() + id.slice(1) : "someone")
  );
}
// "The keeper" reads as "the keeper" inside a sentence.
const inline = (s, id) => nameIn(s, id).replace(/^The /, "the ");
const capital = (text) => text[0].toUpperCase() + text.slice(1);

const newLife = () => ({ experiences: [], attachments: {}, company: {} });
// Avatars who travel keep a life record; pack residents who keep to their
// scene hold no keepsakes, so their stories stay open.
export function installLife(s, include = () => true) {
  if (s.life?.version !== LIFE_VERSION)
    s.life = { version: LIFE_VERSION, actors: {} };
  for (const id of Object.keys(s.actors))
    if (include(id)) s.life.actors[id] ??= newLife();
}
export function keepReason(s, actor, item) {
  const attachment = lifeOf(s, actor)?.attachments[item];
  if (!attachment || rootOwner(s, item) !== actor) return null;
  return `A gift from ${nameIn(s, attachment.from)}, kept since turn ${attachment.turn}.`;
}
export const attachmentValue = (s, actor, item) =>
  keepReason(s, actor, item) ? 4 : 0;
export function stayingWith(s, actor) {
  const life = lifeOf(s, actor);
  if (!life) return null;
  return (
    Object.keys(life.company).find(
      (other) =>
        life.company[other] >= s.turn &&
        s.actors[other]?.place === s.actors[actor].place &&
        !(s.motives?.grievances[actor] || []).some(
          (g) => g.other === other && grievanceActive(s, g),
        ),
    ) || null
  );
}
// First-person awareness for speech: keepsakes and present company.
export function lifeFacts(s, actor, listener = null) {
  const life = lifeOf(s, actor);
  if (!life) return [];
  const company = stayingWith(s, actor);
  return [
    ...Object.keys(s.items)
      .filter((item) => keepReason(s, actor, item))
      .map(
        (item) =>
          `${capital(inline(s, life.attachments[item].from))} gave me this ${nameIn(s, item)}. I'm keeping it.`,
      ),
    ...(company && company !== listener ? [`I'm staying with ${inline(s, company)} for a while.`] : []),
  ];
}

export function recordLifeAction(
  s,
  a,
  accepted,
  _usefulGift = false,
  handover = null,
) {
  if (!s.life) return;
  const participant = (id) =>
    lifeOf(s, id) !== undefined &&
    (!s.opening ||
      s.opening.met[id] !== undefined ||
      s.controlledActors?.includes(id));
  const social =
    a.kind === "talk" ||
    (["ask", "accompany", "give", "trade"].includes(a.kind) &&
      accepted &&
      !handover);
  if (social && s.actors[a.target])
    for (const [id, other] of [
      [a.actor, a.target],
      [a.target, a.actor],
    ])
      if (participant(id))
        lifeOf(s, id).company[other] = s.turn + COMPANY_TURNS;
  if (a.kind === "give" && accepted && !handover && participant(a.target))
    lifeOf(s, a.target).attachments[a.item] = { from: a.actor, turn: s.turn };
  for (const id of Object.keys(s.life.actors))
    for (const item of Object.keys(lifeOf(s, id).attachments))
      if (rootOwner(s, item) !== id) delete lifeOf(s, id).attachments[item];
}

export function validExperience(s, e, placeIds = null) {
  const keys = ["kind", "turn", "other", "item", "place"];
  return Boolean(
    e &&
      typeof e === "object" &&
      Object.keys(e).length === keys.length &&
      Object.keys(e).every((k) => keys.includes(k)) &&
      experienceKinds.includes(e.kind) &&
      Number.isSafeInteger(e.turn) &&
      e.turn >= 0 &&
      e.turn <= s.turn &&
      (e.other === null || Object.hasOwn(s.actors || {}, e.other)) &&
      (e.item === null || Object.hasOwn(s.items || {}, e.item)) &&
      (e.place === null ||
        (typeof e.place === "string" &&
          e.place.length > 0 &&
          e.place.length <= 40 &&
          (!placeIds || placeIds.includes(e.place)))),
  );
}

export function validLife(s, placeIds = null) {
  const l = s.life;
  const whole = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  const actorIds = Object.keys(s.actors || {});
  const itemIds = Object.keys(s.items || {});
  return (
    l?.version === LIFE_VERSION &&
    l.actors &&
    typeof l.actors === "object" &&
    Object.keys(l.actors).every((id) => actorIds.includes(id)) &&
    Object.entries(l.actors).every(
      ([id, p]) =>
        p &&
        Object.keys(p).length === 3 &&
        p.attachments &&
        Object.entries(p.attachments).every(
          ([item, a]) =>
            itemIds.includes(item) &&
            a &&
            actorIds.includes(a.from) &&
            a.from !== id &&
            whole(a.turn, s.turn),
        ) &&
        p.company &&
        Object.entries(p.company).every(
          ([other, until]) =>
            actorIds.includes(other) &&
            other !== id &&
            whole(until, s.turn + COMPANY_TURNS),
        ) &&
        Array.isArray(p.experiences) &&
        p.experiences.length <= EXPERIENCE_LIMIT &&
        p.experiences.every((e) => validExperience(s, e, placeIds)),
    )
  );
}
