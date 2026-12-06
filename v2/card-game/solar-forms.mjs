const names = {
  "solar-samael": "Hermia",
  "solar-chamuel": "Demetrius",
  "solar-jophiel": "Lysander",
  "solar-flit": "Helen",
};
const roles = ["happy", "sad", "strike", "brace", "hit", "sleep"];
const stem = (name) => `assets/solar-temple/midsummer/${name.toLowerCase()}`;
export const solarFormAssets = [...Object.keys(names).map((id) => id.slice(6)), ...Object.values(names)]
  .flatMap((name) => [`${stem(name)}.webp`, ...roles.map((role) => `${stem(name)}-${role}.webp`)]);

export function solarForm(world, id) {
  const name = names[id], place = world?.actors?.[id]?.place;
  if (!name || !place) return null;
  const mortal = !place.startsWith("solar-");
  const art = stem(mortal ? name : id.slice(6));
  return {
    name: mortal ? name : null,
    art,
    threshold: place === "greek-divine-heights" ? `${stem(id.slice(6))}.webp` : null,
  };
}

export function solarCombatArt(source, role) {
  const path = source?.replace(/^\.\//u, "");
  if (!path?.startsWith("assets/solar-temple/midsummer/")) return null;
  const neutral = path.replace(/(?:-happy|-sad|-sleep)?\.webp$/u, "");
  const file = `${neutral}-${role}.webp`;
  return solarFormAssets.includes(file) ? file : null;
}
