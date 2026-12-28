"""Skinning for the shared garments. Positions are in glTF metres."""

import numpy as np
from spikes import settings


def drape(joints, p):
    """Anchor the waist, follow the stride and lift the back over a bent knee."""
    x, y, z = p.T
    left = np.clip((x + 0.076) / 0.146, 0, 1)
    legs = np.clip((1.065 - y) / 0.19, 0, 1)
    shin = 0.65 * np.clip((0.76 - y) / 0.18, 0, 1) * np.clip((0.02 - z) / 0.19, 0, 1)
    # The hips and shins never overlap. Reuse the last two influences at the hem.
    thigh = legs - shin
    weights = np.column_stack(
        [thigh * left, thigh * (1 - left), 1 - legs + shin * left, shin * (1 - left)]
    )
    ids = np.tile(
        [joints.index(name) for name in ("Thigh.L", "Thigh.R", "Hips", "Shin.R")],
        (len(p), 1),
    )
    ids[shin > 0, 2] = joints.index("Shin.L")
    return np.where(weights > 0, ids, 0), weights


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


KNEES = {"L": [0.14, 0.59, -0.003], "R": [-0.086, 0.59, 0.045]}
SOLES = {"L": [0.178, 0, -0.024], "R": [-0.09, 0, 0.024]}


def hang(pattern, bones, weights, points, recipe, skirts, capes):
    """Drop the cloth from the knees and hips instead of swinging it stiffly."""
    fitted = recipe["cut"] == "apron"
    if "school" in recipe or not (fitted or recipe.get("greek")):
        return
    index, hips = pattern.joints.index, pattern.joints.index("Hips")
    legs = [("Apron." if fitted else "") + "Thigh." + side for side in "LR"]
    thighs = [index(name) for name in legs]
    knees = [_child(pattern, "Hang." + side, hips, KNEES[side]) for side in "LR"]
    extra = {
        "hips": hips,
        "knees": [[j, t, *KNEES[side]] for j, t, side in zip(knees, thighs, "LR")],
        "soles": [[index("Foot." + side), *SOLES[side]] for side in "LR"],
    }
    if not fitted:
        extra["long"] = recipe["cut"] == "peplos" or bool(recipe.get("gown"))
        back = _child(pattern, "Hang.Back", hips, [-0.01, 1, 0])
        extra["back"] = [[back, -0.01, 1, 0]]
    if capes:
        cloak = _child(pattern, "Hang.Cape", hips, [-0.01, 1, 0])
        extra["back"].append([cloak, -0.01, 1, 0])
    count = len(pattern.joints)

    def settle(where, change):
        full = np.zeros((len(points[where]), count))
        rows = np.arange(len(full))[:, None]
        np.add.at(full, (rows, bones[where]), weights[where])
        change(full, *points[where].T)
        ids = np.sort(np.argsort(-full, axis=1, kind="stable")[:, :4], axis=1)
        for slot, thigh in enumerate(thighs):
            row, at = np.nonzero(ids == thigh)
            ids[row, at], ids[row, slot] = ids[row, slot], thigh
        best = np.take_along_axis(full, ids, 1)
        best /= best.sum(1, keepdims=True)
        bones[where] = np.where(best > 0, ids, 0)
        weights[where] = best

    def skirt(full, x, y, z):
        low = smooth(0.76, 0.5, y)
        if fitted:
            low = low * smooth(0.02, 0.1, z)
        else:
            left, legs = np.clip((x + 0.076) / 0.146, 0, 1), np.clip((1.065 - y) / 0.19, 0, 1)
            front = legs * smooth(-0.16, 0.08, z)
            full[:] = 0
            full[:, hips] = 1 - legs
            full[:, back] = legs - front
            full[:, thighs[0]], full[:, thighs[1]] = front * left, front * (1 - left)
        for knee, thigh in zip(knees, thighs):
            full[:, knee] = full[:, thigh] * low
            full[:, thigh] *= 1 - low

    def cape(full, x, y, z):
        fall = smooth(1.22, 0.92, y)
        full[:] = 0
        full[:, index("Chest")], full[:, cloak] = 1 - fall, fall

    for where in skirts:
        settle(where, skirt)
    for where in capes:
        settle(where, cape)
    pattern.doc["skins"][0].setdefault("extras", {})["hang"] = extra


