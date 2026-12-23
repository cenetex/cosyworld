from math import cos, pi, sin

import numpy as np
from cloth import fit
from geometry import rgb, unit
from greek_wardrobe import panel

gold = "e0a64e"
hide = "6c3829"


def dye(body, slot, color):
    cloth = body.color[body.section(slot)]
    cloth[:] = rgb(color) * np.clip(
        cloth.mean(1, keepdims=True) / cloth.mean(), 0.28, 1.7
    )


def flare(panel, slot, start, end, spread, trail):
    region = panel.section(slot)
    x, y, z = panel.p[region].T
    n = panel.normal[region]
    h = np.clip((y - start) / (end - start), 0, 1)
    mask = h > 0
    slope = np.where(h < 1, 2 * h / (end - start), 0)
    scale = 1 + spread * h**2
    n[mask, 0] /= scale[mask]
    n[mask, 1] -= (slope * (spread * (x + .06) * n[:, 0] - trail * n[:, 2]))[mask]
    n[mask] = unit(n[mask])
    x[mask] += ((x + .06) * spread * h**2)[mask]
    z[mask] -= trail * h[mask]**2


def tailor(body, brass, trim, recipe):
    if recipe.get("greek"):
        from greek_wardrobe import dress

        free_hand(trim, recipe)
        return dress(body, brass, trim, recipe)

    tags = {"fabric": {}, "loose": [], "apron": [], "wheels": {}}

    def mark(strength=0, loose=None, border=None):
        index = len(trim.parts) - 1
        if border and recipe.get("weave"):
            tags.setdefault("borders", {})[border] = index
        if strength:
            tags["fabric"][index] = strength
        if loose:
            tags["loose"].append((index, loose))

    cut = recipe["cut"]
    details = recipe["details"]
    coat = recipe["cloth"]
    shirt = recipe["shirt"]
    dark = recipe["lining"]
    pants = recipe["trousers"]
    width = recipe["build"]
    for slot in ("coat", "lapels", "sleeveL", "sleeveR", "waistcoat", "pocket"):
        dye(
            body,
            slot,
            shirt
            if slot.startswith("sleeve")
            and cut in ("vest", "apron", "seated", "overalls")
            else coat,
        )
    for slot in ("cuffL", "cuffR", "shirt"):
        dye(body, slot, shirt)
    dye(body, "trousers", pants)
    body.color[body.section("lining")] *= rgb(dark) / rgb(coat)
    body.remove("brooch", "straps", "piping")
    brass.remove("brooch", "lapelBuckles")
    if cut in ("apron", "overalls", "seated"):
        body.remove("coat", "lapels", "pocket", "waistcoat")
        brass.remove("lapels", "pocket")
        bib(trim, coat, width)
        mark(0.38, border="bib")
    elif cut in ("short", "tails", "vest"):
        body.remove("pocket", "hipFlaps")
        brass.remove("pocket")
        panel = body.p[body.section("coat")]
        rate = {"short": 0.20, "tails": 0.78, "vest": 0.64}[cut]
        f = np.maximum(0, 1.13 - panel[:, 1])
        panel[:, 1] += f * (1 - rate)
        panel[:, [0, 2]] *= 1 - f[:, None] * (1 - rate) * 0.88
        if cut == "tails":
            panel[:, 1] -= np.maximum(0, -panel[:, 2]) * np.clip(f * 2, 0, 0.9)
    if cut == "short":
        body.remove("bootTopL", "bootTopR")
        for slot in ["shinsL", "shinsR"]:
            shin = body.section(slot)
            body.color[shin] = np.where(
                body.p[shin, 1:2] > 0.206, rgb(recipe["skin"]), rgb("ebd6ab")
            )
        for side, x, y, z in [("L", 17, 38, -2), ("R", -8, 38, 2)]:
            trim.lathe(
                [(-3, 6.4, 6.3, 0), (0, 7, 7, 0), (4, 7, 7, 0)],
                pants,
                "Shin." + side,
                12,
                [x, y, z],
            )
            mark(0.47)
        brass.remove("boots")
    for panel in [body, brass]:
        x, y, z = panel.p.T
        f = (
            np.clip((y - 0.3) * 3, 0, 1)
            * np.clip((1.56 - y) * 7, 0, 1)
            * np.clip((0.335 - abs(x)) * 9, 0, 1)
        )
        if panel is body:
            for slot in ["face", "hair", "neck", "hands", "bracelet"]:
                f[body.section(slot)] = 0
        else:
            f[brass.section("bracelet")] = 0
        x += (x + 0.035) * f * (width - 1)
        z += z * f * (width - 1)
    fit(body, recipe)
    if recipe.get("stageSculpt") and cut in ("short", "tails", "vest", "uniform"):
        for panel in (body, brass):
            flare(panel, "lapels", 1.39, 1.56, .17, .014)
        bottom = {"short": .96, "tails": .40, "vest": .61, "uniform": .31}[cut]
        flare(body, "coat", 1.11, bottom, .095, .036)
    if cut != "uniform" or recipe.get("stageSculpt"):
        free_hand(trim, recipe)
    if cut == "seated":
        body.remove("trousers", "boots", "belt")
        brass.remove("boots", "belt")
        chair(trim, pants, tags)
        body.pattern.seated(0.40)
    if cut in ("apron", "seated", "overalls"):
        brass.remove("shirt", "tieBuckle")
        body.remove("ties")
    if cut == "apron":
        legs = body.section("trousers")
        body.keep[legs] &= body.p[legs, 1] < 0.47
        tags["apron"].append(len(trim.parts))
        tags["apron"].append(len(trim.parts) + 1)
        wrap(trim, coat, pants, width)
    if "garden" in details:
        trim.lathe(
            [(106, 15, 13.4, 0), (111, 15.2, 13.6, 0)], hide, "Drape", 20, [-3, 0, 0]
        )
        trim.loop([-3, 109, 14], [4, 3], 0.68, gold, "Drape", steps=10)
        trim.bead([11, 88, 16.6], [8, 10, 1.5], "d19927", "Drape")
        mark(0.43)
        for i in range(5):
            trim.cord(
                [[10, 91, 18], [8 + 2 * i, 100 + i % 2 * 3, 14]],
                [1.3, 0.1],
                "56864b",
                "Drape",
            )
            trim.bead([8 + 2 * i, 100 + i % 2 * 3, 14], [1.4] * 3, "fff2c3", "Drape", 6)
    if "pouch" in details:
        trim.bead([-13, 95, 13], [7, 9, 4], hide, "Hips")
        trim.bead([-13, 98, 16], [6, 4, 1], "99502c", "Hips")
        trim.bead([-13, 96, 17], [1] * 3, gold, "Hips")
    if "hood" in details:
        for h in [0, 3, 6]:
            trim.cord(
                [
                    [-20, 148 + h, -7],
                    [-21, 145 + h, 4],
                    [-15, 139 + h, 13],
                    [-6, 137 + h, 16],
                    [4, 141 + h, 13],
                    [8, 146 + h, 2],
                    [5, 148 + h, -9],
                ],
                [2.9, 3.1, 2.75, 2.16, 2.5, 3.0, 2.9] if recipe.get("stageSculpt") else 2.62,
                dark if h == 0 else coat,
                "Chest",
                8,
            )
            mark(0.78, border="hood")
        trim.bead([3, 146, 15], [2.4, 2.4, 1.34], gold, "Chest")
        trim.cord(
            [
                [-5, 144, -9],
                [-25, 143, -15],
                [-34, 137, -20],
                [-43, 133, -21],
                [-53, 136, -19],
                [-61, 136, -16],
                [-67, 131, -14],
                [-70, 125, -12],
            ],
            [5, 5.1, 5.2, 4.8, 4.6, 4.4, 3, 0.35],
            coat,
            "Chest",
            7,
            0.42,
        )
        mark(0.78, "Scarf.L")
        trim.cord(
            [[-11, 143, -11], [-22, 136, -17], [-37, 124, -17], [-54, 122, -18]],
            [5, 6, 4, 0.35],
            dark,
            "Chest",
            7,
            0.45,
        )
        mark(0.78, "Scarf.R")
    if "sash" in details:
        trim.lathe(
            [(105, 17, 16, -1), (109, 17.5, 15, -1), (115, 16, 14, -1)],
            dark,
            "Hips",
            20,
            [-3, 0, 0],
            0.035,
        )
        mark(0.88, border="sash")
        for i in range(2):
            tag = "Sash.L" if i else "Sash.R"
            trim.cord(
                [[4, 111, 15], [9 + i * 4, 99, 16], [10 + i * 7, 77 + i * 9, 18]],
                [4, 3, 1.8],
                coat,
                "Hips",
                6,
                0.43,
            )
            mark(0.88, tag)
            trim.bead([10 + i * 7, 77 + i * 9, 18], [1.9, 3, 1.9], gold, "Hips")
            mark(loose=tag)
        trim.loop([4, 111, 15], [3.6, 3.6], 0.69, gold, "Hips")
    if "braid" in details:
        faceted = cut == "uniform" and recipe.get("stageSculpt")
        for h in [119, 126, 133]:
            trim.cord(
                [[-13, h, 14], [-6, h - 1, 14.6], [3, h, 14]], 0.49, gold, "Chest",
                n=5 if faceted else 6,
            )
            for x in [-13, 3]:
                trim.bead([x, h, 14], [1.25] * 3, gold, "Chest", n=4 if faceted else 8)
    if "chain" in details:
        for i in [0, 1]:
            trim.cord(
                [
                    [x, 110 - 2 * i - (8 - i * 3) * sin(pi * (x + 4) / 14), 14]
                    for x in range(-4, 11)
                ],
                0.26,
                gold,
                "Hips",
            )
        trim.bead([9, 108, 14], [2.35, 2.35, 0.88], gold, "Hips")
    if "ribbing" in details:
        trim.lathe(
            [(129, 16, 15, 0), (141, 17, 14, 0), (146, 13, 11, 0)],
            shirt,
            "Chest",
            24,
            [-6, 0, 0],
            0.04,
        )
        mark(0.46)
        trim.lathe(
            [(106, 19, 15.8, 0), (111, 19.3, 15.5, 0)], hide, "Hips", 20, [-3, 0, 0]
        )
        trim.loop([-3, 109, 16], [5, 3.75], 0.82, gold, "Hips", steps=10)
        trim.cord(
            [
                [-12, 126, 14],
                [-11, 117, 15],
                [-5, 115, 16],
                [2, 117, 15],
                [3, 126, 14],
                [-12, 126, 14],
            ],
            0.38,
            "ffb95e",
            "Spine",
        )
        for y in [143, 145, 147, 149]:
            trim.lathe(
                [(y - 1, 12, 11, 0), (y, 13, 12, 0), (y + 1, 12, 11, 0)],
                shirt,
                "Chest",
                20,
                [-6, 0, 0],
                0.044,
            )
            mark(0.46, border="rib")
    if "bow" in details:
        trim.cord(
            [[-13, 145, 1], [-8, 140, 11], [-3, 137, 13], [2, 144, 4]],
            3,
            "7b3c75",
            "Chest",
        )
        mark(0.74)
        for sign in [-1, 1]:
            trim.bead([-3 + sign * 4, 137, 15], [4.4, 3.2, 2.2], "94448b", "Chest")
            mark(0.74)
            trim.cord(
                [[-3, 136, 15], [-4 + sign * 4, 127, 15], [-3 + sign * 6, 122, 13]],
                [2.5, 2.5, 0.24],
                "863975",
                "Chest",
            )
            mark(0.74, "Bow.L" if sign > 0 else "Bow.R")
        trim.bead([-3, 137, 17], [2.5] * 3, "ac629b", "Chest")
        mark(0.74)
    return tags


