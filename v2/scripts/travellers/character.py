"""Who a face belongs to: its frame, its years and the mouth it rests with."""

import numpy as np
from eyes import BROW, CENTRE, OUTER, along, top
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
    "stern": (-0.36, -0.36, -0.16, 1),
    "sad": (-0.34, -0.34, 0.26, 1),
    "grim": (-0.42, -0.42, -0.22, 1),
}
# How far each lid shape and rest mouth opens the eye.
LIDS = {"open": 0.07, "winged": 0.0, "almond": -0.03, "hooded": -0.08}
SQUINT = {"smile": 0.05, "calm": 0.02, "wry": 0.04, "stern": 0.05, "grim": 0.08}
# Flatness and weight of a grown man's brow, then the weight of a soft one.
RIDGES = {"soft": (0.45, -0.08, -0.05), "low": (0.8, 0.16, 0.1), "lifted": (0.35, -0.25, -0.12), "arched": (0.15, 0.08, 0.04)}
DISCS = slice(2917, 3163), slice(3517, 3706), slice(3706, 3766)
LASHES = slice(3163, 3212), slice(3766, 3815)
BROWS = slice(3303, 3384), slice(3906, 3987)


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
    young = recipe.get("age") == "young"
    head, nose, lids = recipe["headFamily"], recipe["noseShape"], recipe["eyeShape"]
    mood = recipe.get("mood", "warm")
    flat, heavy, light = RIDGES[recipe["browShape"]]
    soft = 1 - 0.7 * m
    grown = m == 0 and frame == "woman"
    t = {
        "long": 0.6 * m + {"diamond": 0.5, "round": -0.35, "heart": 0, "square": 0.1}[head],
        "jaw": 0.42 * m + soft * {"diamond": -0.2, "round": 0.1, "heart": -0.15, "square": 0.38}[head],
        "chin": 0.6 * m + soft * {"diamond": -0.1, "round": 0.1, "heart": -0.4, "square": 0.3}[head],
        "ridge": 0.9 * m + 0.15 * old,
        "drop": 0.46 * m,
        "flat": flat * m,
        "thick": heavy * m + light * (1 - m) - 0.2 * old,
        "nose": 0.55 * m + 0.35 * old + (0.12 if grown else 0)
        + {"long": 0.45, "straight": 0.15, "low": 0.35, "upturned": 0.05}[nose],
        "bridge": 0.8 * m + 0.1 * old
        + {"long": 0.2, "straight": 0.35, "low": -0.1, "upturned": 0}[nose],
        "wide": 0.08 * m + (0.12 if nose == "low" else 0),
        "eye": 0.04 * m + 0.06 * old - 0.03 * young,
        "open": LIDS[lids] - 0.02 * m - SQUINT.get(mood, 0) - (0 if recipe.get("relief") else 0.16 * old),
        "droop": 0.12 * old + (0.08 if lids == "hooded" else 0),
        "mouth": 0,
        "iris": 0.03 * young - 0.04 * m - 0.05 * old,
        "tilt": {"winged": 0.05, "almond": 0.02, "open": -0.02, "hooded": -0.08}[lids],
        "lash": m + 0.6 * (1 - m) * old,
        "flank": 0.3 + 0.1 * m,
        "temple": (0.12 + 0.21 * m) * (1 - 0.1 * old) + 0.12 * (head == "diamond"),
        "bone": {"diamond": 0.28, "heart": 0.2, "round": 0.25}.get(head, 0) + 0.04 * old,
        "hollow": 0.2 * m + 0.42 * old,
        "jowl": 0.3 * old,
        "lips": -0.22 * m - 0.28 * old
        + soft * {"full": 0.06, "bow": 0.05, "wide": 0, "small": -0.15}[recipe["mouthShape"]],
    }
    for key, value in recipe.get("shape", {}).items():
        t[key] += value
    if "heavybrow" in recipe.get("details", ()):
        # The bushy brows laid over these keep their own line.
        t.update(drop=0, flat=0, thick=0)
    # Lids that already rest low close no further than a third of the way.
    rest = 0.5 * (min(recipe["lid"], 1) - 1) - (0.41 if recipe.get("relief") else 0.13) * old
    t["open"] = max(t["open"], 0.08 * m - 0.46 - rest)
    right, left, brow, level = MOODS[mood]
    lift = level * 1.2 * max(0, MOUTHS[recipe["mouthShape"]][1]) * (recipe.get("relief") or 1)
    t["mood"] = max(-0.6, right - lift), max(-0.6, left - lift), brow
    return t


