"""Compile rig contacts and a seated propulsion cycle into standard glTF tracks."""

from math import cos, pi, sin

import numpy as np
from geometry import spin, unit

# A loop must return the 34 cm tires and 10 cm casters to their start angles.
# Five rear rotations correspond to seventeen front rotations and ten pushes.
FRAMES = 36
STROKES = 10
TIRE = 0.34
RIM = 0.28
START = -0.41
PUSH = 10 / FRAMES
REACH = {"L": [0.3636, RIM + 0.018], "R": [0.3636, RIM + 0.018]}
PALMS = {"L": [0.432, 1.25, 0.265], "R": [-0.1096, 0.883, 0.2069]}


def clear_hip(pattern):
    upper = pattern.doc["skins"][0]["joints"][pattern.joints.index("UpperArm.R")]
    for clip in pattern.doc["animations"]:
        for channel in clip["channels"]:
            if channel["target"] != {"node": upper, "path": "rotation"}:
                continue
            index = clip["samplers"][channel["sampler"]]["output"]
            keys = pattern.array(pattern.access[index], "<f", 4)
            x, y, z, w = keys.astype(float).T
            angle = np.arctan2(2 * (z * w - x * y), 2 * (x * x + z * z) - 1)
            minimum = 0.55 if clip["name"].startswith("Walk") else 0.48
            delta = np.maximum(minimum - angle, 0) / 2
            c, s = np.cos(delta), np.sin(delta)
            mask = delta > 1e-6
            turned = np.column_stack((c*x + s*y, c*y - s*x, c*z - s*w, c*w + s*z))
            keys[mask] = unit(turned[mask])


def orient(a, b):
    """Rotate one bone axis onto another, preserving its original twist."""
    a, b = unit(a), unit(b)
    u = np.cross(a, b)
    skew = np.cross(u, np.eye(3)).T
    return np.eye(3) + skew + (skew @ skew) / (1 + a @ b)


def quat(m):
    """Convert a proper orthogonal matrix to glTF's xyzw order."""
    a, b, c = m.diagonal()
    v = np.sqrt(
        np.maximum(0, [1 + a - b - c, 1 + b - c - a, 1 + c - a - b, 1 + a + b + c])
    )
    v[:3] *= np.copysign(1, [m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1]])
    return unit(v)


def wheel_nodes(pattern, parts, groups):
    skin = pattern.doc["skins"][0]
    nodes = pattern.doc["nodes"]
    inverse = pattern.access[skin["inverseBindMatrices"]]
    bind = pattern.array(inverse, "<f", 16)
    attr = pattern.mesh["primitives"][0]["attributes"]["JOINTS_0"]
    indices = pattern.array(pattern.access[attr], "B", 4).copy()
    offsets = np.cumsum([0] + [len(p[0]) for p in parts])
    offsets += len(indices) - offsets[-1]
    extra = []
    for side, s in [("L", 1), ("R", -1)]:
        for name, center in [
            ("rear", [s * 0.30, TIRE, 0]),
            ("front", [s * 0.22, 0.10, 0.36]),
        ]:
            key = name + "." + side
            for i in groups[key]:
                indices[offsets[i] : offsets[i + 1], 0] = len(skin["joints"])
            node = "Wheel." + key
            pattern.joints.append(node)
            nodes[skin["joints"][0]].setdefault("children", []).append(len(nodes))
            skin["joints"].append(len(nodes))
            nodes.append({"name": node, "translation": center})
            matrix = np.eye(4)
            matrix[3, :3] = -np.array(center)
            extra.append(matrix.ravel())
    pattern.replace(pattern.access[attr], indices)
    inverse["count"] += len(extra)
    pattern.replace(inverse, np.vstack((bind, extra)).astype("<f"))


def palm_basis(fingers, thumb):
    y = unit(fingers)
    x = unit(np.cross(y, thumb))
    return np.column_stack([x, y, np.cross(x, y)])


def stroke(rest, phase):
    # Match rim velocity at release and recontact. While recovering the hands
    # lift off and follow a short arc outside the wheels.
    u = max(0, (phase - PUSH) / (1 - PUSH))
    recovery = sin(pi * u) ** 2
    angle = START + pi * (
        phase - u * u * (3 - 2 * u) + 1.4 * u * u * (1 - u) * (1 - u) * (2 * u - 1)
    )
    lean = 0.075 + 0.085 * sin(2 * pi * phase - 0.4)
    torso = spin(0, lean) @ spin(2, 0.14)
    pose = {"Chest": torso, "Neck": spin(0, lean * 0.3), "Head": spin(0, -0.02)}
    centers = {key: m[:3, 3] for key, m in rest.items()}
    chest = centers["Chest"] - np.array([0, 0.40, 0])
    for side, s in [("L", 1), ("R", -1)]:
        upper, lower, hand = [
            bone + "." + side for bone in ("UpperArm", "Forearm", "Hand")
        ]
        shoulder = chest + torso @ (centers[upper] - centers["Chest"])
        arm = centers[lower] - centers[upper]
        forearm = centers[hand] - centers[lower]
        # The inner edge of the palm touches the outer surface of the handrim.
        hand_x, hand_radius = REACH[side]
        palm = np.array(
            [
                s * (hand_x + 0.028 * recovery),
                TIRE + hand_radius * cos(angle) + 0.074 * recovery,
                hand_radius * sin(angle),
            ]
        )
        direction = np.array([s * 0.36, -0.9, 0.16])
        offset = PALMS[side] - centers[hand]
        thumb = [0, 1, 0] if s == 1 else [-0.457, 0.229, 0.86]
        pose[hand] = (
            spin(0, angle)
            @ palm_basis(direction, [0, 0, 1])
            @ palm_basis(offset, thumb).T
        )
        wrist = palm - pose[hand] @ offset

        # Analytic two-link IK, with elbows naturally behind the wrists.
        reach = wrist - shoulder
        d = np.linalg.norm(reach)
        if d > np.linalg.norm(arm) + np.linalg.norm(forearm):
            raise ValueError(f"{side} wrist outside reach at {phase}: {d}")
        axis = reach / d
        along = (arm @ arm - forearm @ forearm + d * d) / (2 * d)
        pole = np.array([0.74 * s, 0, -1])
        bend = unit(pole - axis * (pole @ axis))
        elbow = shoulder + along * axis + np.sqrt(arm @ arm - along * along) * bend
        pose[upper] = orient(arm, elbow - shoulder)
        pose[lower] = orient(forearm, wrist - elbow)

        if side == "L":
            # In standalone exports, stow the studio prop on the front rail.
            rotation = pose[hand] @ rest[hand][:3, :3]
            dock = rotation.T @ (np.array([0.22, 0.407, 0.27]) - wrist)
    parents = {"Chest": "Spine", "Neck": "Chest", "Head": "Neck"}
    for side in [".L", ".R"]:
        parents.update(
            {
                "UpperArm" + side: "Chest",
                "Forearm" + side: "UpperArm" + side,
                "Hand" + side: "Forearm" + side,
            }
        )
    tracks = {}
    for joint, parent in parents.items():
        parent_rotation = pose.get(parent, np.eye(3)) @ rest[parent][:3, :3]
        tracks[joint] = quat(parent_rotation.T @ pose[joint] @ rest[joint][:3, :3])
    tracks["LampSocket"] = quat(rotation.T)
    return tracks, dock


