import { cloth } from "./cloth.mjs";
import { valeModel } from "./vale.mjs";
import { blinkTrack } from "../live-expression.mjs";

export const order = [1, 0, 2, 3];

export function player(gl, actor, buffer, inspect) {
  const model = valeModel(gl, buffer, inspect);
  const fabric = cloth();
  const ground = model.clips.has("Ground Idle")
    ? model.pose(0, "Ground Idle")
    : null;
  const seed =
    Array.from(actor.id).reduce((s, a) => s * 1.17 + a.charCodeAt(0), 0) % 6;
  let reset = true;
  function seek() {
    reset = true;
    fabric.reset();
  }
  function pose({
    time,
    dt,
    angle,
    walk,
    perform,
    lamp,
    moving,
    wind,
    compute,
    detail,
    action,
    ensemble,
    anime = false,
    pitch = 0,
    expression = "idle",
    reaction,
    holds = false,
  }) {
    const roll = walk && model.locomotion === "Roll";
    const handsFree = !lamp && model.clips.has("Ground Idle");
    let name = walk
      ? handsFree
        ? "Walk Empty"
        : model.locomotion
      : handsFree
        ? "Ground Idle"
        : "Pond Idle";
    let t = time + (lamp || (ensemble && !moving) ? 0 : seed);
    if (action && lamp) {
      const down = model.clips.get("Set Down").duration;
      name = action.time < down ? "Set Down" : "Pick Up";
      t = action.time - (name === "Pick Up" ? down : 0);
    }
    const phase = time + seed,
      blink = blinkTrack(time, 4.41, seed),
      fix = Math.floor(phase / 1.6),
      settle = Math.min(1, (phase - fix * 1.6) / 0.09),
      look = Math.sin(fix - 1) + (Math.sin(fix) - Math.sin(fix - 1)) * settle * settle * (3 - 2 * settle);
    const beat = holds && perform ? Math.floor(phase * 12) / 12 : phase;
    const controls = {
      anime,
      angle,
      pitch: pitch - (reaction?.nod ?? 0) * Math.PI / 90,
      portraitWeights: reaction?.weights,
      accent: expression === "smirk" ? 1 : 0,
      wink: expression === "wink" ? 1 : 0,
      blink: moving ? blink : 0,
      smile: expression === "smile" ? 1 : perform ? 0.686 : 0,
      gesture: moving ? 0.34 * Math.sin(beat * 1.7) : 0,
      eye: moving ? 0.42 * look : 0,
      handsFree,
      gaze: reaction?.gaze ?? (moving ? 0.45 * Math.sin(0.63 * phase) : 0),
      perform:
        roll || lamp
          ? 0
          : perform
            ? holds
              ? 0.79 + 0.2 * Math.sin(beat * 2.5)
              : 0.93
            : ensemble
              ? walk
                ? 0
                : 0.04 +
                  0.18 * (1 + Math.cos(seed * 3.1)) +
                  (moving ? 0.04 * Math.sin(phase) : 0)
              : moving
                ? 0.5 + 0.4 * Math.sin(phase)
                : 0.32,
    };
    const hand = model.pose(t, name, null, 1, controls);
    const grounded =
      action &&
      lamp &&
      (name === "Set Down"
        ? t >= model.clips.get(name).cue
        : t < model.clips.get(name).cue);
    const grip = grounded ? ground : hand;
    model.secondary(dt, moving, reset);
    reset = false;
    const offset = fabric.simulate(
      moving && wind && detail && model.hasHem ? dt : 0,
      walk ? 1.45 : 0.95,
      angle,
      compute,
    );
    const [x, y, z] = grip,
      c = Math.cos(angle),
      s = Math.sin(angle);
    return {
      model,
      angle,
      offset,
      lamp,
      light: [x * c + z * s, y, z * c - x * s],
    };
  }
  return { actor, model, pose, seek };
}

export function drawCompany(
  gl,
  u,
  people,
  { ratio, top, floor, portrait, materials, wind, ...state },
) {
  const solo = people.length === 1,
    narrow = ratio <= 1;
  const rows = solo || !narrow ? 1 : 2;
  const columns = people.length / rows;
  const space = (floor - top) / rows;
  const height = solo ? people[0].model.framing.height : 1.85;
  const scale = solo
    ? Math.min(
        space / (portrait ? 0.44 : height),
        ratio * (portrait ? 2.72 : 0.775),
      )
    : Math.min(space / height, (ratio / columns) * 0.84);
  const positions = [];
  const frames = people.map((player, i) => {
    const pos = solo ? 0 : order[i];
    const anchor = solo
      ? narrow || state.compare
        ? 0.5
        : portrait
          ? 0.686
          : 0.626
      : ((pos % columns) + 0.5) / columns;
    const center =
      solo && portrait
        ? anchor + (0.077 * Math.cos(state.angle) * scale) / ratio
        : anchor;
    const bottom =
      solo && portrait
        ? top + height * scale
        : top +
          (Math.floor(pos / columns) + 0.5) * space +
          height * scale * 0.5;
    const angle = state.angle + (solo ? 0 : (0.48 - center) * 0.55);
    positions.push(center, bottom);
    const frame = player.pose({
      ...state,
      angle,
      wind,
      lamp:
        !i &&
        !state.emptyHands &&
        !state.perform &&
        !(state.walk && player.model.locomotion === "Roll"),
      detail: i === 0,
      ensemble: state.emptyHands,
    });
    return { ...frame, center, bottom };
  });
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.uniform1f(u.time, state.time);
  gl.uniform1f(u.anime, state.anime ? 1 : 0);
  gl.uniform1f(u.dusk, state.dusk ?? 0);
  gl.uniform1i(u.company, people.length);
  gl.uniform2fv(u.marks, positions);
  for (const [
    i,
    { model, angle, offset, lamp, light, center, bottom },
  ] of frames.entries()) {
    gl.uniform1f(u.lit, lamp ? 0.95 : 0);
    gl.uniform3fv(u.lamp, light);
    gl.uniform4f(u.view, scale, ratio, center, bottom);
    gl.uniform4f(u.propView, scale, angle, center, bottom);
    gl.uniform1f(u.turn, angle);
    gl.uniform1i(u.quality, materials && model.surface ? (i === 0 ? 2 : 1) : 0);
    gl.uniform4fv(u.hem, offset);
    gl.uniformMatrix4fv(u.bones, false, model.skin);
    if (!i) {
      gl.uniform1i(u.part, -1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    model.draw(u.part, lamp);
  }
}
