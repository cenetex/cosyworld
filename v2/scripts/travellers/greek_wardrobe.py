"""Cut Greek tunics and mantles on the shared traveller rig. Lengths are cm."""

import numpy as np
from geometry import rgb, rings, unit


def sandals(trim, skin, leather, long_skirt):
    """Build bare legs and layered soles. The crossed straps move with the foot."""
    for side, x, z, sign in [("L", 17.8, -2.4, 1), ("R", -9, 2.4, -1)]:
        foot, shin = "Foot." + side, "Shin." + side
        offset = [x, 0, z]
        trim.lathe(
            [(0.1, 4.1, 11.3, 4.5), (0.6, 5.2, 12, 4.5), (1.9, 5.4, 12, 4.5)],
            leather,
            foot,
            16,
            offset,
        )
        trim.lathe(
            [
                (1.7, 4.9, 11.6, 4.6),
                (3.2, 5, 11.5, 4.6),
                (4.8, 4.7, 9, 2.2),
                (7, 3.8, 5.2, 0),
                (11, 3.2, 3.4, 0),
            ],
            skin,
            foot,
            16,
            offset,
        )
        for i in range(5):
            trim.bead(
                [x + sign * (1.85 * i - 3.6), 3.05, z + 14.2 - i * i * 0.11],
                [1.26 - 0.09 * i, 1.25 - 0.06 * i, 1.7],
                skin,
                foot,
                6,
            )
        for direction in (-1, 1):
            trim.cord(
                np.array(
                    [
                        [5 * direction, 1.4, 10],
                        [3.8 * direction, 4.9, 9],
                        [0, 6.55, 7],
                        [-3.9 * direction, 6, 3.5],
                        [-4.45 * direction, 2, -1],
                    ]
                )
                + offset,
                0.87,
                leather,
                foot,
                6,
            )
        trim.lathe([(9, 4.3, 4, 0), (11.5, 4.2, 4, 0)], leather, shin, 12, offset)
        trim.cord(
            [[x, 5, z], [x, 11, z], [x - 0.4 * sign, 19, z]],
            [3.5, 3.7, 4.3],
            skin,
            shin,
            12,
        )
        # The long skirt masks the thighs so they cannot poke through on a stride.
        if long_skirt:
            trim.cord([[x, 16, z], [x, 25, z]], [4.15, 4.6], skin, shin, 12)
            continue
        knee = np.array([14, 59, -0.3] if side == "L" else [-8.6, 59, 4.5])
        hip = [6, 98, 0] if side == "L" else [-8, 98, 0]
        trim.cord(
            [
                [x, 16, z],
                [x, 25, z - 0.8],
                [x - sign, 36, z - 0.8],
                knee + [0, -12, -1],
                knee,
            ],
            [4.1, 4.6, 5.65, 6.4, 5.45],
            skin,
            shin,
            12,
        )
        thigh = "Thigh." + side
        trim.bead(knee, [5.55, 5.5, 5.8], skin, thigh, 12)
        trim.cord([knee, knee + [0, 7, 0], hip], [5.4, 6.8, 8.3], skin, thigh, 12)


def arms(trim, skin, build):
    """Fit the exposed upper arms between the neck and existing animated hands."""
    for side, shoulder, elbow, wrist in [
        ("R", [-19.7, 137.1, 0], [-24, 114.6, 3.1], [-18.7, 102.6, 11.2]),
        ("L", [7.7, 140.9, 0], [16, 118.6, 4.4], [36.5, 123, 24.3]),
    ]:
        upper = "UpperArm." + side
        s, e, w = map(np.asarray, (shoulder, elbow, wrist))
        trim.bead(s, [6.4 * build, 6.6, 6.1 * build], skin, upper, 12)
        trim.cord(
            [s, (s + e) * 0.5, e], np.array([5.9, 5.35, 4.15]) * build, skin, upper, 12
        )
        trim.bead(e, [4.4 * build] * 3, skin, upper, 10)
        trim.cord(
            [e, (e + w) * 0.5, w],
            [4.2 * build, 4.25 * build, 3.05],
            skin,
            "Forearm." + side,
            12,
        )


