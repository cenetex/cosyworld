import { packPeople } from "./rules.mjs";
import { moodOf } from "./mood.mjs";

// The private-world maker overlays its poses on the shipped mood paintings.
const solarMoods = Object.fromEntries(
  ["samael", "chamuel", "jophiel", "flit"].map((name) => [
    `solar-${name}`,
    { happy: `assets/solar-temple/${name}-happy.webp`, sad: `assets/solar-temple/${name}-sad.webp` },
  ]),
);
export const residentMoodAssets = Object.values(solarMoods).flatMap(Object.values);
export const faceArt = {};
// poses: {happy?, sad?, strike?, brace?, hit?} as paths relative to the table.
export const registerFaceArt = (id, poses) => {
  faceArt[id] = { ...faceArt[id], ...poses };
};
const art = (id) => faceArt[id] || solarMoods[id] || packPeople[id]?.moods || null;

export function moodPortrait(world, id) {
  const mood = moodOf(world, id);
  const file = mood && art(id)?.[mood];
  return file || null;
}
// Fight art for avatars that bring their own: strike attacks, brace guards.
const FIGHT = { attack: "strike", guard: "brace", hit: "hit" };
export const fightPortrait = (id, pose) => art(id)?.[FIGHT[pose]] || null;
