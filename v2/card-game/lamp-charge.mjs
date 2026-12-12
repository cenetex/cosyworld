import { LAMP_ROOM_LIMIT } from "./lamp-room-fuel.mjs";

// One moon per lit room the Lamp's oil still holds: full while it holds it,
// a crescent once it is spent.
export function lampCharge(node, rooms) {
  const row = node("span", undefined, "lamp-charge");
  row.setAttribute("aria-hidden", "true");
  for (let i = 0; i < LAMP_ROOM_LIMIT; i++) {
    const moon = node("span", undefined, "lamp-moon");
    moon.dataset.full = String(i < rooms);
    row.append(moon);
  }
  row.dataset.charges = String(rooms);
  return row;
}
