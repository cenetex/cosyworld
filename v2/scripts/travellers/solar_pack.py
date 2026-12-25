"""Build the four Solar Temple residents and their four mortal forms."""

import argparse
import json
import tempfile
from pathlib import Path

import numpy as np
from build import GAME, POND, compile_model
from fate_pack import hinge, posture, windswept, wrap
from geometry import rgb, unit
from greek_cast import _appearance
from greek_pack import build_pack
from greek_wardrobe import panel

OUTPUT = GAME / "assets/solar-stage"

# The form names come from solar-forms.mjs. Read the actor and story from the
# resident even when the model takes on a different name across the threshold.
MORTAL = {"samael": "hermia", "chamuel": "demetrius", "jophiel": "lysander", "flit": "helen"}
LOOKS = {
    "samael": "108 tawny loose dark peplos tyrian 844493 ringlets reed",
    "chamuel": "94 olive tousled dark chiton linen 746062 wisps reed",
    "jophiel": "112 tan wave honey chlamys lapis e6c893 ringlets sun",
    "flit": "98 olive wave copper chlamys rust f4dbb4 ringlets reed",
    "hermia": "92 olive loose dark peplos linen 783579 ringlets reed",
    "demetrius": "99 olive tousled dark peplos cream 665460 wisps reed",
    "lysander": "107 tan wave honey himation ochre f8deba ringlets sun",
    "helen": "95 olive knot chestnut peplos linen 94382d twists reed",
}
FACES = {
    "samael": "woman stern", "chamuel": "lad calm", "jophiel": "man smile", "flit": "girl smile",
    "hermia": "woman calm", "demetrius": "lad stern", "lysander": "man wry", "helen": "woman sad",
}
# Tip, middle feathers, shadow, spread, length.
WINGS = {
    "samael": ("d799e5", "874a9f", "411c5d", 1.06, 1.00),
    "chamuel": ("dfcac0", "97868a", "4e4256", 0.94, 0.96),
    "jophiel": ("ffefb2", "edaa4c", "995321", 1.06, 0.86),
    "flit": ("fff7db", "f5d6b1", "aa765f", 0.96, 0.91),
}


def costume(key):
    build, skin, hair, dye, cut, cloth, lining, locks, weave = LOOKS[key].split()
    recipe = _appearance(
        {
            "actor": "solar-" + key,
            "age": "adult",
            "build": build,
            "skin": skin,
            "hair": hair,
            "dye": dye,
            "cut": cut,
            "cloth": cloth,
            "under": "cream",
            "details": "",
            **dict(zip(("frame", "mood"), FACES[key].split(), strict=True)),
        }
    )
    recipe.pop("jewel", None)
    recipe.update(
        solar=key,
        lining=lining,
        locks=locks,
        weave=weave,
        trim="f3ba55",
        freckles=key in ("flit", "hermia"),
    )
    if cut == "chlamys":
        recipe["shirt"] = lining
    if key == "helen":
        recipe["fringeAside"] = 0.3
    if key == "samael":
        recipe.update(cloth="522764", browShape="low", lid=0.72)
    if key in ("jophiel", "lysander"):
        recipe.update(hairColor="db8c25", eyes="735627")
    return recipe


def feather(trim, joint, sign, root, start, tip, width, dye, glint):
    """Bend a long feather round a raised shaft with two staggered vanes."""
    column, t = np.meshgrid([-1, -0.68, -0.09, 0, 0.12, 0.78, 1], np.linspace(0, 1, 10))
    length = np.array(tip) - start
    bend = np.sin(t * np.pi)
    across = unit(np.array([-length[1], length[0]]))
    radius = width * (0.08 + 0.91 * np.sin(0.35 + 2.78 * t) ** 0.68)
    arc = column * radius + bend * 0.12 * length[0]
    tip_curve = t - 0.056 * np.abs(column) * bend
    x = start[0] + length[0] * tip_curve + across[0] * arc
    y = start[1] + length[1] * tip_curve + across[1] * arc
    z = start[2] + length[2] * t + 0.88 * bend - 0.42 * np.abs(column) * radius
    points = np.stack([sign * x, y, z - 0.29 * x], axis=2) + root
    shade = 0.36 + 0.75 * t - 0.29 * column + 0.09 * np.sin(t * 31 - 3 * np.abs(column))
    colors = dye * shade[..., None]
    colors[:, 3] = glint * (0.45 + 0.45 * t[:, 3, None])
    colors[:, -1] *= 0.45
    colors[-1] *= 0.37
    panel(trim, points[:, ::-sign], colors[:, ::-sign], joint)


