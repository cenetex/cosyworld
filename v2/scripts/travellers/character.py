"""Who a face belongs to: its frame, its years and the mouth it rests with."""

import numpy as np
from face_shapes import MOUTHS

# How far a frame leaves the soft neutral head.
FRAMES = {"man": 1.0, "lad": 0.45, "woman": 0.0, "girl": 0.0}
# Rest mouth: corner lift on each side, inner brow lift, and how much of the
# upturned corners drawn into the lip shape to take back.
MOODS = {
    "smile": (0.08, 0.08, 0.04, 0),
    "warm": (0.0, 0.0, 0.0, 0.4),
    "calm": (-0.18, -0.18, 0.0, 0.9),
    "wry": (-0.26, 0.12, -0.03, 0.7),
    "stern": (-0.36, -0.36, -0.24, 1),
    "sad": (-0.34, -0.34, 0.26, 1),
    "grim": (-0.42, -0.42, -0.32, 1),
}
LASHES = slice(3163, 3212), slice(3766, 3815)
FLICKS = slice(3269, 3303), slice(3872, 3906)
BROWS = slice(3303, 3384), slice(3906, 3987)
CREASES = slice(3231, 3250), slice(3834, 3853)
# Lower edge of the open upper lash, and the middle of the brow.
LASH_LINE = [1.6, 2.1, 2.7, 3.0, 3.5, 4.5, 4.7, 5.1, 5.35, 5.8], [-0.35, 0.1, 0.63, 0.75, 0.97, 0.97, 0.87, 0.62, 0.32, 0.4]
BROW_LINE = [1.4, 2, 2.7, 3.5, 4.2, 4.9, 5.5, 6.4], [2.85, 3.05, 3.1, 3.2, 3.2, 3.0, 2.75, 2.3]
# Half height of a clean brow, from a soft inner end to a thin tail.
BROW_SHAPE = [1.25, 1.6, 2.1, 2.8, 3.7, 4.6, 5.4, 6.4], [0.13, 0.2, 0.3, 0.37, 0.38, 0.28, 0.15, 0.02]


def bell(x, width):
    return np.exp(-((x / width) ** 2))


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def traits(recipe):
    """Amounts for each feature. A recipe's own shape adds to them."""
    frame = recipe.get("frame")
    if frame is None:
        return None
    m = FRAMES[frame]
    old = {"old": 1.0, "mature": 0.4}.get(recipe.get("age"), 0)
    head, nose = recipe["headFamily"], recipe["noseShape"]
    soft = 1 - m
    grown = m == 0 and frame == "woman"
    t = {
        "long": 0.6 * m + {"diamond": 0.5, "round": -0.35, "heart": 0, "square": 0.1}[head],
        "jaw": 0.42 * m + soft * {"diamond": -0.2, "round": 0.1, "heart": -0.15, "square": 0.38}[head],
        "chin": 0.6 * m + soft * {"diamond": -0.1, "round": 0.1, "heart": -0.4, "square": 0.3}[head],
        "ridge": 0.9 * m + 0.15 * old,
        "drop": 0.46 * m,
        "flat": 0.7 * m,
        "thick": 0.4 * m,
        "nose": 0.55 * m + 0.35 * old + (0.12 if grown else 0)
        + {"long": 0.45, "straight": 0.15, "low": 0, "upturned": -0.2}[nose],
        "bridge": 0.8 * m + 0.1 * old
        + {"long": 0.2, "straight": 0.35, "low": -0.1, "upturned": 0}[nose],
        "wide": 0.12 * m + (0.25 if nose == "low" else 0),
        "eye": 0.14 * m * (1 - 0.8 * old),
        "tilt": 0.3 * m + 0.12 * old + soft * {"winged": 0.22, "almond": 0.05, "open": 0, "hooded": -0.1}[recipe["eyeShape"]],
        "lash": m,
        # Full lips part too far at rest.
        "part": 0.5 if recipe["mouthShape"] == "full" else 0,
        "flank": 0.3 + 0.12 * m + 0.1 * old,
        "temple": 0.24 * max(0.6, m) * (1 - 0.35 * old),
        "bone": {"diamond": 0.45, "heart": 0.2, "round": 0.25}.get(head, 0) + 0.2 * old,
        "hollow": 0.2 * m + 0.7 * old,
        "jowl": 0.45 * old,
        "lips": -0.22 * m - 0.28 * old
        + soft * {"full": 0.06, "bow": 0.05, "wide": 0, "small": -0.15}[recipe["mouthShape"]],
    }
    for key, value in recipe.get("shape", {}).items():
        t[key] += value
    if "heavybrow" in recipe.get("details", ()):
        # The bushy brows laid over these keep their own line.
        t.update(drop=0, flat=0, thick=0)
    right, left, brow, level = MOODS[recipe.get("mood", "warm")]
    lift = level * 1.2 * max(0, MOUTHS[recipe["mouthShape"]][1]) * (recipe.get("relief") or 1)
    t["mood"] = max(-0.6, right - lift), max(-0.6, left - lift), brow
    return t


