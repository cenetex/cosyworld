from math import cos, pi, sin

import numpy as np
from geometry import local, rgb, rot, unit, world


def bell(x, w):
    return np.exp(-((x / w) ** 2))


def sculpt(body, recipe):
    """Fit expression targets along with the face, in portrait-local centimetres."""
    body.remove("pendant")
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

    face = body.section("face")
    q = local(body.p[face])
    jac = np.stack(
        [(warp(q + d * 0.001) - warp(q - d * 0.001)) / 0.002 for d in np.eye(3)], axis=1
    )

    def normals(n, ids):
        return unit(np.linalg.solve(jac[ids], (n @ rot)[..., None])[..., 0] @ rot.T)

    new = world(warp(q))
    adjusted = normals(body.normal[face], slice(None))
    for target in body.part["targets"][:-1]:
        for attr, i in target.items():
            pattern = body.pattern
            entry = pattern.access[i]
            s = entry["sparse"]
            ids = pattern.array(s["indices"], "<H", 1).ravel()
            delta = pattern.array(s["values"])
            if attr == "POSITION":
                delta[:] = world(warp(local(body.p[ids] + delta))) - new[ids]
                entry.update(
                    min=np.minimum(delta.min(0), 0).tolist(),
                    max=np.maximum(delta.max(0), 0).tolist(),
                )
            else:
                delta[:] = normals(body.normal[ids] + delta, ids) - adjusted[ids]
    body.p[face] = new
    body.normal[face] = adjusted
    c = body.color
    tone = rgb(recipe["skin"]) / rgb("e9a77a")
    for slot in ["neck", "hands", "complexion", "eyelids", "linerL", "linerR"]:
        c[body.section(slot)] *= tone
    c[body.section("lips")] *= tone**0.65
    for side in ["L", "R"]:
        c[body.section("iris" + side)] *= rgb(recipe["eyes"]) / rgb("703f24")
        c[body.section("brow" + side)] = rgb(recipe["hairColor"]) * 0.36


def hair(body, trim, recipe, rng):
    style = recipe["hair"]
    tint = rgb(recipe["hairColor"])
    w, h = recipe["face"][:2]
    start, end = body.sections["hair"]
    layer = {
        "crop": "cap",
        "coils": "cap",
        "ringlets": "nape",
        "tousled": "nape",
        "plait": "waves",
        "queue": "waves",
        "bob": "hair",
    }[style]
    stop = body.sections[layer][1]
    body.keep[stop:end] = False
    section = slice(start, stop)
    q = local(body.p[section])
    q *= [w, h, 1]
    if style == "bob":
        q[:, 0] *= 1.15
        q[:, 1] -= np.maximum(0, 6 - q[:, 1]) * 0.28
    body.p[section] = world(q)
    body.color[section] = (
        np.clip(body.color[section].mean(axis=1)[:, None] / 0.016, 0.28, 1.45) * tint
    )
    if style in ("crop", "coils", "ringlets", "tousled"):
        short = style in ("crop", "coils")
        # Fibonacci points give even curl density on the cap.
        count = 66 if short else 38
        for i in range(count):
            t = i * 2.39996
            u = (i + 0.5) / count
            a = np.arccos(1 - u * (1.33 - 0.69 * sin(t)))
            x = 9 * w * sin(a) * cos(t)
            y = 1 + 10.6 * h * cos(a)
            z = 9.9 * sin(a) * sin(t) - 1.3
            color = tint * rng.uniform(0.48, 1.48)
            if style == "coils" and (y < 5 or i % 4 == 0):
                color = rgb("d6bca6") * rng.uniform(0.32, 0.8)
            if short:
                r = 1.44 if style == "crop" else 2.32
                trim.bead([x, y, z], [r * 1.18, r, r * 1.24], color, n=6)
            else:
                length = rng.uniform(4, 9) if style == "tousled" else rng.uniform(6, 12)
                if z > 3 and abs(x) < 6.6:
                    length = min(length, max(2, y - 0.94))
                radius = rng.uniform(1.35, 2.46)
                f = np.linspace(0, 1, 12)
                curl = f * 8.6 + t
                trim.cord(
                    np.column_stack(
                        [
                            x * (0.8 + 0.58 * f) + radius * np.sin(curl),
                            y + 2.56 - f * length,
                            z * (0.9 + 0.46 * f) + radius * np.cos(curl),
                        ]
                    ),
                    0.07 + 1.79 * np.sin(0.65 + 2.48 * f) ** 0.75,
                    color,
                    n=5,
                )
    if style == "tousled":
        for i in range(12):
            f = np.linspace(0, 1, 15)
            t = i * pi / 6
            trim.cord(
                np.column_stack(
                    [
                        6 * cos(t) - f * (6 + 3 * cos(t)) + 2.2 * np.cos(8 * f + t),
                        8.5
                        + 3.4 * sin(t)
                        + f * (2 + 3 * sin(t))
                        + 2 * np.sin(8 * f + t),
                        4 + 4 * cos(t) + f * 2,
                    ]
                ),
                0.08 + 1.62 * (1 - f),
                tint * rng.uniform(0.75, 1.6),
                n=5,
            )
    if style == "ringlets":
        for i in range(8):
            sign = (-1) ** i
            f = np.linspace(0, 1, 17)
            t = f * 12 + i
            x = (6.0 + i * 0.52 + f * 3.3 + np.sin(t) * 1.19) * sign
            trim.cord(
                np.column_stack(
                    [x, 8 - f * (8 + i * 1.38), 7 - i * 0.96 + 1.7 * np.cos(t)]
                ),
                0.04 + 1.25 * (1 - f),
                tint * rng.uniform(0.6, 1.7),
                n=4,
            )
    if style in ("ringlets", "queue"):
        top = style == "ringlets"
        y = 6 if top else -5
        trim.bead([0, y, -10], [5, 5.5, 4], tint)
        trim.loop([0, y, -11], [4.9, 5.3], 0.68, "ce4b33" if top else "493044")
        for i in range(14):
            f = np.linspace(0, 1, 15)
            t = 2 * pi * i / 14
            curve = t + f * (14 if top else 6)
            trim.cord(
                np.column_stack(
                    [
                        cos(t) * (3 + 5 * f) + 2.3 * np.sin(curve),
                        y + 3 * sin(t) - f * rng.uniform(12, 21),
                        -10 - 5 * f + 2 * np.cos(curve),
                    ]
                ),
                0.12 + 1.9 * (1 - f) ** 0.61,
                tint * rng.uniform(0.62, 1.5),
                n=5,
            )
    if style == "bob":
        for sign in [-1, 1]:
            for i in range(8):
                f = np.linspace(0, 1, 10)
                trim.cord(
                    np.column_stack(
                        [
                            sign * (7 + 5 * np.sin(2.5 * f) + 2 * np.sin(6 * f + i)),
                            8 - 18 * f + i * 0.48,
                            -8 + 1.95 * i + 1.4 * np.cos(f * 7),
                        ]
                    ),
                    0.12 + 2.2 * np.sin(2.99 * f),
                    tint * rng.uniform(0.65, 1.14),
                )
    if style == "plait":
        # The loose end lies over the jacket and follows the chest.
        f = np.linspace(0, 1, 37)
        for i in range(3):
            t = 2 * pi * i / 3 + f * 23
            trim.cord(
                np.column_stack(
                    [
                        -15 + 2 * np.cos(t) - 2 * f,
                        158 - 38 * f,
                        5 + 10 * np.sin(f * 1.87) + 1.68 * np.sin(t),
                    ]
                ),
                2.32 - 0.75 * f,
                tint * (0.57 + 0.18 * i),
                "Chest",
                7,
            )
        trim.bead([-17, 119, 15], [2.6, 2.9, 2.4], "946424", "Chest")
        trim.cord(
            [[-17, 118, 15], [-17, 115, 16], [-18, 111, 16]],
            [1.7, 2.3, 0.25],
            tint,
            "Chest",
        )


