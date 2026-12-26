"""Steel, bronze and brass versions of every part of the body, from one hand to a whole robot. Lengths are cm."""

import numpy as np
from cloth import ARMS
from geometry import rgb, rings, unit
from limbs import inverse, shade

LIMBS = {"arm": ("upperarm", "forearm", "hand"), "leg": ("thigh", "shin", "foot")}
COMPONENTS = ("head", "neck", "torso", *(f"{part}.{side}" for limb in LIMBS.values() for part in limb for side in "LR"))
GROUPS = {f"{limb}.{side}": tuple(f"{p}.{side}" for p in parts) for limb, parts in LIMBS.items() for side in "LR"}
GROUPS.update({limb + "s": GROUPS[limb + ".L"] + GROUPS[limb + ".R"] for limb in LIMBS}, robot=COMPONENTS)
METALS = {"steel": ("aebbc6", "38424f"), "bronze": ("a35a2b", "3a2723"), "brass": ("cf9c3c", "463425")}
HIPS = {"L": ([6, 98, 0], [14, 59, -0.3], [17.8, 10, -2.4]), "R": ([-8, 98, 0], [-8.6, 59, 4.5], [-9, 10, 2.4])}


def plated(recipe):
    """The metal of each plated part: {"arm.L": "bronze"}, or names alone for steel.

    A single part outranks its limb, and a limb outranks the whole robot.
    """
    if not recipe:
        return {}
    named = recipe.get("metal", "robot" if recipe["cut"] == "chassis" else ())
    named = [named] if isinstance(named, str) else named
    if not isinstance(named, dict):
        named = dict.fromkeys(named, "steel")
    unknown = {k for k in named if k not in COMPONENTS and k not in GROUPS} | {m for m in named.values() if m not in METALS}
    if unknown:
        raise ValueError(f"Unknown plating {sorted(unknown)}")
    parts = {}
    for name in sorted(named, key=lambda name: -len(GROUPS.get(name, (name,)))):
        parts.update(dict.fromkeys(GROUPS.get(name, (name,)), named[name]))
    if recipe["cut"] == "chassis":
        parts.setdefault("torso", "steel")
    return parts


def dyes(recipe, part):
    """Plate, joint and accent colours for one part."""
    shell, joint = METALS[plated(recipe)[part]]
    return shell, joint, recipe.get("accent", shell)


def add(trim, points, color, bone):
    """Close a stack of rings, first to last, and shade it from its own faces."""
    rows, sides, _ = points.shape
    flat, faces = points.reshape(-1, 3), rings(sides, rows)
    a, b, c = flat[faces].transpose(1, 0, 2)
    if (np.cross(a - flat.mean(0), b - flat.mean(0)) * (c - flat.mean(0))).sum() < 0:
        faces = faces[:, [1, 0, 2]]
    trim.plate.add(len(trim.parts))
    trim.add(flat, shade(flat, faces), faces, color, bone)


def tube(trim, a, b, rows, color, bone, sides=12):
    """Rings along a line as (share of the length, radius), with flat closed ends."""
    a, b = np.array(a, float), np.array(b, float)
    along = unit(b - a)
    side = unit(np.cross(along, [0, 0, 1] if abs(along[2]) < 0.8 else [0, 1, 0]))
    up = np.cross(side, along)
    t = np.arange(sides) * 2 * np.pi / sides
    ring = np.cos(t)[:, None] * side + np.sin(t)[:, None] * up
    rows = [(rows[0][0], 0.05), *rows, (rows[-1][0], 0.05)]
    add(trim, np.stack([a + (b - a) * f + ring * r for f, r in rows]), color, bone)


def ball(trim, centre, radius, color, bone, sides=12):
    centre = np.array(centre, float)
    t = np.linspace(-np.pi / 2, np.pi / 2, 5 if sides < 8 else 7)
    rows = [((np.sin(k) + 1) / 2, max(0.05, radius * np.cos(k))) for k in t]
    tube(trim, centre - [0, radius, 0], centre + [0, radius, 0], rows[1:-1], color, bone, sides)


