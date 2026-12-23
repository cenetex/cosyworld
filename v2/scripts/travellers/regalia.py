"""Head-bound jewellery in portrait-local centimetres."""

from math import cos, pi, sin

import numpy as np
from geometry import local, rgb, spin, unit
from portrait import face_warp

EARRINGS = ("amber", "tide", "lyre", "eclipse")
HEADPIECES = ("palmette", "astrolabe")
# A cheek guard covers the ear.
EAR_CONFLICTS = {"hoops", "studs", "satyr", "veil", "helm", "crest"}
CROWN_CONFLICTS = {
    "straw",
    "veil",
    "helm",
    "crest",
    "scarf",
    "cap",
    "brim",
    "wings",
    "diadem",
    "headband",
    "laurel",
    "crown",
    "horns",
    "serpents",
    "feathers",
    "rosette",
}
GOLD = "ffca67"
LIGHT = "fff0af"


def compatible(recipe, jewel):
    details = set(recipe.get("details", ()))
    if jewel in EARRINGS:
        return details.isdisjoint(EAR_CONFLICTS)
    if jewel in HEADPIECES:
        return recipe.get("hair") not in ("bald", "tonsure") and details.isdisjoint(
            CROWN_CONFLICTS
        )
    return jewel is None


def _rosette(n, inset=1):
    a = np.arange(n) * (2 * pi / n) + pi / 2
    return (
        np.column_stack([np.cos(a), np.sin(a)])
        * np.where(np.arange(n) % 2, inset, 1)[:, None]
    )


