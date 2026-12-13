export function arrival() {
  return { room: "pond", lit: true, lamp: "hand" };
}

export function passage({ room, lit, lamp }) {
  const here = lamp === "hand" || lamp === room;
  if (room === "pond") return here && lit ? "attic" : null;
  return here && lit ? null : "pond";
}

export function stranded({ room, lamp }) {
  return room === "pond" && lamp === "attic";
}

export function act(state, action) {
  if (action === "restart") return arrival();
  const { lamp, room, lit } = state;
  if (action === "cross") return { ...state, room: passage(state) ?? room };
  if (lamp !== "hand" && lamp !== room) return state;
  if (action === "flame") return { ...state, lit: !lit };
  if (action === "carry")
    return { ...state, lamp: lamp === "hand" ? room : "hand" };
  return state;
}
