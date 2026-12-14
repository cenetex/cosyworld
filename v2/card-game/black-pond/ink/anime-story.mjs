export const castIds = [
  "vale",
  "mara",
  "ash",
  "ada",
  "rue",
  "orin",
  "nell",
  "tavi",
];
export const places = ["station", "harbor", "shrine"];
export const lights = ["dusk", "night", "dawn"];
export const motifs = ["swallow", "firefly", "petals"];
export const arcs = ["reunion", "farewell", "wish"];
export const shots = ["wide", "pair", "talk", "face", "vista"];
export const emotions = ["calm", "joy", "resolve", "sad", "wonder"];
export const actions = [
  "auto",
  "nod",
  "turn",
  "lookUp",
  "hold",
  "lower",
  "lift",
];
export const moves = ["auto", "push", "pull", "left", "right", "locked"];
export const fps = 12;

export function seedOf(text) {
  let n = 2166136261;
  for (const c of String(text)) n = Math.imul(n ^ c.codePointAt(0), 16777619);
  return n >>> 0;
}

export function random(seed) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clues = {
  station: /\b(station|platform|train|railway)\b/i,
  harbor: /\b(sea|harbou?r|coast|port|ocean|water|ferry)\b/i,
  shrine: /\b(shrine|mountain|temple|forest|torii)\b/i,
  dusk: /\b(dusk|sunset|evening|twilight)\b/i,
  night: /\b(night|moon|midnight|stars?)\b/i,
  dawn: /\b(dawn|morning|sunrise)\b/i,
  swallow: /\b(swallow|birds?|paper|origami|crane)\b/i,
  firefly: /\b(firefl(?:y|ies)|light|spark|glow)\b/i,
  petals: /\b(petals?|blossoms?|flowers?|sakura)\b/i,
  wish: /\b(wish|dream|hope)\b/i,
  farewell: /\b(farewell|leave|goodbye|parting)\b/i,
  reunion: /\b(reunion|meet|return|home)\b/i,
};

