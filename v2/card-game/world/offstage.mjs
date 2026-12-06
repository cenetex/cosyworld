import { DAYLIGHT_TURNS } from "../pack-rules.mjs";

export const OFFSTAGE_TURNS = 6;

export function dueOffstageResidents(world, collect) {
  const slot = world.turn % DAYLIGHT_TURNS;
  if (slot === 0) world.offstageSchedule = { at: world.turn, ids: collect() };
  const schedule = world.offstageSchedule;
  const due = slot < OFFSTAGE_TURNS && schedule?.at === world.turn - slot
    ? schedule.ids.filter((_, index) => index % OFFSTAGE_TURNS === slot)
    : [];
  if (!schedule?.ids.length || slot >= OFFSTAGE_TURNS - 1)
    delete world.offstageSchedule;
  return due;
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
    schedule.at <= world.turn &&
    world.turn - schedule.at < OFFSTAGE_TURNS - 1 &&
    Array.isArray(schedule.ids) &&
    schedule.ids.length > 0 &&
    schedule.ids.length <= Object.keys(world.actors).length &&
    schedule.ids.every((id, index) =>
      typeof id === "string" &&
      Object.hasOwn(world.actors, id) &&
      (index === 0 || schedule.ids[index - 1] < id),
    ),
  );
}
