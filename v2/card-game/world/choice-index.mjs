const choiceIndexes = new WeakMap();
export function choicesBy(pack, kind, id) {
  const choices = pack.choices || [];
  let index = choiceIndexes.get(choices);
  if (index?.size !== choices.length) {
    index = { size: choices.length, depart: new Map(), retire_item: new Map(), drop_item: new Map() };
    const add = (map, key, c) => {
      const listed = map.get(key);
      if (!listed) map.set(key, [c]);
      else if (listed.at(-1) !== c) listed.push(c);
    };
    for (const c of choices) {
      if (c.on === "depart") add(index.depart, c.subject, c);
      for (const e of c.effects) if (index[e.kind] instanceof Map) add(index[e.kind], e.item, c);
    }
    choiceIndexes.set(choices, index);
  }
  return index[kind].get(id) ?? [];
}
