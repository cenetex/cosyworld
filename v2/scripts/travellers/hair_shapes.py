"""Choose the clumps for each haircut, in head-local centimetres."""

import numpy as np
from clumps import Coiffure, loft
from coiffures import dress, flowing, sides
from hair_flow import COVERED, spiky
from spikes import fringe, settings, spikes

BANDS = COVERED | {"headband", "laurel", "diadem", "crown", "serpents"}
FITTED = {"helm", "crest", "cap", "brim", "wings"}
CROPS = {"curls", "tight", "swept", "fringe", "curtain", "thin", "close"}
QUEUE, KNOT, SHOULDER = (np.pi, 2.05), (np.pi, 1.5), (-2.5, 2.1)


def cut(trim, recipe, tint, rng):
    """Low, close clumps go under hats and veils; bare heads get full height."""
    do = Coiffure(trim, recipe["face"][:2], tint, rng)
    do.loft = loft(recipe)
    style = recipe["hair"]
    covered = COVERED.intersection(recipe["details"])
    lift, flick = (0.15, 0.2) if covered else (1.0, 1.0)
    if recipe.get("coif"):
        # Fitted hats and helmets leave only the trimmed sides in view.
        if FITTED.intersection(recipe["details"]) and recipe["coif"] in CROPS:
            sides(do, lift=0.1)
        else:
            dress(do, recipe, tint, 0.45 if covered else 1.0)
    elif style == "bald":
        return
    elif style == "tonsure":
        receding(do)
        if any(d.endswith("beard") for d in recipe["details"]):
            # Close locks join the band to the beard in front of the ear.
            for sign in (-1, 1):
                for i in range(2):
                    do.add((sign * (1.3 - 0.12 * i), 1.3 + 0.1 * i), (sign * (1.2 - 0.12 * i), 1.86), 1.3, 0.95 + 0.05 * i,
                           lift=0.2, base=-0.3, root_width=0.05, thick=0.35, steps=8, sides=5)
    elif style == "ringlets":
        ponytail(do, lift)
    elif style == "coils":
        sides(do, burns=False, rows=1)
        do.curls(42, lift=0.4 * lift, size=2.1, width=2.0, steps=9, fill=34, gap=0.2)
    elif style == "tousled" and not recipe.get("greek"):
        do.under()
        do.curls(40, lift=1.0 * lift, size=2.9, width=2.1, reach=0.3, steps=11, spring=0.45)
        for i, theta in enumerate((-1.0, -0.62, -0.2, 0.25, 0.68, 1.02)):
            do.spiral((0.8 * theta, 0.6), (theta, 1.12 + 0.36 * abs(theta) + 0.08 * (i % 2)), 0.8, size=0.7, turns=1.4,
                      steps=12, lift=1.8 * lift, phase=1.9 * i)
    elif style == "tousled":
        do.under()
        short(do, -0.2, lift=1.3 * lift, flick=flick, curl=0.6, wild=4)
    elif style == "crop" and not recipe.get("greek"):
        sides(do, burns=False, rows=1)
        do.curls(46, lift=0.3 * lift, size=1.7, width=1.7, steps=8, fill=28, gap=0.2, brow=0.14)
    elif style == "crop":
        do.under(2.4, 2.2)
        short(do, 0.35, lift=0.25 * lift, flick=0.1, curl=0.4, width=1.9, fringe=0.9)
    elif style == "short":
        do.under()
        short(do, 0.3, lift=0.8 * lift, flick=0.6 * flick, curl=0.3, wild=2)
    elif style == "spiky":
        do.under()
        sides(do, burns=False, rows=1)
        do.brow(settings(recipe)["part"], count=4, width=1.3)
        if not covered:
            fringe(do, settings(recipe))
    elif style == "wave":
        do.under()
        # Winged roles leave little of the triangle budget for hair.
        short(do, 0.25, lift=1.1 * lift, flick=0.7 * flick, curl=0.7, turns=1.4, steps=10, width=2.5, brow=3,
              counts=(5, 6, 6), sides=5)
        if BANDS.intersection(recipe["details"]) and not covered:
            # A band flattens the locks and opens gaps between them.
            flowing(do, lift, 0.3, most=12)
    elif recipe.get("school") in ("ruby", "noor"):
        do.fall(17, part=-0.2, width=2.6, lift=1.1, flare=-0.7, curl=0.25, turns=1, bangs=6, steps=16)
    elif style == "bob":
        do.fall(8.5, part=-0.3, width=2.7, lift=1.3 * lift, flare=-1.3, curl=0.6, turns=1.2, bangs=5, steps=16)
    elif style == "loose":
        do.fall(23, frame=1.2, lift=0.7 * lift, flare=0.8 if covered else 2.6, curl=0.8, turns=1.9, steps=15, count=7)
    elif style == "queue":
        do.comb(QUEUE, part=-0.35)
        if recipe.get("bang"):
            do.bang(0.35, -1, lift=1.1 * lift)
        else:
            do.sweep(-0.35, 1, lift=1.1 * lift)
    elif style == "plait":
        crossed = recipe.get("hairVariant", 0) % 2
        do.comb(SHOULDER, part=-0.3 if crossed else 0.3, arch=0.32)
        if crossed:
            # The far side is drawn from the parting back behind the ear.
            for i in range(5):
                do.add((-0.28, 0.9 - 0.2 * i), (1.4 + 0.24 * i, 1.72 + 0.14 * i), 2.2, 0.95 + 0.06 * (i % 2), base=0.7,
                       lift=0.3, bow=-0.1, tail=5, root_width=0.25, back=True)
    elif style == "knot":
        do.comb(KNOT)
        bun(trim, tint)
        if not BANDS.intersection(recipe["details"]):
            do.sweep(-0.3, 1, lift=0.7 * lift, aside=recipe.get("fringeAside", 0))
    else:
        raise ValueError(f"Unknown haircut {style}")
    if recipe.get("forelocks"):
        do.forelocks(lift)
    if spiky(recipe):
        spikes(do, settings(recipe))


