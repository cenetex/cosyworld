import { imageUrl } from "./images.mjs";
import { packPeople } from "./rules.mjs";
import { flipStagePortrait, nativePortraitFacing, portraitFraming } from "./portrait-facing.mjs";

const STAGE = ["--stage-x", "--stage-floor", "--stage-size"];

export const fightersIn = (beats) =>
  [...new Set(beats.flatMap(({ actorId, targetId, coveredId }) => [actorId, targetId, coveredId]))].filter(Boolean);

export function missingFighters(beats, present, art) {
  return fightersIn(beats).flatMap((id) => {
    const source = present(id) || packPeople[id]?.presentation === "backdrop" ? null : art(id);
    return source ? [{ id, source }] : [];
  });
}

export function drawRecruit({ id, source }, beside) {
  const figure = document.createElement("div");
  figure.className = "portrait";
  const facing = nativePortraitFacing(source) === "right" ? "right" : "left";
  const flip = String(flipStagePortrait(source, facing));
  Object.assign(figure.dataset, {
    avatar: id, depth: "back", pose: "idle", facing, flip, framing: portraitFraming(source),
  });
  for (const name of STAGE) figure.style.setProperty(name, beside.style.getPropertyValue(name));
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
