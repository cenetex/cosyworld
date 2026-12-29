export function completedInvitation(before, after, actor, selected) {
  const from = before.actors[actor].place, to = after.actors[actor].place;
  if (from === to || selected.length !== 2 || !selected.includes(to)) return false;
  return after.log.some(e => e.seq > before.eventSeq && e.kind === "action" && e.verb === "accompany" &&
    e.accepted && e.actorId === actor && selected.includes(e.targetId) &&
    e.fromLocationId === from && e.destinationId === to && e.locationId === to);
}

export function resolveEscape({
  hasModal = false,
  abandonQuest = false,
  actionBeatHidden = true,
  hasOpenHand = false,
} = {}) {
  if (abandonQuest && !actionBeatHidden && !hasModal) return "cancel_abandon";
  if (!hasModal && hasOpenHand) return "fold_hand";
  return "none";
}

export function transitionFoldHand(shownHeld = []) {
  return {
    selected: [...shownHeld],
    questOpen: false,
    rowCollapsed: true,
    avatarFan: null,
    roomFan: null,
    clearExpandedHolders: true,
    dismissPack: true,
  };
}

export function transitionOpenPack() {
  return {
    selected: [],
    restedChoice: null,
    questOpen: false,
    rowCollapsed: false,
    avatarFan: null,
    roomFan: null,
    clearExpandedHolders: true,
    dropQueuedPlay: true,
  };
}

export function packTapKind({ packHas, meeting, packState, packTop, packRunning }) {
  if (!packHas || meeting) return null;
  if (packState === "closed") return packTop ? "open_pack" : "noop";
  return packRunning ? "skip_pack" : null;
}

export function transitionHandTap(state, input) {
  let { selected, roomFan, avatarFan, questOpen, rowCollapsed, restedChoice } =
    state;
  const expandedHolders = new Set(state.expandedHolders);
  const {
    id,
    actor,
    placeHere,
    room,
    roomLocks = [],
    keepLampWay = () => false,
    packState = "idle",
    packHas = false,
    packTop = false,
    packRunning = false,
    meeting = false,
    isThing = false,
    choiceKey = "",
    isClosed = false,
    closedOf = () => false,
    isPlace = () => false,
    holder = null,
    part = null,
    cameFrom = null,
    atHere = () => false,
    selectedHandItem = () => null,
    invitationPartner = () => null,
    settledChoice = (next) => next,
  } = input;

  selected = [...selected];
  const packKind = packTapKind({ packHas, meeting, packState, packTop, packRunning });
  if (packKind) {
    return {
      kind: packKind,
      selected,
      roomFan,
      avatarFan,
      questOpen,
      rowCollapsed,
      restedChoice,
      expandedHolders,
    };
  }

  const unpair = selected.length > 1 && selected.includes(id);
  if (!unpair && roomFan && roomFan !== room?.kind) {
    if (roomFan === "locks")
      selected = selected.filter((card) => !roomLocks.includes(card) || keepLampWay(card, id));
    roomFan = null;
  }

  if (
    isThing &&
    selected.length === 1 && selected[0] === id &&
    (restedChoice === choiceKey || (rowCollapsed && isClosed))
  ) {
    return {
      kind: "wake_rested",
      selected,
      roomFan,
      avatarFan,
      questOpen,
      rowCollapsed: false,
      restedChoice: null,
      expandedHolders,
    };
  }

  const questChosen = questOpen;
  questOpen = false;
  rowCollapsed = false;
  let selection = null;
  let keepOpen = false;
  let expandAfter = null;

  if (unpair) {
    selection = selected.filter((cardId) => cardId !== id);
    keepOpen = true;
  } else if (room?.kind === "locks" && room.under) {
    roomFan = "locks";
    avatarFan = null;
  } else if (isClosed) {
    const knownCards = selected.filter(
      (card) =>
        !closedOf(card) &&
        !(isPlace(id) && isPlace(card)) &&
        !(isPlace(holder) && card === holder),
    );
    const partner =
      selectedHandItem(knownCards) ||
      (knownCards.length === 1 ? knownCards[0] : null);
    selection = selected.includes(id)
      ? selected.filter((card) => card !== id)
      : [partner, id].filter(Boolean);
    keepOpen = true;
  } else if (id === actor && expandedHolders.has(actor)) {
    const settled = !avatarFan && !questChosen && selected.join("+") === actor;
    avatarFan = null;
    if (settled) expandedHolders.delete(actor);
    selection = settled ? [] : [actor];
    keepOpen = true;
  } else if (room?.under) {
    roomFan = "ways";
    avatarFan = null;
    selection = selected.filter(
      (cardId) => cardId !== cameFrom && !atHere(cardId),
    );
  } else if (part) {
    if (part.under) avatarFan = part.kind;
    const others = selected.filter((cardId) => cardId !== actor);
    selection = part.chosen
      ? selected.filter((cardId) => cardId !== id)
      : others.length >= 2
        ? [selectedHandItem(others), id].filter(Boolean)
        : [...others, id];
    keepOpen = true;
    expandedHolders.add(actor);
    expandAfter = actor;
  } else if (id === placeHere && expandedHolders.has(id)) {
    expandedHolders.delete(id);
    selection = selected.filter((cardId) => !atHere(cardId));
  } else {
    let base = selected;
    if (isPlace(holder)) base = base.filter((cardId) => cardId !== holder);
    if (isPlace(id) && !base.includes(id))
      base = base.filter((cardId) => !isPlace(cardId));
    const lowering = base.includes(id);
    const partner = invitationPartner(base, id) || selectedHandItem(base);
    const next = lowering
      ? base.filter((cardId) => cardId !== id)
      : base.length >= 2
        ? base.includes(holder)
          ? base.map((cardId) => (cardId === holder ? id : cardId))
          : partner
            ? [partner, id]
            : [id]
        : [...base, id];
    selection = lowering ? next : settledChoice(next, id);
    keepOpen = lowering;
  }

  return {
    kind: "select",
    dropQueuedPlay: true,
    selected,
    selection,
    keepOpen,
    expandAfter,
    roomFan,
    avatarFan,
    questOpen,
    rowCollapsed,
    restedChoice,
    expandedHolders,
  };
}
