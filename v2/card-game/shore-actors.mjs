import { combatCue, combatJoints, sampleJoints } from "./shore-combat.mjs";

const cast = { vale: "vale", moth: "pip", keeper: "keeper" };
async function fetchModel(name, signal) {
  const url = new URL(
    "./assets/black-pond/cast/" + name + ".glb",
    import.meta.url,
  );
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Cannot load " + name);
  return response.arrayBuffer();
}

function visibleActor(stage, state, id) {
  const actor = state?.actors.find((a) => a.id === id);
  if (
    !actor ||
    !stage.contains(actor.figure) ||
    stage.matches('[data-blind], [data-place-covered="true"], [data-sleep]') ||
    !["listen", "speak", "walk", "threaten", "attack", "guard"].includes(
      actor.pose,
    )
  )
    return null;
  const figure = actor.figure;
  if (
    figure.matches('[aria-hidden="true"]') ||
    figure.querySelector(".portrait-body > img[data-shade]")
  )
    return null;
  const item = figure.querySelector(".portrait-held-item");
  if (
    item &&
    (item.dataset.covered === "true" ||
      (item.dataset.item === "lamp" && !actor.lamp))
  )
    return null;
  return actor;
}

function performanceFor(previous, actor, state, place, now) {
  const { id, lamp, lit, walking, facing, selected } = actor;
  const same = previous && previous.place === place && previous.lamp === lamp;
  let action = same && !state.reduced ? previous.action : null;
  if (state.reduced) action = null;
  else if (walking && (!same || !previous.walking))
    action = {
      name: id === "vale" && !lamp ? "Walk Empty" : "Walk",
      start: now,
      duration: id === "vale" ? 28 / 24 : 1,
    };
  else if (id === "vale" && same && lamp && lit !== previous.lit)
    action = {
      name: lit ? "Light" : "Douse",
      start: now,
      duration: lit ? 36 / 24 : 40 / 24,
    };
  else if (id !== "vale" && selected && !previous?.selected && !walking)
    action = {
      name: id === "moth" ? "Offer" : "Hush",
      start: now,
      duration: id === "moth" ? 2 : 3,
    };
  return {
    id,
    selected,
    preview: actor.preview,
    lamp,
    lit,
    walking,
    facing,
    place,
    action,
    night: state.night,
    reduced: state.reduced,
    start: same ? previous.start : now,
  };
}

function sample(current, now, combat, toward) {
  const { lamp, facing, action, reduced, start } = current;
  const direction = facing === "left" ? -1 : 1;
  const idle = {
    name: current.id === "vale" && !lamp ? "Ground Idle" : "Idle",
    time: reduced ? 0 : (now - start) / 1000,
  };
  if (combat)
    return {
      ...current,
      ...idle,
      combat,
      turn: toward === "left" ? -1.12 : 1.12,
    };
  const turn =
    current.id === "vale" ? (direction > 0 ? 0.19 : -0.72) : direction * 0.37;
  const time = action ? (now - action.start) / 1000 : 0;
  if (!action || time >= action.duration) return { ...current, ...idle, turn };
  const u = Math.min(1, time / 0.2, (action.duration - time) / 0.2);
  const mix = u * u * (3 - 2 * u);
  const angle = action.name.startsWith("Walk") ? direction * 1.03 : turn;
  return {
    ...current,
    name: action.name,
    time,
    prior: idle,
    mix,
    turn: turn + (angle - turn) * mix,
  };
}

