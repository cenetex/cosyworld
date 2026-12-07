import { dormant, packPeople, packThings } from "../pack-registry.mjs";

const gone = [
  "greek-story-euripides-phoenician-women-second",
  "greek-story-sophocles-oedipus-tyrannus-second",
];

export function forgetGoneResidents(s) {
  for (const id of gone) {
    if (!s.actors?.[id]) continue;
    const place = s.actors[id].place;
    for (const item of Object.values(s.items || {}))
      if (item?.holder === id) item.holder = place;
    delete s.actors[id];
    delete s.memories?.[id];
    delete s.peaceUntil?.[id];
    delete s.motives?.grievances?.[id];
    delete s.life?.actors?.[id];
    delete s.routeKnowledge?.[id];
    for (const pack of Object.values(s.packs || {})) delete pack?.met?.[id];
    for (const a of Object.values(s.actors)) delete a?.trust?.[id];
  }
  for (const [id, person] of Object.entries(packPeople)) {
    if (!s.actors?.[id] || !dormant(s, id)) continue;
    Object.assign(s.actors[id], { place: person.place, crossed: 0, lastTalk: -9 });
    for (const pack of Object.values(s.packs || {})) delete pack?.met?.[id];
    for (const [item, held] of Object.entries(s.items || {})) {
      if (held?.holder !== id) continue;
      if (packThings[item]?.holder === id) held.history = [];
      else held.holder = packThings[item]?.holder ?? person.place;
    }
  }
}
