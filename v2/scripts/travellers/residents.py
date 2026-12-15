"""Preview stable, unnamed background residents without changing any game save."""

import argparse
import json
import re
from hashlib import sha256
from pathlib import Path

from build import HERE, POND, compile_model
from face_shapes import features
from finery import CATALOGUE, finish
from rarity import choose, roll

# A version pins the ordered slot choices. These are compatible standing sets.
OUTFITS = ("tails", "uniform", "vest", "short", "overalls")
STYLES = ("crop", "tousled", "queue", "coils")
HEADWEAR = ("studs", "hoops", "spectacles", "rosette", "beard", "straw")
DYES = ("cloth", "lining", "shirt", "trousers")


ORNAMENTS = (None, "studs", "hoops")
HEADPIECES = (None, None, "rosette", "straw")


# Only inherit the original outfit fields. Visitors have hand-picked faces.
BASE_FIELDS = ("hair", "skin", "eyes", "hairColor", "face", "lid", "build", "cut", *DYES, "details")
NEW_DYES = {
    "brown": ("754937", "382132", "ffde9f", "523c3a"),
    "sea": ("197067", "203c50", "fff0c9", "253047"),
    "copper": ("b95732", "512733", "f4d49e", "43393a"),
    "lapis": ("3855ae", "1c244d", "f9ce96", "392c50"),
    "midnight": ("2e2453", "782854", "d0bdf0", "231c38"),
    "aurora": ("107773", "501958", "ffcf86", "242346"),
}


def wardrobe(recipes, pack, actor):
    """V4 keeps the V3 face, build-independent colouring and identity."""
    original = resident(recipes, pack, actor, version=3)

    def draw(slot, items):
        return choose(pack, actor, slot, {k: CATALOGUE[slot][k] for k in items})

    outfits = {r["cut"]: r for r in recipes.values() if r["cut"] != "seated"}
    palettes = {r["palette"]: tuple(r[k] for k in DYES) for r in recipes.values()}
    palettes.update(NEW_DYES)
    garment = outfits[draw("cut", outfits)]
    palette = draw("palette", palettes)
    # The full ringlet tail and braided uniform can exceed the 40k mesh
    # budget. Avoid stacking dense accessories on either silhouette.
    styles = {r["hair"] for r in recipes.values()}
    uniform = garment["cut"] == "uniform"
    if uniform:
        styles.discard("ringlets")
    hair = draw("hair", styles)
    details = [k for k in garment["details"] if k not in HEADWEAR]
    hat = hair != "ringlets" and roll(pack, actor, "hat", 100) < 24
    if hat:
        details.append(draw("detail", ("straw", "rosette")))
    if not (hat and uniform) and roll(pack, actor, "glasses", 100) < 16:
        details.append("spectacles")
    original.update(
        version=4,
        cut=garment["cut"],
        build=garment["build"],
        details=details,
        hair=hair,
        palette=palette,
    )
    original.update(zip(DYES, palettes[palette], strict=True))
    return finish(pack, actor, original)


def resident(recipes, pack, actor, version=2):
    """V1 ties faces to hair. V2 separates them. V3 adds facial slots. V4 weights wardrobe pieces."""
    if version == 4:
        return wardrobe(recipes, pack, actor)
    if version not in (1, 2, 3):
        raise ValueError("Unknown traveller appearance version")

    style_version = min(version, 2)

    def pick(slot, items, source=style_version):
        key = json.dumps(
            [f"traveller-{source}", pack, actor, slot], separators=(",", ":")
        )
        index = int.from_bytes(sha256(key.encode()).digest()[:8], "big")
        return items[index % len(items)]

    outfits = {r["cut"]: r for r in recipes.values()}
    styles = {r["hair"]: r for r in recipes.values()}
    choices = [recipes[k] for k in sorted(recipes)]
    outfit = outfits[pick("coat", OUTFITS)]
    style = pick("hair", STYLES)
    palette = pick("dye", choices)
    recipe = {k: v for k, v in outfit.items() if k in BASE_FIELDS}
    recipe.update({key: palette[key] for key in DYES})
    recipe["hair"] = style
    for key in ["skin", "eyes", "hairColor"]:
        recipe[key] = pick(key, choices)[key]
    if version == 3:
        # Keep V2 styling for the same pack and ID. Only face slots use new seeds.
        recipe.update(features(lambda slot, items: pick(slot, items, version)))
    else:
        portrait = styles[style] if version == 1 else pick("portrait", choices)
        recipe["lid"] = portrait["lid"]
        recipe["face"] = [
            round(v + pick(f"face-{i}", range(-20, 21)) * 0.001, 3)
            for i, v in enumerate(portrait["face"])
        ]
    recipe["details"] = [d for d in outfit["details"] if d not in HEADWEAR]
    if version == 1:
        recipe["details"] += [
            d for d in portrait["details"] if d in HEADWEAR and d != "beard"
        ]
    else:
        recipe["version"] = version
        recipe["hairVariant"] = pick("locks", range(4))
        for slot, options in [
            ("earrings", ORNAMENTS),
            ("headpiece", HEADPIECES),
            ("eyewear", (None, None, "spectacles")),
        ]:
            item = pick(slot, options)
            if item:
                recipe["details"].append(item)
    return recipe


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pack")
    parser.add_argument("actor")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--version", type=int, choices=(1, 2, 3, 4), default=4)
    args = parser.parse_args()
    if (
        not re.fullmatch(r"[a-z0-9_-]+", args.actor)
        or args.output.resolve() == POND.resolve()
    ):
        parser.error("Use a simple actor ID and a separate preview directory")
    recipes = json.loads((HERE / "recipes.json").read_text())
    recipe = resident(recipes, args.pack, args.actor, args.version)
    args.output.mkdir(parents=True, exist_ok=True)
    compile_model(
        POND / "vale.glb", args.output / (args.actor + ".glb"), args.actor, recipe, stage_sculpt=True
    )
