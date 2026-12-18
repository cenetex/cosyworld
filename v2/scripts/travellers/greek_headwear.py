"""Fitted headwear and distinctive theatrical features for Greek Drama."""

from math import cos, sin

import numpy as np
from geometry import rgb, unit
from greek_hair import beard, brows


def drape(trim, recipe, w, h):
    """Lay a continuous open veil over the skull and down onto the shoulders."""
    fabric = recipe["lining"] if "crown" not in recipe["details"] else recipe["cloth"]
    # The first row frames the face from shoulder to shoulder. Each following
    # arch wraps farther round the head until the two hems meet down the back.
    # Above the ears the cloth lies on an ellipsoid just outside the hair, so
    # the profile follows the skull. Below them it falls outward onto the
    # shoulders, longest down the back. Loose locks, a tied knot and a crown
    # need more room.
    steps, rows = 32, 13
    loose, plait = recipe["hair"] == "loose", recipe["hair"] == "plait"
    knot, crown = recipe["hair"] == "knot", "crown" in recipe["details"]
    seam = np.linspace(-1, 1, steps + 1)[None, :]
    depth = np.linspace(0, 1, rows)[:, None]
    seam, depth = np.broadcast_arrays(seam, depth)
    side = np.where(seam < 0, -1.0, 1.0)
    rise = np.clip(2 * abs(seam), 0, 1)[..., None]
    drop = np.maximum(0, 2 * abs(seam) - 1)[..., None]
    center = np.array([0, 1.8, -1.3])
    radii = np.array(
        [
            12.5 * w + 1.6 * loose + 1.3 * crown,
            (17.2 if crown else 14.2) * h,
            14.0 + 2.0 * loose + 1.3 * crown,
        ]
    )
    # The crown line runs from over the brow to behind the crown. Each arch
    # turns from there to the ear line, which runs from the cheek to the nape.
    pitch = 0.66 - 1.78 * depth
    turn = 1.2 + (np.pi - 1.2) * depth
    top = np.stack([0 * pitch, np.cos(pitch), np.sin(pitch)], -1)
    ear = np.stack([side * np.sin(turn), 0 * turn, np.cos(turn)], -1)
    span = np.arccos(np.clip((top * ear).sum(-1, keepdims=True), -1, 1))
    way = (np.sin((1 - rise) * span) * top + np.sin(rise * span) * ear) / np.sin(span)

    def roomy(way):
        if not knot:
            return way
        bun = np.exp(-((way - [0, 0.1, -1]) ** 2).sum(-1, keepdims=True) / 0.5)
        return way * (1 + 0.36 * bun)

    cap = center + radii * roomy(way)
    # The hem rests on a ring round the shoulders, lower down the back.
    hem_turn = turn + 0.12 * (1 - depth)
    ring = (16.6 * w + 0.8 * loose, 14.6 + 4.6 * loose + 3 * knot)
    hem = np.stack(
        [
            side * ring[0] * np.sin(hem_turn),
            -15.5 - 5 * loose - (11.5 + 1.5 * loose) * depth ** (1.6 - 0.3 * loose),
            -2.2 + ring[1] * np.cos(hem_turn),
        ],
        -1,
    )
    if plait:
        # Tuck the leading edge behind the braid on the left shoulder.
        hem[..., 2] -= 8.5 * (seam < 0) * np.clip(1 - depth / 0.4, 0, 1)
    base = center + radii * roomy(ear)
    # Leave the head straight down, then spread toward the hem.
    spread = drop**1.25
    fall = base + (hem - base) * np.concatenate([spread, drop, spread], -1)
    belly = 0.6 * np.sin(np.pi * drop[..., 0])
    fall[..., 0] += side * belly * np.abs(np.sin(turn))
    fall[..., 2] += belly * np.cos(turn)
    p = np.where(drop > 0, fall, cap)
    # Folds stay shallow over the crown and deepen toward the hem.
    drop, rise = drop[..., 0], rise[..., 0]
    fold = (0.22 + 0.55 * rise**2 + 0.9 * drop) * np.cos(18.45 * (1 - depth) + 2 * drop)
    p += fold[..., None] * unit(p - center * [0, 1, 1])
    p[-1, :, 0] = 0
    outer = unit(np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)))
    # The left and right edges share a smooth seam along the back.
    outer[-1] = unit(outer[-1] + outer[-1, ::-1])
    outer[-1, steps // 2] = outer[-2, steps // 2]
    i, j = np.indices((rows - 1, steps))
    k = (i * (steps + 1) + j).ravel()
    faces = np.stack(
        [k, k + 1, k + steps + 1, k + 1, k + steps + 2, k + steps + 1], 1
    ).reshape(-1, 3)
    # Split the last crown quad away from the centre line of the back seam.
    q = (rows - 2) * steps + steps // 2 - 1
    a, b, c = faces[2 * q]
    faces[2 * q : 2 * q + 2] = [[a, b, c + 1], [a, c + 1, c]]
    shade = 0.94 + 0.15 * fold
    trim.add(p, outer, faces, rgb(fabric) * shade.ravel()[:, None], "Head")
    trim.cord(p[0], 0.44, recipe["trim"], n=6)
    trim.cord(p[1] + outer[1] * 0.18, 0.19, recipe["trim"], n=5)


def headwear(trim, recipe):
    details = recipe["details"]
    w, h = recipe["face"][:2]
    gold = recipe["trim"]
    if "heavybrow" in details:
        brows(trim, w, h, rgb(recipe["hairColor"]))
    for style in ("shortbeard", "beard", "longbeard", "curlybeard"):
        if style in details:
            beard(trim, recipe, style)
    if "veil" in details:
        drape(trim, recipe, w, h)
    if any(d in details for d in ("helm", "crest", "scarf", "cap", "brim", "wings")):
        polished = "helm" in details or "crest" in details
        brim = "brim" in details or "wings" in details
        dye = "ab783b" if polished else "ad7537" if brim else recipe["lining"]
        trim.lathe(
            [
                (3.86, 10.8 * w, 11.5, -1),
                (5, 11 * w, 11.9, -1),
                (10 * h, 9.4 * w, 10.1, -1),
                (13.5 * h, 6.2 * w, 6.8, -1),
                (14.25 * h, 0.08, 0.08, -1),
            ],
            dye,
            n=24,
        )
        trim.loop([0, 4, -1], [11.38, 10.75 * w], 0.51, gold, axis=1, steps=28)
        if brim:
            trim.lathe(
                [
                    (3.74, 18.3, 17.7, -1),
                    (4.34, 18.5, 17.8, -1),
                    (6.32, 10.2, 10.7, -1),
                ],
                dye,
                n=26,
            )
        if "crest" in details:
            for a in np.linspace(-1.83, 0.87, 16):
                path = [
                    [0, 4 + r * cos(a) * h, -1 + r * sin(a)] for r in (9.1, 13.6, 16.08)
                ]
                trim.cord(path, [1.16, 1.54, 1.21], "922126", n=5)
    if any(key in details for key in ("headband", "laurel", "diadem", "crown")):
        tint = recipe["lining"] if "headband" in details else gold
        for y in (4.8, 5.58):
            trim.loop([0, y * h, -0.64], [11.9, 11.1 * w], 0.52, tint, axis=1, steps=32)
        if "crown" in details:
            trim.lathe(
                [
                    (5, 11.2 * w, 11.9, -0.6),
                    (14, 9.15 * w, 9.5, -0.6),
                    (16, 0.1, 0.1, -0.6),
                ],
                gold,
                n=24,
            )
        if "laurel" in details or "diadem" in details or "crown" in details:
            arc = 0.82 if "veil" in details and "laurel" in details else 1.32
            for a in np.linspace(-arc, arc, 13):
                x, z = 11 * w * sin(a), 11.85 * cos(a) - 0.46
                if "laurel" in details:
                    sign = -1 if a < 0 else 1
                    trim.cord(
                        [
                            [x, 5 * h, z],
                            [x + 1.1 * sign, 7 * h, z],
                            [x + 2 * sign, 8.45 * h, z],
                        ],
                        [0.16, 1.07, 0.04],
                        "939645",
                        flat=0.35,
                    )
                else:
                    trim.cord(
                        [
                            [x, 5 * h, z],
                            [x, 6 * h, z],
                            [x, (7.1 + 1.8 * (abs(a) < 0.1)) * h, z],
                        ],
                        [0.64, 0.93, 0.06],
                        gold,
                    )
            trim.bead([0, 5.53 * h, 11.68], [0.92, 1.12, 0.62], recipe["cloth"])
    for s in (-1, 1):
        if "satyr" in details:
            trim.cord(
                [[s * 7, -2, 1], [s * 11, 0, 1], [s * 15, 3.5, 0]],
                [2.23, 1.84, 0.09],
                recipe["skin"],
                flat=0.55,
            )
        if "horns" in details:
            trim.cord(
                [
                    [s * 6.2, 8, 1],
                    [s * 9.8, 11, 1],
                    [s * 11.4, 14.2, 1],
                    [s * 10.9, 17.1, 1],
                ],
                [2.68, 1.7, 0.94, 0.07],
                "ded5ad",
            )
        if "wings" in details:
            for i in range(4):
                trim.cord(
                    [
                        [s * 9.6, 6, 3],
                        [s * 14, 8 + i, 2],
                        [s * (19 - i), 8 + 2.52 * i, -1],
                    ],
                    [0.36, 1.47, 0.09],
                    "efdca3",
                    flat=0.4,
                )
        if "serpents" in details:
            for i in range(3):
                x = s * (4 + 2.83 * i)
                t = np.linspace(0, 1, 15)
                path = np.column_stack(
                    [
                        x + s * (2.43 * np.sin(9 * t + 1.6) + 5.0 * t),
                        7 + 6 * t - 3.28 * i * t + 2.64 * np.cos(9 * t + 2.3),
                        2 + t * 5,
                    ]
                )
                trim.cord(path, 0.72, "75803f")
                trim.bead(path[-1], [1.22, 0.98, 1.7], "869141")
                for sign in (-1, 1):
                    trim.bead(
                        path[-1] + [sign * 0.78, 0.25, 1.21], [0.22] * 3, "100c0c", n=5
                    )
    if "feathers" in details:
        for a in np.linspace(-1.73, 0.53, 12):
            p = [[0, 6 + v * cos(a), v * sin(a)] for v in (4, 11, 16, 18)]
            trim.cord(p, [0.36, 1.27, 1.56, 0.34], "ce7236")
            trim.cord(p[-2:], [1.6, 0.38], "37262c")
