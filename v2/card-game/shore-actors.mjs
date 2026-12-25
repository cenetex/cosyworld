import { mediaUrl } from "./media.mjs";
import { portraitHeads } from "./shore-focus.mjs";
import { modelFamily } from "./stage-cast.mjs";
import { voidModels, voidSeed } from "./void-models.mjs";
import { shareContext, shareModel, unshareModel } from "./cast-portraits.mjs";
import { combatCue, combatJoints, sampleJoints, strikeMark, strikeStep } from "./shore-combat.mjs";
import { beastBody, beastHull, beastLimbs, beastMotion, beastStance, fallingLeaves } from "./beast-combat.mjs";
import { propMount } from "./shore-props.mjs";
import { placement, playable, sceneRig, companyRig } from "./shore-route.mjs";
import { linked, sceneTracer } from "./render/tracing.mjs";
import { figureView, leafShape, sculpted, shape } from "./render/stage-figures.mjs";
import { painter, prepainter } from "./realms/pond-paint.mjs";
import { stagePalette } from "./stage-light-view.mjs";
import { liveCue } from "./greek-stage.mjs";

const traveller = id => playable(id) || companyRig(id);
let residents, voidCast, sizer;
const sizes = new WeakMap();
function markOf(figure, { beat, phase, blend }) {
  const [own, foe] = [figure, figure.closest("#stage")?.querySelector(`[data-avatar="${CSS.escape(beat.targetId ?? "")}"]`)]
    .map(el => placement.get(el));
  if (!own?.point || !foe?.head) return;
  return strikeMark(Math.hypot(foe.point.x - own.point.x, foe.point.z - own.point.z) -
    (phase === "strike" && blend ? strikeStep(beat.weapon) : 0), own.head?.[1] ?? 1.5, foe.head[1], beat.outcome, foe.shielded, foe.front);
}
async function fetchModel(name, signal) {
  if (voidSeed(name) != null) return (voidCast ??= voidModels())(name,signal);
  if (modelFamily(name)) {
    const { loadCast } = await import("./stage-cast.mjs");
    return loadCast(name, signal);
  }
  if (name.startsWith("greek-")) {
    const { greekModels } = await import("./greek-models.mjs");
    return (residents ??= greekModels())(name, signal);
  }
  const url = mediaUrl(
    new URL(
      "./assets/black-pond/" + (playable(name) ? "" : "cast/") + name + ".glb",
      import.meta.url,
    ).href,
  );
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Cannot load " + name);
  return response.arrayBuffer();
}

function visibleActor(stage, state, id) {
  const actor = state?.actors.find((a) => a.id === id);
  if (
    !actor || actor.illustrated ||
    (!actor.remote && !actor.scenery && !stage.contains(actor.figure)) ||
    stage.matches('[data-blind], [data-place-covered="true"], [data-sleep]:not([data-sleep="dim"], [data-sleep="lift"])') ||
    !(actor.pose === "sleep" && actor.rest) &&
      !["listen", "speak", "walk", "threaten", "attack", "guard"].includes(actor.pose)
  )
    return null;
  const figure = actor.figure;
  if (
    figure.matches('[aria-hidden="true"]') && !actor.leaving
  )
    return null;
  const item = figure.querySelector(".portrait-held-item:not([data-trade-prop])");
  if (
    item &&
    (item.dataset.covered === "true" ||
      (item.dataset.item === "lamp" && !actor.lamp))
  )
    return null;
  const held = actor.props?.some(p => p.slot === "held");
  return state.company || playable(id) || held ? { ...actor, carrying: actor.lamp || !!item || !!held } : actor;
}

export const expressionOf = (actor, live) => live
  ? liveCue(live, actor.id, actor.selected, !!actor.figure.dataset.gaze)
  : { typing: false, expression: actor.pose === "speak" ? "speak"
    : actor.pose !== "listen" ? null
    : actor.selected ? "focus" : actor.figure.dataset.gaze ? "listen" : null };