export function generate(options = {}) {
  const seed = String(options.seed ?? "23").slice(0, 96);
  const cue = String(options.cue ?? "").trim();
  if (cue.length > 3200)
    throw Error("Use up to 3,200 characters in Scene direction.");
  const script = [],
    notes = [];
  for (const line of cue.split(/\r?\n/u)) {
    const parts = /^\s*([a-z]+)\s*[:：]\s*(.+)$/iu.exec(line);
    if (
      !parts ||
      ![...castIds, "lead", "partner"].includes(parts[1].toLowerCase())
    ) {
      notes.push(line);
      continue;
    }
    const name = parts[1].toLowerCase(),
      text = parts[2].trim();
    if (!text) continue;
    if (text.length > 120)
      throw Error("Limit each line of dialogue to 120 characters.");
    script.push({ name, text });
  }
  if (script.length > 22) throw Error("Use up to 22 lines of dialogue.");
  const direction = notes.join("\n");
  const rng = random(seedOf(seed + "\n" + cue));
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const choose = (key, list) =>
    list.includes(options[key])
      ? options[key]
      : (list.find((x) => clues[x].test(direction)) ?? pick(list));
  const place = choose("place", places),
    light = choose("light", lights);
  const motif = choose("motif", motifs),
    arc = choose("arc", arcs);
  const speaking = script.map((r) => r.name).filter((x) => castIds.includes(x));
  const names = [
    ...new Set([
      ...speaking,
      ...direction
        .toLowerCase()
        .split(/\W+/)
        .filter((x) => castIds.includes(x)),
    ]),
  ];
  const candidates = castIds.filter((x) => x !== options.partner);
  const lead = castIds.includes(options.lead)
    ? options.lead
    : (names.find((x) => candidates.includes(x)) ?? pick(candidates));
  const others = castIds.filter((x) => x !== lead);
  const partner = others.includes(options.partner)
    ? options.partner
    : (names.find((x) => x !== lead) ?? pick(others));
  const where = {
    station: "the last train",
    harbor: "the ferry",
    shrine: "the bell",
  }[place];
  const token = {
    swallow: "A paper bird",
    firefly: "A firefly",
    petals: "A cherry blossom",
  }[motif];
  const sign = {
    swallow: pick([
      "I know that fold.",
      "You kept my letter.",
      "Look at the writing on its wing.",
    ]),
    firefly: pick([
      "That little light followed me here.",
      "It blinks twice. Just like our signal.",
    ]),
    petals: pick([
      "The tree we planted has bloomed.",
      "It’s too early for blossoms.",
    ]),
  }[motif];
  const stories = {
    reunion: [
      "I thought I’d missed " + where + ".",
      pick(["I waited anyway.", "You did. Three years ago."]),
      sign,
      pick(["I’d know you in any light.", "Come on. We’re nearly home."]),
    ],
    farewell: [
      "When we hear " + where + ", I have to go.",
      sign,
      pick(["Promise you’ll write.", "Will you remember this place?"]),
      pick([
        "Every time the wind changes.",
        "I’ll send you the first line tonight.",
      ]),
    ],
    wish: [
      "Make a wish before we hear " + where + ".",
      pick(["I already did.", "What if it comes true?"]),
      sign,
      pick(["I wished for one more minute.", "Then stay until it fades."]),
    ],
  };
  const lines = stories[arc];
  const leadFirst = rng() < 0.5;
  const order = leadFirst ? ["lead", "partner"] : ["partner", "lead"];
  const opening = rng() < 0.5 ? "wide" : "vista";
  const frames = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const cut = (shot, role, emotion, line, length) => ({
    shot,
    role,
    emotion,
    line,
    frames: length,
  });
  const story = [
    cut(opening, order[0], "calm", "", frames(20, 32)),
    cut(
      pick(["pair", "talk"]),
      order[0],
      arc === "farewell" ? "sad" : "calm",
      lines[0],
      frames(35, 43),
    ),
    cut(pick(["face", "talk"]), order[1], "wonder", lines[1], frames(29, 40)),
    cut(
      "face",
      order[0],
      arc === "reunion" ? "joy" : "wonder",
      lines[2],
      frames(36, 45),
    ),
    cut(
      pick(["talk", "pair"]),
      order[1],
      arc === "farewell" ? "resolve" : "joy",
      lines[3],
      frames(35, 46),
    ),
    cut(
      pick(["pair", "wide"]),
      order[0],
      arc === "farewell" ? "sad" : "joy",
      "",
      frames(25, 39),
    ),
  ];
  if (rng() < 0.48)
    story.splice(3, 0, cut("vista", order[1], "wonder", "", frames(12, 23)));
  if (script.length) {
    const adapted = script.map(({ name, text }, i) => {
      const role = name === lead ? "lead" : name === partner ? "partner" : name;
      if (role !== "lead" && role !== "partner")
        throw Error(
          "Use the two selected travellers, Lead or Partner for dialogue.",
        );
      const emotion = /[?？]/u.test(text)
        ? "wonder"
        : /\b(bye|gone|sorry|miss|lost|late|goodbye)\b|…/iu.test(text)
          ? "sad"
          : /\b(ready|will|must|go)\b/iu.test(text)
            ? "resolve"
            : /[!！]|\b(yes|home|love|thanks)\b/iu.test(text)
              ? "joy"
              : "calm";
      const shot =
        i === 0
          ? "pair"
          : emotion === "wonder" || emotion === "sad"
            ? "face"
            : pick(["talk", "face", "pair"]);
      return cut(
        shot,
        role,
        emotion,
        text,
        Math.min(96, Math.max(23, Math.ceil(11 + text.length * 0.88))),
      );
    });
    story.splice(1, story.length - 2, ...adapted);
  }
  const movement = random(seedOf(cue + "@" + seed));
  for (const c of story) {
    c.action =
      c.shot === "vista"
        ? "auto"
        : c.emotion === "wonder"
          ? "lookUp"
          : c.emotion === "sad"
            ? "turn"
            : movement() < 0.5
              ? "nod"
              : "auto";
    c.move =
      c.shot === "vista"
        ? "right"
        : c.shot === "face"
          ? "push"
          : movement() < 0.32
            ? "pull"
            : "auto";
    c.setting = "auto";
    c.lighting = "auto";
  }
  const suffix = {
    station: "on Platform Nine",
    harbor: "at Low Tide",
    shrine: "by the Red Gate",
  }[place];
  return {
    version: 1,
    seed,
    cue,
    place,
    light,
    lead,
    partner,
    motif,
    arc,
    title: token + " " + suffix,
    cuts: story,
  };
}

export function project(input) {
  const check = (ok, key) => {
    if (!ok) throw Error("Invalid anime project field " + key);
  };
  check(input?.version === 1, "version");
  const text = (value, n) => typeof value === "string" && value.length <= n;
  check(
    text(input.seed, 96) && text(input.cue, 3200) && text(input.title, 100),
    "text",
  );
  for (const [key, list] of Object.entries({
    place: places,
    light: lights,
    lead: castIds,
    partner: castIds,
    motif: motifs,
    arc: arcs,
  }))
    check(list.includes(input[key]), key);
  check(input.lead !== input.partner, "cast");
  check(
    Array.isArray(input.cuts) &&
      input.cuts.length > 0 &&
      input.cuts.length <= 24,
    "cuts",
  );
  const cuts = input.cuts.map(
    (
      {
        shot,
        role,
        emotion,
        line,
        frames,
        action = "auto",
        move = "auto",
        setting = "auto",
        lighting = "auto",
      },
      i,
    ) => {
      check(
        shots.includes(shot) &&
          ["lead", "partner"].includes(role) &&
          emotions.includes(emotion) &&
          text(line, 120) &&
          Number.isInteger(frames) &&
          frames >= 6 &&
          frames <= 96,
        "cut " + (i + 1),
      );
      check(
        actions.includes(action) &&
          moves.includes(move) &&
          (setting === "auto" || places.includes(setting)) &&
          (lighting === "auto" || lights.includes(lighting)),
        "direction " + (i + 1),
      );
      return {
        shot,
        role,
        emotion,
        line,
        frames,
        action,
        move,
        setting,
        lighting,
      };
    },
  );
  const { seed, cue, title, place, light, lead, partner, motif, arc } = input;
  return {
    version: 1,
    seed,
    cue,
    title,
    place,
    light,
    lead,
    partner,
    motif,
    arc,
    cuts,
  };
}

