import { pose, seconds, groundCue } from "./pose.mjs";

export const choice = 14;
export const ending = 36;
export const retry = 42;
export const touch = choice + groundCue * seconds;
const cuts = [
  [0, "pond", "vista"],
  [3.8, "pond", "wide", "Mara", "Vale? Can you hear me?"],
  [6.6, "pond", "talk", "Vale", "Mara?"],
  [8.4, "steps", "vista", "Mara", "I dropped the key on the steps."],
  [11.4, "steps", "talk", "Mara", "Can you shine your lamp through?"],
  [choice, "pond", "wide"],
  [choice + 0.84, "pond", "hand"],
  [choice + 2.94, "pond", "face"],
  [choice + seconds, "pond", "vista"],
  [21, "steps", "key"],
  [23.8, "steps", "wide", "Mara", "There! Right under the olive leaf."],
  [26.9, "steps", "face", "Mara", "Leave it there a little longer?"],
  [29.8, "pond", "talk", "Vale", "As long as you need."],
  [32.2, "pond", "vista"],
  [ending, "pond", "talk"],
  [ending + 1.4, "steps", "talk", "Mara", "I can see your freckles."],
  [ending + 4, "steps", "face", "Mara", "A little lower?"],
];

export function advance(time, dt, route) {
  if (route === "high") return time + dt >= retry ? choice : time + dt;
  return Math.min(route === "low" ? ending : choice, time + dt);
}

export function moment(time, route) {
  const high = route === "high";
  const index = cuts.findLastIndex(([t]) => t <= time && (high || t < ending));
  const [at, place, camera, who, text] = cuts[index];
  const age = time - at;
  const remaining = (cuts[index + 1]?.[0] ?? retry) - time;
  const progress =
    route === "low" ? Math.min(1, Math.max(0, (time - choice) / seconds)) : 0;
  const speaking = Boolean(who && age > 0.09 && remaining > 0.27);
  return {
    at,
    age,
    remaining,
    place,
    camera,
    who,
    text,
    progress,
    speaking,
    grounded: progress >= groundCue,
    ...pose(progress),
  };
}
