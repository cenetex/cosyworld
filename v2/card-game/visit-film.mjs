import { direct, fps, frameCount } from "./black-pond/ink/anime-story.mjs";
export { fps, frameCount };

function parts(text) {
  const pages = [];
  let rest = Array.from(
    String(text || "")
      .replace(/\s+/gu, " ")
      .trim(),
  );
  while (rest.length) {
    let end = 84;
    if (rest.length > end) {
      const at = rest.slice(0, end).lastIndexOf(" ");
      if (at > 40) end = at + 1;
    }
    pages.push(rest.splice(0, end).join("").trim());
  }
  return pages;
}

function mood(text, kind) {
  if (
    ["give", "trade", "want_met", "accompany"].includes(kind) ||
    /\b(thanks?|glad|happy|yes|love)\b/i.test(text)
  )
    return "joy";
  if (
    ["leave", "retreat", "sent-home"].includes(kind) ||
    /\b(gone|lost|sorry|miss|grief)\b/i.test(text)
  )
    return "sad";
  if (/[?？]/u.test(text)) return "wonder";
  if (/[!！]/u.test(text) || ["move", "use", "guard"].includes(kind))
    return "resolve";
  return "calm";
}

export function visitFilm({
  seed,
  place,
  title,
  light,
  backdrop,
  overlay,
  viewer,
  slots,
  beats,
  frontIndex,
  front,
  actor,
}) {
  const actors = new Map();
  function eligible(id) {
    if (!id) return null;
    if (!actors.has(id)) actors.set(id, actor(id) ?? null);
    return actors.get(id)?.id ?? null;
  }
  const shown =
    frontIndex < 0
      ? []
      : [...beats.slice(Math.max(0, frontIndex - 9), frontIndex), front];
  const entries = [];
  for (const beat of shown) {
    if (!beat || beat.dream || beat.pending) continue;
    if (!beat.silent && beat.line?.text) {
      const id = eligible(beat.speakerId);
      for (const text of parts(beat.line.text))
        entries.push({ id, text, spoken: true });
    }
    for (const action of beat.actions.slice(-3)) {
      const id = eligible(action.actorId ?? beat.speakerId);
      for (const text of parts(action.text))
        entries.push({ id, text, kind: action.kind });
    }
  }
  const recent = entries.slice(-16);
  const leads = [...new Set([viewer, ...slots].map(eligible).filter(Boolean))];
  const primary = leads[0];
  const other =
    recent.findLast((e) => leads.includes(e.id) && e.id !== primary)?.id ??
    leads[1];
  const cuts = [];
  function append(shot, id, listener, text = "", spoken = false, kind = "") {
    const emotion = mood(text, kind);
    const paired = listener && listener !== id;
    const role = id === primary || !paired ? "lead" : "partner";
    const lead = role === "lead" ? id : listener;
    const partner = role === "partner" ? id : paired ? listener : null;
    const move =
      shot === "vista"
        ? "right"
        : shot === "face"
          ? "push"
          : cuts.length % 2
            ? "pull"
            : "auto";
    cuts.push({
      shot,
      lead,
      partner,
      role,
      move,
      emotion,
      line: spoken ? text : "",
      text,
      speaker: spoken && id ? actors.get(id).name : "",
      action:
        emotion === "wonder"
          ? "lookUp"
          : emotion === "sad"
            ? "turn"
            : spoken
              ? "nod"
              : "auto",
      frames: text
        ? Math.max(30, Math.min(96, Math.ceil(text.length * 0.92) + 14))
        : recent.length
          ? 21
          : 34,
    });
  }
  append(primary ? "wide" : "vista", primary, other);
  for (const [i, entry] of recent.entries()) {
    const { id, text, spoken, kind } = entry;
    const listener = leads.includes(id)
      ? id === primary
        ? other
        : primary
      : null;
    const shot = !id
      ? "vista"
      : !spoken
        ? "wide"
        : !i && listener
          ? "pair"
          : i % 2
            ? "face"
            : "talk";
    append(shot, id, listener, text, spoken, kind);
  }
  if (!recent.length && primary)
    append(other ? "pair" : "talk", primary, other);
  if (primary || recent.length) append("vista", null, null);
  const cast = [...new Set(cuts.flatMap((c) => [c.lead, c.partner]))]
    .filter(Boolean)
    .map((id) => actors.get(id));
  return {
    title,
    place,
    light,
    backdrop,
    overlay,
    actors: cast,
    cuts,
    seed: String(seed),
    cue: place,
    motif: light === "night" ? "firefly" : "sun",
    arc: recent.some((e) => e.kind === "leave") ? "farewell" : "reunion",
  };
}

export function visitFrame(film, n) {
  const frame = Math.max(0, Math.min(frameCount(film) - 1, Math.floor(n)));
  let start = 0;
  const cut = film.cuts.find((c) => {
    if (start + c.frames > frame) return true;
    start += c.frames;
    return false;
  });
  const s = direct(
    { ...film, lead: cut.lead || "", partner: cut.partner || "" },
    frame,
  );
  s.actors = s.actors.filter((a) => a.id);
  if (s.actors.length === 1 && cut.shot === "wide") s.actors[0].x = 0.5;
  s.subtitle = s.age >= 1 && s.age < cut.frames - 1 ? cut.text : "";
  return { ...s, start };
}
