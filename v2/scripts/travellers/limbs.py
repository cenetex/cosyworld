"""Cut both arms of the shared pattern alike: even bones, clean sleeves and two hands that close."""

import numpy as np
from drawn import ease
from face_shapes import bell
from garments import _child
from geometry import rings, unit
from locomotion import quat

SIDES = "LR"
FOREARM = 0.27
REACH = -17
SPARE = 880
OUTWARD, STRAIGHTER = np.radians(30), np.radians(16)
SHOULDER = [-29.5, -28.6, -26.6, -24, -21, -17.5, -14, -11]
ELBOW = [-8.6, -6.6, -4.8, -3.2, -1.6, 0, 1.6, 3.2, 4.8, 6.6, 8.6]
CUFF = [11, 13.6, 15.4]
KNUCKLES = np.array([0.5, 7.1, -2.6]), np.array([1, -0.15, 0])
TIPS = np.array([0.5, 11.5, -3.0]), np.array([1, -0.28, 0])
THUMB = np.array([-3.3, 3.8, 0.6]), np.cross([-1.25, 5.7, 0.4], [3.2, 2.8, 3.3])
RELAXED = {"Fingers": 14, "Tips": 20, "Thumb": 8}


def matrix(node):
    x, y, z, w = node.get("rotation", [0, 0, 0, 1])
    m = np.eye(4)
    m[:3, 0] = 1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)
    m[:3, 1] = 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)
    m[:3, 2] = 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)
    m[:3, 3] = node.get("translation", [0, 0, 0])
    return m


def standing(pattern):
    """World matrices of every joint in the first frame of the ground idle."""
    doc = pattern.doc
    clip = next(c for c in doc["animations"] if c["name"] == "Ground Idle")
    nodes = [dict(node) for node in doc["nodes"]]
    for channel in clip["channels"]:
        target = channel["target"]
        if target["path"] in ("rotation", "translation"):
            track = pattern.access[clip["samplers"][channel["sampler"]]["output"]]
            width = 4 if target["path"] == "rotation" else 3
            nodes[target["node"]][target["path"]] = pattern.array(track, "<f", width)[0]
    world = {}

    def visit(index, parent):
        world[index] = parent @ matrix(nodes[index])
        for child in nodes[index].get("children", []):
            visit(child, world[index])

    for root in doc["scenes"][0]["nodes"]:
        visit(root, np.eye(4))
    return np.array([world[i] for i in doc["skins"][0]["joints"]])


def inverse(pattern):
    entry = pattern.access[pattern.doc["skins"][0]["inverseBindMatrices"]]
    return entry, pattern.array(entry, "<f", 16).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)


def lengthen(pattern):
    hand = pattern.joints.index("Hand.R")
    pattern.doc["nodes"][pattern.doc["skins"][0]["joints"][hand]]["translation"] = [0, FOREARM, 0]
    entry, inv = inverse(pattern)
    bind, elbow = np.linalg.inv(inv[hand]), np.linalg.inv(inv[pattern.joints.index("Forearm.R")])
    bind[:3, 3] = elbow[:3, 3] + FOREARM * elbow[:3, 1]
    inv[hand] = np.linalg.inv(bind)
    pattern.replace(entry, inv.transpose(0, 2, 1).reshape(-1, 16).astype("<f"))


def twist(pattern, name, turn):
    """Turn a joint about its own axes in the rest pose and in every clip."""
    node = pattern.doc["skins"][0]["joints"][pattern.joints.index(name)]
    x, y, z, w = turn
    right = np.array([[w, z, -y, x], [-z, w, x, y], [y, -x, w, z], [-x, -y, -z, w]])
    held = pattern.doc["nodes"][node]
    held["rotation"] = unit(right @ held.get("rotation", [0, 0, 0, 1])).tolist()
    tracks = {clip["samplers"][channel["sampler"]]["output"] for clip in pattern.doc["animations"]
              for channel in clip["channels"] if channel["target"] == {"node": node, "path": "rotation"}}
    for track in tracks:
        keys = pattern.array(pattern.access[track], "<f", 4)
        pattern.replace(pattern.access[track], unit(keys.astype(float) @ right.T).astype("<f"))


