import { humanAvatar, humanAvatarIds, humanPresent } from "./human-cast.mjs";
import { knowsFact } from "./knowledge.mjs";
import { resentment } from "./motives.mjs";

export const owedPondLamp = (world) =>
  world.pondLampLoan?.returnedTurn === undefined
    ? world.pondLampLoan
    : undefined;

const mayBorrow = (world, actor) => humanPresent(world, actor) &&
  knowsFact(world, actor, "quest:keeper:pond") && !resentment(world, "moth", actor);

export const pondLampLoanOpen = world => !world.crossings["pond-greek-harbor"]?.discovered && !owedPondLamp(world);

export function stationLampErrand(world) {
  if (!pondLampLoanOpen(world)) return null;
  const here = world.actors.moth.place, holder = world.items.lamp.holder;
  if (here === "station" && world.items.cloth.holder === "moth" && mayBorrow(world, holder) &&
      world.log.some(e => !e.generated && e.turn === world.turn && e.verb === "talk" &&
        e.actorId === holder && e.targetId === "moth" && e.locationId === here))
    return a => a.kind === "give" && a.target === holder && a.item === "cloth";
  if (!(here === "pond" && (holder === "pond" || holder === "moth")) &&
      !(here === "station" && holder === "moth")) return null;
  if (!humanAvatarIds.some(id => world.actors[id]?.place === "station" && mayBorrow(world, id)) ||
      humanAvatarIds.some(id => world.actors[id]?.place === "pond" && humanPresent(world, id))) return null;
  if (here === "station") return a => a.kind === "wait" && !a.sleep;
  if (holder === "pond") return a => a.kind === "take" && a.item === "lamp";
  return a => a.kind === "move" && a.target === "station";
}

export function canBorrowPondLamp(world, actor, item, owner) {
  return (
    item === "lamp" &&
    owner === "moth" &&
    world.items.lamp.holder === owner &&
    ["station", "pond"].includes(world.actors[actor].place) &&
    world.actors.moth.place === world.actors[actor].place &&
    mayBorrow(world, actor) && pondLampLoanOpen(world)
  );
}

export const returnsPondLamp = (world, { actor, item, target }) =>
  item === "lamp" &&
  target === "moth" &&
  owedPondLamp(world)?.borrower === actor;

export function pipWaitsForLamp(world) {
  const borrower = owedPondLamp(world)?.borrower;
  return (
    borrower &&
    humanPresent(world, borrower) &&
    world.actors[borrower]?.place === "pond"
  );
}

export function validPondLampLoan(world) {
  const loan = world.pondLampLoan;
  if (loan === undefined) return true;
  const validTurn = (turn, first = 0) =>
    Number.isSafeInteger(turn) && turn >= first && turn <= world.turn;
  return Boolean(
    loan &&
      humanAvatar(loan.borrower) &&
      validTurn(loan.borrowedTurn) &&
      (!Object.hasOwn(loan, "returnedTurn") ||
        validTurn(loan.returnedTurn, loan.borrowedTurn)) &&
      Object.keys(loan).every((key) =>
        ["borrower", "borrowedTurn", "returnedTurn"].includes(key),
      ),
  );
}