def slab(sections, sides=16, square=0.72):
    """Rounded boxes stacked upwards: (height, middle x, middle z, half width, half depth)."""
    t = np.arange(sides) * 2 * np.pi / sides
    c, s = np.cos(t), np.sin(t)
    c, s = np.sign(c) * abs(c) ** square, np.sign(s) * abs(s) ** square
    first, last = sections[0], sections[-1]
    sections = [(*first[:3], 0.05, 0.05), *sections, (*last[:3], 0.05, 0.05)]
    return np.stack([np.stack([x + w * c, 0 * t + y, z + d * s], -1) for y, x, z, w, d in sections])


def upper(trim, side, recipe, armour=True):
    shell, joint, accent = dyes(recipe, "upperarm." + side)
    s, e, _ = map(np.array, ARMS[side])
    k, bone = recipe["build"], "UpperArm." + side
    ball(trim, s, 5.1 * k, joint, bone)
    tube(trim, s, e, [(0.1, 3.2 * k), (1, 3.0 * k)], joint, bone, 10)
    tube(trim, s, e, [(0.3, 4.6 * k), (0.32, 5.2 * k), (0.55, 5.1 * k), (0.78, 4.3 * k), (0.8, 3.7 * k)], shell, bone)
    if armour:
        # A domed plate hangs over the shoulder and stops short of the arm shell.
        tube(trim, s, e, [(-0.33, 3.2 * k), (-0.27, 5.0 * k), (-0.12, 6.9 * k), (0.06, 7.4 * k), (0.2, 7.0 * k), (0.21, 6.2 * k)], shell, bone, 16)
        tube(trim, s, e, [(0.12, 7.45 * k), (0.165, 7.4 * k)], accent, bone, 16)
    ball(trim, e, 4.2 * k, joint, bone)


def forearm(trim, side, recipe):
    shell, joint, accent = dyes(recipe, "forearm." + side)
    _, e, w = map(np.array, ARMS[side])
    k, bone = recipe["build"], "Forearm." + side
    hinge = unit(np.cross(w - e, np.array(ARMS[side][0]) - e))
    tube(trim, e - 4.5 * k * hinge, e + 4.5 * k * hinge, [(0, 2.3 * k), (0.02, 2.7 * k), (0.98, 2.7 * k), (1, 2.3 * k)], accent, bone, 12)
    tube(trim, e, w, [(0.05, 2.9), (0.97, 2.6)], joint, bone, 10)
    tube(trim, e, w, [(0.13, 4.2 * k), (0.15, 4.8 * k), (0.32, 5.0 * k), (0.55, 4.45), (0.68, 3.95), (0.7, 3.4)], shell, bone, 14)
    tube(trim, e, w, [(0.745, 3.3), (0.76, 3.8), (0.92, 3.55), (0.935, 3.1)], shell, bone, 14)
    tube(trim, e, w, [(0.715, 3.35), (0.733, 3.35)], accent, bone, 14)


def spare_hand(body, side):
    """Take the pattern's own hand away, with the grip shape it carries."""
    ids = np.arange(*body.sections["hands"])
    ids = ids[(body.p[ids, 0] > 0) == (side == "L")]
    body.keep[ids] = False
    if side == "R":
        return
    # The painter expects the grip shape to exist, so one hidden triangle keeps it.
    pattern = body.pattern
    mine = np.isin(body.faces, ids).all(1)
    left = body.faces[mine][0].astype(int)
    body.p[left] = np.array(ARMS[side][2]) * 0.01
    body.keep[left] = True
    for index in body.part["targets"][-1].values():
        entry = pattern.access[index]
        sparse = entry["sparse"]
        sparse["count"] = 3
        dtype = {5121: "B", 5123: "<H"}[sparse["indices"]["componentType"]]
        pattern.replace(sparse["indices"], np.sort(left).astype(dtype))
        pattern.replace(sparse["values"], np.zeros((3, 3), "<f"))
        if "min" in entry:
            entry.update(min=[0, 0, 0], max=[0, 0, 0])


# Each finger as knuckle, middle joint and tip, in centimetres from the left wrist.
FINGERS = (
    ([-1.5, 7.3, -2.5], [-1.9, 11.5, -3.0], [-2.1, 16.6, -2.9], 1.05),
    ([0.7, 7.5, -2.8], [0.7, 11.7, -3.2], [0.8, 17.4, -3.0], 1.1),
    ([2.6, 7.2, -2.8], [2.9, 11.2, -3.2], [3.1, 16.6, -3.0], 1.05),
    ([4.1, 6.7, -2.5], [4.8, 10.3, -2.9], [5.3, 14.8, -2.8], 0.92),
)