def panel(trim, points, dye, bone, closed=False):
    """Cut cloth from rows. Continuous normals follow each fold around a seam."""
    rows, n, _ = points.shape
    across = (
        (np.roll(points, -1, 1) - np.roll(points, 1, 1))
        if closed
        else np.gradient(points, axis=1)
    )
    normals = unit(np.cross(across, np.gradient(points, axis=0)))
    faces = rings(n, rows)
    if not closed:
        faces = faces.reshape(-1, n, 2, 3)[:, :-1].reshape(-1, 3)
    colors = np.broadcast_to(dye, (rows, n, 3)).reshape(-1, 3)
    trim.add(points, normals, faces, colors, bone)


def pleats(trim, profile, recipe, cloth, skirt=False):
    """Shape each gathered tube, including the woven edge on the same mesh."""
    y, r, d, center = np.array(profile).T[:, :, None]
    t = -np.arange(64) * np.pi / 32
    width = 1 + (recipe["build"] - 1) * (0.6 if skirt else 1)
    hem = np.clip((110 - y) / (110 - y[0]) if skirt else (y - 126) / 18, 0, 1)
    twist = hem * (1.4 if skirt else 3.7) + 1.6 * np.sin(t * 3)
    fold = np.cos(13 * t + twist) + 0.37 * np.sin(7 * t - y * 0.07)
    lift = hem * (
        2.2 * np.cos(t) + 0.9 * fold
        if skirt
        else 2 * np.cos(t) - 6 * np.maximum(0, -np.sin(t)) ** 2
    )
    depth = fold * (0.8 + hem * 0.55)
    points = np.stack(
        [
            center + (r * width + depth) * np.cos(t),
            y + lift,
            -(d * width + depth) * np.sin(t) + hem * (1.7 if skirt else 0),
        ],
        axis=-1,
    )
    color = rgb(cloth) * (0.92 + fold[:, :, None] * 0.115)
    if skirt:
        color[1:6] = rgb(recipe["lining"])
        color[[1, 5]] = rgb(recipe["trim"])
        color[3, ::2] = rgb(recipe["trim"])
    else:
        color[-2] = rgb(recipe["trim"])
    panel(trim, points, color, "Drape" if skirt else "Chest", True)


def mantle(trim, recipe):
    """A short clasped cloak or a long wrap, gathered at the left shoulder."""
    long = recipe["cut"] == "himation"
    color = rgb(recipe["cloth"])
    edge = rgb(recipe["trim"])
    # Fan out behind the shoulders. The hem is lower on the gathered side.
    u, v = np.meshgrid(
        np.linspace(-1, 1, 37),
        [0, 0.025, 0.04, 0.064, 0.08, 0.13, 0.32, 0.55, 0.74, 0.9, 1],
    )
    wave = np.sin(u * 29 + 2 * v) + 0.5 * np.sin(u * 13 - 3 * v)
    hem = 34 - 13 * u if long else 79 + 9 * u * u
    x = -5 + u * (20 + (1 - v) * (16 if long else 12)) + (1 - v) * (6 if long else 0)
    y = (1 - v) * (hem + 1.4 * wave) + v * (145 + 2 * u - 3 * u * u)
    z = -5 - (1 - u * u) * 10 - (1 - v) * (19 - 5 * u) + wave * 1.55
    colors = color * (0.87 + 0.16 * wave[:, :, None])
    colors[[1, 3]] = edge
    panel(trim, np.stack([x, y, z], axis=-1)[:, ::-1], colors[:, ::-1], "Chest")
    # The chlamys crosses the collarbones. The himation wraps the opposite hip.
    u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 19))
    wave = np.sin(v * 19 + u * 1.8)
    x = -22 + u * 31
    y = (102 + 21 * v if long else 141 + 3 * v) * (1 - u) + (140 + 7 * v) * u
    y -= np.sin(np.pi * u) * (7 + (1 - v) * (10 if long else 8))
    z = 6 + np.sin(np.pi * u) * (9.4 + 1.8 * (recipe["build"] - 1)) + wave * 1.15
    colors = color * (0.89 + 0.18 * wave[:, :, None])
    colors[0] = edge
    panel(trim, np.stack([x, y, z], axis=-1), colors, "Chest")
    # Run the wrap over the shoulders to the back.
    for side in [1] if long else [-1, 1]:
        u, v = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(0, np.pi, 13))
        x = -6 + side * 15 + u * (8 if long else 6)
        y = 140 + 2 * side + (6 + np.cos(u * 9)) * np.sin(v)
        z = 8 * np.cos(v)
        panel(trim, np.stack([x, y, z], axis=-1), color, "Chest")


