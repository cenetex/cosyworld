import data from "../../assets/black-pond/ink-cast.json" with { type: "json" };

import voidCast from "../../assets/void-stage/cast.json" with { type: "json" };

const { fields, data: packed } = data.residents;
const stride = fields.reduce((n, [, , width]) => n + width, 0);
let raw;
const vale = {
  hair: "tousled",
  hairColor: "201b26",
  skin: "efa875",
  eyes: "985127",
  face: [0.98, 1.01, 0.95, 1.04, 0.14],
  lid: 1,
  build: 1,
  cut: "tails",
  cloth: "302b36",
  lining: "413440",
  shirt: "fff2d3",
  trousers: "302834",
  details: ["studs"],
  hairVariant: 1,
};
export const pond = data.pond.map((r) =>
  r.id === "vale" ? { ...vale, ...r } : r,
);
export const greek = data.greek.map((role) => ({
  ...data.models[role.model],
  ...role,
}));
export const population = 10000;

export function guest(index) {
  if (!Number.isInteger(index) || index < 0 || index >= population)
    throw RangeError("Choose a resident from 0 to 9999.");
  raw ??= atob(packed);
  if (raw.length !== stride * population) throw Error("Invalid resident table");
  const model = {
    id: "guest-" + index,
    name: "Resident " + index,
    title: "Black Pond",
    face: [],
  };
  let offset = stride * index;
  for (const [name, options, bytes] of fields) {
    let value = raw.charCodeAt(offset++);
    if (bytes === 2) value += 256 * raw.charCodeAt(offset++);
    if (name.length === 1) model.face[Number(name)] = options[value];
    else if (options[value] !== null) model[name] = options[value];
  }
  return model;
}

export function wardrobe(actor) {
  if (actor.spirit) return [];
  if (actor.id === "vale") return data.vale;
  const selected = [];
  for (const [slot, items] of Object.entries(data.catalogue)) {
    const ids = slot === "detail" ? actor.details : [actor[slot]];
    for (const id of ids) if (items[id]) selected.push(items[id]);
  }
  return selected;
}

const spirits = [
  { id: "moth", name: "Pip", title: "The moth", spirit: "pip" },
  { id: "keeper", name: "Keeper", title: "Clockface", spirit: "keeper" },
];
const residents = Object.entries(voidCast.actors).map(([id, { seed }]) => ({
  id,
  seed,
  name: id
    .slice(8)
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" "),
  title: "The Void · Resident " + seed,
}));
export const collections = { pond, greek, void: residents, spirits };

export function member(group, index) {
  if (group === "shore") return guest(index);
  const actor = collections[group][index];
  if (group === "void") return { ...guest(actor.seed), ...actor, void: true };
  return actor;
}

export function count(group) {
  return group === "shore" ? population : collections[group].length;
}

export function selection(search) {
  const params = new URLSearchParams(search);
  const alias = params.get("actor");
  const id =
    alias === "pip" ? "moth" : alias === "clockface" ? "keeper" : alias;
  const seed = params.get("resident") ?? id?.match(/^guest-(\d{1,4})$/)?.[1];
  if (seed && /^\d{1,4}$/.test(seed)) return ["shore", Number(seed)];
  for (const [group, actors] of Object.entries(collections)) {
    const index = actors.findIndex((a) => a.id === id);
    if (index !== -1) return [group, index];
  }
  if (params.get("cast") === "void" || params.get("cast") === "spirits")
    return [params.get("cast"), 0];
  if (params.get("cast") === "greek") return ["greek", 3];
  if (params.get("cast") === "shore") return ["shore", 242];
  return ["pond", 0];
}