def reorient(pattern, name, axes):
    """Give a joint new bind axes without moving anything it holds."""
    joint = pattern.joints.index(name)
    entry, inv = inverse(pattern)
    bind = np.linalg.inv(inv[joint])
    twist(pattern, name, quat(bind[:3, :3].T @ axes))
    bind[:3, :3] = axes
    inv[joint] = np.linalg.inv(bind)
    pattern.replace(entry, inv.transpose(0, 2, 1).reshape(-1, 16).astype("<f"))


def carry(matrices, points, normals, bones, weights):
    """Move a skinned mesh, with its normals, through one matrix per bone."""
    m = np.einsum("nk,nkij->nij", weights, matrices[bones])
    moved = np.einsum("nij,nj->ni", m[:, :3, :3], points) + m[:, :3, 3]
    turned = np.linalg.solve(m[:, :3, :3].transpose(0, 2, 1), normals[..., None])[..., 0]
    return moved, unit(turned)


def lay(matrices, points, normals, bones, weights):
    """Undo carry: find the bind shape that a pose shows as these points."""
    m = np.linalg.inv(np.einsum("nk,nkij->nij", weights, matrices[bones]))
    moved = np.einsum("nij,nj->ni", m[:, :3, :3], points) + m[:, :3, 3]
    turned = np.linalg.solve(m[:, :3, :3].transpose(0, 2, 1), normals[..., None])[..., 0]
    return moved, unit(turned)


def shade(points, faces):
    a, b, c = points[faces].transpose(1, 0, 2)
    normals = np.zeros_like(points)
    for corner in faces.T:
        np.add.at(normals, corner, np.cross(b - a, c - a))
    return unit(normals)


def tube(shoulder, elbow, wrist, spots, radius, sides=16):
    """Sweep rings along a softly bent arm. Angle zero faces the inside of the elbow."""
    u, v = unit(elbow - shoulder), unit(wrist - elbow)
    spots = np.asarray(spots, float)
    turn = ease(-7, 7, spots)[:, None]
    along = unit(u * (1 - turn) + v * turn)
    fine = np.linspace(-34, 34, 681)
    mix = ease(-7, 7, fine)[:, None]
    path = np.cumsum(unit(u * (1 - mix) + v * mix) * 0.1, axis=0)
    centre = np.column_stack([np.interp(spots, fine, axis) for axis in path.T])
    centre += elbow + (v - u) * 1.1 - path[340]
    hinge = unit(np.cross(u, v))
    inner = np.cross(hinge, along)
    a = np.arange(sides) * 2 * np.pi / sides
    ring = np.cos(a)[:, None] * inner[:, None] + np.sin(a)[:, None] * hinge
    return centre[:, None] + ring * radius(spots[:, None], a)[..., None]


def folds(d, a):
    """Three pressed folds inside the elbow and long soft drags above and below it."""
    inside = (0.5 + 0.5 * np.cos(a)) ** 1.5
    press = np.cos(2 * np.pi * d / 6.4) * bell(d, 6) * inside
    drag = np.sin(2 * a + 0.24 * d + 0.6) * (0.45 * bell(d + 14, 6) + 0.3 * bell(d - 9, 4))
    return 0.95 * press + drag


def width(d, a):
    body = np.interp(d, [-29.5, -28.6, -26.6, -24, -21, -14, -6, 0, 6, 11, 15.4],
                     [0.4, 2.6, 4.9, 6.2, 6.7, 6.5, 6.5, 6.7, 6.3, 5.6, 5.1])
    return body + folds(d, a)


def sleeve(joints, side, shoulder, elbow, wrist, colour):
    spots = SHOULDER + ELBOW + CUFF
    points = tube(shoulder, elbow, wrist, spots, width)
    rows, sides = points.shape[:2]
    d, a = np.repeat(spots, sides), np.tile(np.arange(sides) * 2 * np.pi / sides, rows)
    chest, fore = ease(-19, -28, d), ease(-6, 6, d)
    bones = np.tile([joints.index(n) for n in ("Chest", "UpperArm." + side, "Forearm." + side, "Root")], (len(d), 1))
    weights = np.column_stack([chest, (1 - chest) * (1 - fore), fore, 0 * d])
    dye = colour * (1 + 0.16 * np.clip(folds(d, a), -1, 1))[:, None]
    return points.reshape(-1, 3), rings(sides, rows), dye, bones, weights


