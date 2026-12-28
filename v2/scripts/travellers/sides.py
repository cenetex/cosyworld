"""Dress each arm and leg on its own, in skin or in metal. Lengths are cm."""

import numpy as np
from cloth import ARMS
from geometry import Trim, rgb
from greek_wardrobe import sandals
from greek_wardrobe import sleeve as cap
from plating import foot, forearm, hand, head, neck, plated, shin, thigh, torso, upper

SLEEVES = ("long", "cap", "bare")
OPTIONS = {"sleeve", "cuff", "glove"}
SHIRTSLEEVES = ("vest", "apron", "seated", "overalls")


def options(recipe):
    """The choices for each arm. A side left out keeps the outfit's own sleeve."""
    arms = recipe.get("arms", {})
    if set(arms) - {"L", "R"}:
        raise ValueError("Arms are named L and R")
    for side in arms.values():
        if set(side) - OPTIONS or side.get("sleeve", "cap") not in SLEEVES:
            raise ValueError(f"Unknown arm choice {side}")
    return arms


def drop(trim, tags, gone):
    """Take parts away and renumber every tag that points past them."""
    gone = set(gone)
    if not gone:
        return
    place, kept = {}, []
    for i, part in enumerate(trim.parts):
        if i not in gone:
            place[i] = len(kept)
            kept.append(part)
    trim.parts[:] = kept

    def moved(value):
        if isinstance(value, dict):
            return {place[k]: v for k, v in value.items() if k in place}
        return type(value)(place[k] for k in value if k in place)

    for name in ("hair", "metal", "plate", "cloth"):
        setattr(trim, name, moved(getattr(trim, name)))
    for name in ("fabric", "hem", "apron", "strand", "cape"):
        if name in tags:
            tags[name] = moved(tags[name])
    tags["loose"] = [(place[i], tag) for i, tag in tags["loose"] if i in place]
    tags["wheels"] = {k: moved(v) for k, v in tags["wheels"].items()}
    if "borders" in tags:
        tags["borders"] = {k: place[i] for k, i in tags["borders"].items() if i in place}


def on_side(body, slot, side):
    """The points of a shared panel that belong to one side."""
    ids = np.arange(*body.sections[slot])
    middle = 0 if slot == "hands" else 0.035
    return ids[(body.p[ids, 0] > middle) == (side == "L")]


def bare_arm(trim, side, skin, build):
    s, e, _ = map(np.array, ARMS[side])
    bone = "UpperArm." + side
    along = e - s
    trim.cord([s + along * f for f in (-0.27, -0.24, -0.1, 0.1, 0.3, 0.5, 0.68, 0.86, 1)],
              np.array([0.1, 3.0, 5.9, 6.35, 5.55, 5.35, 5.3, 4.45, 3.9]) * build, skin, bone, 14, 0.94)
    trim.bead(e, np.array([4.17, 4.52, 4.24]) * build, skin, bone, 12)


def tuck(trim, tags, side):
    """Draw loose tunic cloth in under a bare shoulder, so no fold cuts through it."""
    s, e, _ = map(np.array, ARMS[side])
    along = (e - s) / np.linalg.norm(e - s)
    out = 1 if side == "L" else -1
    for i in tags["fabric"]:
        points, *_, bone = trim.parts[i]
        if bone != "Chest":
            continue
        q = points * 100 - s
        far = q @ along
        away = q - far[:, None] * along
        r = np.linalg.norm(away, axis=1)
        under = (far > -4) & (far < 16) & (away[:, 0] * out > 0) & (r > 4.2) & (r < 9)
        points[under] -= away[under] * (1 - 4.2 / r[under])[:, None] * 0.01


def bare_forearm(trim, side, skin, build):
    _, e, w = map(np.array, ARMS[side])
    trim.cord([e + (w - e) * f for f in (-0.05, 0.06, 0.18, 0.32, 0.7, 0.91, 1.02, 1.13)],
              [3.32 * build, 4.08 * build, 4.6 * build, 4.45 * build, 3.44, 3.08, 2.98, 1.1], skin, "Forearm." + side, 14)


def band(trim, side, color):
    _, e, w = map(np.array, ARMS[side])
    trim.cord([e + (w - e) * f for f in (0.72, 0.74, 0.86, 0.98, 1.0)], [3.2, 4.2, 4.25, 4.1, 3.1],
              color, "Forearm." + side, 14)


