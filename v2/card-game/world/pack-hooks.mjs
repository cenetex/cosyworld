import { applyPackChoice, choiceText, packDropChoice, packGiveChoice, packThings } from "../pack-registry.mjs";
import { deliverPolynicesOffering, finishPolynicesGift } from "./polynices-ritual.mjs";
import { giftReturns, graveLevel, recordSpiritOffering } from "./spirit-offerings.mjs";
import { RADIO_ITEM } from "../radio-item.mjs";
import { settleAcademy } from "./academy.mjs";
import { nameOf } from "./catalog.mjs";
import { expects } from "./social.mjs";
import { settleStrandedWayfinder } from "./elysium-travel.mjs";
import { settleHouses } from "./escort.mjs";
import { applyFuse, applyShrineExchange, fuseOffers, shrineOffers } from "./gems.mjs";
import {
  applyWildernessAction,
  journeyDoors,
  recordListenerOffering,
  settleTolls,
  shareWildernessGossip,
  validWilderness,
  wildernessActions,
  wildernessDoor,
} from "./wilderness.mjs";

export function dropAtPlace(world, action, transfer, scatterOffering) {
  if (action.ritual === "polynices") {
    deliverPolynicesOffering(world, action.actor, action.item, scatterOffering);
    return action.text;
  }
  const turn = world.turn - 1;
  const offering = packDropChoice(world, action, { turn });
  const shade = !offering && recordSpiritOffering(world, action, packThings[action.item]?.type ?? action.item);
  // A dead player's grave takes the gift and the world gets it back.
  if (shade && giftReturns(world, shade)) {
    const text = `${nameOf(action.actor)} leaves ${nameOf(action.item)} at ${nameOf(shade)}’s grave. ` +
      `The grave takes it (level ${graveLevel(world, shade)}).`;
    scatterOffering(world, action.item, action.actor);
    return text;
  }
  const text = shade
    ? `${nameOf(action.actor)} leaves ${nameOf(action.item)} at ${nameOf(shade)}’s grave.`
    : offering
    ? choiceText(applyPackChoice(world, offering, { mode: "drop", turn }), action.actor)
    : action.text;
  transfer(world, action.item, world.actors[action.actor].place, text);
  return text;
}

export function acceptAuthoredGift(world, action, transfer, scatterOffering) {
  const turn = world.turn - 1;
  const gift = packGiveChoice(world, action, { turn });
  if (!gift || (action.kind === "trade" && !expects(world, action))) return null;
  const text = choiceText(applyPackChoice(world, gift, { mode: "give", turn }), action.actor);
  if (action.kind === "trade") transfer(world, action.receive, action.actor, action.text);
  finishPolynicesGift(world, gift, scatterOffering);
  return action.kind === "trade" ? `${action.text} ${text}` : text;
}

