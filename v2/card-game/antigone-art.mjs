import { residentForm } from "./rules.mjs";

export const antigoneEpicPortrait = "assets/greek-drama/repertoire-greek-story-euripides-phoenician-women-second.png";
const sleep = "assets/sleep/residents/greek-story-euripides-phoenician-women-second-sleeping.webp";
const files = Object.fromEntries(["attack", "guard", "hit"].map((pose) =>
  [pose, `assets/combat/greek-antigone-epic-${pose}.webp`],
));
export const antigoneEpicAssets = [sleep, ...Object.values(files)];
export const antigoneEpicCombatIdentities = [{
  stem: "greek-antigone-epic", actorIds: ["greek-antigone"],
  reference: antigoneEpicPortrait, nativeFacing: "left",
  poses: ["attack", "guard", "hit"], files,
}];

export function antigoneSleepArt(world, id) {
  return id === "greek-antigone" && residentForm(world, id)?.portrait === antigoneEpicPortrait
    ? sleep : null;
}

export function antigoneCombatArt(id, pose, source) {
  const file = source?.replace(/^\.\//u, "");
  return id === "greek-antigone" && [antigoneEpicPortrait, sleep, ...Object.values(files)].includes(file)
    ? files[pose] ?? null : null;
}
