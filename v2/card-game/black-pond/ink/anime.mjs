import {
  createEngine,
  generate,
  fps,
  frameCount,
  project,
  scan,
  drawTrace,
  traceSvg,
} from "./anime-engine.mjs";
import {
  castIds,
  places,
  lights,
  motifs,
  arcs,
  shots,
  emotions,
  actions,
  moves,
} from "./anime-story.mjs";
import { score, soundtrack } from "./anime-score.mjs";
import { encodeMovie } from "./anime-video.mjs";
import {
  $,
  all,
  icon,
  range,
  save,
  options,
  label,
  tab,
  notice,
  readImage,
} from "./anime-controls.mjs";

const canvas = $("film"),
  ctx = canvas.getContext("2d", { alpha: false });
const engine = createEngine(canvas),
  music = soundtrack();
const fields = {
  lead: castIds,
  partner: castIds,
  place: places,
  light: lights,
  motif: motifs,
  arc: arcs,
};
const choices = Object.keys(fields);
const history = [];
let lastTrace,
  film,
  frame = 0,
  shot = -1,
  style = "anime",
  roll,
  paths,
  original,
  position = 0,
  loading = false;
const pressed = (id) => $(id).getAttribute("aria-pressed") === "true";
const flip = (id) => $(id).setAttribute("aria-pressed", String(!pressed(id)));
const weight = () => Number($("weight").value),
  detail = () => Number($("detail").value);
const rendering = () => ({
  style,
  weight: weight(),
  detail: detail(),
  captions: pressed("cc"),
});
const first = (i) => film.cuts.slice(0, i).reduce((a, c) => a + c.frames, 0);
const frames = () => (paths ? 72 : frameCount(film));
const display = (f) => (f / fps).toFixed(2) + "s";
const pen = () => ({ weight: weight(), color: $("inkColor").value });
const filename = () =>
  film.title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 72) || "Anime";
const safe = (fn) => async (e) => {
  try {
    await fn(e);
  } catch (err) {
    notice(err.message || String(err));
  }
};
const on = (id, fn) => ($(id).onclick = safe(fn));

for (const btn of all("[data-icon]")) icon(btn, btn.dataset.icon);
for (const [id, items] of Object.entries(fields)) options(id, items, true);
options("camera", shots);
options("emotion", emotions);
options("action", actions);
options("move", moves);
options("setting", ["auto", ...places]);
options("lighting", ["auto", ...lights]);
for (const btn of all("[data-page]")) btn.onclick = () => tab(btn.dataset.page);

function stop() {
  cancelAnimationFrame(roll);
  roll = 0;
  music.stop();
  icon($("play"), "play");
  $("play").setAttribute("aria-label", "Play");
}

function selectShot(index) {
  shot = index;
  const c = film.cuts[shot];
  for (const [i, b] of all("#strip button").entries())
    b.setAttribute("aria-current", String(i === shot));
  const active = $("strip").children[shot];
  if (active && $("strip").scrollWidth > $("strip").clientWidth) {
    const panel = $("strip").getBoundingClientRect(),
      box = active.getBoundingClientRect();
    if (box.left < panel.left || box.right > panel.right)
      $("strip").scrollLeft += box.left - panel.left - 4;
  }
  $("shotnum").textContent = "Shot " + String(index + 1).padStart(2, "0");
  $("camera").value = c.shot;
  $("speaker").value = c.role;
  $("emotion").value = c.emotion;
  for (const key of ["action", "move", "setting", "lighting"])
    $(key).value = c[key];
  $("line").value = c.line;
  $("frames").value = c.frames;
  $("duration").value = display(c.frames);
  range($("frames"));
  $("earlier").disabled = !index;
  $("later").disabled = index === film.cuts.length - 1;
  $("remove").disabled = film.cuts.length <= 1;
  $("duplicate").disabled = $("add").disabled = film.cuts.length >= 24;
}

function paint(n) {
  frame = Math.max(0, Math.min(frames() - 1, n));
  if (paths) {
    ctx.fillStyle = $("paperColor").value;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const k = Math.min(
      canvas.width / paths.width,
      canvas.height / paths.height,
    );
    ctx.save();
    ctx.translate(
      (canvas.width - paths.width * k) / 2,
      (canvas.height - paths.height * k) / 2,
    );
    ctx.scale(k, k);
    drawTrace(ctx, paths, { ...pen(), progress: frame / (frames() - 1) });
    ctx.restore();
    $("backend").textContent = "Vector trace";
    $("stats").textContent = paths.paths.length.toLocaleString() + " paths";
  } else {
    const s = engine.render(frame, rendering());
    lastTrace = s.paths;
    if (s.index !== shot) selectShot(s.index);
    $("backend").textContent =
      (s.backends.length
        ? s.backends.includes("canvas")
          ? "Drawn cast"
          : "WebGL 2"
        : "Scenery") + "  ·  1280 × 720  ·  12 fps";
    $("stats").textContent = s.strokes
      ? s.strokes.toLocaleString() + " paths"
      : "";
  }
  $("current").value = display(frame);
  $("length").value = display(frames());
  $("scrub").max = frames() - 1;
  $("scrub").value = frame;
  range($("scrub"));
}