function portrait(stage, id, prop, ready) {
  let figure, canvas, gl, draw, observer, current;
  let cue, standing;
  let stopped = false,
    frame = 0,
    last = 0;
  const lifetime = new AbortController();

  function hide() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    observer?.disconnect();
    if (figure) delete figure.dataset.shoreModel;
    canvas?.remove();
    figure = current = cue = standing = null;
  }

  function dispose() {
    if (stopped) return;
    stopped = true;
    lifetime.abort();
    hide();
    if (gl && !gl.isContextLost())
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    draw = canvas = gl = null;
  }

  function paint(now) {
    frame = 0;
    if (!figure || !draw || document.hidden) return;
    if (!stage.contains(figure)) return hide();
    try {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio || 1, 2, 1000 / Math.max(w, h));
      const width = Math.round(scale * w),
        height = Math.round(scale * h);
      if (width !== canvas.width || height !== canvas.height) {
        canvas.width = width;
        canvas.height = height;
        last = 0;
      }
      const interval = 1000 / 24;
      if (figure.dataset.traversing || !last || now - last >= interval) {
        const combat = sampleJoints(cue, now) ?? standing;
        const [dx, y] = draw({
          ...sample(current, now, combat, figure.dataset.facing),
          now,
        });
        const item = figure.querySelector(
          '.portrait-held-item:not([data-item="lamp"])',
        );
        if (item) {
          const left = 50 + (100 * dx * h) / Math.max(1, figure.clientWidth);
          item.style.setProperty("--grip-x", left.toFixed(1) + "%");
          item.style.setProperty("--grip-y", (100 * y).toFixed(1) + "%");
        }
        if (!last && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR))
          return dispose();
        if (!figure.dataset.shoreModel) {
          figure.dataset.shoreModel = id;
          ready?.();
        }
        last =
          last && !figure.dataset.traversing
            ? now - ((now - last) % interval)
            : now;
      }
      if (!current.reduced && !figure.dataset.traversing)
        frame = requestAnimationFrame(paint);
    } catch {
      dispose();
    }
  }

  function refresh() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (figure && draw && !document.hidden) paint(performance.now());
  }

  function rest() {
    const pips = figure.querySelector(":scope > .combat-pips");
    standing =
      pips &&
      combatJoints(
        id,
        pips.hasAttribute("data-guarding") ? "guard" : "ready",
        current.lamp,
      );
  }

  function standoff({ detail }) {
    if (!current) return;
    if (!detail) {
      if (!cue && !standing && !figure.querySelector(":scope > .combat-pips"))
        return;
      cue = null;
      rest();
    } else {
      const next = combatCue(id, detail);
      if (next) {
        const start = performance.now();
        cue = {
          start,
          duration: next.duration,
          from: sampleJoints(cue, start) ?? standing,
          to: combatJoints(id, next.pose, current.lamp),
        };
      } else if (detail.phase !== "telegraph") return;
    }
    refresh();
  }

  async function load() {
    const { signal } = lifetime;
    const [module, bytes, lamp] = await Promise.all([
      import("./shore-actor-render.mjs"),
      fetchModel(cast[id], signal),
      prop(),
    ]);
    if (signal.aborted) return;
    draw = await module.createPortrait(gl, id, bytes, lamp);
    if (!signal.aborted) refresh();
  }

  function update(state) {
    if (stopped) return;
    const actor = visibleActor(stage, state, id);
    if (!actor) return hide();
    if (actor.figure !== figure) hide();
    const body = actor.figure.querySelector(".portrait-body");
    if (!body) return hide();
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      canvas.dataset.shoreActor = id;
      try {
        gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
      } catch {
        return dispose();
      }
      if (!gl) return dispose();
      const { signal } = lifetime;
      canvas.addEventListener("webglcontextlost", dispose, { signal });
      document.addEventListener("visibilitychange", refresh, { signal });
      stage.addEventListener("standoff", standoff, { signal });
      observer = new ResizeObserver(refresh);
      load().catch(dispose);
    }
    figure = actor.figure;
    if (canvas.parentNode !== body) {
      body.append(canvas);
      observer.observe(body);
    }
    const place =
      state.place ?? stage.querySelector("#backdrop")?.dataset.place;
    current = performanceFor(current, actor, state, place, performance.now());
    if (!stage.hasAttribute("data-combat")) rest();
    refresh();
  }

  function step(now) {
    if (!figure || (!current.reduced && !figure.dataset.traversing) || !draw)
      return;
    cancelAnimationFrame(frame);
    paint(now);
  }
  return { update, dispose, step };
}

export function createShoreActors(stage, ready) {
  let lamp;
  const prop = () => (lamp ??= fetchModel("lamp"));
  const layers = Object.keys(cast).map((id) =>
    portrait(stage, id, prop, ready),
  );
  return {
    step(now) {
      for (const layer of layers) layer.step(now);
    },
    update(state) {
      for (const layer of layers) layer.update(state);
    },
    dispose() {
      for (const layer of layers) layer.dispose();
    },
  };
}