function performanceFor(previous, actor, state, place, now, live) {
  const { id, lamp, lit, walking, facing, selected, carrying = lamp, fates, held } = actor;
  const same = previous && previous.place === place && previous.lamp === lamp && previous.rest === actor.rest;
  let action = same && !state.reduced ? previous.action : null;
  if (state.reduced || actor.rest) action = null;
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
    rest: actor.rest,
    preview: actor.preview,
    ...expressionOf(actor, live),
    carrying,
    lamp,
    lit,
    walking,
    facing,
    place,
    action,
    night: state.night,
    getPalette: state.getPalette,
    reduced: state.reduced,
    fates,
    held,
    props: actor.props,
    combatProps: actor.combatProps,
    mounts: (actor.combatProps ?? actor.props)?.flatMap(({ item }) => [propMount(item).bone, item]),
    shade: fates?.shade,
    start: same ? previous.start : now,
  };
}

function sample(current, now, combat, toward) {
  const { facing, action, reduced, start } = current;
  const direction = facing === "left" ? -1 : 1;
  if (current.rest) return {
    ...current, name: current.rest, lamp: false, lit: false, carrying: false,
    turn: direction * (current.rest === "Repose" ? .15 : .4),
    time: reduced ? 0 : (now - start) / 1000,
  };
  const idle = {
    name: traveller(current.id) && !current.carrying ? "Ground Idle" : "Idle",
    time: reduced ? 0 : (now - start) / 1000,
  };
  if (combat)
    return {
      ...current,
      ...idle,
      props: current.combatProps ?? current.props,
      combat,
      turn: toward === "left" ? -1.12 : 1.12,
    };
  const turn =
    playable(current.id) ? (direction > 0 ? 0.19 : -0.72) : direction * 0.37;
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

function sculptedPortrait(stage, id, ready, sceneGL, getSculptPaint, live) {
  let figure, current, mounted, company = false, seen, stopped = false, cue, leaf;
  const shakes = [];
  const body = beastBody(id, true), lifetime = new AbortController();

  function standoff({ detail }) {
    if (!current || !company) return;
    if (!detail) {
      cue = null;
      return;
    }
    const next = combatCue(id, detail), now = performance.now();
    if (!next) return;
    if (body.style === "rooted" && detail.phase === "impact" && detail.blend) {
      const { actorId, targetId } = detail.beat, foe = actorId === id ? targetId : targetId === id && actorId;
      const under = seen.scenery && [...stage.querySelectorAll("[data-avatar]")].find(el => el.dataset.avatar === foe);
      if (foe) shakes.push({ at: now, point: placement.get(under)?.point ?? placement.get(figure)?.point });
    }
    const from = beastMotion(body.style, cue, now) ?? beastStance(body.style, "ready");
    cue = { start: now, duration: next.duration, hold: next.hold, pose: next.pose, from };
  }
  stage.addEventListener?.("standoff", standoff, { signal: lifetime.signal });

  function hide() {
    if (figure) {
      delete figure.dataset.shoreModel;
      delete figure.dataset.shorePending;
    }
    figure = current = null;
  }

  function refresh() {
    if (!figure || document.hidden) return;
    if (!sceneGL || (!company && stage.hasAttribute("data-combat"))) {
      delete figure.dataset.shoreModel;
      delete figure.dataset.shorePending;
    }
  }

  function mountSculpture() {
    const asleep = Boolean(current.rest);
    if (mounted && mounted.asleep === asleep) return mounted;
    const model = shape(id, asleep, ready), paint = getSculptPaint();
    if (!model || !paint) return mounted;
    mounted?.mesh.dispose();
    mounted = { asleep, mesh: paint.mount(model), paint };
    if (body.style === "rooted") leaf ??= paint.mount(leafShape(seen.scenery ? 2 : 1));
    return mounted;
  }

  return {
    role: id,
    update(state) {
      if (stopped) return;
      const actor = visibleActor(stage, state, id);
      if (!actor || !sceneGL) return hide();
      const prior = current;
      if (actor.figure !== figure) {
        hide();
        figure = actor.figure;
      }
      company = !!(actor.remote || state.company);
      seen = actor;
      const place = actor.remote?.site.id ?? state.place ?? stage.querySelector("#backdrop")?.dataset.place;
      current = performanceFor(prior, actor, state, place, performance.now(), live());
      mountSculpture();
      refresh();
    },
    perform() {
      if (!seen || !current || stopped) return;
      current = { ...current, ...expressionOf(seen, live()) };
    },
    dispose() {
      if (stopped) return;
      stopped = true;
      lifetime.abort();
      hide();
      leaf?.dispose();
      mounted?.mesh.dispose();
      mounted = null;
    },
    step(now) {
      if (stopped || !figure || !current || !sceneGL || (!company && stage.hasAttribute("data-combat"))) return null;
      const route = placement.get(figure);
      if (
        !route ||
        route.offscreen ||
        (!seen.remote && !seen.scenery && !stage.contains(figure)) ||
        (!seen.leaving && figure.getAttribute("aria-hidden") === "true") ||
        figure.classList.contains("entering")
      )
        return null;
      const target = mountSculpture();
      if (!target) return null;
      const [angle] = figureView(id);
      const t = current.reduced ? 0 : (now - current.start) / 1000;
      const motion = !current.reduced;
      const speaking = current.expression === "speak" || current.typing;
      const swing = !motion || current.rest || id === "listener" ? 0
        : route.walking ? 0.084 * Math.sin(11 * t)
        : speaking && !route.talk ? 0.064 * Math.sin(4 * t)
        : 0;
      const baseTurn = route.walking ? route.turn - (route.yaw ?? 0) : route.restTurn != null ? route.restTurn - (route.yaw ?? 0) : (current.facing === "left" ? -1 : 1) * angle;
      const turn = baseTurn + swing;
      const legs = !!target.mesh.life?.joints.fore;
      const act = cue && !current.rest ? beastMotion(body.style, cue, now) : null;
      const matrix = act && beastHull(route.point, turn, act, legs);
      if (company) Object.assign(route, { head: [0, body.high, 0], front: body.front });
      const breath = motion && current.rest !== "Repose" && id !== "listener" && id !== "hoppycat-glim-twice"
        ? 0.009 * Math.sin(t * (current.rest ? 1.34 : 2.12)) : 0;
      if (figure.hasAttribute("data-shore-pending")) delete figure.dataset.shorePending;
      if (!figure.dataset.shoreModel) {
        figure.dataset.shoreModel = id;
        ready?.();
      }
      function drawSculpt(_scene, mirror, data) {
        if (!data) return;
        const { x, y, z } = route.point;
        const camera = [...data.subarray(4, 8), data[9], 1 - data[10], 0.5];
        const part = {
          ...target.mesh,
          pose: [x, y, z, turn],
          offset: [x, y, z],
          breath,
          talk: speaking && motion,
          figure: true,
          visibility: route.presence ?? 1,
          ...(act && { matrix, act: beastLimbs(act, legs) }),
        };
        while (shakes.length && now - shakes[0].at > 3000) shakes.shift();
        const falling = shakes.flatMap(shake => fallingLeaves(shake.point, now - shake.at, !!seen.scenery));
        target.paint.render([...(seen.scenery ? [] : [part]), ...falling.map(pose => ({ ...leaf, pose, figure: true }))], camera, sceneGL.canvas.width, sceneGL.canvas.height, {
          palette: stagePalette(stage),
          origin: data.subarray(136, 139),
          wick: data[31] ? data.subarray(28, 31) : null,
          glow: current.night ? 0.58 : 1,
          mirror: mirror ? -1 : 1,
          finish: mirror ? "paint" : "trace",
          weight: 1.18,
        }, false);
      }
      drawSculpt.strokes = () => {};
      return drawSculpt;
    },
    refresh,
    dead: () => stopped,
    ready: () => !!figure && !!mounted,
  };
}

function portrait(stage, id, prop, ready, sceneGL, rigReady, role = id, live = () => null, getSpeechLevel = () => null, getSculptPaint = () => null) {
  if (sculpted(id)) return sculptedPortrait(stage, id, ready, sceneGL, getSculptPaint, live);
  let viewer, shotStart, remote, seen;
  let figure, canvas, gl, draw, observer, current;
  let resources, mesh, loading, deadline, delayed;
  let cue, standing, company, leaving, lampInScene, hiddenCloth;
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
    hiddenCloth?.style.removeProperty("opacity");
    hiddenCloth = null;
    if (figure) {
      unshareModel(figure);
      delete figure.dataset.shoreProp;
      delete figure.dataset.shoreDuel;
      shotStart = null;
      delete figure.dataset.shoreModel;
      delete figure.dataset.shorePending;
    }
    canvas?.remove();
    figure = current = cue = standing = null;
  }

  function dispose() {
    if (stopped) return;
    stopped = true;
    clearTimeout(deadline);
    lifetime.abort();
    hide();
    if (gl && !gl.isContextLost())
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    mesh?.dispose();
    draw = canvas = gl = mesh = resources = null;
  }

  function grip(hasHeld, dx, y, h) {
    if (hasHeld && !figure.dataset.shoreProp) figure.dataset.shoreProp = "true";
    if (!hasHeld) delete figure.dataset.shoreProp;
    const route = placement.get(figure);
    const transfer = route?.transfer;
    if (transfer && !transfer.giver) return;
    const owner = transfer?.to ?? figure;
    const item = owner.querySelector(
      '.portrait-held-item:not([data-item="lamp"])',
    );
    const occluded = route?.gripOccluded && item?.dataset.item === "cloth" ? item : null;
    if (hiddenCloth !== occluded) {
      hiddenCloth?.style.removeProperty("opacity");
      hiddenCloth = occluded;
      if (hiddenCloth) hiddenCloth.style.opacity = "0";
    }
    if (item) {
      if (transfer) {
        const from = route.screen, to = placement.get(owner)?.screen;
        if (!to?.height || item.dataset.item !== transfer.item) return;
        dx = (from.x - to.x + dx * from.height) / to.height;
        y = 0.88 + (from.y - to.y + (y - 0.88) * from.height) / to.height;
      }
      let size = sizes.get(owner);
      if (!size) {
        sizes.set(owner, size = [owner.clientWidth, owner.clientHeight]);
        sizer ??= typeof ResizeObserver === "function" && new ResizeObserver(entries => {
          for (const { target } of entries) sizes.set(target, [target.clientWidth, target.clientHeight]);
        });
        sizer?.observe?.(owner);
      }
      const left = 50 + (100 * dx * (h ?? size[1])) / Math.max(1, size[0]);
      const gx = left.toFixed(1) + "%", gy = (100 * y).toFixed(1) + "%";
      if (item.style.getPropertyValue("--grip-x") !== gx) item.style.setProperty("--grip-x", gx);
      if (item.style.getPropertyValue("--grip-y") !== gy) item.style.setProperty("--grip-y", gy);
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
      const close = figure.dataset.shoreDuel === "near";
      const scale = Math.min((devicePixelRatio || 1) * (close ? 1.85 : 1), 2,
        (close ? 1440 : 1000) / Math.max(w, h));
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
        const pose = sample(current, now, combat, figure.dataset.facing);
        const role = figure.dataset.shoreDuel;
        if (role) {
          const t = current.reduced ? 1 : Math.min(1, Math.max(0, (now - shotStart) / 310));
          const sign = figure.dataset.facing === "left" ? -1 : 1;
          const angle = role === "near" ? 2.58 : 0.51;
          pose.turn = sign * (1.12 + (angle - 1.12) * t * t * (3 - 2 * t));
        }
        const [dx, y] = draw({ ...pose, speechLevel: pose.typing ? getSpeechLevel() : null, now });
        if (draw.head) portraitHeads.set(canvas, draw.head);
        grip(draw.hasHeld, dx, y, h);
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

  function prepared(render) {
    if (render.lampReady || !lampInScene) return true;
    if (!render.loadingLamp) {
      render.loadingLamp = true;
      prop().then(render.attachLamp).then(
        () => { if (!stopped && current?.lamp) refresh(); },
        () => { render.loadingLamp = false; },
      );
    }
    if (!current.lamp) return true;
    delete figure.dataset.shorePending;
    delete figure.dataset.shoreModel;
    delete figure.dataset.shoreProp;
    return false;
  }

  function refresh() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (!figure || document.hidden) return;
    if (sceneGL && (company || !stage.hasAttribute("data-combat"))) {
      canvas?.remove();
      observer?.disconnect();
      if (gl) {
        const spent = gl;
        draw?.dispose();
        draw = canvas = gl = loading = null;
        if (!spent.isContextLost()) spent.getExtension("WEBGL_lose_context")?.loseContext();
      }
      if (mesh) {
        prepared(mesh);
        ready();
      }
      return;
    }
    if (!canvas) setupPortrait();
    if (!canvas) return;
    const body = figure.querySelector(".portrait-body");
    if (canvas.parentNode !== body) {
      body.append(canvas);
      observer.observe(body);
    }
    if (draw) {
      if (prepared(draw)) paint(performance.now());
    } else if (!loading) {
      delete figure.dataset.shoreModel;
      const context = gl;
      loading = load(context)
        .then((render) => {
          if (stopped || context !== gl) return render?.dispose();
          draw = render;
          refresh();
        })
        .catch(() => context === gl && dispose());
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
        current.mounts,
      );
  }

  function standoff({ detail }) {
    if (!current) return;
    if (!detail || detail.phase === "telegraph") {
      const pair = detail?.beat.front;
      if (!company && pair?.length === 2 && pair.includes(viewer) && pair.includes(id) &&
          Object.keys(detail.beat.resolve ?? {}).length === 2 && pair.every(rigReady)) {
        shotStart ??= performance.now();
        figure.dataset.shoreDuel = viewer === id ? "near" : "far";
      } else {
        shotStart = null;
        delete figure.dataset.shoreDuel;
      }
    }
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
          hold: next.hold,
          from: sampleJoints(cue, start) ?? standing,
          to: combatJoints(id, next.pose, current.lamp, current.mounts,
            detail.beat.actorId === id && detail.beat.kind === "attack"
              ? detail.beat.weapon ?? "unarmed" : undefined),
          impact: detail.phase === "impact",
        };
        if (cue.impact && cue.to.weapon === "bow") cue.to.release = 1;
        if (next.pose === "attack") cue.to.mark = markOf(figure, detail);
        if (cue.impact && next.pose === "guard") cue.to.bind = 1;
      } else if (detail.phase !== "telegraph") return;
    }
    refresh();
  }

  async function load(context) {
    const { signal } = lifetime;
    resources ??= Promise.all([
      import("./shore-actor-render.mjs"),
      fetchModel(role !== id && companyRig(role) ? role : sceneRig(id, true), signal),
    ]);
    const [module, bytes] = await resources;
    if (!signal.aborted) {
      shareModel(figure, role, bytes);
      return module.createPortrait(context, id, bytes, refresh);
    }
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
    const own = canvas;
    canvas.addEventListener("webglcontextlost", () => own === canvas && dispose(), {
      signal: lifetime.signal,
    });
    observer = new ResizeObserver(refresh);
  }

  function update(state) {
    if (stopped) return;
    const actor = visibleActor(stage, state, id);
    if (!actor || !(actor.remote || actor.figure.querySelector(".portrait-body"))) return hide();
    const prior = current;
    if (actor.figure !== figure) {
      hide();
      figure = actor.figure;
      resources?.then(([, bytes]) => shareModel(figure, role, bytes), () => {});
      visibility?.observe(figure, {
        attributes: true,
        attributeFilter: ["class", "aria-hidden"],
      });
    }
    remote = !!actor.remote;
    company = remote || state.company;
    viewer = state.traveler;
    leaving = actor.leaving;
    lampInScene = state.actors.some((a) => a.lamp);
    if (company && !mesh && !delayed) figure.dataset.shorePending = "";
    else delete figure.dataset.shorePending;
    if (!resources) {
      const { signal } = lifetime;
      document.addEventListener("visibilitychange", refresh, { signal });
      stage.addEventListener("standoff", standoff, { signal });
      if (sceneGL) {
        if (company) deadline = setTimeout(() => {
          delayed = true;
          if (figure) delete figure.dataset.shorePending;
          ready();
        }, 5000);
        load(sceneGL)
          .then((render) => {
            if (stopped) return render?.dispose();
            clearTimeout(deadline);
            mesh = render;
            refresh();
          })
          .catch(dispose);
      }
    }
    const place =
      actor.remote?.site.id ?? state.place ?? stage.querySelector("#backdrop")?.dataset.place;
    seen = actor;
    current = performanceFor(prior, actor, state, place, performance.now(), live());
    if (!stage.hasAttribute("data-combat")) rest();
    refresh();
  }

  function step(now) {
    if (
      !figure ||
      !mesh ||
      (current.lamp && !mesh.lampReady) ||
      (remote ? placement.get(figure)?.offscreen : !stage.contains(figure)) ||
      (!leaving && figure.getAttribute("aria-hidden") === "true") ||
      figure.classList.contains("entering")
    )
      return null;
    const stance = figure.dataset.traversing ? null : sampleJoints(cue, now) ?? standing;
    const framePose = sample(current, now, stance, figure.dataset.facing);
    if (!stance && (cue || standing) && current.combatProps) framePose.props = current.combatProps;
    const pose = mesh(
      { ...framePose, speechLevel: framePose.typing ? getSpeechLevel() : null, now },
      figure,
    );
    if (!pose) return null;
    if (figure.hasAttribute("data-shore-pending")) delete figure.dataset.shorePending;
    if (!figure.dataset.shoreModel) figure.dataset.shoreModel = id;
    grip(mesh.hasHeld, pose[0], pose[1]);
    return pose[2];
  }
  function perform() {
    if (!seen || !current || stopped) return;
    current = { ...current, ...expressionOf(seen, live()) };
    refresh();
  }
  return { role, update, perform, dispose, step, refresh, dead: () => stopped, ready: () => !!figure && !!mesh && (!current.lamp || mesh.lampReady) };
}

