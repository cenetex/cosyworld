"""Cut Greek tunics and mantles on the shared traveller rig. Lengths are cm."""

import numpy as np
from cloth import ARMS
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
            [3.5, 3.6, 3.5],
            skin,
            shin,
            12,
        )
        # The long skirt masks the thighs so they cannot poke through on a stride.
        if long_skirt:
            trim.cord(
                [[x, 16, z], [x, 29, z], [x - sign * 2, 46, z], [x - sign * 3.4, 57, z + 2]],
                [4.15, 4.75, 5.6, 5.2],
                skin,
                shin,
                12,
            )
            knee = np.array([x - sign * 3.7, 59, z + 2.2])
            trim.bead(knee, [5.3, 5.3, 5.4], skin, "Thigh." + side, 12)
            trim.cord([knee, [knee[0] - sign * 3, 80, 1]], [5.3, 6.4], skin, "Thigh." + side, 10)
            continue
        knee = np.array([14, 59, -0.3] if side == "L" else [-8.6, 59, 4.5])
        hip = [6, 98, 0] if side == "L" else [-8, 98, 0]
        trim.cord(
            [
                [x, 16, z],
                [x, 22, z - 0.4],
                [x + 0.3 * sign, 31, z - 1.9],
                [x - 0.5 * sign, 40, z - 2.6],
                knee + [0.4 * sign, -10, -1.4],
                knee,
            ],
            [3.6, 3.6, 4.9, 6.1, 5.2, 5.1],
            skin,
            shin,
            12,
        )
        thigh = "Thigh." + side
        trim.bead(knee, [5.55, 5.5, 5.8], skin, thigh, 12)
        trim.cord([knee, knee + [0, 7, 0], hip], [5.4, 6.8, 8.3], skin, thigh, 12)


def satyr_legs(trim, skin):
    """A shaggy calf and split hoof for the satyr costume."""
    for side, x, z, knee in (
        ("L", 17.8, -2.4, [14, 59, -0.3]),
        ("R", -9, 2.4, [-8.6, 59, 4.5]),
    ):
        foot, shin, thigh = "Foot." + side, "Shin." + side, "Thigh." + side
        for split in (-1, 1):
            trim.lathe(
                [(0.2, 2.65, 8, 4), (2, 2.63, 8, 4), (10, 2.3, 4, 0)],
                "493029",
                foot,
                10,
                [x + 2.8 * split, 0, z],
            )
        trim.cord(
            [[x, 7, z], [x, 15, z], [x, 29, z - 4], knee],
            [5.8, 4.9, 6.2, 7.1],
            "a37650",
            shin,
            12,
        )
        for i in range(11):
            a = 2 * np.pi * i / 11
            trim.cord(
                [
                    np.array(knee) + [5 * np.cos(a), -2, 5 * np.sin(a)],
                    [x + 7 * np.cos(a), 43, z + 7 * np.sin(a)],
                    [x + 6 * np.cos(a), 29 + 5 * np.sin(a * 4), z - 3 + 6 * np.sin(a)],
                ],
                [1.9, 2.4, 0.12],
                "895e41" if i % 2 else "c49969",
                shin,
                5,
            )
        trim.bead(knee, [6.6, 7, 6.8], skin, thigh, 12)
        trim.cord([knee, [knee[0], 85, 0]], [6.8, 8], skin, thigh, 12)


