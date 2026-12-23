"""Bake the six winged figures from assets/fates/avatars on the traveller rig."""

import argparse
import json
import tempfile
from clumps import ribbon, taper
from pathlib import Path

import numpy as np
from build import GAME, POND, compile_model
from garments import _child
from geometry import rgb, spin, unit
from greek_cast import _appearance
from greek_pack import build_pack
from greek_wardrobe import panel
from locomotion import quat, write_track

OUTPUT = GAME / "assets/fate-stage"

# Age, build, skin, coiffure, hair dye, underdress, mantle, temple locks, weave.
LOOKS = {
    "blind": "adult 95 tan loose dark linen 494459 ringlets reed",
    "death": "mature 91 fair knot ivory black 893c35 twists sun",
    "exile": "adult 98 tawny loose copper linen 897042 wisps vine",
    "mad": "young 92 olive ringlets copper cream a54432 ringlets sun",
    "mute": "adult 94 bronze plait ebony ivory bd853c twists reed",
    "raving": "mature 97 olive plait ash linen 3d435f wisps tide",
}

MOODS = {
    "blind": "calm", "death": "stern", "exile": "sad",
    "mad": "wry", "mute": "warm", "raving": "smile",
}

# Fan outlines in cm. Trace the outer edge from the thorax up to the tip and
# down to the trailing corner. Different aspect ratios survive in silhouette.
WINGS = {
    "blind": (
        "fde4aa",
        "995d32",
        [(8, 16), (28, 29), (49, 32), (48, 15), (41, 2), (26, -1)],
        [(14, 1), (41, 4), (47, -13), (43, -31), (32, -37), (15, -21)],
    ),
    "death": (
        "af6251",
        "382331",
        [(7, 14), (30, 31), (51, 32), (48, 14), (40, 1), (23, -4)],
        [(10, 0), (40, 4), (47, -10), (38, -23), (30, -34), (15, -21)],
    ),
    "exile": (
        "dcbc72",
        "77502e",
        [(6, 10), (20, 7), (34, -7), (40, -23), (22, -18), (11, -14)],
        [(11, 0), (34, -15), (49, -42), (52, -63), (31, -44), (11, -17)],
    ),
    "mad": (
        "e6ad76",
        "733638",
        [(5, 17), (25, 34), (40, 34), (46, 21), (35, 3), (19, -3)],
        [(12, 0), (36, 5), (48, -15), (48, -41), (30, -31), (13, -14)],
    ),
    "mute": (
        "f9e1ae",
        "ba8648",
        [(8, 15), (25, 26), (44, 26), (40, 10), (33, 2), (15, -1)],
        [(11, 2), (36, -2), (48, -25), (49, -46), (29, -36), (14, -21)],
    ),
    "raving": (
        "f5e4e0",
        "ab8460",
        [(10, 18), (32, 33), (50, 34), (46, 19), (36, 3), (22, -2)],
        [(10, 1), (36, 3), (47, -11), (46, -33), (23, -25), (10, -13)],
    ),
}


def costume(key):
    age, build, skin, hair, dye, cloth, wrap, locks, weave = LOOKS[key].split()
    recipe = _appearance(
        {
            "actor": "fate-" + key,
            "age": age,
            "build": build,
            "skin": skin,
            "hair": hair,
            "dye": dye,
            "cut": "peplos",
            "cloth": cloth,
            "under": "cream",
            "details": "hoops" if key == "mute" else "studs",
            "frame": "girl" if key == "mad" else "woman",
            "mood": MOODS[key],
        }
    )
    recipe.pop("jewel", None)
    recipe.update(
        fate=key,
        lining=wrap,
        locks=locks,
        weave=weave,
        trim="efb954",
        freckles=key in ("exile", "mad"),
    )
    if key == "raving":
        recipe["hairColor"] = "716676"
    if key == "mad":
        recipe["hairColor"] = "862e1a"
    if key == "death":
        recipe.update(lid=0.59, browShape="soft")
    elif key == "raving":
        recipe.update(lid=0.71, browShape="arched", noseShape="straight")
    elif key == "mad":
        recipe["eyes"] = "aa6327"
    return recipe


