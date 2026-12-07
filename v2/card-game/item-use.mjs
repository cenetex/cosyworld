// The used-up state (rules 95). A used-up thing is out of play: it waits,
// unseen and with no history, at its authored holder, and its id is listed in
// `world.usedUp`. Its return home, its maker or a choice's drop brings it back, as the same
// thing with the same id, so a world never holds two of anything.
export const usedUp = (world, id) =>
  Boolean(world.usedUp?.length && world.items?.[id]) && world.usedUp.includes(id);

// Use a thing up. Whatever it held is left where it was, and every record
// that named it as a keepsake, a stake or a taken thing lets it go, so a
// remade loaf can never answer an old theft.
export function useUp(world, id, rest) {
  sendHome(world, id, rest);
  world.usedUp = [...new Set([...(world.usedUp || []), id])].sort();
}

// Put a thing at its rest, as using it up does, but leave it in play: what it
// held is left where it was, and every record that named it lets it go.
export function sendHome(world, id, rest) {
  const item = world.items[id];
  let place = item.holder;
  for (let i = 0; i < 32 && world.items[place]; i++)
    place = world.items[place].holder;
  place = world.actors?.[place]?.place ?? place;
  for (const other of Object.values(world.items))
    if (other.holder === id) other.holder = place;
  item.holder = rest;
  item.history = [];
  for (const list of Object.values(world.motives?.grievances || {}))
    for (const g of list) if (g.item === id) delete g.item;
  for (const c of world.standoffs || []) if (c.item === id) c.item = null;
  for (const life of Object.values(world.life?.actors || {}))
    delete life.attachments?.[id];
}

export const gone = (world, id) =>
  Array.isArray(world.gone) && world.gone.includes(id);

export function useUpForGood(world, id, rest) {
  useUp(world, id, rest);
  world.gone = [...new Set([...(world.gone || []), id])].sort();
}

// Bring a used-up thing back into play at a holder.
export function bringBack(world, id, holder) {
  if (gone(world, id)) return;
  world.usedUp = world.usedUp.filter((other) => other !== id);
  world.items[id].holder = holder;
  world.items[id].history = [];
}