def sleeve(trim, shoulder, elbow, build, cloth, gold, bone, out):
    """Hang a soft cap sleeve from the pinned shoulder.

    The crown is low, close to the arm and slopes down towards it, so the
    shoulder line continues the neckline instead of standing up as a pad. The
    sleeve leans with the upper arm and widens to a hem that dips at the back,
    with folds that deepen as the cloth falls.
    """
    y, w, d, z = np.array(
        [
            (-7.6, 8.35, 7.9, 1.25),
            (-6.5, 8.0, 7.6, 1.05),
            (-3.6, 7.2, 6.95, 0.55),
            (-0.8, 6.6, 6.45, 0.2),
            (1.1, 6.55, 6.3, 0),
            (2.5, 6.05, 5.7, 0),
            (3.5, 4.9, 4.5, 0),
            (4.2, 2.9, 2.7, 0),
            (4.45, 0.01, 0.01, 0),
        ]
    ).T[:, :, None]
    n = 24
    t = -np.arange(n) * np.pi * 2 / n
    hang = np.clip(-y / 7.6, 0, 1)
    fold = 0.012 + 0.05 * hang
    wave = 1 + fold * (np.sin(6 * t + y * 0.12) + 0.45 * np.sin(3 * t + 1.1))
    x = w * build * np.cos(t) * wave
    depth = z + d * build * np.sin(t) * wave
    # Lower the outer half of the crown, and let the hem dip at the back.
    crown = np.clip((y + 2) / 5, 0, 1)
    height = y - 0.12 * crown * np.maximum(0, out * x) + hang * 0.7 * np.sin(t)
    # Lean each ring along the upper arm below the shoulder.
    arm = np.asarray(elbow, float) - shoulder
    lean = np.minimum(y, 0) / arm[1]
    p = np.stack([x + lean * arm[0], height + 0 * t, depth + lean * arm[2]], -1)
    across = np.roll(p, -1, 1) - np.roll(p, 1, 1)
    normal = unit(np.cross(across, np.gradient(p, axis=0)))
    trim.add(p + shoulder, normal, rings(n, len(y)), cloth, bone)
    # The woven border follows the second row, just above the falling hem.
    middle = p[1].mean(0) * [1, 0, 1]
    hem = (p[1] - middle) * [1.03, 1, 1.03] + middle
    trim.cord(np.vstack([hem, hem[:1]]) + shoulder, 0.49, gold, bone, 6)


def arms(trim, skin, build, gold, recipe):
    """Fit the exposed upper arms between the neck and existing animated hands."""
    seams = {}
    for side, shoulder, elbow, wrist in [
        ("R", *ARMS["R"]),
        ("L", *ARMS["L"]),
    ]:
        upper = "UpperArm." + side
        s, e, w = map(np.asarray, (shoulder, elbow, wrist))
        cloth = (
            recipe["shirt"]
            if side == "R" and recipe["cut"] == "himation"
            else recipe["cloth"]
        )
        seams[len(trim.parts)] = 0.69
        sculpt = recipe.get("stageSculpt")
        if sculpt:
            sleeve(trim, s, e, build, cloth, gold, upper, 1 if side == "L" else -1)
        else:
            trim.lathe(
                [
                    (-6.7, 7.14 * build, 7.0 * build, 1.0),
                    (-5.7, 7.24 * build, 7.1 * build, 0.8),
                    (-2, 7.32 * build, 7.2 * build, 0.4),
                    (1, 7.10 * build, 7.02 * build, 0),
                    (4, 6.35 * build, 6.1 * build, 0),
                    (6.25, 4.5 * build, 4.42 * build, 0),
                    (7.16, 2.4 * build, 2.5 * build, 0),
                    (7.63, 0.01, 0.01, 0),
                ],
                cloth,
                upper,
                24,
                s,
                0.024,
            )
            trim.loop(
                s + [0, -6, 0.95],
                [7.12 * build, 7.24 * build],
                0.49,
                gold,
                upper,
                1,
                24,
                6,
            )
        if sculpt:
            trim.cord(
                [s + u * (e - s) for u in (0, 0.34, 0.52, 0.8, 1)],
                np.array([5.86, 5.33, 5.42, 4.26, 3.86]) * build,
                skin, upper, 12, flat=0.94,
            )
            trim.bead(e, np.array([4.17, 4.52, 4.24]) * build, skin, upper, 12)
        else:
            trim.cord(
                [s, (s + e) * 0.5, e], np.array([5.9, 5.35, 4.15]) * build, skin, upper, 12
            )
            trim.bead(e, [4.63 * build] * 3, skin, upper, 16)
        forearm = "Forearm." + side
        delta = w - e
        trim.cord(
            [e + u * delta for u in (-0.05, 0.06, 0.3, 0.7, 0.91, 1.02, 1.13)],
            [3.32 * build, 4.08 * build, 4.48 * build, 3.44, 3.08, 2.98, 1.1]
            if sculpt else [3.3 * build, 4.1 * build, 4.55 * build, 3.7, 3.2, 3, 1.1],
            skin,
            forearm,
            14,
        )
        trim.cord(
            [e + u * delta for u in (0.81, 0.84, 0.99, 1.01)],
            [3.6, 4.25, 4, 3.25],
            gold,
            forearm,
            14,
        )
        trim.bead(w, [3.31] * 3, skin, "Hand." + side, 12)
    return seams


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
    t = np.arange(64) * np.pi / 32
    width = 1 + (recipe["build"] - 1) * (0.6 if skirt else 1)
    hem = np.clip((110 - y) / (110 - y[0]) if skirt else (y - 126) / 18, 0, 1)
    twist = hem * (1.4 if skirt else 3.7) + 1.6 * np.sin(t * 3)
    fold = np.cos(13 * t + twist) + 0.37 * np.sin(7 * t - y * 0.07)
    sculpt = recipe.get("stageSculpt")
    if sculpt:
        count = {"peplos": 12, "chiton": 10, "himation": 9, "chlamys": 11}[recipe["cut"]]
        sweep = np.sin(2 * t + 0.45) * (0.5 + hem)
        flute = np.cos(count * t + sweep + 0.85 * hem)
        fold = flute + 0.18 * (1 - 2 * flute**2) + 0.35 * np.cos(4 * t - hem)
    lift = hem * (
        2.2 * np.cos(t) + 0.9 * fold
        if skirt
        else 2 * np.cos(t) - 4.5 * np.maximum(0, -np.sin(t)) ** 2
    )
    depth = fold * (0.8 + hem * 0.55)
    if sculpt and skirt:
        lift += hem**2 * (1.38 * np.sin(3 * t + 0.6) + 0.68 * fold)
        depth += hem**2 * (0.8 + 0.42 * fold)
    if sculpt and not skirt:
        d = d.astype(float)
        d[-2] += 0.72
    if not skirt:
        # Gather the pleats into a smooth, continuous neckline.
        depth[-3:] *= np.array([[0.2], [0.12], [0]])
        width = np.maximum(width, np.where(y >= 145, 1, 0))
    # Return to the shared shoulder span above the chest.
    span = width + (1 - width) * np.clip((y - 129) / 10, 0, 1)
    points = np.stack(
        [
            center + (r * span + depth) * np.cos(t),
            y + lift,
            -(d * width + depth) * np.sin(t) + hem * (1.7 if skirt else 0),
        ],
        axis=-1,
    )
    color = rgb(cloth) * (0.92 + fold[:, :, None] * 0.115)
    if skirt:
        color[:6] = rgb(recipe["trim"])
        color[2:4] = rgb(recipe["lining"])
    else:
        color[-2:] = rgb(recipe["trim"])
    panel(trim, points, color, "Drape" if skirt else "Chest", True)


