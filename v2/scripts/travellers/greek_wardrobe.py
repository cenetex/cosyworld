"""Cut Greek tunics and mantles on the shared traveller rig. Lengths are cm."""

import numpy as np


def sandals(trim, skin, leather, long_skirt):
    """Build bare legs and layered soles. The crossed straps move with the foot."""
    for side, x, z, sign in [("L", 17.8, -2.4, 1), ("R", -9, 2.4, -1)]:
        foot, shin = "Foot." + side, "Shin." + side
        offset = [x, 0, z]
        trim.lathe(
            [(0.1, 4.1, 11.3, 4.5), (0.6, 5.2, 12, 4.5), (1.9, 5.4, 12, 4.5)],
            leather,
            foot,
            16,
            offset,
        )
        trim.lathe(
            [
                (1.7, 4.9, 11.6, 4.6),
                (3.2, 5, 11.5, 4.6),
                (4.8, 4.7, 9, 2.2),
                (7, 3.8, 5.2, 0),
                (11, 3.2, 3.4, 0),
            ],
            skin,
            foot,
            16,
            offset,
        )
        for i in range(5):
            trim.bead(
                [x + sign * (1.85 * i - 3.6), 3.05, z + 14.2 - i * i * 0.11],
                [1.26 - 0.09 * i, 1.25 - 0.06 * i, 1.7],
                skin,
                foot,
                6,
            )
        for direction in (-1, 1):
            trim.cord(
                np.array(
                    [
                        [5 * direction, 1.4, 10],
                        [3.8 * direction, 4.9, 9],
                        [0, 6.55, 7],
                        [-3.9 * direction, 6, 3.5],
                        [-4.45 * direction, 2, -1],
                    ]
                )
                + offset,
                0.87,
                leather,
                foot,
                6,
            )
        trim.lathe([(9, 4.3, 4, 0), (11.5, 4.2, 4, 0)], leather, shin, 12, offset)
        trim.cord(
            [[x, 5, z], [x, 11, z], [x - 0.4 * sign, 19, z]],
            [3.5, 3.7, 4.3],
            skin,
            shin,
            12,
        )
        # The long skirt masks the thighs so they cannot poke through on a stride.
        if long_skirt:
            trim.cord([[x, 16, z], [x, 25, z]], [4.15, 4.6], skin, shin, 12)
            continue
        knee = np.array([14, 59, -0.3] if side == "L" else [-8.6, 59, 4.5])
        hip = [6, 98, 0] if side == "L" else [-8, 98, 0]
        trim.cord(
            [
                [x, 16, z],
                [x, 25, z - 0.8],
                [x - sign, 36, z - 0.8],
                knee + [0, -12, -1],
                knee,
            ],
            [4.1, 4.6, 5.65, 6.4, 5.45],
            skin,
            shin,
            12,
        )
        thigh = "Thigh." + side
        trim.bead(knee, [5.55, 5.5, 5.8], skin, thigh, 12)
        trim.cord([knee, knee + [0, 7, 0], hip], [5.4, 6.8, 8.3], skin, thigh, 12)


def arms(trim, skin, build):
    """Fit the exposed upper arms between the neck and existing animated hands."""
    for side, shoulder, elbow, wrist in [
        ("R", [-19.7, 137.1, 0], [-24, 114.6, 3.1], [-18.7, 102.6, 11.2]),
        ("L", [7.7, 140.9, 0], [16, 118.6, 4.4], [36.5, 123, 24.3]),
    ]:
        upper = "UpperArm." + side
        s, e, w = map(np.asarray, (shoulder, elbow, wrist))
        trim.bead(s, [6.4 * build, 6.6, 6.1 * build], skin, upper, 12)
        trim.cord(
            [s, (s + e) * 0.5, e], np.array([5.9, 5.35, 4.15]) * build, skin, upper, 12
        )
        trim.bead(e, [4.4 * build] * 3, skin, upper, 10)
        trim.cord(
            [e, (e + w) * 0.5, w],
            [4.2 * build, 4.25 * build, 3.05],
            skin,
            "Forearm." + side,
            12,
        )