def hand(body, trim, side, recipe):
    """A palm, a knuckle bar and jointed fingers on the shared finger joints."""
    spare_hand(body, side)
    shell, joint, accent = dyes(recipe, "hand." + side)
    bind = np.linalg.inv(inverse(body.pattern)[1][body.pattern.joints.index("Hand." + side)])
    flip = np.array([1 if side == "L" else -1, 1, 1])

    def place(q):
        return (np.asarray(q, float) * flip) @ bind[:3, :3].T + bind[:3, 3] * 100

    palm = "Hand." + side
    ball(trim, place([0, 0, 0]), 2.9, joint, palm, 10)
    add(trim, place(slab([(0.6, -0.2, -0.3, 2.3, 1.9), (1.4, -0.1, -0.5, 2.9, 2.0), (4, 0.6, -1.1, 3.8, 1.9),
                          (6.3, 1.2, -1.7, 4.2, 1.6), (7.0, 1.3, -1.9, 3.9, 1.2)], 12)), shell, palm)
    add(trim, place(slab([(2.2, 0.4, -2.7, 2.0, 0.6), (2.6, 0.5, -2.8, 2.5, 0.8), (5.4, 1.1, -3.3, 2.9, 0.75), (5.8, 1.1, -3.4, 2.4, 0.5)], 8)), accent, palm)
    for a, b, c, r in FINGERS:
        a, b, c = map(np.array, (a, b, c))
        ball(trim, place(a), 1.1 * r, joint, palm, 6)
        tube(trim, place(a), place(b), [(0.12, 0.8 * r), (0.2, r), (0.86, 0.94 * r), (0.92, 0.7 * r)], shell, "Fingers." + side, 7)
        ball(trim, place(b), 0.9 * r, joint, "Fingers." + side, 6)
        tube(trim, place(b), place(c), [(0.08, 0.72 * r), (0.16, 0.95 * r), (0.52, 0.9 * r), (0.55, 0.7 * r)], shell, "Tips." + side, 7)
        tube(trim, place(b), place(c), [(0.5, 0.68 * r), (0.62, 0.88 * r), (0.88, 0.76 * r), (1, 0.35 * r)], shell, "Tips." + side, 7)
    root, middle, end = np.array([-2.9, 3.6, 0.3]), np.array([-4.3, 6.7, 1.0]), np.array([-4.6, 10.4, 1.6])
    ball(trim, place(root), 1.5, joint, palm, 8)
    tube(trim, place(root), place(middle), [(0.1, 1.0), (0.25, 1.35), (0.84, 1.2), (0.92, 0.8)], shell, "Thumb." + side, 8)
    ball(trim, place(middle), 1.05, joint, "Thumb." + side, 6)
    tube(trim, place(middle), place(end), [(0.1, 0.8), (0.2, 1.15), (0.7, 1.05), (1, 0.4)], shell, "Thumb." + side, 8)


def thigh(trim, side, recipe, hidden=False):
    shell, joint, accent = dyes(recipe, "thigh." + side)
    hip, knee, _ = map(np.array, HIPS[side])
    k, bone = recipe["build"], "Thigh." + side
    if not hidden:
        ball(trim, hip, 6.6 * k, joint, bone)
    tube(trim, hip, knee, [(0.05, 4.4 * k), (1, 3.7 * k)], joint, bone, 10)
    if not hidden:
        tube(trim, hip, knee, [(0.06, 5.6 * k), (0.09, 7.2 * k), (0.17, 8.2 * k), (0.3, 8.4 * k), (0.44, 7.8 * k), (0.455, 7.2 * k)], shell, bone, 16)
    tube(trim, hip, knee, [(0.475, 7.0 * k), (0.49, 7.5 * k), (0.65, 6.6 * k), (0.8, 5.9 * k), (0.82, 5.0 * k)], shell, bone, 16)
    tube(trim, hip, knee, [(0.835, 5.05 * k), (0.86, 5.05 * k)], accent, bone, 14)
    ball(trim, knee, 4.9 * k, joint, bone)