def pin(trim, x, y, metal):
    center = [x, y, 8]
    trim.bead(center, [3.15, 3.15, 1.35], metal, "Chest", 12)
    trim.loop([x, y, 9], [2.41, 2.41], 0.4, "76482e", "Chest", steps=14, n=5)
    trim.bead([x, y, 9.45], [1.12, 1.12, 0.75], metal, "Chest")


def dress(body, metal, trim, recipe):
    """Replace the pond layers, retaining head, hands and the bronze wrist cuff."""
    cut = recipe["cut"]
    if cut not in ("chiton", "peplos", "himation", "chlamys"):
        raise ValueError("Unknown Greek cut: " + cut)
    body.remove(
        "trousers",
        "boots",
        "shirt",
        "waistcoat",
        "belt",
        "coat",
        "lapels",
        "straps",
        "sleeveR",
        "sleeveL",
        "cuffR",
        "cuffL",
        "pocket",
        "brooch",
        "piping",
    )
    metal.remove(*(key for key in metal.sections if key != "bracelet"))
    gold = recipe["trim"]
    metal.color[metal.section("bracelet")] = rgb(gold)
    long = cut == "peplos"
    wrapped = cut in ("himation", "chlamys")
    cloth = recipe["shirt"] if wrapped else recipe["cloth"]
    width = recipe["build"]
    leather = "69412d"
    skin = recipe["skin"]
    arms(trim, skin, width)
    sandals(trim, skin, leather, long)
    start = len(trim.parts)
    height, r, d = (15, 32, 22) if long else (66, 25, 17)
    profile = [
        (height + dy, r - 0.12 * dy, d - 0.06 * dy, 2)
        for dy in (0, 1, 1.5, 3.4, 5.2, 5.7, 6.3)
    ]
    if long:
        profile.extend([(34, 30, 20, 2), (56, 28, 19, 2)])
    profile.extend(
        [(80, 21, 16, 0), (93, 18, 14, -1), (105, 15, 12, -2.5), (113, 12, 10, -3)]
    )
    pleats(trim, profile, recipe, cloth, True)
    pleats(
        trim,
        [
            (109, 13, 11, -3),
            (113, 16, 13, -3),
            (118, 15, 12, -4),
            (129, 16, 13, -5),
            (138, 18, 12, -6),
            (143, 18, 10, -6),
            (145, 14, 9, -6),
            (146, 12, 8, -6),
            (146.4, 10, 7, -6),
        ],
        recipe,
        cloth,
    )
    if wrapped:
        mantle(trim, recipe)
    woven = {i: 0.69 for i in range(start, len(trim.parts))}
    # A fitted girdle covers the seam where the skirt follows the stride.
    trim.lathe(
        [(106, 16 * width, 13 * width, 0), (111, 15.6 * width, 13 * width, 0)],
        leather,
        "Hips",
        28,
        [-3, 0, 0],
    )
    trim.loop([-4, 108, 13 * width], [3.7, 2.9], 0.68, gold, "Hips", steps=16)
    if wrapped:
        pin(trim, 8, 144, gold)
    else:
        pin(trim, -19, 141, gold)
        pin(trim, 7, 144, gold)
    return {"fabric": woven, "loose": [], "apron": [], "wheels": {}}