def feather(q, ids, t):
    """Thin the lash and square the brow before the head takes its shape."""
    if t is None:
        return q
    q = q.copy()
    side, sign = abs(q[:, 0]), np.sign(q[:, 0])
    if t["lash"]:
        for part in LASHES:
            i = (ids >= part.start) & (ids < part.stop)
            line = np.interp(side[i], *LASH_LINE)
            q[i, 1] -= 0.62 * t["lash"] * np.maximum(0, q[i, 1] - line - 0.04)
            q[i, 0] -= sign[i] * 0.75 * t["lash"] * np.maximum(0, side[i] - 5.0)
        for part in FLICKS:
            q[(ids >= part.start) & (ids < part.stop), 2] -= 1.5 * min(1, 2 * t["lash"])
    for part in BROWS:
        i = (ids >= part.start) & (ids < part.stop)
        middle = np.interp(side[i], *BROW_LINE)
        level = 2.5 + 0.13 * side[i]
        inner = t["mood"][2] * ease(4.2, 1.6, side[i])
        # Hold a fuller brow to one clean shape, with its loose inner hairs laid in.
        clean = min(1, 2.5 * t["lash"])
        limit = np.interp(side[i], *BROW_SHAPE)
        hairs = ids[i] >= part.start + 49
        offset = q[i, 1] - middle
        held = np.clip(offset, -limit, limit)
        held = (held + 0.12 * (offset - held)) * np.where(hairs, 0.6, 1)
        offset += clean * (held - offset)
        q[i, 2] -= 0.3 * clean * hairs
        y = middle + (1 + t["thick"]) * offset + t["flat"] * (level - middle) - t["drop"] + inner
        # Ride over the fuller skin nearer the eye and the nose bridge.
        moved = np.minimum(1, 2 * abs(y - q[i, 1]))
        q[i, 2] += (0.1 + 0.12 * ease(3, 1.6, side[i])) * moved
        q[i, 1] = y
    return q


def character(q, t):
    """Move the shaped head by the traits, measured on the neutral face."""
    x, y, z = q.T
    side, sign = abs(x), np.sign(x)
    front = ease(1.5, 5, z)
    dx, dy, dz = np.zeros((3, len(q)))

    dy -= t["long"] * ease(-1.5, -9, y) * ease(-4, 2, z)
    # A broad jaw runs up into the cheek without a waist between them.
    rise = ease(-1.6, -5, y)
    square = ease(-9.8, -7.4, y) * rise * ease(2.4, 5, side) * ease(-3, 1.5, z)
    dx += (t["jaw"] + 0.2 * t["jowl"]) * square
    dx += 0.5 * t["chin"] * bell(y + 9.4, 1.5) * bell(side - 2.4, 1.5) * front
    dz += 0.3 * t["chin"] * bell(y + 9.2, 1.6) * bell(x, 2.4) * front

    brow = bell(y - 2.7, 1.25) * bell(side - 2.2, 2.4) * front
    dz += 0.5 * t["ridge"] * brow
    # Spread the bridge into the cheek, so its far side is not hidden at three quarters.
    bridge = ease(3.3, 0, side) * ease(3.4, 1.6, y) * ease(-3.2, 0.4, y) * front
    dz += 0.6 * t["bridge"] * bridge
    dz += t["flank"] * bell(side - 1.9, 1.1) * bell(y + 1.0, 1.4) * front
    tip = bell(y + 3, 1.6) * bell(x, 1.9) * front
    dy -= 0.75 * t["nose"] * tip
    dz += 0.35 * t["nose"] * bell(y + 2.7, 1.2) * bell(x, 1.2) * front
    dx += t["wide"] * bell(y + 3, 1.1) * bell(side - 1.1, 0.9) * front

    # Scale the whole eye about its centre, easing out over the skin.
    away = np.hypot((side - 3.5) / 3.2, (y - 0.1) / 2.6)
    eye = ease(1.18, 0.74, away) * front
    # Keep skin beyond the far eye when the brow and nose come forward.
    dx += t["temple"] * bell(y + 0.6, 2.4) * bell(side - 6.1, 0.75) * ease(1, 4, z)
    dx -= 0.75 * t["eye"] * (side - 3.5) * eye
    dy -= 1.15 * t["eye"] * (y - 0.1) * eye
    dy += 0.5 * t["tilt"] * np.clip(side - 3, -2, 3) * eye

    bone = bell(y + 2.4, 1.5) * bell(side - 5.6, 1.9) * front
    dx += 0.5 * t["bone"] * bone
    dz += 0.5 * t["bone"] * bone
    # Sink the cheek inside the outline, so the far side still runs clean.
    hollow = bell(y + 4.8, 1.5) * bell(side - 4, 1.3) * front
    dz -= 0.45 * t["hollow"] * hollow
    jowl = bell(y + 7.7, 1.2) * bell(side - 3.9, 1.5) * front
    dx += 0.25 * t["jowl"] * jowl
    dy -= 0.5 * t["jowl"] * jowl

    lips = bell(y + 5.6, 1.4) * bell(x, 3) * front
    # Fill the lips outward from the seam, which stays closed.
    dy += t["lips"] * (y + 5.45) * ease(0.1, 0.7, abs(y + 5.45)) * lips
    gap = y + 5.9
    dy -= t["part"] * np.clip(gap, -0.5, 0.5) * ease(2.2, 0.9, abs(gap)) * bell(x, 1.7) * front
    right, left, _ = t["mood"]
    corner = bell(y + 5.45, 1.5) * ease(0.35, 2.1, side) * bell(np.maximum(0, side - 2.1), 1.6) * front
    dy += np.where(x < 0, right, left) * corner
    return np.column_stack([sign * dx, dy, dz])