def mantle(trim, recipe):
    """A short clasped cloak or a long wrap, gathered at the left shoulder."""
    long = recipe["cut"] == "himation"
    color = rgb(recipe["cloth"])
    edge = rgb(recipe["trim"])
    # Fan out behind the shoulders. The hem is lower on the gathered side.
    u, v = np.meshgrid(
        np.linspace(-1, 1, 37),
        [0, 0.026, 0.036, 0.066, 0.08, 0.13, 0.32, 0.55, 0.74, 0.9, 1],
    )
    wave = np.sin(u * 29 + 2 * v) + 0.5 * np.sin(u * 13 - 3 * v)
    hem = 34 - 13 * u if long else 79 + 9 * u * u
    if recipe.get("stageSculpt"):
        wave = np.sin(23 * u + 3 * v * (1 - u * u)) + 0.59 * np.sin(9 * u - 2 * v)
        wave *= 1.32 - 0.75 * v
        hem += 3.6 * np.sin(4 * u + 0.45) - 2.1 * (1 - u * u)
    x = -5 + u * (20 + (1 - v) * (16 if long else 12)) + (1 - v) * (6 if long else 0)
    y = (1 - v) * (hem + 1.4 * wave) + v * (145 + 2 * u - 3 * u * u)
    z = -5 - (1 - u * u) * 10 - (1 - v) * (19 - 5 * u) + wave * 1.55
    shade = 0.87 + 0.16 * wave
    if recipe.get("stageSculpt"):
        # A few deep folds open from the shoulders and swing the hem, so the
        # back reads as hanging cloth rather than one flat board. They only
        # move outward, keeping the clearance the walk cycle needs.
        fall = (1 - v) ** 1.25
        phase = 3.1 * np.pi * u + 0.7
        trough = 0.5 + 0.5 * np.cos(phase)
        z -= fall * (1.4 + 3.8 * trough) * (1 - 0.35 * u * u)
        x += fall * 1.8 * np.sin(phase) * (1 - u * u)
        y += fall**2 * (2.4 * trough + 1.6 * np.sin(2.2 * u + 0.4))
        shade = shade * (0.95 + 0.09 * trough * fall + 0.05 * (1 - fall))
    colors = color * shade[:, :, None]
    colors[:2] = edge
    panel(trim, np.stack([x, y, z], axis=-1)[:, ::-1], colors[:, ::-1], "Chest")
    # The chlamys crosses the collarbones. The himation wraps the opposite hip.
    u, v = np.meshgrid(np.linspace(0, 1, 25), [0, 0.05, *np.linspace(0.07, 1, 17)])
    wave = np.sin(v * 19 + u * 1.8)
    if recipe.get("stageSculpt"):
        slack = np.sin(np.pi * u)
        wave = slack * (1.3 * np.sin(v * 16 + u * 2.2) + 0.45 * np.cos(v * 7 - u))
    x = -22 + u * 31
    y = (102 + 21 * v if long else 141 + 3 * v) * (1 - u) + (140 + 7 * v) * u
    y -= np.sin(np.pi * u) * (7 + (1 - v) * (10 if long else 8))
    # Leave room for the gathered tunic and buckle even on broad builds.
    arch = np.sin(np.pi * u) ** 0.6
    clearance = 11.9 if long else 10.4
    z = 7.55 + arch * (clearance + 15 * (recipe["build"] - 1)) + wave * 1.1
    colors = color * (0.89 + 0.18 * wave[:, :, None])
    colors[:2] = edge
    panel(trim, np.stack([x, y, z], axis=-1), colors, "Chest")
    # Run the wrap over the shoulders to the back.
    for side in [1] if long else [-1, 1]:
        u, v = np.meshgrid(np.linspace(-1, 1, 15), np.linspace(0, np.pi, 13))
        x = -6 + side * 15 + u * (7 if long else 6)
        y = (
            140
            + 2 * side
            + (6 + 0.7 * np.cos(u * 9)) * np.sin(v)
            - 7 * np.maximum(u * side, 0) ** 2
        )
        z = 8 * np.cos(v)
        panel(trim, np.stack([x, y, z], axis=-1), color, "Chest")