def plumage(pattern, trim, key, sign):
    """Overlapping primaries, secondaries and short coverts surround the wrist."""
    bright, mid, dark, spread, drop = WINGS[key]
    bright, mid, dark = map(rgb, (bright, mid, dark))
    root = np.array([-5 + sign * 8, 137 + sign, -10 - sign])
    joint = hinge(pattern, sign, root)
    # A continuous dark underwing closes the narrow seam between the fans.
    t, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 4))
    x = (4 + 10 * v + 11 * t) * spread
    y = -15 + 38 * v + 6 * t
    points = np.stack([sign * x, y, -0.29 * x - 4 + v], axis=2) + root
    panel(trim, points[:, ::sign], dark, joint)
    for i in range(6):
        feather(
            trim,
            joint,
            sign,
            root,
            [0, -4 - 4 * i, -1],
            [16 + i, 32 - 6 * i, -1],
            6.25,
            dark * 0.63 + mid * (0.82 - i * 0.1),
            mid,
        )
    for layer, count in enumerate((12, 11, 9, 7)):
        for i, t in enumerate(np.linspace(1, 0, count)):
            arc = np.sin(t * np.pi)
            depth = 1.95 * layer - 3 * t
            x = (15 + 16 * t + 5 * arc - 6.5 * layer * t) * spread
            y = 32 - (61 - 12 * layer) * t - layer
            end_x = (35 + 13 * arc + 2 * t - layer * (3.7 + 5 * t)) * spread
            end_y = 18 - (114 - 22 * layer) * drop * t + 2.3 * np.sin(9 * i)
            shade = 0.49 + 0.29 * (i % 2) + 0.27 * (1 - t)
            dye = dark + (mid - dark) * shade + (bright - mid) * (1 - t) ** 2 * 0.61
            feather(
                trim,
                joint,
                sign,
                root,
                [x, y, depth],
                [end_x, end_y, depth - 2],
                5.9 - 0.54 * layer,
                dye,
                bright,
            )


def ledger(trim):
    """The page's leather-bound ledger hangs from the sash."""
    for z, tint in ((16, "65321c"), (17.4, "f5dca5"), (18.6, "873c22")):
        trim.lathe([(-10, 7.6, 0.7, 0), (10, 7.6, 0.7, 0)], tint, "Drape", 8, [5, 96, z])
    trim.cord([[0, 105, 18], [0, 86, 20]], 0.94, "542328", "Drape")
    trim.cord([[10, 108, 11], [9, 103, 20], [9, 97, 20]], 0.89, "8e582d", "Drape")
    trim.bead([9, 96, 20], [1.52, 1.52, 0.8], "ffc655", "Drape")


def sun_disc(trim, recipe):
    """Link the angel to its mortal costume with the same hammered brass."""
    gold = recipe["trim"]
    trim.cord(
        [[-14, 147, 5], [-11, 143, 12], [-5, 136, 19], [3, 143, 12], [5, 147, 6]],
        0.52,
        "89512b",
        "Chest",
    )
    trim.bead([-5, 134, 20], [3.5, 3.5, 1.05], gold, "Chest", 12)
    trim.loop([-5, 134, 21], [2.75, 2.75], 0.42, "9f5429", "Chest", steps=14)
    trim.bead([-5, 134, 21], [1.7, 1.7, 0.79], "fff3b6", "Chest")


