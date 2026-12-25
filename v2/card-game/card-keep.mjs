// A card in the hand before and after a redraw keeps its node, so it stays
// put instead of being cut out and drawn again: as it was when it is drawn
// the same way, or brought to its new look in place when only its words or
// pictures changed. What lies around its button (a folded quest, a stack's
// edges) is redrawn when that changed. Presentation only.
import { cardOf } from "./card-exit.mjs";
import {
  hasBrokenImage,
  isBrokenImage,
  retryBrokenImage,
  sameImageSource,
  stripRetryParam,
} from "./image-retry.mjs";

const keyOf = (frame) => `${cardOf(frame)}@${frame.dataset.holder ?? ""}`;
const cardIn = (frame) =>
  frame.querySelector(":scope > .card:is([data-card], [data-quest-entry])");

const PORTRAIT_MARKS = ["data-portrait-ready", "data-portrait-missing"];
const isBust = (node) => node.nodeName === "CANVAS" && node.dataset?.castBust !== undefined;
const drawnParts = (node) => [...node.childNodes].filter((child) => !isBust(child));

// Whether two frames show the same card the same way. Whether a card takes
// taps and the row's fan are set on the drawn row, so they never count.
export function sameFace(a, b) {
  if (hasBrokenImage(a)) return false;
  const [x, y] = [a, b].map((frame) => {
    const copy = frame.cloneNode(true);
    copy.removeAttribute("style");
    for (const part of [copy, ...copy.querySelectorAll("*")]) {
      if (isBust(part)) {
        part.remove();
        continue;
      }
      for (const mark of ["disabled", ...PORTRAIT_MARKS]) part.removeAttribute(mark);
      if (part.nodeName === "IMG") {
        const src = part.getAttribute?.("src");
        if (src) part.setAttribute("src", stripRetryParam(src));
      }
    }
    return copy;
  });
  return x.isEqualNode(y);
}

function sameShape(a, b) {
  const [x, y] = [a, b].map(drawnParts);
  return a.nodeName === b.nodeName && x.length === y.length &&
    x.every((child, i) => sameShape(child, y[i]));
}

function syncAttributes(node, like) {
  for (const { name } of [...node.attributes])
    if (!like.hasAttribute(name) && !PORTRAIT_MARKS.includes(name)) node.removeAttribute(name);
  for (const { name, value } of like.attributes) {
    if (name === "style") continue;
    if (node.nodeName === "IMG" && name === "src") {
      if (isBrokenImage(node)) {
        retryBrokenImage(node, value);
        continue;
      }
      if (sameImageSource(node.getAttribute("src"), value)) continue;
    }
    if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  }
}

// Brings `node` to look like `like`, which has its shape, keeping its nodes.
function morph(node, like, syncImage) {
  if (node.nodeType !== Node.ELEMENT_NODE) {
    if (node.data !== like.data) node.data = like.data;
    return node;
  }
  syncAttributes(node, like);
  if (node.nodeName === "IMG") syncImage?.(node, like);
  const parts = drawnParts(like);
  drawnParts(node).forEach((child, i) => morph(child, parts[i], syncImage));
  return node;
}

function dropStalePortrait(card, like) {
  if (["unrevealed", "locked", "sleeping"].every((name) => card.dataset[name] === like.dataset[name])) return;
  for (const part of [...card.querySelectorAll("*")]) {
    if (isBust(part)) part.remove();
    else for (const mark of PORTRAIT_MARKS) part.removeAttribute(mark);
  }
}

// Brings a kept frame to its new look, keeping its card button's node.
export function morphFrame(was, frame, syncImage) {
  dropStalePortrait(cardIn(was), cardIn(frame));
  if (sameShape(was, frame)) return morph(was, frame, syncImage);
  syncAttributes(was, frame);
  const card = cardIn(frame),
    kept = morph(cardIn(was), card, syncImage);
  was.replaceChildren(
    ...[...frame.childNodes].map((part) => (part === card ? kept : part)),
  );
  return was;
}

// The CSP drops a redrawn style attribute, so a kept card's tier goes by CSSOM.
export function syncTier(frame, like) {
  const next = cardIn(like), card = cardIn(frame);
  if (next && card) {
    const tier = next.style.getPropertyValue("--tier-color");
    if (tier) card.style.setProperty("--tier-color", tier);
    card.style.boxShadow = next.style.boxShadow;
  }
  return frame;
}

// The new row with each card's old frame kept where it can be. `changed`
// pairs a kept frame with its new look, for morphFrame once anything that
// copies the old face has read it; `faces` are the old shown frames whose
// look changed. A frame marked gone has already left.
export function keepFrames(row, frames) {
  const old = new Map(
    row.filter((f) => !f.dataset.gone && cardIn(f)).map((f) => [keyOf(f), f]),
  );
  const changed = [],
    faces = [];
  const kept = frames.map((frame) => {
    const was = cardIn(frame) && old.get(keyOf(frame));
    if (!was) return frame;
    old.delete(keyOf(frame));
    if (cardIn(was).dataset.sight !== cardIn(frame).dataset.sight) return frame;
    if (sameFace(was, frame)) return was;
    if (!was.hidden && !frame.hidden) faces.push(was);
    if (!sameShape(cardIn(was), cardIn(frame))) return frame;
    changed.push([was, frame]);
    return was;
  });
  return { frames: kept, changed, faces };
}

export function placeFrames(parent, frames) {
  const keep = new Set(frames);
  for (const child of [...parent.childNodes]) if (!keep.has(child)) child.remove();
  frames.forEach((frame, i) => {
    const at = parent.childNodes[i] ?? null;
    if (at !== frame) parent.insertBefore(frame, at);
  });
}