def pin(trim, x, y, metal, z=8):
    center = [x, y, z]
    trim.bead(center, [3.15, 3.15, 1.35], metal, "Chest", 12)
    trim.loop([x, y, z + 1], [2.41, 2.41], 0.4, "76482e", "Chest", steps=14, n=5)
    trim.bead([x, y, z + 1.45], [1.12, 1.12, 0.75], metal, "Chest")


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
    neck = body.p[body.section("neck")]
    gather = 1 - 0.06 * np.clip((1.47 - neck[:, 1]) / 0.045, 0, 1)
    neck[:, 0] = (neck[:, 0] + 0.06) * gather - 0.06
    neck[:, 2] *= gather
    metal.remove(*(key for key in metal.sections if key != "bracelet"))
    gold = recipe["trim"]
    metal.color[metal.section("bracelet")] = rgb(gold)
    # A wrap may also be worn over an ankle-length gown.
    long = cut == "peplos" or bool(recipe.get("gown"))
    wrapped = cut in ("himation", "chlamys")
    cloth = recipe["shirt"] if wrapped else recipe["cloth"]
    width = recipe["build"]
    leather = recipe["trousers"]
    skin = recipe["skin"]
    # The template forearms extend beneath rolled cuffs. Cut them back
    # before fitting the exposed arms and wrist bands. Keep all hand keys.
    hand = body.section("hands")
    x, y, _ = body.p[hand].T
    body.keep[hand] &= (x > 0.314) | ((x < 0) & (y < 0.976))
    sleeves = arms(trim, skin, width, gold, recipe)
    if "satyr" in recipe["details"]:
        satyr_legs(trim, skin)
    else:
        sandals(trim, skin, leather, long)
    start = len(trim.parts)
    height, r, d = (15, 32, 22) if long else (66, 25, 17)
    profile = [
        (height + dy, r - 0.12 * dy, d - 0.06 * dy, 2)
        for dy in (0, 1, 1.2, 3.1, 3.3, 5.5, 5.7)
    ]
    if long:
        profile.extend([(34, 30, 20, 2), (56, 28, 19, 2)])
    profile.extend(
        [(80, 21, 16, 0), (93, 18, 14, -1), (105, 15, 12, -2.5), (113, 12, 10, -3)]
    )
    pleats(trim, profile, recipe, cloth, True)
    shoulders = [
        (138, 18, 12, -6),
        (143, 18, 10, -6),
        (145, 15, 11, -6),
        (146, 13, 10, -6),
    ]
    if recipe.get("stageSculpt"):
        # Slope the yoke from the neck to the sleeve crowns, without a shelf.
        shoulders = [
            (138, 18, 12, -6),
            (142, 17.2, 10.6, -6),
            (145, 14.3, 10.3, -6),
            (145.8, 13.2, 10, -6),
        ]
    pleats(
        trim,
        [
            (110, 13, 11, -3),
            (112, 17.4, 14.4, -3),
            (118, 16, 13, -4),
            (129, 16, 13, -5),
            *shoulders,
            (146.4, 11, 9, -6),
        ],
        recipe,
        cloth,
    )
    borders = {"skirt": start, "neck": start + 1}
    if wrapped:
        borders.update(cape=len(trim.parts), drape=len(trim.parts) + 1)
        mantle(trim, recipe)
    elif long:
        borders["drape"] = len(trim.parts)
        # The folded top of a peplos hangs above the girdle.
        u, v = np.meshgrid(np.linspace(-1, 1, 35), [0, 0.06, *np.linspace(0.08, 1, 12)])
        fold = np.cos(16 * u + v * 2)
        x = -5 + u * (17 - 3 * v)
        y = 116 + 24 * v + (1 - v) * 4 * u + 5 * u * u
        z = (17.5 + 1.1 * fold - 1.9 * v) * np.sqrt(1 - 0.65 * u * u) * width
        colors = rgb(cloth) * (0.93 + 0.13 * fold[:, :, None])
        colors[:2] = rgb(gold)
        panel(trim, np.stack([x, y, z], axis=-1), colors, "Chest")
    woven = {i: 0.69 for i in range(start, len(trim.parts))}
    woven.update(sleeves)
    borders["belt"] = len(trim.parts)
    # A fitted girdle covers the seam where the skirt follows the stride. A
    # cloth sash may replace the leather belt and its hanging tie.
    girdle = recipe.get("girdle", leather)
    trim.lathe(
        [
            (105.7, 17.4 * width, 14.5 * width, 0),
            (111.6, 16.4 * width, 14.2 * width, 0),
        ],
        girdle,
        "Hips",
        28,
        [-3, 0, 0],
    )
    trim.loop([-4, 108, 14.5 * width], [3.7, 2.9], 0.68, gold, "Hips", steps=16)
    if cut == "peplos":
        for side in (-1, 1):
            trim.cord(
                [
                    [-4, 108, 14 * width],
                    [-4 + side * 2, 97, 16 * width],
                    [-3 + side * 4, 80 + side * 3, 18 * width],
                ],
                [1.1, 0.88, 0.46],
                gold,
                "Drape",
                6,
            )
    else:
        trim.cord(
            [
                [-9, 111, 14.3 * width],
                [-9, 104, 12.5 * width],
                [-9, 94, 15 * width],
                [-9, 88, 16 * width],
            ],
            [2.2, 2.1, 2.1, 0.25],
            girdle,
            "Drape",
            6,
            0.48,
        )
        trim.bead([-9, 94, 16 * width], [1.22, 1.22, 0.73], gold, "Drape", 8)
    if wrapped:
        pin(trim, 8.5, 144, gold, 10.6)
    else:
        pin(trim, -19, 141, gold, 9.8)
        pin(trim, 7, 144, gold, 10.9)
    hem = {
        i: 0.62 for i in range(start, len(trim.parts)) if trim.parts[i][4] == "Drape"
    }
    if wrapped:
        hem[start + 2] = 0.95
    tags = {"fabric": woven, "loose": [], "apron": [], "wheels": {}, "hem": hem}
    if wrapped:
        tags["cape"] = [start + 2]
    if recipe.get("weave"):
        tags["borders"] = borders
    return tags