def shin(trim, side, recipe):
    shell, joint, accent = dyes(recipe, "shin." + side)
    _, knee, ankle = map(np.array, HIPS[side])
    k, bone = recipe["build"], "Shin." + side
    tube(trim, knee, ankle, [(0.06, 3.2), (1, 2.7)], joint, bone, 10)
    tube(trim, knee, ankle, [(0.12, 4.2 * k), (0.14, 4.9 * k), (0.24, 6.0 * k), (0.36, 6.4 * k), (0.5, 5.6 * k), (0.64, 4.5), (0.76, 3.9), (0.775, 3.3)], shell, bone, 16)
    tube(trim, knee, ankle, [(0.8, 3.4), (0.815, 3.9), (0.88, 4.1), (0.895, 3.5)], accent, bone, 14)
    tube(trim, knee + [0, -9, 4.6 * k], knee + (ankle - knee) * 0.66 + [0, 0, 3.4], [(0, 1.6), (0.1, 2.3), (0.6, 1.9), (1, 0.9)], shell, bone, 8)
    # The kneecap rides on the shin, so it stays in front of a bent knee.
    tube(trim, knee + [0, 0.5, 3.0], knee + [0, -0.4, 6.6], [(0, 4.1 * k), (0.4, 4.0 * k), (0.8, 3.0 * k), (1, 1.7 * k)], shell, bone, 12)
    tube(trim, knee + [-5.3 * k, 0, 0], knee + [5.3 * k, 0, 0], [(0, 2.2), (0.02, 2.6), (0.98, 2.6), (1, 2.2)], accent, bone, 12)


def foot(trim, side, recipe):
    shell, joint, accent = dyes(recipe, "foot." + side)
    x, _, z = HIPS[side][2]
    bone = "Foot." + side
    ball(trim, [x, 9.6, z], 3.7, joint, bone)
    add(trim, slab([(0.1, x, z + 4.4, 4.6, 11.4), (0.7, x, z + 4.4, 5.3, 12.1), (2.0, x, z + 4.4, 5.3, 12.1)]), joint, bone)
    add(trim, slab([(2.0, x, z + 4.2, 4.9, 11.6), (3.6, x, z + 4.0, 5.0, 11.4), (5.6, x, z + 2.2, 4.7, 8.8), (7.6, x, z + 0.3, 4.3, 5.7), (9.4, x, z - 0.6, 3.9, 4.4)]), shell, bone)
    add(trim, slab([(2.2, x, z + 12.2, 4.4, 3.9), (4.0, x, z + 11.9, 4.4, 3.5), (5.0, x, z + 11.2, 3.8, 2.6)], 12), accent, bone)


def neck(body, trim, recipe):
    """A dark column with rings, over the pattern's own neck."""
    shell, joint, accent = dyes(recipe, "neck")
    part = body.section("neck")
    body.color[part] = rgb(joint)
    body.plate[part] = True
    if recipe["cut"] == "chassis":
        # The skin that spreads over the collarbones would cut through the chest.
        body.keep[part] &= body.p[part, 1] > 1.46
    for y in (148.6, 150.4, 152.2, 154.0):
        at = np.array([-6.75 - 0.03 * (y - 146), y, 0.35])
        tube(trim, at - [0, 0.45, 0], at + [0, 0.45, 0], [(0, 4.3), (0.25, 4.7), (0.75, 4.7), (1, 4.3)], shell, "Neck", 16)