def accessories(trim, recipe):
    details = recipe["details"]
    gold = "f4bd58"
    for sign in [-1, 1]:
        if "hoops" in details:
            trim.loop([sign * 8.63, -5.34, 2.69], [1.04, 1.84], 0.205, gold)
        if "studs" in details:
            trim.bead([sign * 8.36, -4.31, 3.09], [0.56] * 3, gold)
        if "spectacles" in details:
            trim.loop([sign * 3.36, 0.1, 9.68], [2.72, 2.67], 0.145, "784125", steps=32)
            trim.cord(
                [
                    [sign * 6, 0.46, 9.6],
                    [sign * 7.3, 0.68, 7.8],
                    [sign * 8.37, 0.38, 0],
                ],
                0.12,
                gold,
            )
        if "beard" in details:
            for i in range(11):
                f = i / 10
                trim.bead(
                    [sign * (0.6 + f * 7.5), -9.3 + f * f * 5.9, 7.11 - 4.85 * f**3],
                    [2.23, 3.77 - 1.6 * f, 2.24],
                    ["796557", "907f74", "897564"][i % 3],
                )
            trim.cord(
                [
                    [0, -4.98, 10.12],
                    [sign * 1.76, -4.99, 10.15],
                    [sign * 3.58, -5.87, 9.3],
                    [sign * 4.8, -6.62, 8.1],
                ],
                [0.7, 1.06, 0.91, 0.22],
                "62443a",
            )
    if "beard" in details:
        for i in range(24):
            t = i * 2.39996
            trim.bead(
                [6.8 * cos(t), -8.75 + 2.23 * sin(t), 8.66 - 2.67 * cos(t) ** 2],
                [1.24, 1.54, 1.33],
                ["796557", "ad9785", "6b5952"][i % 3],
                n=6,
            )
    if "spectacles" in details:
        trim.cord([[-0.76, 0.6, 9.83], [0, 0.96, 10.31], [0.76, 0.6, 9.83]], 0.12, gold)
    if "straw" in details:
        trim.lathe(
            [
                (4, 22, 19, 0),
                (4.55, 22.4, 19.1, 0),
                (6.65, 12.3, 12.1, 0),
                (12, 10.9, 11.5, 0),
                (15, 7, 7, 0),
                (15.4, 0.07, 0.07, 0),
            ],
            "db9e40",
            n=32,
            fold=0.025,
        )
        trim.lathe([(6.75, 12.5, 12.55, 0), (8.9, 12.14, 12.25, 0)], "784428", n=24)
        for r in [15, 18, 21]:
            trim.loop(
                [0, 4.5 + (22 - r) * 0.214, 0],
                [r - 2, r],
                0.16,
                "ffcf6f",
                axis=1,
                steps=36,
                n=4,
            )
    if "rosette" in details:
        for t in np.arange(6) * pi / 3:
            trim.bead(
                [-10 + 1.75 * cos(t), 5 + 1.75 * sin(t), 6],
                [1.43, 1.51, 1.13],
                "cd2639",
            )
        trim.bead([-10, 5, 7], [1.1] * 3, gold)