export function createShoreActors(stage, ready, gl, getSpeechLevel = () => null) {
  let trace = gl && sceneTracer(gl);
  if (gl) shareContext(gl);
  let sculptPaint, linking;
  const getSculptPaint = () => {
    if (sculptPaint || !gl) return sculptPaint;
    if (!linking) {
      linking = { done: false };
      prepainter(gl);
      linked(gl).then(() => {
        linking.done = true;
        ready?.();
      });
    }
    return linking.done ? (sculptPaint = painter(gl, true)) : null;
  };
  let lamp;
  const prop = () => (lamp ??= fetchModel("lamp").catch((error) => {
    lamp = null;
    throw error;
  }));
  const layers = new Map();
  const rigReady = id => layers.get(id)?.ready() ?? false;
  let company = false, harbor = false, castPaint, room;
  const changes = new MutationObserver(() => {
    for (const layer of layers.values()) layer.refresh();
    ready?.();
  });
  changes.observe(stage, {
    attributes: true,
    attributeFilter: ["data-combat"],
  });
  let draws = [],
    scene,
    livePerformance = null;
  const live = () => livePerformance;
  return {
    setPerformance(perf) {
      livePerformance = perf ?? null;
      for (const layer of layers.values()) layer.perform();
      ready?.();
    },
    hasModel: rigReady,
    get castPaint() { return castPaint; },
    step(now, lighting) {
      castPaint = null;
      scene = lighting;
      draws = !company && stage.hasAttribute("data-combat")
        ? []
        : Array.from(layers.values(), layer => layer.step(now)).filter(Boolean);
      return draws.length;
    },
    render(mirror, data, time) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindSampler(0, null);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.colorMask(true, true, true, true);
      try {
        for (const draw of draws) {
          draw(scene, mirror, data, time);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindSampler(0, null);
          gl.enable(gl.DEPTH_TEST);
          gl.depthMask(true);
          gl.depthFunc(gl.LESS);
          gl.disable(gl.BLEND);
          gl.disable(gl.CULL_FACE);
          gl.colorMask(true, true, true, true);
        }
        if (!mirror) {
          castPaint = (trace ??= sceneTracer(gl)).draw(() => {
            for (const draw of draws) draw.strokes();
          }, harbor);
        }
      } finally {
        gl.bindVertexArray(null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.useProgram(null);
      }
    },
    update(state) {
      if (!state) {
        trace?.dispose();
        trace = castPaint = scene = null;
        draws = [];
      }
      company = !!state?.company;
      harbor = state?.place === "greek-harbor";
      const moved = state?.place !== room;
      room = state?.place;
      const active = new Set();
      for (const { id, role = id, remote, fighting } of state?.actors ?? []) {
        if (!sceneRig(id, (company && !state.staged) || remote || fighting)) continue;
        active.add(id);
        if (layers.get(id)?.role === role && !(moved && layers.get(id).dead())) continue;
        layers.get(id)?.dispose();
        layers.set(id, portrait(stage, id, prop, ready, gl, rigReady, role, live, getSpeechLevel, getSculptPaint));
      }
      for (const [id, layer] of layers) {
        if ((companyRig(id) || (playable(id) && id !== "vale")) && !active.has(id)) {
          layer.dispose();
          layers.delete(id);
        } else layer.update(state);
      }
    },
    dispose() {
      changes.disconnect();
      trace?.dispose();
      sculptPaint?.dispose();
      if (gl) shareContext();
      for (const layer of layers.values()) layer.dispose();
    },
  };
}
