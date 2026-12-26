from math import cos, pi, sin

import coiffures
import greek_hair
import greek_headwear
import hair_shapes
import headgear
import numpy as np
from character import character, feather, traits
from clumps import loft, pad, under_band
from drawn import NOSTRILS, smooth
from eyes import CENTRE
from face_shapes import bell, sculptor
from geometry import local, rgb, rot, unit, world
from hair_flow import BRAID_STRANDS, TAIL_LOCKS
from neck import throat


def age_factor(recipe):
    return {"old": 1.0, "mature": 0.5}.get(recipe.get("age"), 0)


def base_warp(recipe):
    if recipe.get("version") in (3, 4):
        return sculptor(recipe)
    width, length, jaw, smile, tilt = recipe["face"]

    def warp(q):
        x, y, z = q.T
        front = np.clip((z - 2) * 0.26, 0, 1)
        cheek = bell(y + 5.6, 3.8)
        eye = bell(y - 0.1, 1.7) * front
        mouth = bell(y + 5.55, 1.15) * front * bell(x, 3.3)
        return np.column_stack(
            [
                x * width * (1 + (jaw - 1) * cheek + (smile - 1) * mouth),
                y * length
                + (recipe["lid"] - 1) * eye * (y - 0.12)
                + tilt * (abs(x) - 3.1) * eye
                + (smile - 1) * abs(x) * mouth,
                z
                + 0.35 * (length - 1) * z * front
                + 3 * (jaw - 1) * bell(y + 2.7, 1.1) * front * bell(x, 1.3),
            ]
        )

    return warp


def bearded(recipe):
    return any(d.endswith("beard") for d in recipe.get("details", ()))


# The tip that places the painted nose shadow, then the middle of each nostril.
NOSE_TIP = 665
NOSE_BASE = np.array([[0, -2.4, 10.59], [-0.8, -3.32, 9.9], [0.8, -3.32, 9.9]])


