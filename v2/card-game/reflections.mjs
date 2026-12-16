// Reflections are rules: the shared speech reducer commits a character's
// thought, persona and dream only when they are due and grounded in the saved
// scene. Dialogue wording lives in narrative.mjs, outside the shared engine.
import { gainTrust } from "./world/company.mjs";
import { grievanceActive } from "./knowledge.mjs";
import { dreamAt, profiles, storeDream, validInnerLife, witnessedBy } from "./memory.mjs";
import { dialogueCast, restingWake, speechMemories } from "./scene-cast.mjs";

// The part of a dialogue context that reflections read.
export function reflectionContext(world, action = null) {
  const cast = dialogueCast(world, action);
  return {
    turn: world.turn,
    resting: cast.resting,
    ...(cast.residents.length ? { residents: cast.residents } : {}),
    ...(cast.rest ? { rest: cast.rest } : {}),
    ...(cast.dream ? { dream: cast.dream } : {}),
    entities: cast.ids.map((id) => ({
      id,
      memories: speechMemories(world, id, {
        expressions: !cast.beforeFirstLight,
      }),
    })),
  };
}

export const THOUGHT_GAP = 18;
export const DREAMS = ["glimpse"];
export function reflectionDue(context, id, life) {
  // Waking from a long rest always brings a thought; a dream only when the
  // rest dreamed.
  if (context.rest === "long" && context.resting === id && context.turn > 0)
    return { thought: true, dream: DREAMS.includes(context.dream) };
  const last = life?.thoughts?.at(-1)?.turn;
  const changed = context.entities
    .find((e) => e.id === id)
    ?.memories.some(
      (m) => m.kind === "event" && (last === undefined || m.turn > last),
    );
  const thought = Boolean(
    (context.resting === id || context.residents?.includes(id)) &&
      context.turn > 0 &&
      changed &&
      (last === undefined || context.turn >= last + THOUGHT_GAP),
  );
  return { thought, dream: false };
}

export function validReflection(entry, world, context) {
  if (entry.reflection === undefined || entry.reflection === null) return true;
  if (profiles[entry.id]?.kind !== "avatar") return false;
  const previous = world.memories[entry.id].innerLife || {
    persona: null,
    thoughts: [],
    dreams: [],
  };
  const due = reflectionDue(context, entry.id, previous);
  if (!due.thought) return false;
  const r = entry.reflection;
  if (
    !r ||
    Object.keys(r).some(
      (key) =>
        !["thought", "persona", "dream", "models", "evidence", "shift"].includes(
          key,
        ),
    )
  )
    return false;
  if (r.dream !== undefined && !due.dream) return false;
  const sources = reflectionSources(world, context, entry.id);
  if (
    r.evidence !== undefined &&
    (!Array.isArray(r.evidence) ||
      r.evidence.join() !== sources.map((e) => e.seq).join())
  )
    return false;
  if (r.shift !== undefined && !validShift(world, entry.id, r.shift, sources))
    return false;
  if (
    r.models !== undefined &&
    (!r.models ||
      typeof r.models !== "object" ||
      Array.isArray(r.models) ||
      !["thought", "persona"].every(
        (k) =>
          typeof r.models[k] === "string" &&
          r.models[k].trim() &&
          r.models[k].length <= 160,
      ) ||
      Object.entries(r.models).some(
        ([k, v]) =>
          !["thought", "persona", "dream"].includes(k) ||
          typeof v !== "string" ||
          !v.trim() ||
          v.length > 160,
      ))
  )
    return false;
  return validInnerLife(
    {
      persona: r.persona,
      thoughts: [{ turn: world.turn, text: r.thought }],
      dreams:
        r.dream === undefined ? [] : [{ turn: world.turn, text: r.dream }],
    },
    world.turn,
  );
}

