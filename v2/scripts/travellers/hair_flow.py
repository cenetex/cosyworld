"""Hair guides in rest mesh coordinates for the opaque traveller shader."""

import numpy as np
from geometry import local, rot, unit
from spikes import BLADES, bundle, settings

TAIL_LOCKS = 14
BRAID_STRANDS = 3
COVERED = {"straw", "helm", "crest", "cap", "brim", "wings", "scarf", "veil"}


def spiky(recipe):
    """Whether the free blades are worn. Hats and coiffures leave no room."""
    return bool(recipe) and recipe["hair"] == "spiky" and not recipe.get("coif") and COVERED.isdisjoint(recipe["details"])


def hair_loose(parts, hair_count, recipe):
    """The loose assembly is emitted last, including its fastener for skinning."""
    style = recipe and recipe["hair"]
    if style in ("queue", "ringlets"):
        size, group = TAIL_LOCKS + 2, "tail"
    elif style == "plait":
        size, group = BRAID_STRANDS + 2, "braid"
    elif spiky(recipe) and settings(recipe)["sway"]:
        size, group = BLADES, "spikes"
    else:
        return []
    if not size <= hair_count <= len(parts):
        raise ValueError(f"Incomplete {group} assembly")
    loose = range(hair_count - size, hair_count)
    if group == "spikes":
        return [(i, bundle(local(parts[i][0]).reshape(-1, parts[i][3][0, 2], 3).mean(1))) for i in loose]
    return [(i, group) for i in loose]


def _locks(body, first, end):
    """Trace Vale's closed locks from their roots, independent of triangle order."""
    positions = body.p[first:end]
    faces = body.faces[(body.faces[:, 0] >= first) & (body.faces[:, 0] < end)]
    faces = faces.astype(int) - first
    # Vale's exporter keeps each lock contiguous and begins at the scalp.
    # A gap between adjacent indices separates locks when no triangle spans it.
    spans = np.zeros(len(positions), int)
    np.add.at(spans, faces.min(1), 1)
    np.add.at(spans, faces.max(1), -1)
    ends = np.flatnonzero(spans.cumsum() == 0) + 1
    starts = np.r_[0, ends[:-1]]
    layers = np.full(len(positions), len(positions))
    layers[starts] = 0
    for _ in range(max(ends - starts)):
        previous = layers.copy()
        np.minimum.at(layers, faces, 1 + layers[faces].min(1, keepdims=True))
        if np.array_equal(previous, layers):
            break
    direction = np.empty_like(positions)
    for start, stop in zip(starts, ends):
        rings = layers[start:stop]
        centers = np.zeros((rings.max() + 1, 3))
        np.add.at(centers, rings, positions[start:stop])
        centers /= np.bincount(rings)[:, None]
        direction[start:stop] = np.gradient(centers, axis=0)[rings]
    return direction


def _paint(rows, direction, normal, strength):
    # Surface projection keeps a highlight tangent to the lock as it turns.
    tangent = direction - (direction * normal).sum(1, keepdims=True) * normal
    parallel = np.linalg.norm(tangent, axis=1) < 1e-7
    n = normal[parallel]
    tangent[parallel] = np.cross(n, np.eye(3)[abs(n).argmin(1)])
    rows[:, :3] = unit(tangent)
    rows[:, 3] = strength


def paint_hair(flow, body, ids, parts, hair_count, recipe, strands=()):
    """Fill XYZ with root-to-tip flow and W with sheen. Leave non-hair at zero."""
    first, end = body.sections["hair"]
    cap = body.sections["cap"][1]
    begin, split, stop = np.searchsorted(ids, [first, cap, end])
    style = recipe and recipe["hair"]
    sheen = {"coils": 0.27, "crop": 0.36, "bob": 0.43, "plait": 0.46}.get(style, 0.73)
    cap_ids = ids[begin:split]
    fall = -rot[:, 1]
    if recipe and recipe.get("stageSculpt"):
        x, y, _ = local(body.p[cap_ids]).T
        part = -1 if recipe.get("hairVariant", 0) % 2 else 1
        sweep = np.outer(np.tanh((x - 1.8 * part) / 2), rot[:, 0]) - rot[:, 2]
        fall = fall + np.clip(y[:, None] / 13, 0, 1) * sweep
    _paint(flow[begin:split], fall, body.normal[cap_ids], 0.24)
    if stop > split:
        directions = _locks(body, cap, ids[stop - 1] + 1)
        used = ids[split:stop]
        _paint(flow[split:stop], directions[used - cap], body.normal[used], sheen)

    loose = hair_loose(parts, hair_count, recipe)
    tie = loose[-2 if style == "plait" else 1][0] if style in ("plait", "queue", "ringlets") else None
    offset = len(ids)
    for i, (points, normal, _, faces, _) in enumerate(parts):
        if (i < hair_count and i != tie) or i in strands:
            # Trim.cord and Trim.lathe start with triangle (0, 1, ring size).
            sides = int(faces[0, 2])
            path = points.reshape(-1, sides, 3).mean(1)
            direction = np.repeat(np.gradient(path, axis=0), sides, axis=0)
            _paint(flow[offset : offset + len(points)], direction, normal, sheen)
        offset += len(points)
