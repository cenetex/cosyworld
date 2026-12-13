"""Stable wardrobe draws. Rarity belongs to a piece, never to its wearer."""

import json
from hashlib import sha256

# Roll a tier before a piece so adding e.g. a third legendary ornament does not
# make legendary ornaments more frequent. Missing tiers share their weight pro rata.
WEIGHTS = {"common": 60, "uncommon": 25, "rare": 10, "epic": 4, "legendary": 1}


def roll(pack, actor, slot, size):
    key = json.dumps(["traveller-4", pack, actor, slot], separators=(",", ":"))
    return int.from_bytes(sha256(key.encode()).digest()[:8], "big") % size


def choose(pack, actor, slot, options):
    """Draw from an eligible piece ID -> tier mapping, independent of input order."""
    if not options or set(options.values()) - WEIGHTS.keys():
        raise ValueError(f"Invalid wardrobe choices for {slot}")
    tiers = set(options.values())
    ticket = roll(pack, actor, slot + "/tier", sum(WEIGHTS[t] for t in tiers))
    for tier, weight in WEIGHTS.items():
        if tier in tiers:
            if ticket < weight:
                items = sorted(k for k, v in options.items() if v == tier)
                return items[roll(pack, actor, slot + "/piece", len(items))]
            ticket -= weight
    raise AssertionError("Unallocated wardrobe ticket")
