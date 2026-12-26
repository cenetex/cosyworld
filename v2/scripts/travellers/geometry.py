import numpy as np


def spin(axis, angle):
    a, b, c = np.roll(np.eye(3), -axis, axis=0)
    return (
        np.outer(a, a)
        + np.cos(angle) * (np.outer(b, b) + np.outer(c, c))
        + np.sin(angle) * (np.outer(c, b) - np.outer(b, c))
    )


# glTF Y up, +Z front
rot = spin(1, 0.55) @ spin(2, 0.032) @ spin(0, -0.14)
origin = np.array([-7.25, 157.5, 0.9]) + rot[:, 1] * 6.55


def local(p):
    return (p * 100 - origin) @ rot


def world(p):
    return (p @ rot.T + origin) * 0.01


def rgb(s):
    return (np.array(list(bytes.fromhex(s))) / 255) ** 2.2


def unit(x):
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-9)


def rings(n, steps):
    j = np.arange(n * (steps - 1))
    k = (j + 1) % n + j // n * n
    return np.stack([j, k, j + n, k, k + n, j + n], 1).reshape(-1, 3)


class Trim:
    """Swept meshes in centimetres, bound by joint name or a drape profile."""

    def __init__(self):
        self.parts = []
        # Parts outside the haircut that still shade as hair, such as beards.
        self.hair = set()
        # Headgear: metal parts, and woven parts with their strength.
        self.metal, self.cloth = set(), {}
        # Metal parts of the body itself.
        self.plate = set()

    def add(self, p, normal, faces, color, bone):
        p = p.reshape(-1, 3)
        normal = normal.reshape(-1, 3)
        if bone == "Head":
            p = world(p)
            normal = normal @ rot.T
        else:
            p = p * 0.01
        color = rgb(color) if isinstance(color, str) else color
        light = np.clip(0.88 + 0.18 * normal[:, 1:2] + 0.10 * normal[:, 2:3], 0.5, 1.1)
        self.parts.append((p, normal, light * color, faces, bone))

    def lathe(self, profile, color, bone="Head", n=16, center=(0, 0, 0), fold=0):
        """Rings of (height, width radius, depth radius, forward offset)."""
        y, w, d, z = np.array(profile).T[:, :, None]
        t = -np.arange(n) * np.pi * 2 / n
        wave = 1 + fold * np.sin(6 * t + y * 0.12)
        p = np.stack([w * np.cos(t) * wave, y + 0 * t, z + d * np.sin(t) * wave], -1)
        across = np.roll(p, -1, 1) - np.roll(p, 1, 1)
        normal = unit(np.cross(across, np.gradient(p, axis=0)))
        self.add(p + center, normal, rings(n, len(y)), color, bone)

    def cord(self, path, r, color, bone="Head", n=6, flat=1):
        path = np.asarray(path, float)
        direction = unit(np.gradient(path, axis=0))
        # Parallel transport keeps a ribbon from twisting around sharp turns.
        axis = np.eye(3)[abs(direction[0]).argmin()]
        side = []
        for tangent in direction:
            axis = unit(axis - tangent * np.dot(tangent, axis))
            side.append(axis)
        t = np.arange(n)[:, None] * np.pi * 2 / n
        a = np.array(side)[:, None, :] * np.cos(t)
        b = np.cross(direction, side)[:, None, :] * np.sin(t)
        p = path[:, None] + np.array(r).reshape(-1, 1, 1) * (a + flat * b)
        self.add(p, unit(a + b / flat), rings(n, len(path)), color, bone)

    def loop(self, center, radii, thickness, color, bone="Head", axis=2, steps=20, n=5):
        t = np.linspace(0, 2 * np.pi, steps + 1)
        path = np.stack([radii[0] * np.cos(t), radii[1] * np.sin(t), 0 * t], 1)
        self.cord(center + np.roll(path, axis - 2, axis=1), thickness, color, bone, n)

    def bead(self, center, size, color, bone="Head", n=8):
        x, y, z = size
        self.lathe(
            [
                (y * np.sin(t), x * np.cos(t), z * np.cos(t), 0)
                for t in np.linspace(-1.53, 1.53, 6)
            ],
            color,
            bone,
            n,
            center,
        )
