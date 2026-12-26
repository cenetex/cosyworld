import { kiteArt } from "./kite-art.mjs";
import { activeWeapon, shieldOfGuard, variantOf, wearsShield } from "./rules.mjs";

export function propMount(item) {
  if (item.endsWith("-shield") || item === "greek-ion-gorgon")
    return { bone: "Forearm.L", scale: .66, rot: [0, 0], offset: [0, 0, 0], weapon: "shield" };
  if (item === "greek-strung-bow" || item === "greek-story-sophocles-philoctetes-object")
    return { bone: "Hand.L", scale: .92, rot: [0, Math.PI / 2], offset: [0, 0, 0], weapon: "bow" };
  if (item === "greek-guards-spear")
    return { bone: "Hand.R", scale: 1.24, rot: [0, 0], offset: [0, 0, 0], weapon: "spear" };
  if (/(?:^|-)(?:oar|shovel|ajax-tools|willows-paddle)$/.test(item))
    return { bone: "Hand.R", scale: 1.24, rot: [-.26, 0], offset: [0, .06, 0] };
  if (/(?:^|-)(?:staff|spear|wand|bacchae-object)$/.test(item))
    return { bone: "Hand.R", scale: 1.24, rot: [2.88, 0], offset: [0, .06, 0] };
  if (item === "greek-heralds-wand")
    return { bone: "Hand.R", scale: .92, rot: [2.88, 0], offset: [0, .06, 0] };
  if (/-orb$/.test(item))
    return { bone: "Grip", scale: .23, rot: [0, 0], offset: [0, .1, -.02], palm: true };
  if (/-(?:charm|locket|compass|token|key|hall-pass)$/.test(item))
    return { bone: "Grip", scale: .18, rot: [0, 0], offset: [0, 0, 0] };
  if (item === "greek-jurors-pay")
    return { bone: "Grip", scale: .15, rot: [0, 0], offset: [0, 0, 0] };
  return { bone: "Grip", scale: .36, rot: [0, 0], offset: [0, 0, 0] };
}

export function actorProps(world, id, held) {
  const props = [];
  const shield = wearsShield(world, id) && shieldOfGuard(id);
  if (shield) props.push({ item: shield, variant: "", slot: "shield" });
  if (held && held !== "lamp" && held !== shield)
    props.push({ item: held, variant: kiteArt(world, held) ?? variantOf(world, held) ?? "", slot: "held" });
  return props;
}

export function stageProps(world, id, held, covered) {
  const all = actorProps(world, id, held);
  const props = all.filter(({ item }) => !covered(item));
  if (props.length === all.length) return { props };
  const weapon = activeWeapon(world, id);
  const combatProps = all.filter(p => props.includes(p) || p.slot === "shield" ||
    (weapon && propMount(p.item).weapon === weapon));
  return { props, combatProps };
}
