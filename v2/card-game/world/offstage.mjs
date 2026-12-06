import { DAYLIGHT_TURNS } from "../pack-rules.mjs";

export const OFFSTAGE_TURNS = 6;

export function dueOffstageResidents(world, collect) {
  const slot = world.turn % DAYLIGHT_TURNS;
  if (slot === 0) world.offstageSchedule = { at: world.turn, ids: collect() };
  const schedule = world.offstageSchedule;
  const current = slot < OFFSTAGE_TURNS && schedule?.at === world.turn - slot;
  const due = current ? schedule.ids.filter((_, index) => index % OFFSTAGE_TURNS === slot) : [];
  if (!current || !schedule.ids.length || slot === OFFSTAGE_TURNS - 1)
    delete world.offstageSchedule;
  return due;
}

export function restoreOffstageSchedule(world) {
  const age = world.turn - world.offstageSchedule?.at;
  if (!Number.isSafeInteger(age) || age < 0 || age >= OFFSTAGE_TURNS - 1 ||
      !validOffstageSchedule(world))
    delete world.offstageSchedule;
}

export function validOffstageSchedule(world) {
  const schedule = world.offstageSchedule;
  if (schedule === undefined) return true;
  return Boolean(
    schedule &&
    !Array.isArray(schedule) &&
    Object.keys(schedule).length === 2 &&
    Number.isSafeInteger(schedule.at) &&
    schedule.at > 0 &&
    schedule.at % DAYLIGHT_TURNS === 0 &&
    Array.isArray(schedule.ids) &&
    schedule.ids.length > 0 &&
    schedule.ids.length <= Object.keys(world.actors).length &&
    new Set(schedule.ids).size === schedule.ids.length &&
    schedule.ids.every((id) => typeof id === "string" && Object.hasOwn(world.actors, id)),
  );
}