def cuff(joints, side, shoulder, elbow, wrist, colour):
    spots = [12.4, 12.4, 14.4, 16.6, 17.4, 16.8, 13]
    sizes = [5.0, 6.0, 6.25, 6.15, 5.6, 5.05, 4.7]
    points = tube(shoulder, elbow, wrist, spots, lambda d, a: np.array(sizes)[:, None] + 0.12 * np.sin(3 * a + 0.2 * d))
    rows, sides = points.shape[:2]
    bones = np.tile([joints.index("Forearm." + side), 0, 0, 0], (rows * sides, 1))
    weights = np.tile([1.0, 0, 0, 0], (rows * sides, 1))
    dye = np.repeat(np.array([0.8, 0.96, 1, 1, 0.98, 0.8, 0.62]), sides)[:, None] * colour
    return points.reshape(-1, 3), rings(sides, rows), dye, bones, weights


def grasp(q):
    """How far each point of a hand, in centimetres from the wrist, follows its finger joints."""
    x, y, z = q.T
    thumb = ease(-1.5, -2.9, x) * ease(-1.9, -0.7, z) * ease(3, 5.8, y)
    curl = ease(-1.3, 1.3, y - 7.1 + 0.15 * (x - 0.5)) * (1 - thumb)
    tip = ease(-0.9, 0.9, y - 11.5 + 0.28 * (x - 0.5)) * curl
    return np.column_stack([1 - curl - thumb, curl - tip, tip, thumb])


def flex(pattern, side, frame):
    """Add finger joints under a hand and note the axis and the resting curl of each."""
    hand = pattern.joints.index("Hand." + side)
    inv = inverse(pattern)[1][hand]
    place = lambda p: (frame @ np.append(p, 1))[:3]
    made, parent = [], hand
    for name, (pivot, axis) in zip(RELAXED, (KNUCKLES, TIPS, THUMB)):
        a = unit(np.asarray(axis, float))
        b = unit(np.cross(a, [0.3, 0.2, 1]))
        turn = frame[:3, :3] @ np.column_stack([b, np.cross(a, b)])
        local = inv[:3, :3] @ unit(np.cross(turn[:, 0], turn[:, 1]))
        joint = _child(pattern, f"{name}.{side}", hand if name == "Thumb" else parent, place(pivot))
        half = np.radians(RELAXED[name]) / 2
        node = pattern.doc["nodes"][pattern.doc["skins"][0]["joints"][joint]]
        node["rotation"] = [*(local * np.sin(half)).tolist(), float(np.cos(half))]
        node["extras"] = {"curl": [*np.round(local, 5).tolist(), RELAXED[name]]}
        made.append(joint)
        parent = joint
    return made