def wrap(trim, cloth, linen, width):
    """Tuck a pointed apron round a longer linen underskirt."""
    t = np.arange(40) * pi / 20
    v = np.array([0, 0.025, 0.07, 0.25, 0.45, 0.65, 0.85, 1])[:, None]
    for part in range(2):
        dip = [a * np.maximum(0, np.cos(t - b)) ** k for a, b, k in ((25, 4.2, 9), (13, 6, 5), (14, 2.2, 4))]
        hem = 61 - np.max(dip, axis=0) if part else 27 + 5 * np.sin(t) + 2.5 * np.sin(3 * t + 1) + 1.5 * np.sin(7 * t)
        y = hem + (107 - hem) * v
        fall = np.clip((107 - y) / 80, 0, 1)
        fold = np.cos(9 * t + 1.2 * np.sin(2 * t) + 2 * fall)
        r = 14 + 16 * np.minimum(fall * 1.5, 1) ** 0.9 + part * (1.2 + 1.5 * fall) + fold * (0.3 + 1.8 * fall)
        back = 9 * fall**2 * np.maximum(0, np.sin(t))
        points = np.stack([4 * fall - 2 + r * width * np.cos(t), y, 1.5 * fall - back - 0.9 * r * np.sin(t)], -1)
        dye = rgb(cloth if part else linen) * (0.95 + 0.14 * fold[..., None])
        panel(trim, points, dye, "Drape", True)


