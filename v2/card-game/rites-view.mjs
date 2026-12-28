import { playable } from "./shore-route.mjs";

const steps = { fallen: "body", anointed: "oil", veiled: "cloth", buried: "buried" };
const sister = "greek-antigone";
const body = "greek-polynices-shade";
const HOLD_MS = 1200;

export function burialStep(painting) {
  const key = /polynices-hollow-(fallen|anointed|veiled|buried)-(day|night)\.webp$/.exec(painting);
  return key ? steps[key[1]] : null;
}

// World state remains authoritative. Loading a save settles directly on the completed rite.
export function createBurial(stage, reduced, refresh) {
  let current;
  function stop() {
    if (!current) return;
    const old = current;
    current = null;
    delete stage.dataset.rite;
    stage.removeAttribute("data-rite-acting");
    old.controller.abort();
    old.resize.disconnect();
    cancelAnimationFrame(old.frame);
    old.canvas.remove();
    old.renderer?.dispose();
  }
  function enter(viewer, seed) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.className = "burial-stage";
    const controller = new AbortController();
    const session = { viewer, seed, controller, canvas, resize: new ResizeObserver(schedule) };
    current = session;
    function fail(error) {
      if (current !== session) return;
      console.warn("Using illustrated Hollow", error);
      stop();
      current = { ...session, renderer: null, failed: true };
      refresh();
    }
    function draw(now) {
      session.frame = 0;
      if (current !== session || !session.renderer || document.hidden) return;
      const { step, night, present, renderer, hollow } = session;
      if (reduced.matches || !present) session.animate = false;
      session.start ??= now;
      const t = session.animate ? Math.min(1, (now-session.start)/4500) : 1;
      try {
        renderer.render(g => hollow({
          ...g,
          actor(id, pose) {
            if (id === sister && !present) return pose.at;
            return g.actor(id === "vale" ? viewer : id, pose);
          },
        }, step, t), night ? .94 : .12);
        const first = !stage.dataset.rite;
        if (stage.dataset.rite !== step) stage.dataset.rite = step;
        // Over the 3D Hollow the rite is a cutscene: it holds its last pose a
        // moment, then the realm shows the rite done in place again.
        const holding = session.inPlace && t >= 1 && now - (session.done ??= now) < HOLD_MS;
        stage.toggleAttribute("data-rite-acting", t < 1 || holding);
        if (first) refresh();
        if (session.inPlace && t >= 1 && !holding) {
          stop();
          refresh();
          return;
        }
        if (t < 1 || holding) schedule();
      } catch (error) { fail(error); }
    }
    function schedule() {
      if (!session.frame && current === session && session.renderer)
        session.frame = requestAnimationFrame(draw);
    }
    session.schedule = schedule;
    const {signal} = controller;
    Promise.all([import("./rites-stage.mjs"), import("./rites-hollow.mjs")])
      .then(async ([{ createStage }, { hollow }]) => {
        const renderer = await createStage(canvas, "hollow", [viewer, sister, body], signal);
        if (signal.aborted) return renderer.dispose();
        session.renderer = renderer;
        session.hollow = hollow;
        stage.querySelector("#shore-canvas").after(canvas);
        session.resize.observe(canvas);
        document.addEventListener("visibilitychange", schedule, {signal});
        reduced.addEventListener("change", schedule, {signal});
        canvas.addEventListener("webglcontextlost", fail, {signal});
        schedule();
      }).catch(fail);
  }

  // The step last seen while the 3D realm drew the Hollow, so only a rite
  // that lands while the player watches plays as a cutscene.
  let seenInPlace = null;
  function cutscene(step, viewer, seed, present, night) {
    const key = `${viewer}:${seed}`, sequence = Object.values(steps);
    const next = seenInPlace?.key === key &&
      sequence.indexOf(step) === sequence.indexOf(seenInPlace.step) + 1;
    seenInPlace = { key, step };
    if (current?.inPlace && current.step === step) return !current.failed && !!stage.dataset.rite;
    stop();
    if (!next || !present || reduced.matches) return false;
    enter(viewer, seed);
    Object.assign(current, { inPlace: true, animate: true, start: null, step, present, night });
    return false;
  }

  return (painting, viewer, seed, roles, blocked, night, inPlace = false) => {
    const step = !blocked && burialStep(painting);
    const here = id => roles.some(a => a.id === id && a.presence === "present" && a.pose !== "sleep");
    if (!step || !playable(viewer) || !here(viewer) ||
        roles.some(a => a.presence === "present" && a.id !== viewer && a.id !== sister)) {
      stop();
      if (!burialStep(painting)) seenInPlace = null;
      return false;
    }
    if (inPlace) {
      if (step === inPlace) return cutscene(step, viewer, seed, here(sister), night);
      if (current?.inPlace) stop();
      return false;
    }
    if (current?.inPlace) stop();
    if (current?.viewer !== viewer || current.seed !== seed) {
      stop();
      enter(viewer, seed);
    }
    if (current.failed) return false;
    const present = here(sister);
    if (current.step !== step || current.present !== present) {
      const sequence = Object.values(steps);
      current.animate = !reduced.matches && present && (step === "body" ||
        current.step && sequence.indexOf(step) === sequence.indexOf(current.step)+1);
      current.start = null;
      current.step = step;
      current.present = present;
    }
    if (current.start == null || current.night !== night) current.schedule();
    current.night = night;
    return !!stage.dataset.rite;
  };
}