def face_warp(recipe):
    base = base_warp(recipe)
    age = age_factor(recipe)
    details = recipe.get("details", ())
    cyclops = "cyclops" in details
    # Old lids sit lower at the outer corner. Bearded faces keep narrow eyes.
    trimmed = bearded(recipe)
    narrow = 0 if cyclops else 0.13 * age + 0.04 * trimmed
    person = None if cyclops else traits(recipe)

    def shape(q, ids=None):
        if ids is None:
            ids = np.arange(len(q))
        q = feather(q, ids, person)
        result = base(q)
        if person:
            result += character(q, person)
        x, y, z = q.T
        if narrow:
            aperture = np.clip((z - 2) * 0.26, 0, 1) * bell(y - 0.1, 2) * bell(abs(x) - 3.5, 3.4)
            result[:, 1] -= narrow * (y - 0.1) * aperture
            result[:, 1] -= 0.10 * age * np.maximum(0, abs(x) - 3) * aperture
        if age:
            front = np.clip((z - 2) * 0.26, 0, 1)
            cheek = bell(y + 5.6, 3.8)
            eye = bell(y - 0.1, 1.7) * front
            # Deeper nasion and cheek hollows follow the expression targets.
            result[:, 1] -= age * (0.33 * cheek + 0.21 * eye)
            result[:, 2] += (
                age
                * front
                * (
                    0.78 * bell(x, 1.7) * bell(y + 2.4, 1.42)
                    - 0.46 * bell(abs(x) - 4.6, 1.45) * bell(y + 3.65, 1.68)
                )
            )
        if trimmed and not cyclops and not person:
            # Trim the lash wing back to the corner of the eye.
            for start in (3163, 3766):
                wing = (ids >= start) & (ids < start + 49)
                result[wing, 0] -= np.sign(x[wing]) * 0.7 * np.maximum(0, abs(x[wing]) - 5.0)
            for start in (3269, 3872):
                result[(ids >= start) & (ids < start + 34), 2] -= 1.2
        if recipe.get("freckles") is False:
            # Recess the two freckle panels without renumbering lid and lip anchors.
            spots = ((ids >= 2055) & (ids < 2180)) | ((ids >= 2313) & (ids < 2438))
            result[spots, 2] -= 1.2
        if "beard" in recipe.get("details", ()) and not recipe.get("greek"):
            # Broader brows on the explorer.
            brows = ((ids >= 3303) & (ids < 3384)) | ((ids >= 3906) & (ids < 3987))
            result[brows, 1] += 0.42 * (y[brows] - 2.64)
        if cyclops:
            # The pattern has one complete eye island per side and four lid
            # strips. Keep one animated eye at the centre and tuck the other
            # below the intact skin. Transform its blink and gaze as well.
            right = ((ids >= 2784) & (ids < 3384)) | ((ids >= 3987) & (ids < 4239))
            left = ((ids >= 3384) & (ids < 3987)) | (ids >= 4239)
            result[left, 2] -= 5
            result[right, 0] = (x[right] + 3.58) * 1.52
            result[right, 1] = 0.68 + y[right] * 1.44
            result[right, 2] = z[right] - 0.48 * (x[right] + 3.58) + 2.7
        return result

    if not person:
        return shape
    # The nose shadow is painted a fixed way below the tip. Bring the nostrils up
    # or down the nose to sit in it, so the base of the nose reads as one mark.
    marks = np.array([NOSE_TIP, *(part.start for part in NOSTRILS)])
    tip, *base_y = shape(NOSE_BASE, marks)[:, 1]
    lift = tip - 0.86 - np.mean(base_y)

    # Narrow lids cover the iris. They do not squash it.
    discs = []
    for sign, ranges in ((-1, ((2917, 3163),)), (1, ((3517, 3706), (3709, 3766)))):
        cross = np.array([[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) + CENTRE * [sign, 1]
        cross = shape(np.column_stack([cross, np.full(5, 8.0)]), np.zeros(5, int))[:, :2]
        stretch = abs(cross[1, 0] - cross[2, 0]) / (cross[3, 1] - cross[4, 1])
        discs += [(*span, cross[0], stretch) for span in ranges]

    def warp(q, ids=None):
        result = shape(q, ids)
        ids = np.arange(len(q)) if ids is None else ids
        for part in NOSTRILS:
            i = (ids >= part.start) & (ids < part.stop)
            result[i, 1] += lift
            result[i, 2] += np.where(lift > 0, 0.85, 0.6) * lift
        for start, stop, middle, stretch in discs:
            i = (ids >= start) & (ids < stop)
            result[i, :2] = middle + (result[i, :2] - middle) * [stretch**-0.4, stretch**0.6]
        return result

    return warp


def refit(body, warp, field=None):
    """Fit expression targets along with the face, in portrait-local centimetres."""
    field = field or warp
    face = body.section("face")
    q = local(body.p[face])
    jac = np.stack(
        [(field(q + d * 0.001) - field(q - d * 0.001)) / 0.002 for d in np.eye(3)], axis=1
    )

    def normals(n, ids):
        return unit(np.linalg.solve(jac[ids], (n @ rot)[..., None])[..., 0] @ rot.T)

    new = world(warp(q, np.arange(len(q))))
    adjusted = normals(body.normal[face], slice(None))
    for target in body.part["targets"][:-1]:
        for attr, i in target.items():
            pattern = body.pattern
            entry = pattern.access[i]
            s = entry["sparse"]
            ids = pattern.array(s["indices"], "<H", 1).ravel()
            delta = pattern.array(s["values"])
            if attr == "POSITION":
                delta[:] = world(warp(local(body.p[ids] + delta), ids)) - new[ids]
                entry.update(
                    min=np.minimum(delta.min(0), 0).tolist(),
                    max=np.maximum(delta.max(0), 0).tolist(),
                )
            else:
                delta[:] = normals(body.normal[ids] + delta, ids) - adjusted[ids]
    body.p[face] = new
    body.normal[face] = adjusted


def sculpt(body, recipe):
    body.remove("pendant")
    age = age_factor(recipe)
    cyclops = "cyclops" in recipe["details"]
    if cyclops and (
        body.sections["irisR"] != [2917, 3029]
        or body.sections["irisL"] != [3517, 3629]
        or body.sections["eyelids"] != [3987, 4491]
    ):
        raise ValueError("Cyclops eye islands require the labelled Vale pattern")

    refit(body, face_warp(recipe))
    smooth(body)
    droop = recipe.get("lidDrop")
    if droop:
        face = body.section("face")
        # Rest with the upper lids part way down, as heavy, older lids do. The
        # blink targets keep the remainder so a full blink still closes exactly.
        names = body.pattern.mesh["extras"]["targetNames"]
        for name in ("Blink.R", "Blink.L"):
            target = body.part["targets"][names.index(name)]
            for attr, rest in (("POSITION", body.p), ("NORMAL", body.normal)):
                entry = body.pattern.access[target[attr]]
                s = entry["sparse"]
                ids = body.pattern.array(s["indices"], "<H", 1).ravel()
                delta = body.pattern.array(s["values"])
                rest[ids] += droop * delta
                delta *= 1 - droop
                if attr == "POSITION":
                    entry.update(
                        min=np.minimum(delta.min(0), 0).tolist(),
                        max=np.maximum(delta.max(0), 0).tolist(),
                    )
        body.normal[face] = unit(body.normal[face])
    throat(body, min(1, 0.7 * bearded(recipe) + 0.5 * (recipe.get("jawShape") == "strong")))
    c = body.color
    tone = rgb(recipe["skin"]) / rgb("e9a77a")
    for slot in ["neck", "hands", "complexion", "eyelids", "linerL", "linerR"]:
        c[body.section(slot)] *= tone
    c[body.section("lips")] *= tone**0.65
    if recipe["hair"] in ("tonsure", "bald"):
        skin = body.section("complexion")
        height = local(body.p[skin])[:, 1:2]
        # Fade out the pattern's baked fringe shadow above the eyebrows.
        c[skin] += (rgb(recipe["skin"]) - c[skin]) * np.clip((height - 2.3) / 1.5, 0, 1)
    if age:
        c[body.section("lips")] *= 0.86
    for side in ["L", "R"]:
        c[body.section("iris" + side)] *= rgb(recipe["eyes"]) / rgb("703f24")
        c[body.section("brow" + side)] = rgb(recipe["hairColor"]) * 0.44


def hair(body, trim, recipe, rng):
    style = recipe["hair"]
    trim.lip = greek_hair.Lip(body)
    trim.jaw = greek_hair.Jaw(body) if bearded(recipe) else None
    skin = body.faces[(body.faces < body.sections["complexion"][1]).all(1)]
    trim.skin = local(body.p)[skin].transpose(1, 0, 2)
    tint = rgb(recipe["hairColor"])
    w, h = recipe["face"][:2]
    start, end = body.sections["hair"]
    if not recipe.get("greek") and style not in (
        "tonsure",
        "bald",
        "crop",
        "spiky",
        "coils",
        "tousled",
        "ringlets",
        "bob",
        "plait",
        "queue",
    ):
        raise ValueError(f"Unknown haircut {style}")
    # Keep only the scalp cap. Every haircut supplies its own clumps.
    stop = body.sections["cap"][1]
    body.keep[stop:end] = False
    section = slice(start, stop)
    scale = [w, h, 1]
    q = local(body.p[section])
    if recipe.get("coif") in ("thin", "close"):
        q = coiffures.recede(q)
    lifted = loft(recipe)
    q = pad(q, lifted)
    if lifted and {"headband", "diadem", "laurel"}.intersection(recipe["details"]):
        q = under_band(q, headgear.seat(recipe))
    q *= scale
    body.p[section] = world(q)
    body.normal[section] = unit(body.normal[section] @ rot / scale) @ rot.T
    body.color[section] = (0.66 if lifted else 0.8) * tint
    # Each resident picks one of four reusable profiles. Only the crown and
    # fringe vary. The tail and braid keep their original attachment points.
    variant = recipe.get("hairVariant", 0)
    if variant >= 2:
        rng = np.random.default_rng(rng.integers(2**32))
    if style in ("tonsure", "bald"):
        body.remove("hair")
    hair_shapes.cut(trim, recipe, tint, rng)
    # The braid always hangs over the same shoulder, so only its parting swaps.
    if variant % 2 and style != "plait":
        for points, normals, _, faces, _ in trim.parts:
            q = local(points)
            q[:, 0] *= -1
            points[:] = world(q)
            normals[:] = (normals @ rot * [-1, 1, 1]) @ rot.T
            faces[:, [0, 1]] = faces[:, [1, 0]]
    if style in ("ringlets", "queue"):
        top = style == "ringlets"
        y = 6 if top else -5
        trim.bead([0, y, -10], [5, 5.5, 4], tint)
        trim.loop([0, y, -11], [4.9, 5.3], 0.68, "ce4b33" if top else "493044")
        for i in range(TAIL_LOCKS):
            f = np.linspace(0, 1, 19 if top else 15)
            t = 2 * pi * i / TAIL_LOCKS
            curve = t + f * (12 if top else 5)
            trim.cord(
                np.column_stack(
                    [
                        cos(t) * (3 + (5 * f if top else 3.4 * np.sin(2.6 * f))) + (2.3 if top else 1.2) * np.sin(curve),
                        y + 3 * sin(t) - f * rng.uniform(12, 21),
                        -10 - 5 * f + 2 * np.cos(curve),
                    ]
                ),
                (0.035 if recipe.get("stageSculpt") else 0.12) + 1.9 * (1 - f) ** 0.61,
                tint * rng.uniform(0.84, 1.14),
                n=5,
            )
    if style == "plait":
        # The loose end lies over the jacket and follows the chest.
        f = np.linspace(0, 1, 48)
        for i in range(BRAID_STRANDS):
            # Three strands cross over and under in turn, as a real plait does.
            t = 2 * pi * i / BRAID_STRANDS + f * 18
            trim.cord(
                np.column_stack(
                    [
                        -15 + 2.3 * np.sin(t) * (1 - 0.35 * f) - 2 * f,
                        158 - 38 * f,
                        5 + 10 * np.sin(f * 1.87) + 1.15 * np.sin(2 * t),
                    ]
                ),
                2.0 - 0.75 * f,
                tint * (0.86 + 0.07 * i),
                "Chest",
                8,
            )
        trim.bead([-17, 119, 15], [2.6, 2.9, 2.4], "946424", "Chest")
        trim.cord(
            [[-17, 118, 15], [-17, 115, 16], [-18, 111, 16]],
            [1.7, 2.3, 0.25],
            tint,
            "Chest",
        )

    # Darken roots and taper the brightest band towards the tips.
    for p, _, colors, faces, _ in trim.parts:
        sides = int(faces[0, 2])
        t = np.linspace(0, 1, len(p) // sides)
        colors *= np.repeat(0.69 + 0.40 * np.sin(2.73 * t), sides)[:, None]
    # Preserve hue and midtones for light dyes with a smooth highlight roll-off.
    if tint.max() > 0.45:
        for colors in [body.color[section], *(p[2] for p in trim.parts)]:
            peak = colors.max(axis=1, keepdims=True)
            above = np.maximum(0, peak - 0.43)
            colors *= (peak - above + 0.39 * (1 - np.exp(-above / 0.39))) / np.maximum(
                peak, 1e-7
            )


def accessories(trim, recipe):
    coiffures.wrap(trim, recipe)
    details = recipe["details"]
    if recipe.get("greek"):
        greek_headwear.headwear(trim, recipe)
    gold = "f4bd58"
    w, h = recipe["face"][:2]
    for sign in [-1, 1]:
        if "hoops" in details:
            trim.loop([sign * 8.0 * w, -6.3 * h, 0.9], [1.04, 1.84], 0.205, gold)
        if "studs" in details:
            trim.bead([sign * 8.1 * w, -4.35 * h, 1.0], [0.56] * 3, gold)
        if "spectacles" in details:
            trim.loop(
                [sign * 3.65 * w, 0.1, 9.85],
                [2.96 * w, 2.67],
                0.145,
                "784125",
                steps=32,
            )
            trim.cord(
                [
                    [sign * 6.52 * w, 0.46, 9.85],
                    [sign * 7.94 * w, 0.68, 7.8],
                    [sign * 9.1 * w, 0.38, 0],
                ],
                0.12,
                gold,
            )
        if "beard" in details and not recipe.get("greek"):
            if sign > 0:
                jaw = recipe["face"][2]
                greek_hair.clumps(trim, w, h, jaw, np.maximum(rgb("8a776c"), rgb(recipe["hairColor"])), 3.4, 0.35, 0.45)
    if "spectacles" in details:
        trim.cord(
            [[-0.75 * w, 0.6, 9.85], [0, 0.96, 10.31], [0.75 * w, 0.6, 9.85]],
            0.12,
            gold,
        )
    if "straw" in details:
        crown = len(trim.parts)
        # A wide brim turns up into a smooth, low dome.
        dome = np.linspace(0, 1.53, 7)
        trim.lathe(
            [
                (4, 27, 24, 0),
                (4.55, 27.4, 24.1, 0),
                (4.9, 22.5, 20, 0),
                (5.35, 17.8, 16.2, 0),
                (5.9, 14.2, 13.6, 0),
                (6.6, 12.5, 12.5, 0),
                *((7.2 + 8.3 * sin(a), 12.1 * cos(a), 12.2 * cos(a), 0) for a in dome),
            ],
            "db9e40",
            n=32,
        )
        trim.lathe(
            [(6.5, 12.6, 12.6, 0), (6.7, 12.95, 12.95, 0), (8.6, 12.55, 12.65, 0), (8.8, 12.1, 12.2, 0)],
            "784428",
            n=32,
        )
        for r in [18, 21.5, 25]:
            trim.loop(
                [0, 4.45 + (27 - r) * 0.125, 0],
                [r - 1, r - 3],
                0.16,
                "ffcf6f",
                axis=1,
                steps=30,
                n=3,
            )
        for p, *_ in trim.parts[crown:]:
            q = local(p)
            reach = np.clip(np.hypot(q[:, 0], q[:, 2]) - 13, 0, 14) / 14
            q[:, 1] += 2.6 * reach * np.sin(3 * np.arctan2(q[:, 2], q[:, 0]) + 0.6) - 1.5 * reach
            p[:] = world(q)
    if "rosette" in details:
        temple = -9.64 * w
        for t in np.arange(6) * pi / 3:
            trim.bead(
                [temple + 1.75 * cos(t), 5 + 1.75 * sin(t), 6],
                [1.43, 1.51, 1.13],
                "cd2639",
            )
        trim.bead([temple, 5, 7], [1.1] * 3, gold)