def write_track(pattern, values, kind, timing=False):
    raw = np.array(values, dtype="<f")
    if kind == "SCALAR":
        raw = raw.ravel()
    entry = {
        "bufferView": len(pattern.chunks),
        "componentType": 5126,
        "count": len(raw),
        "type": kind,
    }
    if timing:
        entry.update(min=[0.0], max=[float(raw[-1])])
    pattern.doc["bufferViews"].append({"buffer": 0, "byteLength": raw.nbytes})
    pattern.chunks.append(bytearray(raw.tobytes()))
    pattern.access.append(entry)
    return len(pattern.access) - 1


def propulsion(pattern):
    doc = pattern.doc
    skin = doc["skins"][0]
    mats = pattern.array(pattern.access[skin["inverseBindMatrices"]], "<f", 16)
    world = np.linalg.inv(mats.reshape(-1, 4, 4).transpose(0, 2, 1).astype(float))
    rest = dict(zip(pattern.joints, world))
    ids = dict(zip(pattern.joints, skin["joints"]))
    clip = {"name": "Roll", "samplers": [], "channels": [], "extras": {"loop": True}}
    doc["animations"].append(clip)
    cycle = [stroke(rest, i / FRAMES) for i in range(FRAMES)]
    samples = cycle * STROKES + cycle[:1]
    time = write_track(pattern, np.arange(len(samples)) / 24, "SCALAR", True)

    def channel(node, path, values):
        kind = {"rotation": "VEC4", "translation": "VEC3", "weights": "SCALAR"}[path]
        if path == "rotation":
            values = np.asarray(values)
            signs = np.sum(values[1:] * values[:-1], axis=1) < 0
            values[1:] *= np.cumprod(np.where(signs, -1, 1))[:, None]
        output = write_track(pattern, values, kind)
        clip["channels"].append(
            {"sampler": len(clip["samplers"]), "target": {"node": node, "path": path}}
        )
        clip["samplers"].append({"input": time, "output": output})

    for joint in cycle[0][0]:
        channel(ids[joint], "rotation", [row[joint] for row, _ in samples])
    channel(ids["LampSocket"], "translation", [dock for _, dock in samples])
    for name, index in ids.items():
        if name.startswith("Wheel."):
            radius = doc["nodes"][index]["translation"][1]
            angles = pi * np.arange(len(samples)) / FRAMES * TIRE / radius
            channel(index, "rotation", [[sin(a / 2), 0, 0, cos(a / 2)] for a in angles])
    actor = next(i for i, n in enumerate(doc["nodes"]) if n.get("skin") == 0)
    channel(
        actor,
        "weights",
        [[0.42, 0.21, 0.13, 0.2, 0.15, 0.24, 0, 0, 0, 0.45] for _ in samples],
    )


def prepare(pattern, parts, recipe, garment_loose):
    skin = pattern.doc["skins"][0]
    motion = {
        "stride": 0.89,
        "soles": {
            "Foot.L": [0.178, -0.0245, 0.022, 0.098],
            "Foot.R": [-0.09, 0.0245, -0.066, 0.076],
        },
        # Fractions of the walking cycle with both heel and toe planted.
        "stance": {"Foot.L": [3 / 28, 11 / 28], "Foot.R": [17 / 28, 25 / 28]},
        "grip": {
            "socket": "LampSocket",
            "joint": "Hand.L",
            "target": "Grip.L",
            "handleHeight": 0.273,
        },
    }
    if recipe and recipe["cut"] == "seated":
        wheel_nodes(pattern, parts, garment_loose["wheels"])
        propulsion(pattern)
        motion = {
            "stride": pi * TIRE * STROKES,
            "wheelContacts": [0.30, 0, 0, 0.22, 0, 0.36, -0.30, 0, 0, -0.22, 0, 0.36],
            "push": {
                "cycles": STROKES,
                "end": PUSH,
                "startAngle": START,
                "rim": RIM,
                "reach": REACH,
                "palms": PALMS,
            },
        }
    if len(skin["joints"]) > 48:
        raise ValueError("Traveller exceeds the runtime joint limit")
    skin.setdefault("extras", {})["motion"] = motion
