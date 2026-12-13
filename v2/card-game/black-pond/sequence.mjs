import { act, arrival, passage } from "./route.mjs";

export function opening() {
  return { world: arrival(), side: 0, lampSide: 0 };
}

export function planAction(stage, action, clips) {
  const { world, side, lampSide } = stage;
  const held = world.lamp === "hand";
  const walking = held ? "Walk" : "Walk Empty";
  const plan = [];
  function add(name, after, caption, duration = clips.get(name).duration) {
    const cue = clips.get(name).cue ?? duration / 2;
    plan.push({ name, before: stage, after, caption, duration, cue });
    stage = after;
  }
  function walkTo(target) {
    add(walking, { ...stage, side: target }, "Walking…", 1.66);
  }
  if (action === "walk") walkTo(1 - side);
  if (action === "cross" && passage(world)) {
    add(
      walking,
      { ...stage, world: act(world, "cross"), side: 0 },
      "Passing through the mirror…",
      3.46,
    );
  }
  if (
    (action === "flame" || action === "carry") &&
    (held || world.lamp === world.room)
  ) {
    if (!held && side !== lampSide) walkTo(lampSide);
    const next = { ...stage, world: act(world, action) };
    if (action === "carry") {
      if (held) next.lampSide = side;
      add(
        held ? "Set Down" : "Pick Up",
        next,
        held ? "Setting down the Lamp…" : "Picking up the Lamp…",
      );
    } else {
      add(
        (world.lit ? "Douse" : "Light") + (held ? "" : " Low"),
        next,
        world.lit ? "Dousing the Lamp…" : "Lighting the Lamp…",
      );
    }
  }
  return plan;
}

export function smooth(value) {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
}

export function sampleAction(move, time) {
  const { name, before, after, duration, cue } = move;
  const walking = name.startsWith("Walk");
  const crossing = before.world.room !== after.world.room;
  const stage = time < cue ? before : after;
  const u = time / duration;
  const blend = smooth(time / 0.24);
  const settle = smooth((duration - time) / 0.24);
  const ramp = 0.16;
  const rise = (x) => (x * x) / (2 * ramp * (1 - ramp));
  const step =
    u < ramp
      ? rise(u)
      : u > 1 - ramp
        ? 1 - rise(1 - u)
        : (u - ramp / 2) / (1 - ramp);
  const side =
    walking && !crossing
      ? before.side + (after.side - before.side) * step
      : stage.side;
  const door = crossing ? smooth(1 - Math.abs(2 * u - 1)) : 0;
  const veil = crossing ? smooth(1 - Math.abs(time - cue) / 0.29) : 0;
  const change = before.world.lit !== after.world.lit;
  const light = change ? smooth((time - cue + 0.092) / 0.184) : 0;
  const glow = change
    ? after.world.lit
      ? light
      : 1 - light
    : Number(stage.world.lit);
  const eventAge = change && time >= cue ? time - cue : -1;
  return {
    stage,
    walking,
    crossing,
    blend,
    settle,
    side,
    door,
    veil,
    glow,
    eventAge,
  };
}