def dress_arm(body, trim, recipe, tags, side, choice, metal):
    greek, build, skin = recipe.get("greek"), recipe["build"], recipe["skin"]
    bare = recipe["cut"] == "chassis"
    sleeve = choice.get("sleeve", "bare" if bare else "cap" if greek else "long")
    arm = "UpperArm." + side
    mine = [i for i, part in enumerate(trim.parts) if part[4] == arm]
    if greek and not bare:
        # The wardrobe lays a sleeve, its border, then the arm and elbow.
        first = next(i for i in mine if i in tags["fabric"])
        gone = {first + 2, first + 3} if sleeve == "cap" else mine
    else:
        gone = [] if sleeve == "long" else mine
    gone = [*gone, *(i for i, part in enumerate(trim.parts) if part[4] in ("Forearm." + side, "Hand." + side))]
    drop(trim, tags, gone)
    shirt = recipe["cut"] in SHIRTSLEEVES or side == "R" and recipe["cut"] == "himation"
    cloth = recipe["shirt" if shirt else "cloth"]
    if sleeve == "long":
        for slot, dye in (("sleeve", cloth), ("cuff", choice.get("cuff", recipe["shirt"]))):
            part = body.section(slot + side)
            body.keep[part] = dye is not None
            if dye is not None and (greek or "cuff" in choice):
                tone = body.color[part].mean(1, keepdims=True)
                body.color[part] = rgb(dye) * np.clip(tone / tone.mean(), 0.28, 1.7)
    else:
        for slot in ("sleeve", "cuff"):
            body.keep[body.section(slot + side)] = False
        if sleeve == "bare" and greek and not bare:
            tuck(trim, tags, side)
        if sleeve == "cap" and not greek:
            tags["fabric"][len(trim.parts)] = 0.69
            s, e, _ = ARMS[side]
            cap(trim, np.array(s), e, build, cloth, recipe["lining"], arm, 1 if side == "L" else -1)
        if "upperarm." + side in metal:
            upper(trim, side, recipe, armour=sleeve == "bare")
        else:
            bare_arm(trim, side, skin, build)
    # The pattern's own forearm would show through, so keep only its hand.
    palm = on_side(body, "hands", side)
    x, y, _ = body.p[palm].T
    body.keep[palm] &= (x > 0.314) if side == "L" else (y < 0.976)
    if "forearm." + side in metal:
        forearm(trim, side, recipe)
    else:
        bare_forearm(trim, side, skin, build)
        if "hand." + side not in metal:
            trim.bead(ARMS[side][2], [3.31] * 3, skin, "Hand." + side, 12)
    if sleeve != "long":
        cuff = choice.get("cuff", recipe.get("trim") if greek and not bare and "forearm." + side not in metal else None)
        if cuff:
            band(trim, side, cuff)
    if "hand." + side in metal:
        hand(body, trim, side, recipe)
    elif choice.get("glove"):
        tone = body.color[palm].mean(1, keepdims=True)
        body.color[palm] = rgb(choice["glove"]) * np.clip(tone / tone.mean(), 0.4, 1.4)


def dress_leg(body, brass, trim, recipe, tags, side, metal):
    bones = {"thigh": "Thigh.", "shin": "Shin.", "foot": "Foot."}
    swapped = {bones[k] + side for k in bones if f"{k}.{side}" in metal}
    if not swapped:
        return
    if recipe.get("greek") or recipe["cut"] in ("chassis", "short"):
        drop(trim, tags, [i for i, part in enumerate(trim.parts) if part[4] in swapped])
    else:
        # Boots come off that leg. What is not plated below the hem is bare.
        body.keep[on_side(body, "boots", side)] = False
        spare = Trim()
        sandals(spare, recipe["skin"], "6c3829", False)
        trim.parts += [p for p in spare.parts if p[4][-1] == side and p[4][:5] != "Thigh" and p[4] not in swapped]
    for panel, slot in ((body, "boots"), (brass, "boots")):
        panel.keep[on_side(panel, slot, side)] = False
    trousers = recipe["cut"] != "chassis" and not recipe.get("greek")
    if "thigh." + side in metal and trousers:
        leg = on_side(body, "trousers", side)
        body.keep[leg] &= body.p[leg, 1] > 0.78
        x, z = (10.2, -0.1) if side == "L" else (-8.3, 2)
        tags["fabric"][len(trim.parts)] = 0.47
        trim.lathe([(-3, 9.6, 9.6, 0), (-2.6, 10.4, 10.4, 0), (3, 10.3, 10.3, 0), (6, 8.6, 8.8, 0)],
                   recipe["trousers"], "Thigh." + side, 20, [x, 79, z], 0.03)
    if "thigh." + side in metal:
        thigh(trim, side, recipe, hidden=trousers)
    for name, build in (("shin", shin), ("foot", foot)):
        if f"{name}.{side}" in metal:
            build(trim, side, recipe)


def dress_sides(body, brass, trim, recipe, tags):
    """Swap in the chosen arms, then every plated part."""
    arms, metal = options(recipe), plated(recipe)
    chassis = recipe["cut"] == "chassis"
    if not arms and not metal:
        return
    if "seated" == recipe["cut"] and any(k[:4] in ("thig", "shin", "foot") for k in metal):
        raise ValueError("A seated outfit has no legs to swap")
    for side in "LR":
        limb = any(k + side in metal for k in ("upperarm.", "forearm.", "hand."))
        if side in arms or limb or chassis:
            dress_arm(body, trim, recipe, tags, side, arms.get(side, {}), metal)
        dress_leg(body, brass, trim, recipe, tags, side, metal)
    if "neck" in metal:
        neck(body, trim, recipe)
    if "torso" in metal and chassis:
        torso(trim, recipe)
    if "head" in metal:
        head(body, trim, recipe)
