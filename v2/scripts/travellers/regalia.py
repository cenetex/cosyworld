"""Head-bound jewellery in portrait-local centimetres."""

from math import cos, pi, sin

import numpy as np
from geometry import rgb, spin, unit
from portrait import face_warp

EARRINGS = ("amber", "tide", "lyre", "eclipse")
HEADPIECES = ("palmette", "astrolabe")
EAR_CONFLICTS = {"hoops", "studs", "satyr", "veil"}
CROWN_CONFLICTS = {
    "straw", "veil", "helm", "crest", "scarf", "cap", "brim", "wings",
    "diadem", "headband", "laurel", "crown", "horns", "serpents", "feathers", "rosette",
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
    return np.column_stack([np.cos(a), np.sin(a)]) * np.where(
        np.arange(n) % 2, inset, 1
    )[:, None]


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
    ears = np.array([[-8.95, -4.06, 3.22], [8.95, -4.06, 3.22]])
    if len(recipe["face"]) == 2:
        ears[:, :2] *= recipe["face"]
    else:
        ears = face_warp(recipe)(ears)
    for side, lobe in zip((-1, 1), ears, strict=True):
        turn = 0.44 * side
        out = np.array([sin(turn), 0, cos(turn)])
        pin = lobe + 0.12 * out
        if jewel == "amber":
            _cut(trim, pin, [1.04, 1.04, 0.48], _rosette(16, 0.76), GOLD, turn)
            _cut(trim, pin + out * 0.41, [0.64, 0.64, 0.54], _rosette(8), "f47416", turn)
            continue
        _cut(trim, pin, [0.65, 0.65, 0.55], _rosette(8), GOLD, turn)
        hook = pin + [side * 0.43, -1.32, 0.25]
        trim.cord([pin, hook], 0.16, LIGHT, n=5)
        if jewel == "tide":
            # The upper point of the pear carries the bail.
            pear = np.array([
                [0, 1.24], [-0.68, 0.38], [-1, -0.17], [-0.78, -0.75],
                [0, -1], [0.78, -0.75], [1, -0.17], [0.68, 0.38],
            ])
            center = hook + [0, -1.51, 0]
            _cut(trim, center, [1.13, 1.47, 0.52], pear, GOLD, turn)
            _cut(trim, center + 0.35 * out, [0.88, 1.17, 0.76], pear, "1cdecc", turn)
            trim.bead(hook, [0.32] * 3, LIGHT, n=5)
        elif jewel == "lyre":
            for s in (-1, 1):
                trim.cord(
                    hook + [[0, 0, 0], [s * 1.14, 0, 0], [s * 1.24, -1.52, 0],
                            [s * 0.82, -2.32, 0], [0, -2.58, 0]],
                    [0.16, 0.25, 0.22, 0.38, 0.34], GOLD, n=5,
                )
                _cut(trim, hook + [s * 1.14, 0.17, 0], [0.41, 0.55, 0.36], _rosette(4), LIGHT)
            for x in (-0.52, 0, 0.52):
                trim.cord(hook + [[x, 0, 0], [x, -2.54, 0]], 0.077, LIGHT, n=4)
            _cut(trim, hook + [0, -2.62, 0.18], [0.58, 0.8, 0.55], _rosette(6), "dd2545")
        else:
            # A tiny star hangs in the negative space between crescent tips.
            angle = np.linspace(-0.20, pi + 0.20, 15)
            center = hook + [0, -1.52, 0]
            path = np.column_stack([
                1.35 * np.cos(angle), -1.36 * np.sin(angle), 0 * angle,
            ])
            trim.cord(center + path, 0.055 + 0.41 * np.sin(np.linspace(0, pi, 15)), GOLD, n=5)
            _cut(trim, center, [1.42, 1.69, 0.45], _rosette(8, 0.34), LIGHT)
            _cut(trim, center + [0, 0, 0.35], [0.54, 0.7, 0.48], _rosette(4), "448bf8")


def adorn(trim, recipe):
    jewel = recipe.get("jewel") if recipe else None
    if jewel is None:
        return
    if jewel not in EARRINGS + HEADPIECES:
        raise ValueError(f"Unknown jewel {jewel}")
    if compatible(recipe, jewel) and jewel in EARRINGS:
        _earrings(trim, recipe, jewel)