export const frameCount = (film) => film.cuts.reduce((n, c) => n + c.frames, 0);
const clamp = (n) => Math.min(1, Math.max(n, 0));
const ease = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));
export function direct(film, frame) {
  if (!Number.isFinite(frame))
    throw RangeError("Specify a finite frame number.");
  frame = Math.max(0, Math.min(frameCount(film) - 1, Math.floor(frame)));
  let age = frame,
    index = 0;
  while (age >= film.cuts[index].frames) age -= film.cuts[index++].frames;
  const cut = film.cuts[index],
    time = frame / fps,
    u = age / (cut.frames - 1);
  const mix = ease(u);
  const seed = seedOf(film.seed + "|" + film.cue);
  const firstLeft = seed % 2 ? 1 : -1;
  const focus = cut.role === "lead" ? firstLeft : -firstLeft;
  const drift = Math.sin(time * 0.53 + (seed % 37));
  const side = (index % 2 ? -1 : 1) * firstLeft;
  const place = places.includes(cut.setting) ? cut.setting : film.place;
  const light = lights.includes(cut.lighting) ? cut.lighting : film.light;
  const slide =
    { locked: 0, push: 0, pull: 0, left: -1.42, right: 1.42 }[cut.move] ??
    side * 0.53;
  const pan = (cut.shot === "face" ? -0.27 * focus : 0) + slide * (mix - 0.5);
  const zoom =
    cut.move === "push"
      ? 1 + 0.145 * mix
      : cut.move === "pull"
        ? 1 + 0.145 * (1 - mix)
        : ["locked", "left", "right"].includes(cut.move)
          ? 1
          : 1 +
            (cut.shot === "face" ? 0.09 : 0.045) *
              (index % 3 === 2 ? 1 - mix : mix);
  const wind =
    0.4 + 0.21 * drift + 0.3 * Math.sin((Math.PI * frame) / frameCount(film));
  const actors = [];
  const together = cut.shot === "pair" || cut.shot === "wide";
  if (cut.shot !== "vista")
    for (const role of together ? ["lead", "partner"] : [cut.role]) {
      const id = film[role],
        facing = role === "lead" ? firstLeft : -firstLeft;
      const active = role === cut.role;
      const phase = time + (seedOf(id + film.seed) % 800) * 0.01;
      const speaking =
        active &&
        !!cut.line &&
        age >= Math.min(3, Math.floor(cut.frames / 5)) &&
        age < cut.frames - Math.min(4, Math.floor(cut.frames / 5));
      const beat = Math.sin(phase * 16.3) * 0.29 + Math.cos(phase * 9.2) * 0.23;
      const gaze = ease((u - 0.17) / 0.32);
      const shot = cut.shot === "pair" ? "talk" : cut.shot;
      const base = together
        ? shot === "wide"
          ? 0.163
          : 0.239
        : shot === "face"
          ? 0.09
          : 0.132;
      const action = active ? cut.action : "auto";
      const lift = ease((u - 0.08) / 0.8);
      const nod =
        action === "nod" ? Math.sin(Math.PI * ease((u - 0.28) / 0.45)) : 0;
      const turn = action === "turn" ? 1.12 * ease((u - 0.11) / 0.66) : 0;
      const rise = action === "lookUp" ? 0.51 * gaze : 0;
      const progress =
        action === "hold"
          ? 0
          : action === "lower"
            ? lift
            : action === "lift"
              ? 1 - lift
              : undefined;
      actors.push({
        id,
        role,
        shot,
        facing,
        time,
        light,
        progress,
        x: 0.5 - facing * base - (mix - 0.5) * slide * 0.068,
        zoom,
        emotion: active
          ? cut.emotion
          : film.arc === "farewell"
            ? "sad"
            : "calm",
        turn: 0.18 + 0.39 * gaze - turn + 0.065 * Math.cos(phase * 1.9),
        pitch:
          rise -
          0.59 * nod +
          (active ? -0.18 : 0.08) +
          0.16 * Math.sin(phase * 1.36) +
          (speaking ? 0.13 * beat : 0),
        look: 0.48 + 0.28 * gaze - turn + 0.1 * Math.sin(phase * 0.88),
        gesture: active ? Math.sin(Math.PI * u) ** 2 * 0.87 : 0.09,
        talk: speaking ? clamp(0.44 + beat) : 0,
        blink: 1 - ease(Math.abs((phase % 3.63) - 1.82) / 0.14),
      });
    }
  return {
    cut,
    index,
    age,
    frame,
    time,
    u,
    seed,
    wind,
    pan,
    zoom,
    actors,
    focus,
    place,
    light,
    motif: film.motif,
    subtitle: age >= 2 && age < cut.frames - 2 ? cut.line : "",
  };
}
