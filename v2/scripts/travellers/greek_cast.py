"""Stable Greek Drama appearance data, keyed by story ID rather than display text."""

import csv
from hashlib import sha256
from pathlib import Path

import numpy as np
from character import FRAMES
from face_shapes import features
from finery import greek_costume

# The same person can be encountered in separate stories. Their game records
# remain distinct. Share the appearance by matching the pack's biographies.
IDENTITIES = {
    "greek-colonus-theseus": "greek-theseus",
    "greek-story-euripides-hippolytus-second": "greek-theseus",
    "greek-story-euripides-trojan-women-first": "greek-story-euripides-andromache-first",
    "greek-story-euripides-iphigenia-at-aulis-first": "greek-story-aeschylus-agamemnon-first",
}

SKIN = {
    "tawny": "ca8654",
    "olive": "dfa06c",
    "bronze": "ac663c",
    "fair": "eab583",
    "tan": "d68c5b",
    "dark": "88462b",
    "cool": "ae816e",
    "ghost": "8aaeba",
}
DYE = {
    "ebony": "221d23",
    "dark": "382528",
    "ash": "68584e",
    "pepper": "483c3b",
    "silver": "b6aa95",
    "ivory": "ece0c6",
    "chestnut": "623821",
    "honey": "c58a45",
    "copper": "954521",
    "ghost": "3b556b",
    "teal": "1f4245",
}
WOOL = {
    "ochre": "aa642d",
    "cream": "e6c796",
    "slate": "50617a",
    "olive": "766431",
    "rust": "a43d26",
    "linen": "efdbb4",
    "oxblood": "722329",
    "ivory": "f6e8cc",
    "iris": "746a90",
    "black": "27212a",
    "tyrian": "66264d",
    "lapis": "264e8a",
    "moss": "3e673c",
    "umber": "634334",
    "scarlet": "bf2a21",
    "brown": "72503b",
    "sea": "225759",
    "navy": "202f50",
    "terracotta": "b65b3c",
    "plum": "4b3645",
    "sand": "c3a07a",
    "mist": "778da2",
    "smoke": "515e72",
    "turquoise": "197e78",
    "saffron": "d98e25",
    "crimson": "8a232f",
    "gold": "c38c3b",
    "red": "a33335",
}


# Stage faces push each slot further from the neutral face, and older actors
# rest with heavier lids (a share of the blink) and without freckles.
RELIEF = 1.4
LID_DROP = {"mature": 0.15, "old": 0.35}
# Each actor's facial slots come from this many hashed candidates. See _spread.
CANDIDATES = 8

# Small differences every stage face draws for itself, on top of its slots.
OWN = {
    "thick": (-0.26, -0.08, 0.08, 0.24),
    "flat": (-0.3, 0, 0.25),
    "open": (-0.07, 0, 0.05),
    "eye": (-0.01, 0.02, 0.05),
    "iris": (-0.05, 0, 0.03),
    "mouth": (-0.32, 0, 0.32),
    "long": (-0.25, 0, 0.25),
    "jaw": (-0.12, 0, 0.12),
    "tilt": (-0.05, 0, 0.05),
    "lips": (-0.12, 0, 0.12),
}

# Hairlines broken by loose curls.
FORELOCKS = {"greek-elder"}