function play() {
  if (!film || loading) return;
  if (roll) return stop();
  if (frame >= frames() - 1) paint(0);
  icon($("play"), "pause");
  $("play").setAttribute("aria-label", "Pause");
  let start;
  const reset = () => {
    if (pressed("sound") && !paths) music.play(film, frame / fps);
    start = performance.now() - (1000 * frame) / fps;
  };
  reset();
  const tick = (now) => {
    if (!roll) return;
    let n = Math.max(0, Math.floor(((now - start) * fps) / 1000));
    if (n >= frames()) {
      if (!pressed("loop")) {
        stop();
        paint(frames() - 1);
        return;
      }
      n = 0;
      paint(n);
      reset();
    }
    if (frame !== n) paint(n);
    roll = requestAnimationFrame(tick);
  };
  roll = requestAnimationFrame(tick);
}

function board() {
  const previous = all("#strip button");
  const buttons = film.cuts.map((cut, i) => {
    const key = JSON.stringify([
      film.seed,
      film.cue,
      film.lead,
      film.partner,
      film.place,
      film.light,
      film.motif,
      film.arc,
      first(i),
      frameCount(film),
      i,
      cut,
      style,
      weight(),
      detail(),
    ]);
    if (previous[i]?.previewKey === key) return previous[i];
    const b = document.createElement("button");
    b.previewKey = key;
    const preview = document.createElement("canvas");
    preview.width = 256;
    preview.height = 144;
    const info = document.createElement("span");
    const timing = document.createElement("small");
    timing.textContent = (cut.frames / fps).toFixed(1) + "s";
    info.append(label(cut.shot), timing);
    b.append(preview, info);
    b.title =
      "Shot " +
      (i + 1) +
      " · " +
      label(film[cut.role]) +
      " · " +
      label(cut.emotion);
    b.onclick = () => {
      stop();
      paint(first(i) + Math.floor(cut.frames / 2));
      tab("shot");
    };
    return b;
  });
  $("strip").replaceChildren(...buttons);
  $("count").textContent = film.cuts.length + " shots";
  for (const [i, b] of buttons.entries()) {
    if (b === previous[i]) continue;
    engine.render(first(i) + Math.floor(film.cuts[i].frames * 0.5), {
      ...rendering(),
      captions: false,
    });
    b.firstChild.getContext("2d").drawImage(canvas, 0, 0, 256, 144);
  }
}

function studyMode(active) {
  $("views").hidden = $("strip").hidden = $("add").hidden = active;
  for (const id of ["cc", "sound", "study"]) $(id).disabled = active;
  $("return").disabled = !active;
  $("save").disabled = active;
  document.querySelector('[data-page="shot"]').disabled = active;
  $("timeline").textContent = active ? "Stroke reveal" : "Storyboard";
  $("title").textContent = active ? "Ink study" : film.title;
  if (active) {
    $("count").textContent = "6 seconds";
    $("paperInfo").textContent = paths.paths.length
      ? paths.paths.length.toLocaleString() +
        " paths · " +
        paths.width +
        " × " +
        paths.height
      : "No contours found. Try higher detail or a different image.";
    tab("trace");
  } else {
    paths = original = null;
    $("paperInfo").textContent = "";
    $("count").textContent = film.cuts.length + " shots";
  }
}

function remember() {
  history.push({ film, frame: paths ? position : frame });
  if (history.length > 24) history.shift();
  $("undo").disabled = false;
}