def short(do, part, *, lift, flick, curl, turns=1, width=2.4, fringe=1.0, wild=0, steps=10, brow=4, counts=(7, 7, 8),
          sides=6):
    """Layers under a parted fringe that stops above the brows."""
    do.brow(part, count=brow, width=5.25 / brow, lift=0.3 + 0.2 * lift)
    do.shag(part, lift=lift, flick=flick, curl=curl, turns=turns, width=width, wild=wild, steps=steps,
            counts=counts, sides=sides)
    locks = []
    for sign in (-1, 1):
        for i, (tip, low, wide, bow) in enumerate(((0.38, 1.20, 0.7, 0.12), (0.72, 1.30, 0.8, 0.12),
                                                   (1.0, 1.58, 0.85, 0.08))):
            locks.append(((part + sign * (0.05 + 0.2 * i), 0.42), (part + sign * tip * (1 - 0.3 * part * sign), low * fringe if i < 2 else low),
                          width * wide, -sign * bow, flick * (0.5 + 0.3 * i)))
    do.fringe(locks, lift=lift + 0.15, curl=curl, turns=turns, steps=steps + 1)


def ponytail(do, lift):
    """Curls drawn up to a high tie, with corkscrews loose at brow and temple."""
    do.comb((np.pi, 0.95), part=0.3, lift=0.3, rows=5, steps=8, nape=6, fine=False)
    do.curls(20, lift=0.9 * lift, size=2.0, width=1.65, steps=8, fill=12)
    for sign in (-1, 1):
        for i, (tip, low, hang) in enumerate(((0.45, 1.16, 0.5), (0.78, 1.28, 1.5), (1.02, 1.45, 5.5))):
            do.spiral((0.3 + sign * 0.15 * i, 0.55), (0.12 + sign * tip, low), hang * (1 if lift > 0.5 else 0.6),
                      lift=1.1 * lift, size=0.75 + 0.1 * i, turns=1.3 + 0.4 * i, steps=13 + 2 * i, phase=1.6 * i,
                      shade=1.0 + 0.06 * (i % 2))


def receding(do):
    """One close band wraps the ears and nape and leaves the dome bare."""
    for row, (top, low, width, shade) in enumerate(((1.35, 2.5, 1.8, 0.88), (1.15, 2.15, 1.6, 1.0))):
        for sign in (-1, 1):
            for i in range(8):
                theta = 1.34 + 1.8 * (i + 0.5 * row) / 7.5
                down = min(low, np.interp(theta, [1.34, 1.6], [1.95, low]))
                do.add((sign * theta, top + 0.12 * (i % 2)), (sign * min(theta + 0.12, 3.3), down), width,
                       shade + 0.05 * (i % 2), lift=0.3, base=-0.5 + 0.25 * row, flick=0.4, curl=0.1, phase=i,
                       root_width=0.05, thick=0.35, steps=9, sides=5)


def bun(trim, tint):
    """A knot of three broad coils over a round core."""
    trim.bead([0, 2, -11.4], [5.2, 4.9, 4.4], 0.8 * tint, n=12)
    f = np.linspace(0, 1, 16)
    for i in range(4):
        a = f * 4.4 + i * np.pi / 2
        r = 4.6 - 2.6 * f
        path = np.column_stack([r * np.cos(a), 2 + r * np.sin(a), -12.2 - 3.6 * np.sin(1.5 * f)])
        trim.cord(path, 0.05 + 1.7 * np.sin(0.35 + 2.75 * f) ** 0.7, tint * (0.92 + 0.06 * i), n=6)