def membrane(trim, key, sign, bone, root, upper):
    light, dark, fore, hind = WINGS[key]
    pale, ink = rgb(light), rgb(dark)
    # Round the marginal cells with a Catmull-Rom curve. Radial strips run
    # continuously over the buckled surface, from the hinge out to the rim.
    knots = np.array(fore if upper else hind)
    extended = np.pad(knots, ((1, 1), (0, 0)), mode="edge")
    index = np.minimum(np.arange(21) // 4, 4)
    t = (np.arange(21) / 4 - index)[:, None]
    a, b, c, d = [extended[index + i] for i in range(4)]
    xy = b + 0.5 * t * ((c - a) + t * ((2 * a - 5 * b + 4 * c - d) + t * (3 * b - 3 * c + d - a)))
    u, v = np.meshgrid(np.linspace(0, 1, 21), np.linspace(0.02, 1, 15))
    flare = np.cos(12 * np.pi * u)
    scallop = 0.049 if key in ("death", "blind") else 0.020
    r = v * (1 + scallop * v**4 * flare)
    x = r * xy[:, 0] + 1.7 * np.sin(np.pi * v)
    y = r * xy[:, 1] + (2 if upper else -1) * np.sin(2 * np.pi * u) * v * (1 - v)
    z = -0.31 * x - (0 if upper else 2.1) * v + 2.6 * np.sin(np.pi * v) + 0.57 * r * flare
    points = np.stack([sign * x, y, z], axis=2) + root
    # A thin outer band of alternating ochre and light scales.
    value = 0.53 + 0.19 * np.sin(14 * v + u * 5) + 0.22 * flare
    if key in ("mute", "raving", "exile"):
        value = 0.66 + 0.35 * value
    if key == "death":
        value *= 0.68
    colors = ink + np.clip(value[..., None], 0, 1) * (pale - ink)
    colors[0], colors[-3], colors[-1] = ink, ink * 0.72, ink
    colors[-2, ::2] = pale
    colors[9, 1::4] = rgb("fff3c1")
    # The mirrored surface needs the same outward normals.
    panel(trim, points[:, ::sign], colors[:, ::sign], bone)
    for k in range(0, 21, 4):
        vein = points[:, k] + [0, 0, 0.16]
        trim.cord(vein, np.linspace(0.49, 0.17, len(vein)), ink, bone, n=4)
    trim.cord(points[-1], 0.34, rgb("f2bc69"), bone, n=4)
    if upper and key in ("blind", "mad"):
        # Concentric moth eyes with an off-centre catchlight.
        center = points[9, 9] + [0, 0, 0.86]
        for size, dye in [(5.5, "703a29"), (4.6, "ffd47e"), (3.4, "934a25"), (2.2, "392336")]:
            trim.bead(center, [size, 0.9 * size, 1.1], dye, bone, 12)
            center += [0, 0, 0.44]
        trim.bead(center + [-0.7, 0.7, 0.61], [0.72] * 3, "ffefbd", bone)


def hinge(pattern, sign, root):
    bone = "Wing.L" if sign > 0 else "Wing.R"
    joint = _child(pattern, bone, pattern.joints.index("Chest"), root * 0.01)
    node = pattern.doc["skins"][0]["joints"][joint]
    for clip in pattern.doc["animations"]:
        # Close, then open slowly on each breath. Preserve the grip timing.
        timing = max(
            (s["input"] for s in clip["samplers"]), key=lambda i: pattern.access[i]["count"]
        )
        count = pattern.access[timing]["count"]
        cycle = np.linspace(0, 2 * np.pi, count)
        walk = clip["name"].startswith("Walk")
        phase = cycle * (2 if walk or clip["name"] == "Pond Idle" else 1)
        angle = sign * (0.069 if walk else 0.048) * np.sin(phase)
        q = np.column_stack([0 * angle, np.sin(angle), 0 * angle, np.cos(angle)])
        output = write_track(pattern, q, "VEC4")
        clip["channels"].append(
            {"sampler": len(clip["samplers"]), "target": {"node": node, "path": "rotation"}}
        )
        clip["samplers"].append({"input": timing, "output": output})
    return bone


def blindfold(trim, recipe):
    w = recipe["face"][0]
    t, f = np.meshgrid(np.linspace(-np.pi, np.pi, 49), np.linspace(-1, 1, 9))
    pleat = np.sin(9 * f + 2.2 * t)
    y = 0.46 + 2.48 * f - 0.83 * np.sin(t) + 0.4 * np.cos(3 * t)
    x = (10.15 * w + 0.27 * pleat) * np.sin(t)
    z = (11.45 + 0.29 * pleat) * np.cos(t) + np.exp(-18 * t * t) * (1.15 - 0.72 * f)
    color = rgb("fff1d8") * (0.86 + 0.18 * pleat[..., None])
    color[[0, -1]] = rgb("cb904c")
    panel(trim, np.stack([x, y, z], axis=2), color, "Head")
    for side in (-1, 1):
        trim.bead([side * 10.2 * w, 1, -1], [1.72, 1.76, 1.9], "e8b256")
        trim.cord(
            [
                [side * 10 * w, 1, -2],
                [side * 12 * w, -4, -6],
                [side * 12 * w, -11, -10],
                [side * 17 * w, -18, -12],
                [side * 15 * w, -24, -14],
            ],
            [1.2, 1.96, 2.4, 2, 0.13],
            "efdfc1",
            flat=0.4,
        )


def wrap(trim, recipe, tags, drop, bias):
    """Sweep a second cloth diagonally over the walkable Greek skirt."""
    dye, thread = rgb(recipe["lining"]), rgb(recipe["trim"])
    # Recolour the gathered upper drape and lift cross-folds to the brooch.
    p, _, colors, *_ = trim.parts[tags["borders"]["drape"]]
    folds = np.sin(0.47 * np.arange(len(p)) + p[:, 0] * 12)
    colors[70:] = dye * (0.94 + 0.37 * folds[70:, None])
    p[:, 2] += 0.009 * folds
    p[:, 1] += 0.11 * (p[:, 0] + 0.04) * np.sign(bias)

    a, row = np.meshgrid(np.arange(48) * (2 * np.pi / 48), np.linspace(0, 1, 17))
    hem = drop + bias * np.sin(a) - 4 * np.cos(a * 3.0)
    y = hem + row * (107 - hem)
    folds = np.cos(24 * row + 7 * np.sin(a) + 0.4 * np.cos(a * 5))
    pleat = 1.55 * folds + 0.86 * np.sin(12 * a + 3 * row)
    waist = np.clip((y - 70) / 37, 0, 1)
    pleat *= 1 - row**6
    x = 2 - 5 * waist + (36 - y * 0.12 - 9 * waist + pleat) * np.sin(a)
    z = (26 - y * 0.064 - 6.3 * waist + pleat) * np.cos(a)
    color = dye * (0.86 + 0.32 * folds[..., None])
    color[0], color[2], color[1, ::3] = thread, thread * 0.74, rgb("ffdf9a")
    # Gather the hidden pleats inside the wrap, including at the narrow hip.
    skirt = trim.parts[tags["borders"]["skirt"]][0]
    height = skirt[:, 1] * 100
    origin = 0.02 - 0.05 * np.clip((height - 55) / 50, 0, 1)
    angle = np.arctan2(skirt[:, 0] - origin, skirt[:, 2])
    line = drop + bias * np.sin(angle) - 4 * np.cos(3 * angle)
    pinch = 1 - 0.22 * np.clip((height - line + 3) / 10, 0, 1)
    skirt[:, 0] = (skirt[:, 0] - origin) * pinch + origin
    skirt[:, 2] *= pinch
    # Raise the girdle ties onto the outside of the wrap.
    for i in range(2, 4):
        ties = trim.parts[tags["borders"]["belt"] + i][0]
        ties[:, 2] += 0.024 + np.clip(1.07 - ties[:, 1], 0, 0.27) * 0.112
    tags["fabric"][len(trim.parts)] = 0.72
    tags["hem"][len(trim.parts)] = 0.62
    panel(trim, np.stack([x, y, z], axis=2), color, "Drape", True)


def windswept(trim, recipe, reach, tags):
    """Loose spirals trailing the temple curls in the terrace wind."""
    dye = rgb(recipe["hairColor"])
    t = np.linspace(0, 1, 16)
    for i in range(7):
        row = i - 3
        phase = 1.1 * i + 9 * t
        path = np.column_stack([
            -5.5 - (reach * (0.62 + 0.09 * (i % 4)) + 3) * t + 1.3 * np.sin(phase) * t,
            1.5 - 1.7 * row - (5 + 2.2 * (i % 3)) * t**1.4 + 2.1 * np.sin(phase) * t**0.6,
            -5.5 - 0.5 * abs(row) - 3 * t + 1.2 * np.cos(phase) * t,
        ])
        out = np.column_stack([0 * t - 0.25, 0 * t + 0.2, 0 * t + (1 if i % 2 else -1)])
        points, normals, faces = ribbon(path, unit(out), 0.02 + 1.75 * taper(t, tip=1.7, root=0.45), 0.55, 5)
        tags.setdefault("strand", []).append(len(trim.parts))
        trim.add(points, normals, faces, dye * (0.88 + 0.07 * (i % 3)), "Head")


def oar(trim):
    # Lash the paddle behind the shoulder to keep the shared hand socket free.
    trim.cord(
        [[-42, 111, -11], [10, 146, -10], [27, 157, -10]], [1.6, 1.14, 1.5], "724230", "Chest", 10
    )
    trim.cord(
        [[21, 153, -10], [30, 159, -10], [42, 167, -10], [50, 172, -10], [53, 174, -10]],
        [0.38, 1.3, 1.65, 1.08, 0.03],
        "b47b40",
        "Chest",
        12,
        flat=4,
    )
    trim.cord([[19, 152, -9], [28, 158, -8], [49, 172, -8]], [1.32, 1.1, 0.2], "744228", "Chest")
    trim.cord([[17, 151, -10], [21, 153.6, -10]], 2.14, "e2ae62", "Chest")


def charm(trim, recipe):
    """Carry each emblem high on a short chain, clear of the moving wrists."""
    key = recipe["fate"]
    gold = recipe["trim"]
    trim.cord([[7, 144, 11], [2, 141, 15], [-3, 132, 19]], 0.47, gold, "Chest")
    center = np.array([-3, 129, 19])
    if key == "blind":
        trim.lathe(
            [
                (-5, 4.7, 4.7, 0),
                (-4, 5, 5, 0),
                (-3, 3.6, 3.6, 0),
                (2, 2.6, 2.6, 0),
                (3, 0.8, 0.8, 0),
            ],
            gold,
            "Chest",
            16,
            center,
        )
        trim.bead(center - [0, 5, 0], [1.52] * 3, "8b4826", "Chest")
    elif key == "death":
        trim.bead(center, [4.65, 4.33, 4.4], "f2cc87", "Chest", 14)
        for i in range(5):
            a = i * 2 * np.pi / 5
            offset = np.array([np.cos(a), 0, np.sin(a)])
            trim.cord(
                [center + [0, 3, 0], center + [0, 6, 0] + 3 * offset], [1.61, 0.12], gold, "Chest"
            )
    elif key == "mad":
        trim.loop(center, [4.6, 5.3], 0.86, gold, "Chest")
        trim.bead(center, [4.53, 5.21, 1.47], "d9e3ee", "Chest", 12)
        trim.cord([center - [0, 5, 0], center - [0, 11, 0]], 0.93, gold, "Chest")
    else:
        trim.bead(center, [3.6] * 3, "ffeccc" if key == "raving" else "b12b28", "Chest")
        trim.loop(center, [3.81, 3.82], 0.46, gold, "Chest")


def posture(pattern, pitch, roll, clearance):
    """Tilt the head at rest and leave room for the wraps near the hip."""
    for clip in pattern.doc["animations"]:
        if not clip["name"].endswith("Idle"):
            continue
        for target in clip["channels"]:
            joint = pattern.doc["nodes"][target["target"]["node"]]["name"]
            if target["target"]["path"] != "rotation" or joint not in ("Head", "UpperArm.R"):
                continue
            delta = spin(0, pitch) @ spin(2, roll) if joint == "Head" else spin(2, -clearance)
            q = quat(delta)
            index = clip["samplers"][target["sampler"]]["output"]
            track = pattern.array(pattern.access[index], "<f", 4)
            # Compose in the parent frame without changing key times.
            v, w = track[:, :3], track[:, 3:]
            xyz = q[3] * v + q[:3] * w + np.cross(q[:3], v)
            track[:] = unit(np.column_stack([xyz, q[3] * w - v @ q[:3, None]]))


def fit(body, metal, trim, recipe, tags):
    key = recipe["fate"]
    for sign in (-1, 1):
        root = np.array([-5 + 9 * sign, 134 + sign, -10 - sign])
        bone = hinge(body.pattern, sign, root)
        membrane(trim, key, sign, bone, root, True)
        membrane(trim, key, sign, bone, root, False)
    if key == "blind":
        blindfold(trim, recipe)
    if key == "exile":
        oar(trim)
        windswept(trim, recipe, 38, tags)
    else:
        charm(trim, recipe)
    if key == "mad":
        windswept(trim, recipe, 19, tags)
    drop, bias = {
        "blind": (49, 24),
        "death": (43, -18),
        "mute": (92, 7),
        "exile": (69, -26),
        "raving": (51, 29),
        "mad": (70, 25),
    }[key]
    wrap(trim, recipe, tags, drop, bias)
    tilt = {
        "blind": (-0.15, -0.05),
        "death": (0.24, -0.08),
        "mute": (-0.03, 0.06),
        "exile": (-0.09, 0.08),
        "raving": (0.04, 0),
        "mad": (-0.18, -0.21),
    }
    posture(body.pattern, *tilt[key], 0.13)


def compile_cast(directory, export):
    fates = json.loads((GAME / "shared-cast.json").read_text())["fates"]
    export.mkdir(parents=True, exist_ok=True)
    actors, models = {}, {}
    for actor in fates:
        key = actor["id"]
        recipe = costume(actor["fate"])
        path = export / (key + ".glb")
        compile_model(POND / "vale.glb", path, actor["name"], recipe, embellish=fit, stage_sculpt=True)
        models[key] = path
        actors[key] = {
            "name": actor["name"],
            "title": "Fates’ Terrace",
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