export const SHIFTS = ["forgive", "trust", "wary"];
function validShift(world, id, shift, sources) {
  if (
    !shift ||
    typeof shift !== "object" ||
    Array.isArray(shift) ||
    Object.keys(shift).sort().join() !== "kind,target" ||
    !SHIFTS.includes(shift.kind) ||
    typeof shift.target !== "string" ||
    shift.target === id ||
    profiles[shift.target]?.kind !== "avatar" ||
    !world.actors?.[shift.target] ||
    !world.actors[id]
  )
    return false;
  const seqs = new Set(sources.map((e) => e.seq));
  return witnessedBy(world, id).some(
    (m) => seqs.has(m.seq) && m.mentions.includes(shift.target),
  );
}

function applyShift(world, id, { kind, target }) {
  const grievances = world.motives?.grievances?.[id] || [];
  const against = grievances.filter((g) => g.other === target);
  if (kind === "forgive") {
    for (const g of against)
      if (!grievanceActive(world, g)) g.repaired = true;
    return;
  }
  const actor = world.actors[id];
  if (kind === "trust" && against.some((g) => grievanceActive(world, g)))
    return;
  if (kind === "trust") return gainTrust(world, id, target);
  const trust = actor.trust?.[target] ?? 0;
  const next = Math.max(0, trust - 1);
  if (next !== trust) (actor.trust ??= {})[target] = next;
}

function reflectionSources(world, context, id) {
  const selected = context.entities.find((e) => e.id === id)?.memories || [];
  return selected
    .filter((e) => e.kind === "event")
    .map((e) => {
      const saved = witnessedBy(world, id).find((m) =>
        e.seq ? m.seq === e.seq : m.turn === e.turn && m.text === e.text,
      );
      return saved && { seq: saved.seq, turn: saved.turn, text: saved.text };
    })
    .filter(Boolean)
    .sort((a, b) => a.seq - b.seq);
}

function witnessedGift(world, id, sources, last) {
  const fresh = new Set(sources.filter((s) => s.turn > last).map((s) => s.seq));
  const gift = world.log.findLast((e) =>
    fresh.has(e.seq) && e.kind === "action" && e.verb === "give" && e.accepted === true &&
    !e.handover && e.targetId !== id && e.actorId !== id &&
    world.actors[e.actorId] && world.actors[e.targetId]);
  if (!gift || (world.motives?.grievances?.[id] || []).some((g) =>
    g.other === gift.actorId && grievanceActive(world, g))) return null;
  return { kind: "trust", target: gift.actorId };
}

export function saveReflection(
  world,
  context,
  entry,
  fallbackModel,
  turn = world.turn,
) {
  const memory = world.memories[entry.id];
  const previous = memory.innerLife || {
    persona: null,
    thoughts: [],
    dreams: [],
  };
  const r = entry.reflection;
  const sources = reflectionSources(world, context, entry.id);
  const shift = r.shift ?? (context.residents?.includes(entry.id) &&
    witnessedGift(world, entry.id, sources, previous.thoughts.at(-1)?.turn ?? -1));
  memory.reflections = [
    ...(memory.reflections || []),
    {
      turn,
      previousPersona: previous.persona,
      persona: r.persona,
      thought: r.thought,
      dream: r.dream || null,
      sources,
      ...(shift ? { shift: { kind: shift.kind, target: shift.target } } : {}),
      models: r.models || {
        thought: fallbackModel,
        persona: fallbackModel,
        ...(r.dream ? { dream: fallbackModel } : {}),
      },
    },
  ].slice(-4);
  memory.innerLife = {
    persona: r.persona,
    thoughts: [...previous.thoughts, { turn, text: r.thought }].slice(-4),
    dreams: previous.dreams,
  };
  if (shift) applyShift(world, entry.id, shift);
  if (r.dream) {
    const wakeTurn = waitedAt(world, entry.id, turn, true)?.turn;
    const moment = dreamAt(world, entry.id, wakeTurn);
    storeDream(world, entry.id, moment?.turn ?? turn, { text: r.dream });
  }
}