async function load(data, n = 0, keep = true, reflect = false) {
  if (loading) return;
  const next = project(data);
  stop();
  loading = true;
  const waitForCast =
    !film || film.lead !== next.lead || film.partner !== next.partner;
  const panels = all("main, .tools");
  if (waitForCast) for (const panel of panels) panel.inert = true;
  $("loading").hidden = false;
  $("loading").textContent = "Preparing the cast…";
  $("generate").disabled = true;
  try {
    if (!(await engine.prepare(next))) return;
    if (keep && film) remember();
    film = next;
    studyMode(false);
    $("cue").value = film.cue;
    $("seed").value = film.seed;
    if (reflect) for (const id of choices) $(id).value = film[id];
    options("speaker", ["lead", "partner"]);
    for (const entry of $("speaker").options)
      entry.textContent = label(film[entry.value]);
    shot = -1;
    board();
    paint(n);
  } finally {
    loading = false;
    if (waitForCast) for (const panel of panels) panel.inert = false;
    $("loading").hidden = true;
    $("generate").disabled = false;
  }
}

function direction() {
  const form = { seed: $("seed").value, cue: $("cue").value };
  for (const key of choices) form[key] = $(key).value;
  if (form.lead && form.lead === form.partner)
    throw Error("Choose two different travellers.");
  return generate(form);
}
$("scene").onsubmit = safe(async (e) => {
  e.preventDefault();
  await load(direction());
});
on("shuffle", () => {
  $("seed").value = String(
    crypto.getRandomValues(new Uint32Array(1))[0] % 1000000,
  );
  return load(direction());
});
on("reset", () => {
  for (const id of choices) $(id).value = "";
});
on("undo", async () => {
  if (!history.length || loading) return;
  const last = history.pop();
  await load(last.film, last.frame, false, true);
  $("undo").disabled = !history.length;
});
function edit(action, offset = 0) {
  if (!film || paths || loading) return;
  stop();
  const next = structuredClone(film);
  action(next.cuts, shot);
  const index = shot + offset;
  const f = project(next);
  const n =
    f.cuts.slice(0, index).reduce((a, c) => a + c.frames, 0) +
    Math.floor(f.cuts[index].frames * 0.5);
  return load(f, n);
}

for (const event of ["focusin", "pointerdown", "input"])
  $("shot").addEventListener(event, stop);
for (const [id, key] of Object.entries({
  camera: "shot",
  speaker: "role",
  emotion: "emotion",
  line: "line",
  frames: "frames",
  action: "action",
  move: "move",
  setting: "setting",
  lighting: "lighting",
}))
  $(id).onchange = safe(() =>
    edit((cuts, i) => {
      cuts[i][key] = id === "frames" ? Number($(id).value) : $(id).value;
    }),
  );
$("frames").oninput = () => {
  $("duration").value = display(Number($("frames").value));
  range($("frames"));
};
on("add", () => {
  tab("shot");
  return edit(
    (list, i) =>
      list.splice(i + 1, 0, {
        shot: "talk",
        role: list[i].role === "lead" ? "partner" : "lead",
        emotion: "calm",
        frames: 36,
        line: "",
      }),
    1,
  );
});
on("duplicate", () =>
  edit((list, i) => list.splice(i + 1, 0, { ...list[i] }), 1),
);
on("remove", () =>
  edit((list, i) => list.splice(i, 1), shot === film.cuts.length - 1 ? -1 : 0),
);
for (const [id, d] of [
  ["earlier", -1],
  ["later", 1],
])
  on(id, () =>
    edit((list, i) => list.splice(i + d, 0, ...list.splice(i, 1)), d),
  );

for (const btn of all("[data-style]"))
  btn.onclick = () => {
    if (!film || loading) return;
    stop();
    style = btn.dataset.style;
    for (const b of all("[data-style]"))
      b.setAttribute("aria-pressed", String(b === btn));
    board();
    paint(frame);
  };
function controls() {
  for (const id of ["weight", "detail"]) {
    range($(id));
    $(id + "Value").value =
      id === "weight"
        ? weight().toFixed(2) + "×"
        : Math.round(100 * detail()) + "%";
  }
}
controls();
let redraw = 0;
for (const id of ["weight", "detail", "inkColor", "paperColor"])
  $(id).oninput = () => {
    controls();
    if (!film) return;
    stop();
    cancelAnimationFrame(redraw);
    redraw = requestAnimationFrame(() => {
      if (paths && id === "detail") {
        paths = scan(original, detail(), 1600);
        studyMode(true);
      }
      paint(frame);
    });
  };
