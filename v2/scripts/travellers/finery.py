"""A wardrobe catalogue shared by directed costumes and procedural residents."""

from rarity import WEIGHTS, choose, roll


def tiers(*groups):
    return {key: tier for tier, group in zip(WEIGHTS, groups) for key in group.split()}


# IDs are local to a slot. A tide border and sea-glass drops are separate pieces.
CATALOGUE = {
    "hair": tiers(
        "crop short coils bob tonsure bald",
        "tousled wave loose spiky",
        "knot queue plait",
        "ringlets pond",
    ),
    "cut": tiers(
        "short vest chiton himation seated",
        "overalls uniform chlamys",
        "tails apron peplos",
        "coat chassis",
    ),
    "locks": tiers("wisps", "ringlets", "twists"),
    "weave": tiers("reed", "tide", "vine", "sun"),
    "jewel": tiers("amber", "tide", "lyre", "palmette", "eclipse astrolabe"),
    "palette": tiers(
        "brown linen cream sand olive rust slate umber ochre moss cedar clay",
        "crimson ivory plum red navy sea black copper bramble lagoon",
        "oxblood scarlet mist saffron iris lapis poppy honey iriswood",
        "tyrian midnight",
        "aurora",
    ),
    "detail": tiers(
        "ribbing pouch hood shortbeard beard studs cap headband",
        "straw chain sash bow hoops veil scarf brim longbeard",
        "garden braid rosette spectacles helm curlybeard laurel pendant",
        "diadem crest horns feathers",
        "crown serpents wings brooch",
    ),
}
# Body and facial traits, conditions and mobility aids are outside the wardrobe.
TRAITS = {"satyr", "cyclops", "shade", "clouded", "heavybrow", "broadnose"}

LABELS = {
    "hair": {
        "pond": "Midnight sweep",
        "crop": "Close crop",
        "spiky": "Windblown spikes",
        "queue": "Low ponytail",
        "tonsure": "Receding curls",
        "bald": "Bare head",
        "wave": "Soft waves",
    },
    "locks": {
        "wisps": "Swept wisps",
        "twists": "Rope twists",
        "ringlets": "Temple curls",
    },
    "cut": {
        "coat": "Pond greatcoat",
        "chassis": "Bare chassis",
        "seated": "Cropped jacket",
        "short": "Short jacket",
        "tails": "Tailcoat",
    },
    "weave": {
        "reed": "Reed chevrons",
        "tide": "Tide scallops",
        "vine": "Vine embroidery",
        "sun": "Sunburst trim",
    },
    "jewel": {
        "amber": "Amber studs",
        "tide": "Sea-glass drops",
        "lyre": "Lyre pendants",
        "palmette": "Palmette comb",
        "eclipse": "Eclipse drops",
        "astrolabe": "Astrolabe circlet",
    },
    "detail": {
        "shortbeard": "Short beard",
        "longbeard": "Long beard",
        "curlybeard": "Curled beard",
        "brooch": "Pond brooch",
        "pendant": "Teal pendant",
        "straw": "Straw hat",
        "braid": "Braided trim",
        "garden": "Garden tools",
        "helm": "Bronze helmet",
    },
}

VALE = {
    "hair": "pond",
    "cut": "coat",
    "palette": "midnight",
    "locks": "wisps",
    "details": ["brooch", "pendant"],
}


def pieces(recipe):
    items = [(slot, recipe[slot]) for slot in CATALOGUE if recipe.get(slot)]
    items.extend(("detail", k) for k in recipe["details"] if k not in TRAITS)
    return [piece(slot, key) for slot, key in items]


def piece(slot, key):
    return {
        "slot": slot,
        "id": key,
        "name": LABELS.get(slot, {}).get(key, key.capitalize()),
        "rarity": CATALOGUE[slot][key],
    }


def finish(pack, actor, recipe):
    """Restrict drawing to fitted pieces before choosing their tiers."""
    from regalia import compatible

    def draw(slot, allowed):
        return choose(pack, actor, slot, {k: CATALOGUE[slot][k] for k in allowed})

    hair = recipe["hair"]
    if hair not in ("tonsure", "bald"):
        locks = ["wisps"]
        if hair in ("wave", "loose", "tousled", "coils", "ringlets"):
            locks.append("ringlets")
        if hair in ("plait", "knot", "queue", "bob"):
            locks.append("twists")
        recipe["locks"] = draw("locks", locks)
    if roll(pack, actor, "embroidered", 100) < 66:
        recipe["weave"] = draw("weave", CATALOGUE["weave"])
    jewels = [k for k in CATALOGUE["jewel"] if compatible(recipe, k)]
    crowded = (
        hair == "ringlets" or recipe["cut"] == "uniform"
    ) and "spectacles" in recipe["details"]
    if jewels and not crowded and roll(pack, actor, "adornment", 100) < 48:
        recipe["jewel"] = draw("jewel", jewels)
    return recipe


# Keep the silhouettes, colours and roles from the original story pack.
GREEK_ACCENTS = {
    "greek-academy-socrates": (None, None, None),
    "greek-academy-plato": ("tide", "ringlets", None),
    "greek-academy-aristotle": ("vine", "wisps", None),
    "greek-antigone": ("vine", "ringlets", None),
    "greek-ismene": ("tide", "twists", None),
    "greek-creon": ("sun", "wisps", None),
    "greek-shipmaster": ("tide", "wisps", "tide"),
    "greek-pagasae-pilot": ("tide", None, None),
    "greek-rhapsode": ("reed", "twists", "lyre"),
    "greek-story-aeschylus-eumenides-first": ("sun", "wisps", None),
    "greek-story-aeschylus-eumenides-second": ("vine", "wisps", None),
    "greek-story-aeschylus-agamemnon-second": ("vine", "ringlets", "eclipse"),
    "greek-story-euripides-medea-second": ("sun", "wisps", "lyre"),
    "greek-story-aristophanes-peace-second": ("tide", "wisps", None),
}


def greek_costume(row, recipe):
    actor = row["actor"]
    recipe["palette"] = row["cloth"]
    if actor in GREEK_ACCENTS:
        for key, value in zip(
            ("weave", "locks", "jewel"), GREEK_ACCENTS[actor], strict=True
        ):
            if value:
                recipe[key] = value
    else:
        recipe = finish("greek-drama", actor, recipe)
    if "coif" in recipe:
        # A dressed head already has its own face-framing locks.
        recipe.pop("locks", None)
    return recipe