// A shared world journals reflections in their own `reflect` op after the
// speech they follow, so they never delay its line (#2016). The op names the
// speech's turn and evidence; the check and the saved moments use that turn.
// Each avatar's thoughts move forward: an older reflection arriving after a
// newer one is no longer due. The op journals the scene's resting avatar and
// rest kind; only the op's own actor can be resting, and only by a Wait the
// log still holds for that turn, so a long rest wakes that one avatar. What
// that long rest dreamed by the rules is read from the same log entry.
const waitedAt = (world, actor, turn, long) =>
  world.log.findLast(
    (e) =>
      e.verb === "wait" &&
      e.actorId === actor &&
      e.turn === turn &&
      (!long || e.rest === "long"),
  ) ??
  (long && restingWake(world.log, actor, turn)?.rest === "long"
    ? restingWake(world.log, actor, turn)
    : null);
export function applyLaterReflections(world, request) {
  const { turn, entries } = request;
  const resting = request.resting ?? null;
  const rest = request.rest ?? null;
  if (
    !Number.isInteger(turn) ||
    turn < 1 ||
    turn > world.turn ||
    (rest !== null && rest !== "long") ||
    (rest === "long" && resting === null) ||
    (resting !== null &&
      (resting !== request.actor ||
        !waitedAt(world, resting, turn, rest === "long"))) ||
    !Array.isArray(entries) ||
    !entries.length ||
    entries.length > 2 ||
    new Set(entries.map((e) => e?.id)).size !== entries.length
  )
    throw new Error("Use the saved scene's character reflections.");
  const dream = rest === "long"
    ? waitedAt(world, resting, turn, true).dream
    : null;
  const residents = dialogueCast(world).residents.filter((id) =>
    (world.actors[id].sleeping?.since ?? 0) <= turn &&
    (turn === world.turn || request.residents?.includes(id)));
  for (const entry of entries) {
    const saved = witnessedBy(world, entry.id);
    const evidence = entry.reflection?.evidence;
    const sources = Array.isArray(evidence)
      ? evidence.map((seq) =>
          saved.find((m) => m.seq === seq && m.turn <= turn),
        )
      : [];
    if (!entry.reflection || entry.reflection.shift !== undefined || !sources.length || sources.some((m) => !m))
      throw new Error("Use a reflection grounded in the saved scene.");
    const context = {
      turn,
      resting,
      residents,
      ...(rest ? { rest } : {}),
      ...(dream ? { dream } : {}),
      entities: [
        {
          id: entry.id,
          memories: sources.map(({ seq, turn, text }) => ({
            kind: "event",
            seq,
            turn,
            text,
          })),
        },
      ],
    };
    if (!validReflection(entry, world, context))
      throw new Error("Use a reflection grounded in the saved scene.");
    saveReflection(
      world,
      context,
      entry,
      entry.model || "card-voices-v1",
      turn,
    );
  }
}

// Shared publication checks against the saved world before committing its text.
export function applySharedReflections(world, entries) {
  const context = reflectionContext(world);
  for (const entry of entries || [])
    if (
      world.actors[entry.id] &&
      !context.entities.some((e) => e.id === entry.id)
    )
      context.entities.push({
        id: entry.id,
        memories: speechMemories(world, entry.id),
      });
  if (
    !Array.isArray(entries) ||
    entries.length > 2 ||
    new Set(entries.map((e) => e.id)).size !== entries.length
  )
    throw new Error("Use the saved scene's character reflections.");
  for (const entry of entries) {
    if (
      !context.entities.some((e) => e.id === entry.id) ||
      !validReflection(entry, world, context)
    )
      throw new Error("Use a reflection grounded in the saved scene.");
  }
  for (const entry of entries)
    if (entry.reflection)
      saveReflection(world, context, entry, entry.model || "card-voices-v1");
}