def _appearance(row, choice=0, stage=False):
    actor = row["actor"]
    seed = sha256(("greek-1/" + actor).encode()).digest()
    age, cut = row["age"], row["cut"]
    build = int(row["build"]) * 0.01
    details = row["details"].split()
    # A second word names the way the hair is dressed.
    hair, _, coif = row["hair"].partition(" ")
    width = 1 + (build - 1) * 0.57 + (seed[0] / 255 - 0.5) * 0.1
    jaw = 1 + (build - 1) * 0.95 + (seed[1] / 255 - 0.5) * 0.14
    length, lid = {
        "young": (0.94, 0.98),
        "adult": (1, 0.89),
        "mature": (1.04, 0.77),
        "old": (1.07, 0.66),
    }[age]
    eyes = ("55331d", "46231b", "5b4730", "70482a", "43605d", "633e2d")[seed[2] % 6]
    if "clouded" in details or "shade" in details:
        eyes = "8db4c2"
    trim = (
        "e5b657" if {"diadem", "crest", "crown", "laurel"} & set(details) else "bd894e"
    )
    if "shade" in details:
        trim = "a0c1d6"
    face = [
        width,
        length + seed[3] / 2800 - 0.05,
        jaw,
        0.93 + seed[4] / 1300,
        seed[5] / 680 - 0.19,
    ]

    def pick(slot, values):
        # Candidate 0 keeps the original draw, so other packs are unchanged.
        salt = bytes([choice]) if choice else b""
        key = sha256(seed + slot.encode() + salt).digest()
        return values[int.from_bytes(key[:4], "big") % len(values)]

    shape = features(pick)
    if "broadnose" in details:
        shape.update(noseShape="low", mouthShape="wide")
    if "heavybrow" in details:
        shape.update(browShape="low", eyeShape="hooded")
    scale = (0.52, 0.32, 0.65, 0.76, 0.80)
    shape["face"] = [
        round(a + (b - a) * blend, 3)
        for a, b, blend in zip(face, shape["face"], scale, strict=True)
    ]
    shape["lid"] = round(lid * (0.24 + 0.76 * shape["lid"]), 3)
    frame = row.get("frame")
    if frame:
        shape.update(frame=frame, mood=row["mood"])
        m = FRAMES[frame]
        # Hair, beards and hats all follow these three, so they still fit.
        shape["face"][0] = round(shape["face"][0] - 0.04 * m, 3)
        shape["face"][1] = round(shape["face"][1] + 0.075 * m, 3)
        shape["face"][2] = round(max(shape["face"][2], 0.98 * m) + 0.05 * m, 3)
    if stage:
        shape["relief"] = RELIEF
        shape["shape"] = {k: pick("own196-" + k, v) for k, v in OWN.items()}
        for part in (row.get("own") or "").split():
            key, value = part.split(":")
            shape["shape"][key] = float(value)
        if age in LID_DROP:
            shape.update(lidDrop=LID_DROP[age], freckles=False)
    return greek_costume(
        row,
        {
            **shape,
            "version": 3,
            "greek": True,
            "age": age,
            "build": round(build, 2),
            "eyes": eyes,
            "hair": hair,
            "hairColor": DYE[row["dye"]],
            "hairVariant": seed[6] % 4,
            "skin": SKIN[row["skin"]],
            "cut": cut,
            "trim": trim,
            "cloth": WOOL[row["cloth"]],
            "lining": WOOL[row["under"]],
            "shirt": WOOL[row["under"]],
            "trousers": "7c4f34",
            "details": details,
            **({"coif": coif} if coif else {}),
            **({"forelocks": True} if actor in FORELOCKS else {}),
        },
    )


def _spread(rows):
    """Keep each saved slot draw, and give a new actor one that stands apart.

    A saved draw holds when the head shapes change. Distance is the audit's
    projected-landmark measure.
    """
    if all(row["draw"] for row in rows):
        return {row["actor"]: int(row["draw"]) for row in rows}
    from audit_faces import landmarks, portrait
    from build import POND
    from glb import Pattern

    points = landmarks(Pattern(POND / "vale.glb").panel(0))
    chosen = [portrait(points, {"face": [1, 1, 1, 1, 0], "lid": 1})]
    picks = {}
    for row in rows:
        faces = [
            portrait(points, dict(_appearance(row, c, stage=True), stageSculpt=True))
            for c in ([int(row["draw"])] if row["draw"] else range(CANDIDATES))
        ]
        gaps = [min(np.linalg.norm(f - other) for other in chosen) for f in faces]
        # Farthest from everyone so far; ties keep the earliest draw.
        best = max(range(len(faces)), key=lambda c: (gaps[c], -c))
        chosen.append(faces[best])
        picks[row["actor"]] = int(row["draw"] or best)
    return picks


def greek_cast(avatars):
    """Return independent recipe objects even for repeated dramatic roles."""
    with (
        Path(__file__)
        .with_name("greek_looks.csv")
        .open(encoding="utf8", newline="") as source
    ):
        looks = {row["actor"]: row for row in csv.DictReader(source)}
    picks = _spread(list(looks.values()))
    return {
        actor: _appearance(looks[key], picks[key], stage=True)
        for actor, key in ((a, IDENTITIES.get(a, a)) for a in avatars)
    }


VARIANTS = {
    "greek-colonus-keeper-exile": ("greek-colonus-keeper", "umber", "umber", "94765a"),
    "greek-antigone-epic": ("greek-antigone", "cream", "black", "bd894e"),
    "greek-ajax-mad": ("greek-ajax", "black", "oxblood", "844435"),
    "greek-tiresias-exile": ("greek-tiresias", "umber", "linen", "be986e"),
}


def variant_recipe(base, key):
    _, palette, under, trim = VARIANTS[key]
    recipe = dict(
        base, palette=palette, cloth=WOOL[palette], trim=trim,
        shirt=WOOL[under], lining=WOOL[under],
    )
    recipe.pop("jewel", None)
    if key == "greek-ajax-mad":
        recipe.update(hairVariant=1, locks="ringlets", mood="grim")
    else:
        recipe.pop("weave", None)
    if key == "greek-colonus-keeper-exile":
        recipe.update(cloth=DYE["ash"], details=["beard"])
    if key == "greek-antigone-epic":
        # The combat art: a cream himation over a long black gown, a crimson
        # sash at the waist and her curls bare.
        details = [d for d in recipe["details"] if d != "veil"]
        recipe.update(
            cut="himation", gown=True, girdle=WOOL["crimson"], details=details
        )
    return recipe