def bib(trim, coat, width):
    for sign in [-1, 1]:
        x = -5 + sign * 10 * width
        trim.cord(
            [
                [x, 127, 10 * width],
                [x, 143, 7 * width],
                [x, 146, 0],
                [x, 143, -8 * width],
                [x, 125, -9 * width],
            ],
            2.32,
            hide,
            "Chest",
            8,
        )
        trim.loop([x, 134, 11 * width], [2.5, 2.1], 0.53, gold, "Chest", steps=10)
        trim.bead([x, 129, 12 * width], [1.18] * 3, gold, "Chest")
    trim.lathe(
        [
            (111, 14 * width, 11 * width, 0),
            (120, 14 * width, 12 * width, 0),
            (127, 14.8 * width, 12.2 * width, 0),
            (128.6, 14.9 * width, 12.3 * width, 0),
            (130, 15 * width, 12.3 * width, 0),
        ],
        coat,
        "Spine",
        24,
        [-4, 0, 0],
        0.035,
    )


def chair(trim, cloth, tags):
    # Fixed seat in model space. The rig's hips move down to meet it.
    def bar(path, r, color=hide, n=7):
        trim.cord(path, r, color, "Root", n)

    def wheel(x, y, z, r):
        for radius, t, color in [(r - 1.6, 1.6, "30252b"), (r - 3, 1.1, gold)]:
            trim.loop([x, y, z], [radius] * 2, t, color, "Root", axis=0, steps=32, n=6)
        for theta in np.arange(12) * pi / 6:
            bar(
                [[x, y, z], [x, y + (r - 3) * cos(theta), z + (r - 3) * sin(theta)]],
                0.59,
                gold,
                5,
            )
        trim.bead([x, y, z], [4, 3.6, 3.6], gold, "Root")

    trim.bead([0, 48, 9], [27, 5, 24], "43232c", "Root", 20)
    trim.bead([0, 67, -10], [24, 24, 6], hide, "Root", 20)
    trim.loop([0, 67, -13], [20.5, 20.5], 0.81, gold, "Root", steps=32)
    for x in [-10, 0, 10]:
        trim.bead([x, 67, -15.6], [1.35] * 3, gold, "Root")
    trim.bead([0, 60, 1], [18, 14, 14], cloth, "Root", 16)
    tags["fabric"][len(trim.parts) - 1] = 0.61
    for s in [-1, 1]:
        x = s * 10
        bar(
            [
                [x, 60, 0],
                [x, 59, 12],
                [x, 58, 24],
                [x, 56, 35],
                [x, 51, 40],
                [x, 43, 41],
                [x, 34, 42],
                [x, 26, 43],
                [x, 22, 43],
            ],
            [10, 11, 10.4, 10.2, 10.3, 9.6, 10.7, 8.6, 9.6],
            cloth,
            14,
        )
        tags["fabric"][len(trim.parts) - 1] = 0.61
        bar([[x, 26, 43], [x, 22, 43], [x, 11, 44]], [7.6, 7, 6.2], hide, 12)
        trim.bead([x, 11, 49], [7, 5.9, 13], hide, "Root", 12)
        trim.bead([x, 6.5, 49], [7.5, 2, 13.5], "30212b", "Root", 12)
        bar([[x, 19, 43], [x, 18, 43]], [7.7, 7.7], gold, 14)
        for y in [12, 14, 16]:
            bar([[x - 5, y, 49], [x, y + 0.9, 51], [x + 5, y, 49]], 0.43, gold, 5)
        side = ".L" if s > 0 else ".R"
        start = len(trim.parts)
        wheel(s * 30, 34, 0, 34)
        trim.loop(
            [s * 33, 34, 0], [28] * 2, 1.33, "d99647", "Root", axis=0, steps=32, n=7
        )
        tags["wheels"]["rear" + side] = list(range(start, len(trim.parts)))
        start = len(trim.parts)
        wheel(s * 22, 10, 36, 10)
        tags["wheels"]["front" + side] = list(range(start, len(trim.parts)))
        bar(
            [
                [s * 22, 10, 36],
                [s * 22, 47, 29],
                [s * 22, 68, 26],
                [s * 22, 68, -9],
                [s * 22, 90, -11],
            ],
            1.6,
            gold,
        )
        bar([[s * 22, 34, 0], [s * 22, 49, 0], [s * 22, 90, -11]], 1.75, hide)
        bar(
            [[s * 21, 35, 30], [s * 20, 4, 43], [s * 20, 4, 57], [0, 4, 57]], 1.66, gold
        )
        bar([[s * 22, 68, 27], [s * 22, 68, -9]], 2.6, hide)
    bar([[-31, 34, 0], [31, 34, 0]], 2.1, gold)
    for z in range(42, 57, 4):
        bar([[-20, 4, z], [20, 4, z]], 2, hide)


