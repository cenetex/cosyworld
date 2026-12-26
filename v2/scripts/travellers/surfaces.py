"""Encode hair tangents and cloth response as four normalized signed bytes."""

import numpy as np
from hair_flow import paint_hair


def materials(pattern, body, parts, hair_count, recipe, tags):
    # XYZ carries hair flow or cloth data (left and right bend regions, hem).
    # W is positive on hair, negative on fabric and zero on everything else,
    # where Z marks worn metal: positive when worn, negative on a plated body.
    ids = np.unique(body.faces[body.keep[body.faces].all(axis=1)])
    attrs = body.part["attributes"]
    count = pattern.access[attrs["POSITION"]]["count"]
    flow = np.zeros((count, 4), dtype=float)
    if len(ids) + sum(len(part[0]) for part in parts) != count:
        raise ValueError("Material guides must match the compiled vertex order")
    paint_hair(flow, body, ids, parts, hair_count, recipe, tags.get("strand", ()))
    cut = recipe["cut"] if recipe else "coat"
    woven = 0.44 if cut in ("apron", "overalls", "seated") else 1.0
    for slot in (
        "trousers",
        "shirt",
        "waistcoat",
        "coat",
        "lapels",
        "pocket",
        "sleeveR",
        "sleeveL",
        "cuffR",
        "cuffL",
    ):
        a, b = np.searchsorted(ids, body.sections[slot])
        xyz = body.p[ids[a:b]]
        row = flow[a:b]
        row[:, 3] = -(
            0.36 if slot in ("trousers", "shirt", "cuffL", "cuffR") else woven
        )
        if slot.startswith("sleeve"):
            row[:, int(slot.endswith("R"))] = np.exp(
                -(((xyz[:, 1] - 1.175) / 0.132) ** 2)
            )
        if slot == "trousers":
            left = xyz[:, 0] > 0.035
            knee = -np.exp(-(((xyz[:, 1] - 0.535) / 0.14) ** 2))
            row[:, 0] = left * knee
            row[:, 1] = (~left) * knee
        if slot in ("coat", "lapels", "pocket"):
            row[:, 2] = 1
    flow[: len(ids)][body.plate[ids], :] = [0, 0, -1, 0]
    start = len(ids)
    for index, (positions, *_) in enumerate(parts):
        end = start + len(positions)
        if index in tags.get("fabric", {}):
            flow[start:end, 3] = -tags["fabric"][index]
        if index in tags.get("hem", {}):
            flow[start:end, 2] = tags["hem"][index]
        if index in tags.get("metal", ()):
            flow[start:end, 2] = 1
        if index in tags.get("plate", ()):
            flow[start:end] = [0, 0, -1, 0]
        if index in tags.get("apron", ()):
            flow[start:end, 2] = 1
        start = end
    if not np.isfinite(flow).all():
        raise ValueError("Invalid fibre data")
    data = np.rint(np.clip(flow, -1, 1) * 127).astype(np.int8)
    # The master can be rebuilt in place or reused as a labelled pattern.
    if "_FIBER" not in attrs:
        attrs["_FIBER"] = len(pattern.access)
        pattern.access.append({"bufferView": len(pattern.chunks)})
        pattern.chunks.append(b"")
        pattern.doc["bufferViews"].append({"buffer": 0, "target": 34962})
    entry = pattern.access[attrs["_FIBER"]]
    entry.update(componentType=5120, normalized=True, type="VEC4", count=count)
    pattern.replace(entry, data)