def feather(q, ids, t):
    """Thin the lash and square the brow before the head takes its shape."""
    if t is None:
        return q
    q = q.copy()
    side, sign = abs(q[:, 0]), np.sign(q[:, 0])
    for part in DISCS:
        i = (ids >= part.start) & (ids < part.stop)
        q[i, 0] += t["iris"] * (q[i, 0] - sign[i] * CENTRE[0])
        q[i, 1] += t["iris"] * (q[i, 1] - CENTRE[1])
    for part in LASHES:
        i = (ids >= part.start) & (ids < part.stop)
        line = top(along(side[i])) - 0.05
        # Men keep a plain dark lid line without the wing.
        q[i, 1] -= 0.42 * t["lash"] * np.maximum(0, q[i, 1] - line)
        wing = np.maximum(0, side[i] - OUTER[0])
        q[i, 0] -= sign[i] * 0.72 * t["lash"] * wing
        q[i, 1] -= 0.4 * t["lash"] * wing
    for part in BROWS:
        i = (ids >= part.start) & (ids < part.stop)
        middle = np.interp(side[i], *BROW)
        level = 2.66 + 0.1 * side[i]
        inner = t["mood"][2] * ease(4.4, 1.6, side[i])
        y = middle + (1 + t["thick"]) * (q[i, 1] - middle) + t["flat"] * (level - middle) - t["drop"] + inner
        # Ride over the fuller skin nearer the eye and the nose bridge.
        moved = np.minimum(1, 2 * abs(y - q[i, 1]))
        q[i, 2] += (0.1 + 0.05 * ease(3, 1.6, side[i])) * moved + 0.4 * t["drop"]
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
    dz += 0.6 * t["bridge"] * bridge * (1 - 0.5 * bell(y - 0.3, 1.2) * bell(x, 1))
    dz += t["flank"] * bell(side - 1.9, 1.1) * bell(y + 1.1, 1.25) * front
    tip = bell(y + 3, 1.6) * bell(x, 1.9) * front
    dy -= 0.75 * t["nose"] * tip
    dz += (0.24 + 0.24 * t["nose"]) * bell(y + 2.7, 1.2) * bell(x, 1.2) * front
    dx += t["wide"] * bell(y + 3, 1.1) * bell(side - 1.1, 0.9) * front

    # Scale the whole eye about its centre, easing out over the skin.
    away = np.hypot((side - 3.5) / 3.2, (y - 0.1) / 2.6)
    eye = ease(1.18, 0.74, away) * front
    # Keep skin beyond the far eye when the brow and nose come forward.
    dx += (t["temple"] + 0.3 * t["bone"] + 0.5 * max(0, t["eye"])) * bell(y + 0.4, 2.3) * bell(side - 6.1, 0.75) * ease(1, 4, z)
    dx -= 0.75 * t["eye"] * (side - 3.5) * eye
    dy -= 1.15 * t["eye"] * (y - 0.1) * eye
    # The upper lid does most of the closing. Only the outer corner sinks.
    dy += t["open"] * np.where(y > -0.1, y + 0.1, 0.45 * (y + 0.1)) * eye
    dy -= t["droop"] * ease(3.2, 5.8, side) * eye
    dy += 0.5 * t["tilt"] * np.clip(side - 3, -2, 3) * eye

    bone = bell(y + 2.6, 2.6) * bell(side - 5.4, 2.2) * front
    dx += 0.26 * t["bone"] * bone
    dz += 0.26 * t["bone"] * bone
    # Sink the cheek inside the outline, so the far side still runs clean.
    hollow = bell(y + 4.8, 1.5) * bell(side - 4, 1.3) * front
    dz -= 0.45 * t["hollow"] * hollow
    jowl = bell(y + 7.7, 1.2) * bell(side - 3.9, 1.5) * front
    dx += 0.25 * t["jowl"] * jowl
    dy -= 0.5 * t["jowl"] * jowl

    lips = bell(y + 5.6, 1.4) * bell(x, 3) * front
    # Fill the lips outward from the seam, which stays closed.
    dy += t["lips"] * (y + 5.45) * ease(0.1, 0.7, abs(y + 5.45)) * lips
    dy += t["mouth"] * bell(y + 5.6, 1.7) * ease(4.4, 2.4, side) * front
    right, left, _ = t["mood"]
    corner = bell(y + 5.45, 1.5) * ease(0.35, 2.1, side) * bell(np.maximum(0, side - 2.1), 1.6) * front
    dy += np.where(x < 0, right, left) * corner
    return np.column_stack([sign * dx, dy, dz])