def free_hand(trim, recipe):
    color = recipe["skin"]
    if recipe.get("stageSculpt"):
        hand = "Hand.R"
        trim.lathe(
            [
                (-4.8, 0.35, 0.28, 0.48),
                (-3.1, 3.14, 1.58, 0.47),
                (-1.3, 3.58, 2.12, 0.25),
                (0.8, 3.34, 2.44, 0),
                (3.3, 2.55, 2.14, -0.24),
                (4.9, 1.82, 1.55, -0.55),
            ],
            color, hand, 8, [-16.7, 97.8, 11.8],
        )
        for i, (length, curl, width) in enumerate(
            [(4.45, 1.96, 0.81), (5.74, 1.64, 0.93), (6.25, 1.28, 1), (5.88, 0.88, 0.97)]
        ):
            x = -19.01 + 1.55 * i
            y = 96.1 + 0.25 * i
            drift = 1.38 - 0.18 * i
            trim.cord(
                [
                    [x, y, 12.24],
                    [x + 0.38 * drift, y - length * 0.44, 12.68],
                    [x + 0.82 * drift, y - length * 0.87, 12.68 - 0.43 * curl],
                    [x + drift, y - length, 12.68 - curl],
                ],
                np.array([0.94, 0.84, 0.73, 0.39]) * width,
                color, hand,
            )
        trim.cord(
            [[-15.3, 99.6, 12.2], [-13.48, 97.48, 13.69], [-12.66, 95.14, 13.22]],
            [1.47, 1.07, 0.59], color, hand,
        )
        return
    trim.bead([-16.7, 97.8, 11.8], [3.55, 4.9, 2.67], color, "Hand.R")
    for i in range(4):
        x = -18.9 + 1.54 * i
        y = 90.5 + abs(1.3 - i) * 0.94
        trim.cord(
            [
                [x, 97, 12.4],
                [x + 0.48, 94, 13],
                [x + 1, y, 12.8],
                [x + 1.38, y - 0.34, 11.15],
            ],
            [0.92, 0.88, 0.77, 0.38],
            color,
            "Hand.R",
        )
    trim.cord(
        [[-14.5, 100, 12], [-13.5, 98, 14], [-12, 96, 14.1]],
        [1.35, 1.14, 0.61],
        color,
        "Hand.R",
    )