def _cut(trim, center, size, outline, color, turn=0):
    """Cut a stone or a ridged gold leaf. Split normals at the facet edges."""
    ring = np.column_stack([outline, np.zeros(len(outline))])
    tip = np.broadcast_to([0, 0, 1], ring.shape)
    around = np.roll(ring, -1, axis=0)
    front = np.stack([ring, around, tip], axis=1)
    back = np.stack([around, ring, -tip], axis=1)
    triangles = (np.concatenate([front, back]) * size) @ spin(1, turn).T
    a, b, c = triangles.transpose(1, 0, 2)
    normal = unit(np.cross(b - a, c - a))
    ids = np.arange(triangles.size // 3).reshape(-1, 3)
    # Alternate bright and dark facets so small stones read at card scale.
    shade = np.where(np.arange(len(ids)) % 2, 1.14, 0.73)
    trim.add(
        triangles + center,
        np.repeat(normal, 3, axis=0),
        ids,
        rgb(color) * np.repeat(shade, 3)[:, None],
        "Head",
    )


def _earrings(trim, recipe, jewel):
    # Use the same deformation as the skin, including the jaw at the lobes.
    ears = np.array([[-8.05, -4.4, 0.7], [8.05, -4.4, 0.7]])
    face = recipe.get("face", (1, 1))
    if len(face) == 2:
        ears[:, :2] *= face
    else:
        ears = face_warp(recipe)(ears)
    for side, lobe in zip((-1, 1), ears, strict=True):
        turn = 0.9 * side
        out = np.array([sin(turn), 0, cos(turn)])
        pin = lobe + 0.12 * out
        if jewel == "amber":
            _cut(trim, pin, [1.04, 1.04, 0.48], _rosette(16, 0.76), GOLD, turn)
            _cut(
                trim, pin + out * 0.41, [0.64, 0.64, 0.54], _rosette(8), "f47416", turn
            )
            continue
        _cut(trim, pin, [0.65, 0.65, 0.55], _rosette(8), GOLD, turn)
        hook = pin + [side * 0.43, -1.32, 0.25]
        trim.cord([pin, hook], 0.16, LIGHT, n=5)
        if jewel == "tide":
            # The upper point of the pear carries the bail.
            pear = np.array(
                [
                    [0, 1.24],
                    [-0.68, 0.38],
                    [-1, -0.17],
                    [-0.78, -0.75],
                    [0, -1],
                    [0.78, -0.75],
                    [1, -0.17],
                    [0.68, 0.38],
                ]
            )
            center = hook + [0, -1.51, 0]
            _cut(trim, center, [1.13, 1.47, 0.52], pear, GOLD, turn)
            _cut(trim, center + 0.35 * out, [0.88, 1.17, 0.76], pear, "1cdecc", turn)
            trim.bead(hook, [0.32] * 3, LIGHT, n=5)
        elif jewel == "lyre":
            for s in (-1, 1):
                trim.cord(
                    hook
                    + [
                        [0, 0, 0],
                        [s * 1.14, 0, 0],
                        [s * 1.24, -1.52, 0],
                        [s * 0.82, -2.32, 0],
                        [0, -2.58, 0],
                    ],
                    [0.16, 0.25, 0.22, 0.38, 0.34],
                    GOLD,
                    n=5,
                )
                _cut(
                    trim,
                    hook + [s * 1.14, 0.17, 0],
                    [0.41, 0.55, 0.36],
                    _rosette(4),
                    LIGHT,
                )
            for x in (-0.52, 0, 0.52):
                trim.cord(hook + [[x, 0, 0], [x, -2.54, 0]], 0.077, LIGHT, n=4)
            _cut(
                trim, hook + [0, -2.62, 0.18], [0.58, 0.8, 0.55], _rosette(6), "dd2545"
            )
        else:
            # A tiny star hangs in the negative space between crescent tips.
            angle = np.linspace(-0.20, pi + 0.20, 15)
            center = hook + [0, -1.52, 0]
            path = np.column_stack(
                [
                    1.35 * np.cos(angle),
                    -1.36 * np.sin(angle),
                    0 * angle,
                ]
            )
            trim.cord(
                center + path, 0.055 + 0.41 * np.sin(np.linspace(0, pi, 15)), GOLD, n=5
            )
            _cut(trim, center, [1.42, 1.69, 0.45], _rosette(8, 0.34), LIGHT)
            _cut(trim, center + [0, 0, 0.35], [0.54, 0.7, 0.48], _rosette(4), "448bf8")


def _hairline(trim, recipe):
    """Fit against the outer locks already built, or Vale's authored hair."""
    w, h = recipe.get("face", (1, 1))[:2]
    parts = [p for p, _, _, _, bone in trim.parts if bone == "Head"]
    points = local(np.concatenate(parts)) if parts else np.empty((0, 3))
    x, y, z = (points / [w, h, 1]).T

    def fit(a, level):
        # A tangent plane alone would pick up the high crown. Constrain it to
        # locks near this pin to follow uneven fringes and swept side parts.
        across = x * cos(a) - z * sin(a)
        support = x * sin(a) + z * cos(a) - 0.32 * (across**2 + (y - level) ** 2)
        base = 9.72 if parts else 11.24 + 0.68 * abs(sin(2 * a))
        radius = max(base, support.max(initial=0) + 0.32)
        return np.array([w * radius * sin(a), level * h, radius * cos(a)])

    return fit


def _astrolabe(trim, fit):
    # Two fine arcs suspend a gilded eight-point star in its own orbit.
    a = np.linspace(-1.6, 1.6, 21)
    lower, upper = [], []
    for angle in a:
        drop = (1 - abs(angle) / 1.6) ** 2
        sink = 1 - 0.1 * (angle / 1.6) ** 8
        lower.append(fit(angle, 6.7 - 2.13 * drop) * [sink, 1, sink])
        upper.append(fit(angle, 6.7 + 0.13 * drop) * [sink, 1, sink])
    center = (lower[10] + upper[10]) / 2
    center[2] = max(lower[10][2], upper[10][2], fit(0, 5.72)[2])
    lower[10][2] = upper[10][2] = center[2]
    trim.cord(lower, 0.19, GOLD, n=5)
    trim.cord(upper, 0.14, LIGHT, n=4)
    trim.loop(center + [0, 0, 0.29], [1.86, 1.86], 0.17, GOLD, steps=12, n=4)
    star = _rosette(16, 0.29)
    star[2::4] *= 0.72
    _cut(trim, center + [0, 0, 0.42], [2.71, 2.84, 0.58], star, LIGHT)
    _cut(trim, center + [0, 0, 0.97], [0.92, 1.12, 0.73], _rosette(8), "5c74ff")
    for i in (4, -5):
        _cut(trim, lower[i], [0.63, 1.06, 0.48], _rosette(8, 0.51), LIGHT, a[i])


def _palmette(trim, fit):
    # A temple comb with seven fluted blades, turquoise inlay and pearl tips.
    angle = -0.92
    front = np.array([sin(angle), 0, cos(angle)])
    base = fit(angle, 4.18)
    base += front * max(0, np.dot(fit(angle, 6.27) - base, front))
    trim.cord([base - 2.5 * front, base], 0.26, GOLD, n=5)
    for i in range(-3, 4):
        theta = i * 0.39
        reach = 2.42 - abs(i) * 0.28
        direction = np.array([sin(theta), cos(theta), 0]) @ spin(1, angle).T
        center = base + direction * reach
        blade = _rosette(4) * [0.63, reach]
        blade = blade @ spin(2, theta)[:2, :2]
        _cut(trim, center, [1, 1, 0.32], blade, LIGHT if i % 2 else GOLD, angle)
        _cut(
            trim,
            center + direction * (reach - 0.12),
            [0.29] * 3,
            _rosette(6),
            "fefbef",
            angle,
        )
    _cut(trim, base, [1.54, 1.34, 0.69], _rosette(16, 0.80), GOLD, angle)
    _cut(trim, base + 0.55 * front, [1.01, 0.91, 0.65], _rosette(8), "11c9be", angle)
    for i in (-1, 0, 1):
        tip = base + np.array([0.87 * i, -2.85 + abs(i), 0.15]) @ spin(1, angle).T
        trim.cord([base, tip], 0.14, LIGHT, n=4)
        _cut(trim, tip, [0.43, 0.64, 0.35], _rosette(6), "fff2d6", angle)


def adorn(trim, recipe):
    jewel = recipe.get("jewel") if recipe else None
    if jewel is None:
        return
    if jewel not in EARRINGS + HEADPIECES:
        raise ValueError(f"Unknown jewel {jewel}")
    if not compatible(recipe, jewel):
        return
    if jewel in EARRINGS:
        _earrings(trim, recipe, jewel)
    elif jewel == "astrolabe":
        _astrolabe(trim, _hairline(trim, recipe))
    else:
        _palmette(trim, _hairline(trim, recipe))
