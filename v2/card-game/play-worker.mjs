import { attemptPlay } from "./save-guard.mjs";
import { decodeSave, encodeSave, play } from "./rules.mjs";

export function workOut({ text, action, actor, receipts }) {
  const world = JSON.parse(text);
  const { ok, saved } = attemptPlay(
    () => play(world, action, world.revision, actor, receipts),
    { encode: encodeSave, read: decodeSave },
  );
  return ok ? saved : null;
}

if (typeof document === "undefined" && typeof postMessage === "function")
  onmessage = ({ data }) => postMessage(workOut(data));