def thin(points, faces, spare):
    """Merge the flattest edges until a mesh has shed enough triangles. Points keep their places."""
    a, b, c = points[faces].transpose(1, 0, 2)
    n = np.cross(b - a, c - a)
    plane = np.column_stack([unit(n), -(unit(n) * a).sum(1)])
    cost = np.zeros((len(points), 4, 4))
    for corner in faces.T:
        np.add.at(cost, corner, plane[:, :, None] * plane[:, None] * np.linalg.norm(n, axis=1)[:, None, None])
    edges = np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1)
    pairs, seen = np.unique(edges, axis=0, return_counts=True)
    fixed = np.zeros(len(points), bool)
    fixed[pairs[seen != 2]] = True
    goal = len(faces) - spare
    while len(faces) > goal:
        pairs = np.unique(np.sort(np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]]), axis=1), axis=0)
        pairs = np.concatenate([pairs, pairs[:, ::-1]])
        pairs = pairs[~fixed[pairs[:, 0]]]
        end = np.column_stack([points[pairs[:, 1]], np.ones(len(pairs))])
        price = np.einsum("ni,nij,nj->n", end, cost[pairs[:, 0]], end)
        price += 1e-4 * ((points[pairs[:, 0]] - points[pairs[:, 1]]) ** 2).sum(1)
        used = np.zeros(len(points), bool)
        for k in np.argsort(price, kind="stable")[:len(pairs) // 8]:
            gone, kept = pairs[k]
            near = faces[(faces == gone).any(1)]
            ring = np.unique(near)
            if used[ring].any() or len(np.intersect1d(ring, faces[(faces == kept).any(1)])) != 4:
                continue
            moved = np.where(near == gone, kept, near)
            moved = moved[(moved != moved[:, [1, 2, 0]]).all(1)]
            before, after = (np.cross(points[t[:, 1]] - points[t[:, 0]], points[t[:, 2]] - points[t[:, 0]])
                             for t in (near[~(near == kept).any(1)], moved))
            if ((unit(before) * unit(after)).sum(1) < 0.6).any():
                continue
            faces = np.where(faces == gone, kept, faces)
            faces = faces[(faces != faces[:, [1, 2, 0]]).all(1)]
            cost[kept] += cost[gone]
            used[ring] = True
            if len(faces) <= goal:
                break
        if not used.any():
            break
    return faces


def limit(bones, weights):
    """Keep the four strongest bones of every point."""
    order = np.argsort(-weights, axis=1, kind="stable")[:, :4]
    bones, weights = np.take_along_axis(bones, order, 1), np.take_along_axis(weights, order, 1)
    weights = weights / weights.sum(1, keepdims=True)
    return np.where(weights > 0, bones, 0), weights


def replace(body, slots):
    """Swap whole panels for new ones and move every index that comes after them."""
    count = len(body.p)
    moved, cut, rows, shift = np.arange(count), np.zeros(count, bool), [], []
    start = total = 0
    for a, b, kept, part in sorted((*body.sections[slot], *new) for slot, new in slots.items()):
        rows.append((body.p[start:a], body.normal[start:a], body.color[start:a], body.bones[start:a],
                     body.weights[start:a], body.keep[start:a]))
        moved[start:a] += total - start
        total += a - start
        cut[a:b] = True
        cut[kept] = False
        moved[kept] = total + np.arange(len(kept))
        old = (body.p[kept], body.normal[kept], body.color[kept], body.bones[kept], body.weights[kept])
        new = [np.concatenate(pair) for pair in zip(old, (part[0], part[1], part[2], part[4], part[5]))]
        rows.append((*new, np.ones(len(new[0]), bool)))
        shift.append((a, b, total, part[3] + total + len(kept)))
        total += len(new[0])
        shift[-1] += (total,)
        start = b
    rows.append((body.p[start:], body.normal[start:], body.color[start:], body.bones[start:], body.weights[start:], body.keep[start:]))
    moved[start:] += total - start
    faces = body.faces[~cut[body.faces].any(1)]
    body.faces = np.concatenate([moved[faces], *(new for *_, new, _ in shift)])
    body.p, body.normal, body.color, body.bones, body.weights, body.keep = map(np.concatenate, zip(*rows))
    starts, ends = {a: first for a, _, first, _, _ in shift}, {b: last for _, b, _, _, last in shift}
    for name, (a, b) in list(body.sections.items()):
        inside = starts.get(a, int(moved[a]))
        body.sections[name] = [int(inside), int(ends.get(b, moved[b - 1] + 1))]
    pattern = body.pattern
    for target in body.part["targets"]:
        for index in target.values():
            sparse = pattern.access[index]["sparse"]
            dtype = {5121: "B", 5123: "<H"}[sparse["indices"]["componentType"]]
            ids = pattern.array(sparse["indices"], dtype, 1).ravel()
            if cut[ids].any():
                raise ValueError("Cannot cut animated vertices")
            pattern.replace(sparse["indices"], moved[ids].astype(dtype))


def remake(pattern, body):
    """Give the pattern a full right forearm, clean sleeves and a right hand like the left."""
    joints = pattern.joints
    lengthen(pattern)
    index = joints.index
    world = standing(pattern)
    bind = np.linalg.inv(inverse(pattern)[1])
    pose = world @ np.linalg.inv(bind)
    a, b = body.sections["hands"]
    left = index("Hand.L")
    own = np.arange(a, b)[body.p[a:b, 0] > 0]
    q = (body.p[own] - bind[left][:3, 3]) @ bind[left][:3, :3] * 100
    own, q = own[q[:, 1] > REACH], q[q[:, 1] > REACH]
    slim = ease(-9, -14, q[:, 1])
    lean = np.minimum(q[:, 1], 0)[:, None] * [0.27, 0.02]
    q[:, [0, 2]] -= 0.34 * slim[:, None] * (q[:, [0, 2]] - lean)
    body.p[own] = q * 0.01 @ bind[left][:3, :3].T + bind[left][:3, 3]
    fingers = grasp(q)
    p, n = carry(pose, body.p[own], body.normal[own], body.bones[own], body.weights[own])

    mirror = np.diag([-1.0, 1, 1])
    def aims(side, flip):
        elbow, wrist = (flip @ world[index(bone + side)][:3, 3] for bone in ("Forearm.", "Hand."))
        return unit(wrist - elbow), wrist
    (old, from_wrist), (new, to_wrist) = aims("L", mirror), aims("R", np.eye(3))
    axis = np.cross(old, new)
    skew = np.cross(axis, np.eye(3)).T
    turn = (np.eye(3) + skew + skew @ skew / (1 + old @ new)) @ mirror
    p = (p - mirror @ from_wrist) @ turn.T + to_wrist
    n = n @ turn.T
    swap = np.arange(len(joints))
    for bone in ("UpperArm.", "Forearm.", "Hand."):
        swap[index(bone + "L")] = index(bone + "R")
    bones, weights = swap[body.bones[own]], body.weights[own]
    p, n = lay(pose, p, n, bones, weights)
    shown = np.eye(4)
    shown[:3, :3], shown[:3, 3] = turn, to_wrist - turn @ mirror @ from_wrist
    centimetres = np.diag([0.01, 0.01, 0.01, 1])
    frames = {
        "L": bind[left] @ centimetres,
        "R": np.linalg.inv(pose[index("Hand.R")]) @ shown @ pose[left] @ bind[left] @ centimetres,
    }
    axes = unit((frames["R"][:3, :3] * [-1, 1, 1]).T).T
    before = bind[index("Hand.R"), :3, :3]
    palm = frames["R"] @ [0, 7.5, 0.6, 1]
    reorient(pattern, "Hand.R", axes)
    hand = pattern.doc["nodes"][pattern.doc["skins"][0]["joints"][index("Hand.R")]]
    held = axes.T @ (palm[:3] - bind[index("Hand.R"), :3, 3] - 0.06 * before[:, 1])
    hand.setdefault("children", []).append(len(pattern.doc["nodes"]))
    pattern.doc["nodes"].append({"name": "Hold.R", "translation": held.tolist(), "rotation": quat(axes.T @ before).tolist()})

    def closing(side, bones, weights):
        hand = index("Hand." + side)
        held = np.where(bones == hand, weights, 0).sum(1)
        others = np.where(bones == hand, 0, weights)
        made = [hand, *flex(pattern, side, frames[side])]
        return limit(np.column_stack([np.tile(made, (len(bones), 1)), bones]),
                     np.column_stack([fingers * held[:, None], others]))

    body.bones[own], body.weights[own] = closing("L", body.bones[own], body.weights[own])
    bones, weights = closing("R", bones, weights)
    local = np.zeros(len(body.p), int)
    local[own] = np.arange(len(own))
    held = np.zeros(len(body.p), bool)
    held[own] = True
    faces = local[body.faces[held[body.faces].all(1)]][:, ::-1]
    faces = thin(p, faces, SPARE)
    shown = np.unique(faces)
    faces = np.searchsorted(shown, faces)
    part = (p[shown], n[shown], body.color[own][shown], faces, bones[shown], weights[shown])
    parts = {"hands": (own, part)}
    for side in SIDES:
        line = [world[index(bone + side)][:3, 3] * 100 for bone in ("UpperArm.", "Forearm.", "Hand.")]
        for slot, cut in (("sleeve", sleeve), ("cuff", cuff)):
            section = body.section(slot + side)
            colour = np.median(body.color[section], axis=0)
            points, faces, dye, bones, weights = cut(joints, side, *line, colour)
            normals = shade(points, faces)
            points, normals = lay(pose, points * 0.01, normals, bones, weights)
            parts[slot + side] = (np.arange(0), (points, normals, dye, faces, bones, weights))
    replace(body, parts)
    upper, fore = world[index("UpperArm.R")], world[index("Forearm.R")]
    hinge = unit(fore[:3, :3].T @ np.cross(fore[:3, 1], upper[:3, 1]))
    twist(pattern, "UpperArm.R", [0, np.sin(OUTWARD / 2), 0, np.cos(OUTWARD / 2)])
    twist(pattern, "Forearm.R", [*(hinge * np.sin(STRAIGHTER / 2)), np.cos(STRAIGHTER / 2)])
    return frames
