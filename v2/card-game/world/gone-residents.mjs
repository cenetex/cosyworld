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
}