function study(source, existing) {
  stop();
  if (!paths) position = frame;
  original = source;
  paths = existing ?? scan(source, detail(), 1600);
  studyMode(true);
  paint(frames() - 1);
  if (
    paths.paths.length &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    play();
}

function filmSource() {
  if (paths) return original;
  const buffer = document.createElement("canvas");
  buffer.width = canvas.width;
  buffer.height = canvas.height;
  engine.render(frame, {
    ...rendering(),
    style: style === "color" ? "color" : "source",
    captions: false,
  });
  buffer.getContext("2d").drawImage(canvas, 0, 0);
  paint(frame);
  return buffer;
}
on("study", () => study(filmSource(), lastTrace));
on("picture", () => $("source").click());
$("source").onchange = safe(async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) study(await readImage(f));
});
on("return", () => {
  stop();
  studyMode(false);
  paint(position);
  tab("scene");
});
on("open", () => $("project").click());
$("project").onchange = safe(async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (file.size > 100000)
    throw Error("Choose a saved anime project under 100 KB.");
  const data = JSON.parse(await file.text());
  project(data);
  const prefs = data.output;
  if (prefs) {
    if (["color", "anime", "ink"].includes(prefs.style)) style = prefs.style;
    for (const b of all("[data-style]"))
      b.setAttribute("aria-pressed", String(b.dataset.style === style));
    for (const id of ["weight", "detail"])
      if (Number.isFinite(prefs[id])) $(id).value = prefs[id];
    for (const id of ["cc", "sound"])
      if (typeof prefs[id] === "boolean")
        $(id).setAttribute("aria-pressed", String(prefs[id]));
    controls();
  }
  await load(data, 0, true, true);
  tab("scene");
});
on("save", () =>
  save(
    new Blob(
      [
        JSON.stringify(
          {
            ...film,
            output: {
              style,
              weight: weight(),
              detail: detail(),
              cc: pressed("cc"),
              sound: pressed("sound"),
            },
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    ),
    filename() + ".json",
  ),
);
on("play", play);
function seek(n) {
  if (film && !loading) {
    stop();
    paint(n);
  }
}
on("prev", () => seek(frame - 1));
on("next", () => seek(frame + 1));
$("scrub").oninput = (e) => seek(Number(e.target.value));
on("cc", () => {
  flip("cc");
  paint(frame);
});
on("loop", () => flip("loop"));
on("sound", () => {
  flip("sound");
  if (roll && pressed("sound")) music.play(film, frame / fps);
  else music.stop();
});
on("full", () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : canvas.parentNode.requestFullscreen(),
);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stop();
});
function menu(active) {
  $("formats").hidden = !active;
  $("export").setAttribute("aria-expanded", String(active));
}
on("export", () => {
  stop();
  menu($("formats").hidden);
});
document.addEventListener("click", (e) => {
  if (!e.target.closest("#export")) menu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") menu(false);
  if (
    e.target.closest("select,textarea,input,button,dialog") ||
    $("busy").open ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey
  )
    return;
  if (e.key === " ") {
    e.preventDefault();
    play();
  }
  if (e.key === "ArrowLeft") seek(frame - 1);
  if (e.key === "ArrowRight") seek(frame + 1);
});
on("still", () =>
  canvas.toBlob((blob) => save(blob, filename() + "-" + frame + ".png")),
);
on("vector", () => {
  const trace = paths ?? lastTrace ?? scan(filmSource(), detail());
  if (!trace.paths.length) return notice("No paths to export.");
  save(
    new Blob([traceSvg(trace, pen())], { type: "image/svg+xml" }),
    filename() + "-ink.svg",
  );
});
on("movie", async () => {
  stop();
  const start = frame;
  const controller = new AbortController();
  const dialog = $("busy");
  dialog.oncancel = (e) => {
    e.preventDefault();
    controller.abort();
  };
  $("cancel").onclick = () => controller.abort();
  const onProgress = (p) => {
    $("bar").value = p;
    $("progress").textContent =
      Math.round(p * 100) + "% · " + frames() + " frames";
  };
  onProgress(0);
  dialog.showModal();
  try {
    const blob = await encodeMovie(canvas, frames(), paint, {
      samples: !paths && pressed("sound") ? score(film) : null,
      signal: controller.signal,
      onProgress,
    });
    save(blob, filename() + (paths ? "-drawing" : "") + ".webm");
  } catch (e) {
    if (!controller.signal.aborted) throw e;
  } finally {
    dialog.close();
    paint(start);
  }
});

const query = new URLSearchParams(location.search);
const cue =
  query.get("cue") ??
  "Vale and Mara meet at the station at dusk. A paper bird returns.";
async function start() {
  const seed = query.get("seed") ?? "318";
  let initial;
  try {
    initial = generate({ cue, seed });
  } catch (error) {
    notice(error.message);
    initial = generate({ seed });
  }
  await load(initial, 0, false);
}
start().catch((error) => {
  $("loading").hidden = false;
  $("loading").textContent = "Unable to start. " + error.message;
});