def torso(trim, recipe):
    """Chest and hip plates over a dark ribbed waist."""
    shell, joint, accent = dyes(recipe, "torso")
    k = recipe["build"]
    chest = [(121, -4.2, 0.2, 10.4, 7.8), (122, -4.2, 0.3, 11.6, 8.8), (128, -4.7, 0.7, 13.4, 10.4), (134, -5.4, 0.8, 13.6, 10.9),
             (139, -5.9, 0.4, 12.8, 9.9), (143, -6.3, 0.2, 10.2, 8.0), (146, -6.6, 0.2, 7.0, 6.4), (147, -6.6, 0.2, 5.8, 5.6)]
    wide = lambda rows: [(y, x, z, w * k, d * k) for y, x, z, w, d in rows]
    add(trim, slab(wide(chest), 24, 0.8), shell, "Chest")
    # A collar, a breastplate seam and a round port over the heart.
    add(trim, slab([(145.4, -6.6, 0.2, 6.6, 6.2), (146, -6.6, 0.2, 7.2, 6.7), (147.6, -6.7, 0.2, 6.6, 6.2), (148.2, -6.7, 0.2, 5.6, 5.3)], 20, 1), accent, "Chest")
    front = lambda y, z: np.array([-5.1, y, z * k])
    tube(trim, front(131.5, 9.8), front(131.8, 12.4), [(0, 3.9), (0.85, 3.9), (1, 3.4)], joint, "Chest", 16)
    tube(trim, front(131.5, 9.8), front(131.8, 12.7), [(0, 2.7), (0.9, 2.7), (1, 2.2)], recipe.get("core", accent), "Chest", 14)
    for y in (125, 129.5, 134, 138.5):
        add(trim, slab([(y - 1.7, -5.2, -9.9 * k, 1.5, 0.9), (y - 1.3, -5.2, -10.3 * k, 1.9, 1.3), (y + 1.3, -5.2, -10.3 * k, 1.9, 1.3), (y + 1.7, -5.2, -9.9 * k, 1.5, 0.9)], 8), joint, "Chest")
    add(trim, slab(wide([(104, -2, 0, 8.6, 6.6), (112, -3, 0, 8.4, 6.4), (123, -4.2, 0.2, 9.4, 7.0)]), 16, 0.9), joint, "Spine")
    for y in (110.4, 113.6, 116.8, 120):
        x = -3 - 0.09 * (y - 111)
        add(trim, slab(wide([(y - 1.1, x, 0.1, 8.4, 6.5), (y - 0.7, x, 0.1, 9.5, 7.5), (y + 0.7, x, 0.1, 9.5, 7.5), (y + 1.1, x, 0.1, 8.4, 6.5)]), 16, 0.9), shell, "Spine")
    add(trim, slab(wide([(88.5, -1, 0.2, 3.6, 5.0), (91, -1, 0.2, 5.6, 7.4), (97, -1, 0.1, 9.8, 8.8), (103, -1.6, 0, 11.6, 8.9), (107.5, -2.2, 0, 10.8, 8.2), (108.3, -2.3, 0, 9.4, 7.0)]), 20, 0.85), shell, "Hips")
    add(trim, slab(wide([(103.6, -1.7, 0, 11.4, 8.8), (104, -1.7, 0, 11.95, 9.25), (105.6, -1.9, 0, 11.75, 9.05), (106, -1.9, 0, 11.0, 8.5)]), 20, 0.85), accent, "Hips")


def head(body, trim, recipe):
    """Plate the face, keeping its features and expressions, and cap both ears."""
    shell, joint, accent = dyes(recipe, "head")
    w, h = recipe["face"][:2]
    for slot, value in (("complexion", 1), ("eyelids", 0.9), ("linerL", 0.5), ("linerR", 0.5), ("lips", 0.62)):
        part = body.section(slot)
        tone = body.color[part].mean(1, keepdims=True)
        body.color[part] = rgb(shell) * value * np.clip(tone / np.median(tone), 0.75, 1.1)
    for side in "LR":
        body.color[body.section("brow" + side)] = rgb(joint)
    for sign in (-1, 1):
        at = lambda x: np.array([sign * x * w, -2.6 * h, -0.4])
        tube(trim, at(6.0), at(9.3), [(0, 4.3), (0.85, 4.1), (1, 3.5)], joint, "Head", 18)
        tube(trim, at(6.8), at(9.8), [(0, 2.5), (0.92, 2.5), (1, 2.0)], accent, "Head", 14)


def chassis(body, brass):
    """No clothes at all: only the neck, hands and head of the pattern stay."""
    body.remove(*(name for name in body.sections if name in (
        "trousers", "boots", "shirt", "waistcoat", "belt", "coat", "lapels", "straps", "sleeveR", "sleeveL",
        "cuffR", "cuffL", "pocket", "brooch", "piping", "bracelet")))
    brass.remove(*brass.sections)
    # The fittings mesh must not be empty, so one triangle hides in the chest.
    hidden = brass.faces[-1]
    brass.keep[hidden] = True
    brass.p[hidden] = [-0.05, 1.3, 0]
    return {"fabric": {}, "loose": [], "apron": [], "wheels": {}}
