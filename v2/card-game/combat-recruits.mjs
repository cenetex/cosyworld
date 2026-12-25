import { imageUrl } from "./images.mjs";
import { packPeople } from "./rules.mjs";
import { flipStagePortrait, nativePortraitFacing, portraitFraming } from "./portrait-facing.mjs";

const BEHIND = 0.7, STEP_UP = 9;

export function placesBehind(slots, count) {
  const xs = slots.map(({ x }) => x).sort((a, b) => a - b);
  const gaps = xs.length > 1
    ? xs.slice(1).map((x, i) => (x + xs[i]) / 2)
    : [xs[0] < 50 ? xs[0] + 25 : xs[0] - 25];
  const size = Math.min(...slots.map((slot) => slot.size)) * BEHIND;
  const floor = Math.max(...slots.map((slot) => slot.floor)) + STEP_UP;
  return Array.from({ length: count }, (_, i) => ({ x: gaps[i % gaps.length], floor, size }));
}
export const markOf = (figure) => {
  const read = (name) => parseFloat(figure.style.getPropertyValue(`--stage-${name}`));
  return { x: read("x"), floor: read("floor"), size: read("size") };
};

export const fightersIn = (beats) =>
  [...new Set(beats.flatMap(({ actorId, targetId, coveredId }) => [actorId, targetId, coveredId]))].filter(Boolean);

export function missingFighters(beats, present, art) {
  return fightersIn(beats).flatMap((id) => {
    const source = present(id) || packPeople[id]?.presentation === "backdrop" ? null : art(id);
    return source ? [{ id, source }] : [];
  });
}

export function drawRecruit({ id, source }, slot) {
  const figure = document.createElement("div");
  figure.className = "portrait";
  const facing = nativePortraitFacing(source) === "right" ? "right" : "left";
  const flip = String(flipStagePortrait(source, facing));
  Object.assign(figure.dataset, {
    avatar: id, depth: "back", pose: "idle", facing, flip, framing: portraitFraming(source),
  });
  for (const [name, value] of Object.entries(slot)) figure.style.setProperty(`--stage-${name}`, `${value}%`);
  const body = document.createElement("div");
  body.className = "portrait-body";
  const image = document.createElement("img");
  image.alt = "";
  image.draggable = false;
  image.src = imageUrl(source);
  Object.assign(image.dataset, { source, flip });
  body.append(image);
  figure.append(body);
  return figure;
}
