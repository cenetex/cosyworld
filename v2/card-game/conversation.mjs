import { controlledByHuman } from "./human-cast.mjs";
import { grievanceActive } from "./knowledge.mjs";
// A direct Talk belongs to its two participants. Its first event survives
// quest draws, retellings and the rolling scene history.
const conversationOf = (s, a, b) =>
  (s.conversations || []).find((c) => c.actors.includes(a) && c.actors.includes(b) && a !== b);
export const lastPlayerTalk = (s, actor, other) => {
  const last = conversationOf(s, actor, other)?.last;
  return last?.actorId === actor ? last : null;
};
export function talkedDirectly(s, actor, other, before) {
  const first = conversationOf(s, actor, other);
  return Boolean(first && (before === undefined || first.seq < before));
}

// Whether `speaker` has earned a Talk with `listener` since they last talked.
export const earnedTalk = (s, speaker, listener) =>
  Boolean(conversationOf(s, speaker, listener)?.earned?.includes(speaker));

// The listener's trust in the speaker rose: one Talk uncovers.
export function earnTalk(s, listener, speaker) {
  const c = conversationOf(s, speaker, listener);
  if (!c || c.earned?.includes(speaker)) return;
  (c.earned ??= []).push(speaker);
  c.earned.sort();
}

// Talking spends the earned card; it covers again.
export function spendTalk(c, speaker) {
  if (!c.earned) return;
  c.earned = c.earned.filter((id) => id !== speaker);
  if (!c.earned.length) delete c.earned;
}

export const validEarned = (c) =>
  c.earned === undefined ||
  (Array.isArray(c.earned) && c.earned.length > 0 && c.earned.length <= 2 &&
    c.earned.every((id) => c.actors.includes(id)) && new Set(c.earned).size === c.earned.length);

export function recordConversation(s, event, current = true) {
  if (event?.kind !== "action" || event.verb !== "talk" || event.generated)
    return;
  const actors = [event.actorId, event.targetId].sort();
  if (actors[0] === actors[1] || actors.some((id) => !s.actors[id])) return;
  let row = (s.conversations || []).find(
    (c) => c.actors.join() === actors.join(),
  );
  if (!row) {
    row = { actors, seq: event.seq, turn: event.turn };
    (s.conversations ??= []).push(row);
  }
  if (controlledByHuman(s, event.actorId)) {
    const { actorId, turn, seq, locationId } = event;
    row.last = { actorId, turn, seq, locationId };
  }
  if (current) {
    row.company = event.seq;
    spendTalk(row, event.actorId);
  }
}
export function hearShade(s, a, here, witnesses, addLog) {
  s.actors[a.actor].lastTalk = s.turn;
  addLog(s, "World", a.text, {
    kind: "action", verb: "talk", actorId: a.actor, targetId: a.target,
    fromLocationId: here, locationId: here, witnesses: [...new Set([...witnesses, a.target])],
  });
  recordConversation(s, s.log.at(-1));
}
export function installConversations(s) {
  if (s.conversations !== undefined) return;
  s.conversations = [];
  for (const event of s.log || []) recordConversation(s, event, false);
}
function validLast(s, c, places) {
  const last = c.last;
  if (last === undefined) return true;
  if (!last || Object.keys(last).sort().join() !== "actorId,locationId,seq,turn" ||
      !c.actors.includes(last.actorId) || !Number.isSafeInteger(last.turn) ||
      last.turn < c.turn || last.turn > s.turn || !Number.isSafeInteger(last.seq) ||
      last.seq < c.seq || last.seq > s.eventSeq ||
      typeof last.locationId !== "string" || (places && !Object.hasOwn(places, last.locationId))) return false;
  const source = s.log.find(e => e.seq === last.seq);
  return !source || (source.verb === "talk" && source.kind === "action" && !source.generated &&
    source.actorId === last.actorId && c.actors.includes(source.targetId) &&
    source.locationId === last.locationId && source.turn === last.turn);
}
export function validConversations(s, places) {
  const rows = s.conversations;
  if (rows === undefined) return true;
  const seen = new Set(),
    size = Object.keys(s.actors).length;
  return (
    Array.isArray(rows) &&
    rows.length <= (size * (size - 1)) / 2 &&
    rows.every((c) => {
      if (
        !c ||
        Object.keys(c)
          .filter((k) => k !== "company" && k !== "earned" && k !== "last")
          .sort()
          .join() !== "actors,seq,turn" ||
        !Array.isArray(c.actors) ||
        c.actors.length !== 2 ||
        c.actors.some((id) => !Object.hasOwn(s.actors, id)) ||
        c.actors[0] >= c.actors[1] ||
        !Number.isSafeInteger(c.seq) ||
        c.seq < 1 ||
        c.seq > s.eventSeq ||
        !Number.isSafeInteger(c.turn) ||
        c.turn < 0 ||
        c.turn > s.turn ||
        !validEarned(c) || !validLast(s, c, places) ||
        (c.company !== undefined &&
          (!Number.isSafeInteger(c.company) ||
            c.company < c.seq ||
            c.company > s.eventSeq ||
            !companySource(s, c)))
      )
        return false;
      const key = c.actors.join(":"),
        fresh = !seen.has(key);
      seen.add(key);
      return fresh;
    })
  );
}

// Current company belongs to this encounter. The first Talk remains durable.
const together = (s, actors) =>
  actors.every((id) => s.actors[id] && !s.actors[id].sleeping) &&
  s.actors[actors[0]].place === s.actors[actors[1]].place &&
  actors.every(
    (id) =>
      !(s.motives?.grievances?.[id] || []).some(
        (g) => actors.includes(g.other) && grievanceActive(s, g),
      ),
  );
export const currentCompany = (s, actor, other) =>
  (s.conversations || []).some(
    (c) =>
      c.company &&
      actor !== other &&
      c.actors.includes(actor) &&
      c.actors.includes(other) &&
      together(s, c.actors),
  );
export function settleCompany(s, active = () => true) {
  for (const c of s.conversations || [])
    if (
      c.company &&
      (!together(s, c.actors) || c.actors.some((id) => !active(s, id)))
    )
      delete c.company;
}
function companySource(s, c) {
  const source = s.log.find((e) => e.seq === c.company);
  return (
    !source ||
    (source.kind === "action" &&
      source.verb === "talk" &&
      !source.generated &&
      [source.actorId, source.targetId].sort().join() === c.actors.join())
  );
}
