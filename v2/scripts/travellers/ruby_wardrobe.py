"""Contemporary school outfits on the labelled traveller pattern."""

from wardrobe import dye


def dress(body, metal, trim, recipe, tags):
    body.remove("ties", "bootTopL", "bootTopR")
    metal.remove("boots", "tieBuckle")
    dye(body, "boots", recipe["shoes"])
    for side in ("L", "R"):
        dye(body, "shins" + side, recipe["trousers"])
        dye(body, "sleeve" + side, "ffedc1" if recipe["school"] == "ravi" else recipe["cloth"])
        dye(body, "cuff" + side, recipe["lining"])
