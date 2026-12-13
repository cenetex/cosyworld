import cast from "../shared-cast.json" with { type: "json" };
import { program } from "./light.mjs";
import { travellerAssets } from "./traveller-assets.mjs";
import { player, drawCompany, order } from "./studio-stage.mjs";
import { createClothCompute } from "./cloth-compute.mjs";

const get = (selector) => document.querySelector(selector);
const canvas = get("canvas"),
  status = get("output");
const zoom = get("#zoom"),
  play = get("#play"),
  walk = get("#walk"),
  group = get("#group"),
  gesture = get("#gesture"),
  bend = get("#bend"),
  gpu = get("#compute"),
  effects = get("details"),
  wind = get("#wind"),
  materials = get("#materials");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const swatches = {
  black: "#26222e",
  red: "#d53639",
  orange: "#ec802e",
  yellow: "#ffc844",
  green: "#7da04b",
  blue: "#3767ad",
  indigo: "#614e91",
  violet: "#b379bb",
};

const orbit = get("#orbit"),
  pitch = get("#pitch"),
  face = get("#face"),
  dusk = get("#dusk"),
  holds = get("#holds"),
  compare = get("#compare");
const players = cast.avatars;
let roster = players;
const residents = get("#residents");
const examples = JSON.parse(get("#resident-list")?.textContent ?? "[]");
function resident(n, i) {
  return {
    id: "guest-" + n,
    name: "#" + n,
    title: "Shore resident",
    color: players[i % players.length].color,
    text: "Generated from a stable identity. Compare the profile, brow and smile under the same light.",
  };
}
let visitors = examples.map(resident);
function studio() {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true });
  if (!gl) throw Error("WebGL 2 unavailable");
  const u = program(gl),
    load = travellerAssets();
  gl.enable(gl.DEPTH_TEST);
  gl.uniform1i(u.room, 2);
  gl.uniform4f(u.effect, 0, -1, 1, 1);
  let people = [],
    loading,
    frame,
    drag,
    angle,
    previous,
    compute,
    action,
    elapsed = 0;
  let style = "painted",
    portrait = true,
    walking = false,
    perform = false,
    playing = !reduced.matches;
  const buttons = [zoom, play, walk, group, gesture, bend];
  for (const button of buttons) button.disabled = true;

  function request() {
    if (!frame && !gl.isContextLost()) frame = requestAnimationFrame(draw);
  }
  function seek() {
    for (const person of people) person.seek();
    elapsed = 0;
    action = null;
    previous = null;
  }
  function draw(now) {
    frame = 0;
    if (!people.length) return;
    const dt = playing && previous != null ? (now - previous) / 1000 : 0;
    previous = now;
    if (dt < 1) elapsed += Math.min(dt, 0.25);
    if (action) {
      action.time = elapsed;
      if (elapsed >= action.duration) {
        seek();
        controls();
      }
    }
    if (orbit.checked && dt < 1 && !drag) angle += dt * 0.42;
    const ratio = innerWidth / innerHeight;
    const density = Math.min(
      devicePixelRatio,
      2,
      (people.length > 1 ? 1600 : 2048) / Math.max(innerWidth, innerHeight),
    );
    const w = Math.round(innerWidth * density),
      h = Math.round(innerHeight * density);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    const narrow = ratio <= 1;
    const floor =
      (get(
        narrow || style === "compare" ? "main div" : "footer",
      ).getBoundingClientRect().top -
        12) /
      innerHeight;
    const top =
      people.length > 1 || style === "compare"
        ? narrow
          ? Math.max(
              0.155,
              (get("aside").getBoundingClientRect().bottom + 8) / innerHeight,
            )
          : Math.max(
              0.125,
              (get("header").getBoundingClientRect().bottom + 7) / innerHeight,
            )
        : narrow
          ? get("h2").getBoundingClientRect().bottom / innerHeight + 0.035
          : 0.065;
    const settings = {
      pitch: (pitch.valueAsNumber * Math.PI) / 180,
      expression: face.value,
      holds: holds.checked,
      dusk: dusk.valueAsNumber / 100,
      ratio,
      top,
      floor,
      portrait,
      time: elapsed,
      dt,
      angle,
      walk: walking,
      perform,
      action,
      moving: !reduced.matches,
      wind: wind.checked,
      materials: materials.checked,
      compute,
    };
    if (style === "compare") {
      // Both sides use the same time. Advance cloth and springs only once.
      const stacked = narrow && h > 1.2 * w;
      const cw = stacked ? w : Math.floor(w / 2);
      const from = stacked ? Math.ceil((1 - floor) * h) : 0;
      const height = stacked
        ? Math.max(1, Math.floor(((floor - top) * h) / 2))
        : h;
      const half = {
        ...settings,
        compare: true,
        ratio: cw / height,
        top: stacked ? 0.035 : top,
        floor: stacked ? 0.97 : floor,
      };
      gl.clearColor(0.03, 0.1, 0.14, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST);
      for (const anime of [false, true]) {
        const x = anime ? w - cw : 0;
        const y = stacked ? from + (anime ? 0 : height) : 0;
        gl.viewport(x, y, cw, height);
        gl.scissor(x, y, cw, height);
        drawCompany(gl, u, people, { ...half, anime, dt: anime ? 0 : dt });
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.viewport(0, 0, w, h);
    } else
      drawCompany(gl, u, people, { ...settings, anime: style === "painted" });
    if (playing) request();
  }

  function controls() {
    const first = people[0]?.model;
    if (!first) return;
    const grouped = people.length > 1;
    if (grouped && style === "compare") style = "painted";
    compare.disabled = grouped;
    get("#group").disabled = style === "compare";
    dusk.disabled = style === "original";
    for (const b of get("aside").children)
      b.setAttribute("aria-pressed", b.id === style);
    document.body.classList.toggle("comparison", style === "compare");
    wind.disabled = !first.hasHem || reduced.matches;
    gpu.parentNode.hidden = !navigator.gpu || wind.disabled || !wind.checked;
    document.body.classList.toggle("grouped", grouped);
    group.textContent = grouped ? "Solo" : "Group";
    group.setAttribute("aria-pressed", grouped);
    play.textContent = playing ? "Pause" : "Play";
    zoom.hidden = grouped;
    zoom.textContent = portrait ? "Full figure" : "Portrait";
    zoom.setAttribute("aria-pressed", portrait);
    walk.textContent = first.locomotion === "Roll" ? "Roll" : "Walk";
    walk.setAttribute("aria-pressed", walking);
    walk.hidden = !first.locomotion;
    gesture.disabled = !!action;
    gesture.setAttribute("aria-pressed", perform);
    gesture.textContent = perform ? "Hold Lamp" : "Greet";
    bend.hidden = grouped || !first.clips.has("Set Down");
    bend.disabled = !!action;
    previous = null;
    request();
  }
  async function choose(actor, grouped = people.length > 1) {
    loading?.abort();
    const job = (loading = new AbortController());
    const { signal } = job;
    status.removeAttribute("data-ready");
    status.textContent = "Arriving…";
    const created = [];
    const index = roster.indexOf(actor);
    const actors = grouped
      ? [actor, ...[1, 3, 5].map((n) => roster[(index + n) % roster.length])]
      : [actor];
    try {
      async function obtain(a) {
        const current = people.find((p) => p.actor === a);
        if (current) return current;
        const data = await load(a.id, signal);
        signal.throwIfAborted();
        const p = player(gl, a, data);
        created.push(p);
        return p;
      }
      const first = await obtain(actor);
      const next = [first, ...(await Promise.all(actors.slice(1).map(obtain)))];
      signal.throwIfAborted();
      for (const old of people) if (!next.includes(old)) old.model.dispose();
      people = next;
      for (const button of buttons) button.disabled = false;
      angle = first.model.framing.turn;
      drag = null;
      walking = perform = false;
      if (grouped) portrait = false;
      seek();
      get("small").textContent =
        "Traveller " +
        String(index + 1).padStart(2, "0") +
        " / " +
        String(roster.length).padStart(2, "0");
      get("h1").textContent = actor.name;
      get("h2").textContent = actor.title;
      get("p").textContent = actor.text;
      for (const button of get("nav").children)
        button.setAttribute("aria-pressed", button.value === actor.id);
      status.textContent = grouped
        ? order.map((i) => actors[i].name).join(" · ")
        : "Drag to turn and tilt · Home to reset";
      status.dataset.ready = "";
      controls();
    } catch (error) {
      for (const p of created) p.model.dispose();
      if (signal.aborted) return;
      job.abort();
      console.error(error);
      status.textContent =
        "Could not load the traveller. Select a name to retry.";
    }
  }
  function list() {
    get("nav").replaceChildren();
    for (const actor of roster) {
      const button = document.createElement("button");
      button.value = actor.id;
      button.textContent = actor.name;
      button.style.setProperty("--tone", swatches[actor.color]);
      button.onclick = () => choose(actor);
      get("nav").append(button);
    }
  }
  list();
  residents.hidden = visitors.length < 4;
  function changeCast(next) {
    roster = next;
    document.body.classList.toggle("guests", roster === visitors);
    residents.textContent = roster === players ? "Residents" : "Travellers";
    list();
    choose(roster[0], false);
  }
  residents.onclick = () => changeCast(roster === players ? visitors : players);
  if (get("#resident-list")?.hasAttribute("data-live")) {
    get("#generate").hidden = false;
    get("#generate").onsubmit = (event) => {
      event.preventDefault();
      const first = get("#number").valueAsNumber;
      visitors = Array.from({ length: 8 }, (_, i) =>
        resident((first + i) % 10000, i),
      );
      effects.open = false;
      changeCast(visitors);
    };
  }
  for (const b of get("aside").children)
    b.onclick = () => {
      style = b.id;
      effects.open = false;
      controls();
    };
  for (const el of [face, pitch, dusk, holds]) el.oninput = request;
  orbit.onchange = () => {
    if (orbit.checked) playing = true;
    controls();
  };
  function resetView() {
    angle = people[0]?.model.framing.turn ?? 0;
    orbit.checked = false;
    pitch.value = "0";
    dusk.value = "18";
    face.value = "idle";
    request();
  }
  get("#reset").onclick = resetView;
  group.onclick = () => choose(people[0].actor, people.length === 1);
  play.onclick = () => {
    playing = !playing;
    controls();
  };
  walk.onclick = () => {
    walking = !walking;
    perform = false;
    seek();
    if (walking) playing = true;
    controls();
  };
  gesture.onclick = () => {
    perform = !perform;
    walking = false;
    seek();
    effects.open = false;
    controls();
  };
  bend.onclick = () => {
    seek();
    const clips = people[0].model.clips;
    action = {
      time: 0,
      duration: clips.get("Set Down").duration + clips.get("Pick Up").duration,
    };
    portrait = walking = perform = false;
    playing = true;
    effects.open = false;
    controls();
  };
  zoom.onclick = () => {
    portrait = !portrait;
    controls();
  };
  materials.onchange = request;
  wind.onchange = () => {
    for (const p of people) p.seek();
    controls();
  };
  gpu.parentNode.hidden = !navigator.gpu;
  function unavailable() {
    compute = null;
    gpu.checked = false;
    get("#device").textContent = "Using CPU cloth";
    request();
  }
  gpu.onchange = async () => {
    compute?.dispose();
    compute = null;
    get("#device").textContent = "";
    if (!gpu.checked) return;
    gpu.disabled = true;
    try {
      compute = await createClothCompute(unavailable);
    } catch {
      unavailable();
    } finally {
      gpu.disabled = false;
      request();
    }
  };
  canvas.onpointerdown = (e) => {
    if (!people.length) return;
    effects.open = false;
    orbit.checked = false;
    drag = { x: e.clientX, y: e.clientY, tilt: pitch.valueAsNumber, angle };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    pitch.value = String(drag.tilt + ((drag.y - e.clientY) * 64) / innerHeight);
    angle = drag.angle + ((e.clientX - drag.x) * 6) / innerWidth;
    request();
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.onkeydown = (e) => {
    if (e.key === "Home") resetView();
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      pitch.valueAsNumber += e.key === "ArrowUp" ? 2 : -2;
      e.preventDefault();
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      orbit.checked = false;
      angle += e.key === "ArrowLeft" ? -0.16 : 0.16;
      e.preventDefault();
    }
    request();
  };
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && effects.open) {
      effects.open = false;
      get("summary").focus();
    }
  });
  reduced.onchange = () => {
    playing = !reduced.matches;
    for (const p of people) p.seek();
    controls();
  };
  window.addEventListener("resize", request);
  canvas.addEventListener("webglcontextlost", (e) => {
    compute?.dispose();
    e.preventDefault();
  });
  canvas.addEventListener("webglcontextrestored", () => location.reload());
  choose(
    cast.avatars.find((a) => a.id === location.hash.slice(1)) ??
      cast.avatars[0],
  );
}
try {
  studio();
} catch (error) {
  console.error(error);
  status.textContent = "Enable WebGL 2 and reload to view the travellers.";
  get("main div").hidden = get("details").hidden = true;
}