def gaiters(trim, key):
    """Breeches gathered just below the knee and leather wound round the calf."""
    for side, x, z, sign in (("L", 17.8, -2.4, 1), ("R", -9, 2.4, -1)):
        shin, thigh = "Shin." + side, "Thigh." + side
        if key in ("jophiel", "chamuel"):
            color = "ebc997" if key == "jophiel" else "746062"
            knee = [14, 59, -0.3] if side == "L" else [-8.6, 59, 4.5]
            trim.lathe(
                [
                    (-21, 6.6, 6.8, -4.6),
                    (-18, 6.9, 7.0, -4.5),
                    (-16, 8.3, 8.4, -4.2),
                    (-13, 8, 8.2, -3.6),
                    (-9, 8.7, 8.6, -2.4),
                    (0, 8.8, 8.8, 0),
                ],
                color,
                shin,
                18,
                knee,
                fold=0.085,
            )
            hem = trim.parts[-1][0]
            hem[:, 0] += 0.01 * (x - 0.5 * sign - knee[0]) * np.clip((knee[1] - hem[:, 1] * 100) / 18, 0, 1.1)
            trim.bead(knee, [8.9, 9, 8.9], color, thigh, 14)
            trim.lathe(
                [(-1, 8.9, 8.9, 0), (7, 9.2, 9.4, 0), (16, 8.2, 8.2, 0)],
                color,
                thigh,
                18,
                knee,
                fold=0.065,
            )
            trim.loop([x - 0.5 * sign, 40, knee[2] - 4.5], [7.1, 7.2], 0.72, "a16a37", shin, axis=1)
        t = np.linspace(0, 1, 26)
        for turn in (-1, 1):
            a = 3 * np.pi * t * turn + (np.pi if turn < 0 else 0)
            r = 4.15 + t * 1.93
            path = np.column_stack(
                [x - sign * t + r * np.cos(a), 11 + 21 * t, z - 0.5 + r * np.sin(a)]
            )
            trim.cord(path, 0.81, "865029", shin, 4)
        trim.lathe(
            [(31, 6.32, 6.28, 0), (33, 6.32, 6.28, 0)], "875137", shin, 12, [x - sign, 0, z - 0.5]
        )


def blue_sash(trim, tags):
    # The pin and tail of the underlying belt tuck inside the sash.
    for i in (2, 3):
        trim.parts[tags["borders"]["belt"] + i][0][:, 2] -= 0.04
    a, f = np.meshgrid(np.arange(36) * np.pi / 18, np.linspace(0, 1, 9))
    y = 94 + 9 * np.sin(a) + 15 * f
    radius = 4 + (110 - y) * 0.12 + np.sin(f * 11)
    x = -2 + (15 + radius) * np.sin(a)
    z = (12.5 + radius) * np.cos(a)
    colors = rgb("465e93") * (0.9 + 0.32 * np.sin(f * 11))[..., None]
    colors[[0, -1]] = rgb("dca951")
    tags["fabric"][len(trim.parts)] = 0.67
    panel(trim, np.stack([x, y, z], axis=2), colors, "Drape", True)


def fit(body, metal, trim, recipe, tags):
    key = recipe["solar"]
    if key in WINGS:
        for sign in (-1, 1):
            plumage(body.pattern, trim, key, sign)
        sun_disc(trim, recipe)
    if recipe["cut"] == "peplos":
        bias = 26 if key in ("hermia", "samael") else -18
        wrap(trim, recipe, tags, 48, bias)
    if key in ("chamuel", "demetrius"):
        ledger(trim)
    if recipe["cut"] != "peplos":
        gaiters(trim, key)
    if key in ("jophiel", "lysander"):
        blue_sash(trim, tags)
    if key == "hermia":
        windswept(trim, recipe, 23, tags)
    posture(body.pattern, 0.16 if key in ("chamuel", "demetrius") else -0.092, 0, 0.13)


def compile_cast(directory, export):
    packs = json.loads((GAME / "packs.json").read_text())["packs"]
    pack = next(p for p in packs if p["id"] == "solar-temple")
    export.mkdir(parents=True, exist_ok=True)
    models, actors = {}, {}
    for source, mortal in MORTAL.items():
        actor = pack["avatars"]["solar-" + source]
        for role in (source, mortal):
            key = "solar-" + role
            recipe = costume(role)
            path = export / (key + ".glb")
            compile_model(POND / "vale.glb", path, role.title(), recipe, embellish=fit, stage_sculpt=True)
            models[key] = path
            actors[key] = {
                "name": role.title(),
                "title": "Solar Temple",
                "text": actor["seed"],
                "model": key,
                "appearance": recipe,
            }
    build_pack(directory, models, actors)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--export", type=Path, help="Also keep standalone GLBs")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        compile_cast(args.output, args.export or Path(temp))
