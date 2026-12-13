import { combatCue, combatJoints, sampleJoints } from "./shore-combat.mjs";

const ismene = "greek-ismene";
const cast = { vale: "vale", moth: "pip", keeper: "keeper", [ismene]: ismene };
const traveller = (id) => id === "vale" || id === ismene;
async function fetchModel(name, signal) {
  if (name === ismene) {
    const { greekModels } = await import("./greek-models.mjs");
    return greekModels()(name, signal);
  }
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
    stage.matches('[data-blind], [data-place-covered="true"], [data-sleep]:not([data-sleep="dim"], [data-sleep="lift"])') ||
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
  if (id === ismene) {
    // A changed identity, such as Tiresias, keeps its own portrait.
    const source = figure.querySelector(".portrait-body > img")?.dataset.source;
    if (source !== "./assets/greek-drama/chthonic-ismene.png" ||
        figure.dataset.combatArt || !["listen", "speak", "walk"].includes(actor.pose)) return null;
  }
  const item = figure.querySelector(".portrait-held-item");
  if (
    item &&
    (item.dataset.covered === "true" ||
      (item.dataset.item === "lamp" && !actor.lamp))
  )
    return null;
  return id === ismene ? { ...actor, carrying: !!item } : actor;
}

function performanceFor(previous, actor, state, place, now) {
  const { id, lamp, lit, walking, facing, selected, carrying = lamp } = actor;
  const same = previous && previous.place === place && previous.lamp === lamp;
  let action = same && !state.reduced ? previous.action : null;
  if (state.reduced) action = null;
  else if (walking && (!same || !previous.walking))
    action = {
      name: traveller(id) && !carrying ? "Walk Empty" : "Walk",
      start: now,
      duration: traveller(id) ? 28 / 24 : 1,
    };
  else if (traveller(id) && same && lamp && lit !== previous.lit)
    action = {
      name: lit ? "Light" : "Douse",
      start: now,
      duration: lit ? 36 / 24 : 40 / 24,
    };
  else if (!traveller(id) && selected && !previous?.selected && !walking)
    action = {
      name: id === "moth" ? "Offer" : "Hush",
      start: now,
      duration: id === "moth" ? 2 : 3,
    };
  return {
    id,
    selected,
    preview: actor.preview,
    carrying,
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
  const { facing, action, reduced, start } = current;
  const direction = facing === "left" ? -1 : 1;
  const idle = {
    name: traveller(current.id) && !current.carrying ? "Ground Idle" : "Idle",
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

function portrait(stage, id, prop, ready, sceneGL) {
  let figure, canvas, gl, draw, observer, current;
  let resources, mesh, loading;
  let cue, standing;
  let stopped = false,
    frame = 0,
    last = 0;
  const lifetime = new AbortController();
  const visibility = sceneGL && new MutationObserver(ready);

  function hide() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    observer?.disconnect();
    visibility?.disconnect();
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
    draw = canvas = gl = mesh = resources = null;
  }

  function grip(dx, y, h) {
    const item = figure.querySelector(
      '.portrait-held-item:not([data-item="lamp"])',
    );
    if (item) {
      const left = 50 + (100 * dx * h) / Math.max(1, figure.clientWidth);
      item.style.setProperty("--grip-x", left.toFixed(1) + "%");
      item.style.setProperty("--grip-y", (100 * y).toFixed(1) + "%");
    }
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
        grip(dx, y, h);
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
    if (!figure || document.hidden) return;
    if (sceneGL && !stage.hasAttribute("data-combat")) {
      canvas?.remove();
      observer?.disconnect();
      if (mesh) ready();
      return;
    }
    // The Greek cast uses the card game's original combat portraits.
    if (id === ismene) {
      delete figure.dataset.shoreModel;
      return;
    }
    if (!canvas) setupPortrait();
    if (!canvas) return;
    const body = figure.querySelector(".portrait-body");
    if (canvas.parentNode !== body) {
      body.append(canvas);
      observer.observe(body);
    }
    if (draw) paint(performance.now());
    else if (!loading) {
      delete figure.dataset.shoreModel;
      loading = load(gl)
        .then((render) => {
          if (stopped) return;
          draw = render;
          refresh();
        })
        .catch(dispose);
    }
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

  async function load(context) {
    const { signal } = lifetime;
    resources ??= Promise.all([
      import("./shore-actor-render.mjs"),
      fetchModel(cast[id], signal),
      prop(),
    ]);
    const [module, bytes, lamp] = await resources;
    if (!signal.aborted) return module.createPortrait(context, id, bytes, lamp);
  }

  function setupPortrait() {
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.dataset.shoreActor = id;
    try {
      gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
    } catch {
      return dispose();
    }
    if (!gl) return dispose();
    canvas.addEventListener("webglcontextlost", dispose, {
      signal: lifetime.signal,
    });
    observer = new ResizeObserver(refresh);
  }

  function update(state) {
    if (stopped) return;
    const actor = visibleActor(stage, state, id);
    if (!actor || !actor.figure.querySelector(".portrait-body")) return hide();
    if (actor.figure !== figure) {
      hide();
      figure = actor.figure;
      visibility?.observe(figure, {
        attributes: true,
        attributeFilter: ["class", "aria-hidden"],
      });
    }
    if (!resources) {
      const { signal } = lifetime;
      document.addEventListener("visibilitychange", refresh, { signal });
      if (id !== ismene) stage.addEventListener("standoff", standoff, { signal });
      if (sceneGL)
        load(sceneGL)
          .then((render) => {
            if (stopped) return;
            mesh = render;
            refresh();
          })
          .catch(dispose);
    }
    const place =
      state.place ?? stage.querySelector("#backdrop")?.dataset.place;
    current = performanceFor(current, actor, state, place, performance.now());
    if (id !== ismene && !stage.hasAttribute("data-combat")) rest();
    refresh();
  }

  function step(now) {
    if (
      !figure ||
      !mesh ||
      !stage.contains(figure) ||
      figure.getAttribute("aria-hidden") === "true" ||
      figure.classList.contains("entering")
    )
      return null;
    const stance = figure.dataset.traversing ? null : standing;
    const pose = mesh(
      { ...sample(current, now, stance, figure.dataset.facing), now },
      figure,
    );
    if (!pose) return null;
    if (!figure.dataset.shoreModel) figure.dataset.shoreModel = id;
    if (figure.querySelector('.portrait-held-item:not([data-item="lamp"])'))
      grip(pose[0], pose[1], figure.clientHeight);
    return pose[2];
  }
  return { update, dispose, step, refresh };
}

export function createShoreActors(stage, ready, gl) {
  let lamp;
  const prop = () => (lamp ??= fetchModel("lamp"));
  const layers = Object.keys(cast).map((id) =>
    portrait(stage, id, prop, ready, gl),
  );
  const changes = new MutationObserver(() => {
    for (const layer of layers) layer.refresh();
    ready?.();
  });
  changes.observe(stage, {
    attributes: true,
    attributeFilter: ["data-combat"],
  });
  let draws = [],
    scene;
  return {
    step(now, lighting) {
      scene = lighting;
      draws = stage.hasAttribute("data-combat")
        ? []
        : layers.map((layer) => layer.step(now)).filter(Boolean);
      return draws.length;
    },
    render(mirror) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindSampler(0, null);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
      try {
        for (const draw of draws) draw(scene, mirror);
      } finally {
        gl.bindVertexArray(null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.useProgram(null);
      }
    },
    update(state) {
      for (const layer of layers) layer.update(state);
    },
    dispose() {
      changes.disconnect();
      for (const layer of layers) layer.dispose();
    },
  };
}