const builtinHooks = [
  {
    id: "radio",
    verbs: ["radio"],
    itemActions(s, actor, id, item, { offer, canReach }) {
      if (id !== RADIO_ITEM || !canReach(s, actor, id)) return [];
      const on = item.radioOn !== true;
      return [{
        ...offer(
          "radio",
          actor,
          id,
          null,
          `${nameOf(actor)} turns the Portable Radio ${on ? "on" : "off"}.`,
          [id],
        ),
        key: `radio:${actor}:${id}:${on ? "on" : "off"}`,
        radioOn: on,
        label: `Turn ${on ? "on" : "off"}`,
      }];
    },
    applyAction(s, action) {
      if (action.kind !== "radio") return null;
      s.items[RADIO_ITEM].radioOn = action.radioOn;
      return { text: action.text };
    },
  },
  {
    id: "stranded-wayfinder",
    settleBeforeHeld(s) {
      settleStrandedWayfinder(s);
    },
  },
  {
    id: "houses-and-academy",
    settleBeforeGuards(s) {
      settleHouses(s);
    },
    settleAfterExits(before, next, ctx) {
      if (ctx) settleAcademy(before, next, ctx.exact, ctx.onAcademyOpen);
      else settleAcademy(before, next);
    },
  },
  {
    id: "expedition",
    verbs: ["expedition", "fuse", "shrine"],
    roomLockedVerbs: ["expedition", "fuse", "shrine"],
    blocksMove(_s, from, to) {
      return wildernessDoor(from, to);
    },
    boxes: journeyDoors,
    settleBeforeHeld(s) {
      settleTolls(s);
    },
    humanActions(s, actor, { offer, canReach, company, stays }) {
      return [
        ...wildernessActions(s, actor, offer, company, stays),
        ...fuseOffers(s, actor, offer, canReach),
        ...shrineOffers(s, actor, offer),
      ];
    },
    applyAction(s, action, { consumeItem, transfer, travelParty }) {
      if (action.kind === "expedition")
        return { text: applyWildernessAction(s, action, { consumeItem, transfer }) };
      if (action.kind === "accompany" && action.phase) {
        const step = { ...action, kind: "expedition", target: action.cards[1] };
        const text = applyWildernessAction(s, step, { consumeItem, transfer });
        travelParty(s, [action.target], s.actors[action.actor].place);
        return { text };
      }
      if (action.kind === "fuse")
        return { text: applyFuse(s, action) };
      if (action.kind === "shrine")
        return { text: applyShrineExchange(s, action) };
      return null;
    },
    onTalk(s, actor, target) {
      shareWildernessGossip(s, target, actor);
      shareWildernessGossip(s, actor, target);
    },
    onKeptGive(s, _actor, target, item) {
      if (target === "listener") recordListenerOffering(s, item);
    },
    validate(s, fail) {
      if (!validWilderness(s)) fail("expedition");
    },
  },
];

const hooks = [...builtinHooks];

export const packHooks = () => [...hooks];

export function registerPackHook(hook) {
  if (!hook || typeof hook.id !== "string" || !hook.id)
    throw new Error("A pack hook needs a non-empty id.");
  const index = hooks.findIndex((entry) => entry.id === hook.id);
  if (index >= 0) hooks[index] = hook;
  else hooks.push(hook);
  return hook;
}

export function unregisterPackHook(id) {
  const index = hooks.findIndex((entry) => entry.id === id);
  if (index >= 0) hooks.splice(index, 1);
}

export const packBoxes = (s) => hooks.flatMap((hook) => hook.boxes?.(s) ?? []);

export function isPackHookVerb(verb) {
  return hooks.some((hook) => hook.verbs?.includes(verb));
}

export function isPackRoomLocked(kind) {
  return hooks.some((hook) => hook.roomLockedVerbs?.includes(kind));
}

export function validatePackHooks(s, fail) {
  for (const hook of hooks) hook.validate?.(s, fail);
}

export function packBlocksMove(s, from, to, actor) {
  return hooks.some((hook) => Boolean(hook.blocksMove?.(s, from, to, actor)));
}

export function packItemActions(s, actor, id, item, ctx) {
  const out = [];
  for (const hook of hooks)
    if (hook.itemActions) out.push(...hook.itemActions(s, actor, id, item, ctx));
  return out;
}

export function packHumanActions(s, actor, ctx) {
  const out = [];
  for (const hook of hooks)
    if (hook.humanActions) out.push(...hook.humanActions(s, actor, ctx));
  return out;
}

export function applyPackHookAction(s, action, ctx) {
  for (const hook of hooks) {
    if (!hook.applyAction) continue;
    const result = hook.applyAction(s, action, ctx);
    if (result) return result;
  }
  return null;
}

export function runPackTalkHooks(s, actor, target) {
  for (const hook of hooks) hook.onTalk?.(s, actor, target);
}

export function runPackKeptGiveHooks(s, actor, target, item) {
  for (const hook of hooks) hook.onKeptGive?.(s, actor, target, item);
}

export function settlePackBeforeGuards(s) {
  for (const hook of hooks) hook.settleBeforeGuards?.(s);
}

export function settlePackBeforeHeld(s) {
  for (const hook of hooks) hook.settleBeforeHeld?.(s);
}

export function settlePackAfterExits(before, next, ctx) {
  for (const hook of hooks) hook.settleAfterExits?.(before, next, ctx);
}