def _child(pattern, name, parent, anchor):
    """An identity child in skin space stays fitted in ordinary glTF viewers."""
    doc = pattern.doc
    skin = doc["skins"][0]
    accessor = pattern.access[skin["inverseBindMatrices"]]
    inverse = pattern.array(accessor, "<f", 16)
    bind = inverse[parent].reshape(4, 4).T.copy()
    translation = bind[:3, :3] @ anchor + bind[:3, 3]
    bind[:3, 3] -= translation
    node = len(doc["nodes"])
    doc["nodes"][skin["joints"][parent]].setdefault("children", []).append(node)
    doc["nodes"].append(
        {"name": name, "translation": translation.tolist(), "rotation": [0, 0, 0, 1]}
    )
    skin["joints"].append(node)
    pattern.joints.append(name)
    accessor["count"] += 1
    pattern.replace(accessor, np.vstack((inverse, bind.T.reshape(1, 16))))
    return len(pattern.joints) - 1


def _path(part):
    """Recover the centres of the rings of a swept cord."""
    points, _, _, faces, _ = part
    return points.reshape(-1, faces[0, 2], 3).mean(axis=1)


def bind_loose(pattern, parts, hair_loose, recipe, garment_loose):
    """Attach loose parts after panel compaction, preserving their vertex order."""
    groups = {}
    for i, tag in hair_loose + garment_loose["loose"]:
        groups.setdefault(tag, []).append(i)
    attrs = pattern.mesh["primitives"][0]["attributes"]
    bones = pattern.array(pattern.access[attrs["JOINTS_0"]], "B", 4).copy()
    weights = pattern.array(pattern.access[attrs["WEIGHTS_0"]], "<f", 4).copy()
    offsets = len(bones) - np.cumsum([len(part[0]) for part in parts][::-1])[::-1]
    index = pattern.joints.index
    motions = []

    def spring(tag, parent, a, b, swing, collider, radius, joint=None):
        # Collision endpoints are in rest space. The renderer follows their bone.
        if joint is None:
            joint = _child(pattern, tag, parent, np.asarray(a))
        motions.append(
            {
                "joint": joint,
                "parent": parent,
                "start": np.round(a, 5).tolist(),
                "end": np.round(b, 5).tolist(),
                "swing": swing,
                "collider": [index(collider[0]), *collider[1:]],
                "radius": radius,
            }
        )
        return joint

    def weight(i, chain, u):
        sl = slice(offsets[i], offsets[i] + len(parts[i][0]))
        amount = np.clip(np.broadcast_to(u, len(parts[i][0])), 0, 1) * (len(chain) - 1)
        influence = np.maximum(0, 1 - np.abs(amount[:, None] - np.arange(len(chain))))
        n = len(chain)
        bones[sl] = 0
        weights[sl] = 0
        bones[sl, :n] = np.where(influence > 0, chain, 0)
        weights[sl, :n] = influence

    chest = ("Chest", [-0.06, 1.43, 0], [-0.04, 1.18, 0], 0.116)
    shoulder = ("Chest", [-0.21, 1.39, 0], [0.09, 1.4, 0], 0.088)
    for tag, indices in groups.items():
        first = indices[0]
        if tag == "tail":
            # Keep the knot and tie on Head. The curls swing as one tied bundle.
            strands = indices[2:]
            path = np.mean([_path(parts[i]) for i in strands], axis=0)
            parent = index("Head")
            mid = len(path) // 2
            middle = spring("Queue", parent, path[0], path[mid], 0.19, shoulder, 0.036)
            tip = spring("QueueTip", middle, path[mid], path[-1], 0.26, chest, 0.035)
            for i in strands:
                sides = parts[i][3][0, 2]
                weight(
                    i,
                    [parent, middle, tip],
                    np.repeat(np.linspace(0, 1, len(path)), sides),
                )
        elif tag == "braid":
            # Blend the root from Head to Chest. Only the dangling end has inertia.
            parent = index("Chest")
            tip = spring(
                "Plait",
                parent,
                [-0.16, 1.39, 0.13],
                [-0.18, 1.12, 0.16],
                0.14,
                chest,
                0.033,
            )
            for i in indices:
                y = parts[i][0][:, 1]
                u = np.interp(y, [1.19, 1.39, 1.46, 1.56], [1, 0.5, 0.5, 0])
                weight(i, [index("Head"), parent, tip], u)
        elif tag.startswith("Spikes"):
            # One stiff spring a side. Each blade bends from where it leaves the scalp.
            parent = index("Head")
            paths = np.array([_path(parts[i]) for i in indices])
            steps = paths.shape[1]
            joint = spring(tag, parent, paths[:, steps // 3].mean(0), paths[:, -1].mean(0),
                           0.16 * settings(recipe)["sway"], shoulder, 0.03)
            bend = 0.92 * np.clip(np.linspace(-0.5, 1, steps), 0, 1) ** 1.3
            for i in indices:
                weight(i, [parent, joint], np.repeat(bend, parts[i][3][0, 2]))
        else:
            path = _path(parts[first])
            sides = parts[first][3][0, 2]
            if tag.startswith("Scarf"):
                parent = index("Chest")
                mid = len(path) // 2
                joint = spring(tag, parent, path[0], path[mid], 0.16, shoulder, 0.037)
                end = spring(
                    tag + ".Tip", joint, path[mid], path[-1], 0.24, shoulder, 0.023
                )
                chain = [parent, joint, end]
            else:
                sash = tag.startswith("Sash")
                parent = index("Hips" if sash else "Chest")
                collider = (
                    ("Thigh.L", [0.06, 0.98, 0], [0.14, 0.59, 0], 0.092)
                    if sash
                    else chest
                )
                joint = spring(
                    tag,
                    parent,
                    path[0],
                    path[-1],
                    0.17 if sash else 0.10,
                    collider,
                    0.019,
                )
                chain = [parent, joint]
            weight(first, chain, np.repeat(np.linspace(0, 1, len(path)), sides))
            for i in indices[1:]:
                weight(i, chain, 1)

    if recipe["cut"] == "tails":
        # Coat joints already have authored motion. Add a small residual swing.
        for side, x in [("L", 0.13), ("R", -0.17)]:
            joint = index("Coat." + side)
            thigh = ("Thigh." + side, [x, 0.96, 0], [x, 0.59, 0], 0.09)
            spring(
                "Coat." + side,
                joint,
                [x, 1.08, -0.01],
                [x, 0.55, -0.19],
                0.07,
                thigh,
                0.024,
                joint,
            )
    if garment_loose["apron"]:
        # Preserve the legs' original transforms. Only the apron (including
        # piping and pocket) can fan over the knees during a crouch.
        controls = []
        for side in ("L", "R"):
            for limb in ("Thigh", "Shin"):
                name = limb + "." + side
                parent = index(name)
                joint = _child(pattern, "Apron." + name, parent, [0, 0, 0])
                controls.append(
                    {"joint": joint, "parent": parent, "side": 1 if side == "L" else -1}
                )
                for i, part in enumerate(parts):
                    if part[4] == "Drape":
                        region = bones[offsets[i] : offsets[i] + len(part[0])]
                        region[region == parent] = joint
        if "school" not in recipe:
            pattern.doc["skins"][0].setdefault("extras", {})["apronFit"] = {
                "hips": index("Hips"),
                "controls": controls,
            }
    points = pattern.array(pattern.access[attrs["POSITION"]], "<f", 3)
    span = [slice(o, o + len(part[0])) for o, part in zip(offsets, parts)]
    hang(
        pattern,
        bones,
        weights,
        points,
        recipe,
        [span[i] for i, part in enumerate(parts) if part[4] == "Drape"],
        [span[i] for i in garment_loose.get("cape", ())],
    )
    if motions or garment_loose["apron"] or "hang" in pattern.doc["skins"][0].get("extras", {}):
        pattern.replace(pattern.access[attrs["JOINTS_0"]], bones)
        pattern.replace(pattern.access[attrs["WEIGHTS_0"]], weights)
        pattern.doc["skins"][0].setdefault("extras", {})["secondary"] = motions
