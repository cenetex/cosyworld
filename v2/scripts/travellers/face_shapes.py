"""Version 3 resident faces. Dimensions are in the pattern's local centimetres."""

import numpy as np

# Slot order is part of the saved appearance version. New styles need a new version.
# Skull width, height, jaw scale, cheek fullness, chin depth.
HEADS = {
    "heart": (1.03, 0.99, 0.84, 0.04, -0.22),
    "square": (1.10, 1.02, 1.16, -0.01, 0.48),
    "round": (1.07, 0.91, 1.04, 0.07, -0.18),
    "diamond": (0.93, 1.09, 0.93, 0.10, 0.12),
}
# Additional jaw width, chin drop and projection.
JAWS = {
    "short": (-0.02, -0.45, -0.22),
    "pointed": (-0.08, 0.38, 0.14),
    "soft": (0.03, -0.18, -0.05),
    "strong": (0.08, 0.17, 0.28),
}
# Aperture, outer corner slope.
EYES = {
    "winged": (0.67, 0.25),
    "almond": (0.88, 0.09),
    "open": (1.13, 0.02),
    "hooded": (0.61, -0.13),
}
# Inner height, arch and outer slope.
BROWS = {
    "soft": (0.02, 0.08, -0.11),
    "low": (-0.31, -0.08, 0.04),
    "lifted": (0.20, 0.22, 0.10),
    "arched": (-0.13, 0.52, 0.15),
}
# Bridge depth, tip projection, tip lift, wing width.
NOSES = {
    "low": (-0.33, -0.46, 0.32, 0.17),
    "long": (0.30, 0.63, -0.36, -0.12),
    "straight": (0.42, 0.04, -0.13, 0.02),
    "upturned": (-0.16, 0.31, 0.35, -0.06),
}
# Width, corner lift and lip height.
MOUTHS = {
    "small": (0.78, -0.06, 1.03),
    "wide": (1.29, 0.08, 0.73),
    "full": (1.11, 0.25, 1.22),
    "bow": (0.92, 0.32, 0.90),
}


def features(pick):
    """Select each slot independently. Keep face and lid for the existing rig."""
    family = pick("face", tuple(HEADS))
    jaw = pick("jawline", tuple(JAWS))
    eyes = pick("lids", tuple(EYES))
    mouth = pick("lipShape", tuple(MOUTHS))
    width, height, scale, _, _ = HEADS[family]
    aperture, slope = EYES[eyes]
    base = (width, height, scale + JAWS[jaw][0], MOUTHS[mouth][0], slope)
    return {
        "headFamily": family,
        "jawShape": jaw,
        "eyeShape": eyes,
        "eyeSpacing": pick("eyeSpacing", (-0.24, -0.08, 0.09, 0.24)),
        "browShape": pick("browShape", tuple(BROWS)),
        "noseShape": pick("noseBridge", tuple(NOSES)),
        "mouthShape": mouth,
        "lid": aperture,
        "face": [
            round(value + 0.001 * pick(f"fit-{i}", range(-20, 21)), 3)
            for i, value in enumerate(base)
        ],
    }


def bell(x, width):
    return np.exp(-((x / width) ** 2))


def sculptor(recipe):
    """Warp the skin and embedded eye, lash and lip geometry as a single field."""
    width, height, jaw, mouth_width, slope = recipe["face"]
    _, _, _, cheek, chin = HEADS[recipe["headFamily"]]
    _, drop, projection = JAWS[recipe["jawShape"]]
    raise_brow, arch, angle = BROWS[recipe["browShape"]]
    bridge, tip, lift, wings = NOSES[recipe["noseShape"]]
    _, corner, thickness = MOUTHS[recipe["mouthShape"]]
    spacing = recipe["eyeSpacing"]
    relief = recipe.get("relief")
    if relief is not None:
        # Stage casts can push every slot further from the neutral face so a
        # small cast stays distinct. Residents leave this unset.
        cheek, chin, drop, projection = (relief * v for v in (cheek, chin, drop, projection))
        raise_brow, arch, angle = (relief * v for v in (raise_brow, arch, angle))
        bridge, tip, lift, wings = (relief * v for v in (bridge, tip, lift, wings))
        # Lift every bridge and tip a little so even low noses read at
        # three-quarters under the stage's flat painted shading.
        bridge, tip = bridge + 0.3, tip + 0.2
        corner, spacing = relief * corner, relief * spacing
        thickness = 1 + relief * (thickness - 1)
    stage = recipe.get("stageSculpt")
    taper = {"short": 0.105, "soft": 0.115, "strong": 0.07, "pointed": 0.135}

    def warp(q):
        x, y, z = q.T
        # Leave ear anchors, hairline and rear skull on the same fit as the trim.
        front = np.clip((z - 3.3) / 2.3, 0, 1)
        side = np.clip((8.4 - abs(x)) / 1.7, 0, 1)
        lower = bell(y + 7.25, 3.25) * side
        point = bell(y + 9.25, 1.8) * front
        cheekbone = bell(y + 2.8, 2.0) * bell(abs(x) - 5.1, 2.8) * side
        eye_x = abs(x) - 3.5
        eye = bell(y - 0.14, 1.9) * bell(eye_x, 3.55) * front
        brow = bell(y - 2.85, 1.17) * bell(eye_x, 3.35) * front
        nose = bell(y + 2.65, 1.32) * bell(x, 1.37) * front
        ridge = bell(y + 1.1, 1.9) * bell(x, 0.97) * front
        mouth = bell(y + 5.58, 1.33) * bell(x, 3.46) * front
        result = np.column_stack(
            [
                x * width * (1 + (jaw - 1) * lower + cheek * cheekbone)
                + x * (wings * nose + (mouth_width - 1) * mouth)
                + spacing * np.tanh(x) * eye,
                y * height
                - drop * point
                + ((recipe["lid"] - 1) * (y - 0.14) + slope * eye_x) * eye
                + (raise_brow + arch * bell(eye_x, 1.42) + angle * eye_x) * brow
                + lift * nose
                + ((thickness - 1) * (y + 5.58) + corner * (abs(x) - 0.8)) * mouth,
                z
                + (chin + projection) * point
                + cheek * 3 * cheekbone
                + bridge * ridge
                + tip * nose
                + (thickness - 1) * mouth,
            ]
        )
        if stage:
            plane = front * side
            mandible = bell(y + 7.4, 2.95) * np.clip((z + 0.5) / 4, 0, 1) * side
            hollow = bell(abs(x) - 4.7, 2.2) * bell(y + 5.25, 1.75)
            malar = bell(abs(x) - 4.95, 2.05) * bell(y + 2.25, 1.35)
            result[:, 0] *= 1 - taper[recipe["jawShape"]] * mandible
            result[:, 1] -= 0.24 * point * bell(x, 2.5)
            result[:, 2] += (
                plane * ((0.27 + cheek) * malar - (0.42 - cheek) * hollow)
                + (0.28 + 0.14 * arch) * brow
                - 0.16 * eye
                + (0.13 + 0.22 * tip) * nose
                + (0.32 + 0.15 * (chin + projection)) * point
                - 0.24 * bell(y + 6.95, 0.93) * bell(x, 2.4) * front
            )
        return result

    return warp
