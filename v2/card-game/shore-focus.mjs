import { placement } from "./shore-route.mjs";

export const portraitHeads = new WeakMap();

export function reactionPartner(state, frame) {
  return frame.partner ?? (frame.kind === "reaction" ? state.actors.find(actor =>
    !actor.leaving && actor.id !== frame.subject &&
    actor.slot === (frame.subject === state.traveler ? 1 : 0))?.id : undefined);
}

function subjects(state, combat) {
  const { meeting, performance, traveler, actors } = state;
  const frame = state.frame ?? state.line;
  if (combat && state.beat) {
    const { actorId, targetId, winnerId, loserId, front } = state.beat;
    return [actorId ?? winnerId ?? front?.[0], targetId ?? loserId ?? front?.[1]];
  }
  if (state.talk) return [state.talk.shot.subject, state.talk.shot.partner];
  if (meeting) return [meeting.first, meeting.second];
  if (frame?.subject) return [frame.subject, reactionPartner(state, frame) ??
    (frame.kind === "line" ? performance?.listener : undefined)];
  if (performance?.speaker && performance.phase !== "idle")
    return [performance.speaker, performance.listener];
  return [traveler, actors.find(a => !a.leaving && a.id !== traveler)?.id];
}

function face(actor, overlay, rect) {
  if (!actor || actor.leaving) return;
  const { figure } = actor;
  if (figure.getAttribute?.("aria-hidden") === "true" || figure.classList?.contains("entering")) return;
  const pose = placement.get(figure);
  if (overlay || !pose) {
    const layer = figure.querySelector?.("canvas[data-shore-actor]") ?? figure.querySelector?.(".portrait-body");
    const box = layer?.getBoundingClientRect?.();
    if (!box?.width || !box.height) return;
    const [x, y, scale] = portraitHeads.get(layer) ?? [.5, .18, .8];
    return [(box.left - rect.left + x * box.width) / rect.width,
      1 - (box.top - rect.top + y * box.height) / rect.height,
      pose?.ray?.[2] > 0 ? 1 / pose.ray[2] : 3, scale * box.height / rect.height];
  }
  if (pose.offscreen || pose.presence < .5 || !pose.ray || !pose.projection) return;
  const [x, y, inverse] = pose.ray;
  const [fx, fy, horizon] = pose.projection;
  const [dx, dy, dz] = pose.head ?? [0, pose.metres * .9, 0];
  const depth = 1 / inverse - dz;
  if (!(depth > .45) || !Number.isFinite(depth)) return;
  return [.5 + fx * (x / inverse + dx) / depth, horizon + fy * (y / inverse + dy) / depth,
    depth, fy * pose.metres / depth];
}

export function writeShoreFocus(data, state, rect, combat, travel, gaze, fromPool) {
  const [a, b] = subjects(state, combat);
  const active = combat || state.talk || state.meeting || state.frame?.subject || state.line ||
    (state.performance?.speaker && state.performance.phase !== "idle");
  const wide = state.frame?.kind === "vista" || state.frame?.kind === "detail";
  const away = travel == null ? 0 : Math.sin(Math.PI * travel) ** 2;
  const strength = travel != null ? .45 - .36 * away
    : active ? 1 : wide ? .13 : .45;
  data.fill(0, 688, 696);
  let i = 688;
  for (const id of [a, b === a ? null : b]) {
    if (!id) continue;
    const point = face(state.actors.find(actor => actor.id === id), combat && !state.company, rect);
    if (!point || !point.every(Number.isFinite) || point[0] < 0 || point[0] > 1 || point[1] < 0 || point[1] > 1) continue;
    data.set(point, i);
    i += 4;
  }
  const visible = i > 688 ? 1 - gaze : 0;
  data[699] = strength * visible;
  if (!state.pool || !visible) {
    data.fill(0, 700, 704);
    return;
  }
  for (let k = 0; k < 3; k++) {
    const channel = state.pool[k];
    data[700 + k] = fromPool && travel != null ? fromPool[k] + (channel - fromPool[k]) * travel : channel;
  }
  data[703] = visible * (travel != null ? .16 - .13 * away : wide ? .03 : active ? 1 : .16);
}
