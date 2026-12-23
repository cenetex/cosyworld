"""Choose the clumps for each haircut, in head-local centimetres."""

import numpy as np
from clumps import Coiffure

COVERED = {"straw", "helm", "crest", "cap", "brim", "wings", "scarf", "veil"}
QUEUE, KNOT, SHOULDER = (np.pi, 2.05), (np.pi, 1.5), (-2.5, 2.1)


def cut(trim, recipe, tint, rng):
    """Low, close clumps go under hats and veils; bare heads get full height."""
    do = Coiffure(trim, recipe["face"][:2], tint, rng)
    style = recipe["hair"]
    covered = COVERED.intersection(recipe["details"])
    lift, flick = (0.15, 0.2) if covered else (1.0, 1.0)
    if style == "tonsure":
        receding(do)
    elif style == "ringlets":
        do.mop(part=0.4, fringe=1.15, side=1.6, nape=1.8, big=11, width=2.5, lift=1.8 * lift, flick=0.7,
               curl=1.1, turns=1.5, hang=5, open_brow=0.25, steps=16, medium=9, small=4)
    elif style == "coils":
        do.curls(58, lift=1.5 * lift, width=1.8, steps=8)
    elif style == "tousled" and not recipe.get("greek"):
        do.curls(56, lift=2.0 * lift, width=1.9, fringe=1.12, side=1.7, flick=0.9, steps=9)
    elif style == "tousled":
        do.mop(part=-0.35, fringe=1.25, side=1.75, nape=2.3, big=13, width=2.5, lift=1.6 * lift,
               flick=1.6 * flick, curl=0.8, turns=1.3, medium=15, small=8, steps=15)
    elif style == "crop":
        do.mop(part=0.5, fringe=1.08, side=1.62, nape=2.2, big=15, width=2.2, lift=0.2 * lift, flick=0.1,
               curl=0.3, open_brow=0.1, medium=16, small=0)
    elif style == "short":
        do.mop(part=0.4, fringe=1.17, side=1.65, nape=2.3, big=12, width=2.6, lift=0.8 * lift,
               flick=0.6 * flick, curl=0.35, medium=12, small=5)
    elif style == "wave":
        do.mop(part=0.3, fringe=1.12, side=1.65, nape=1.95, big=12, width=2.6, lift=1.1 * lift,
               flick=0.5 * flick, curl=0.7, turns=1.6, hang=3.5, medium=8, small=3, steps=13)
    elif recipe.get("school") in ("ruby", "noor"):
        do.fall(17, part=-0.2, width=2.6, lift=1.1, flare=0.4, curl=0.25, turns=1, bangs=6, steps=16)
    elif style == "bob":
        do.fall(8.5, part=-0.3, width=2.7, lift=1.3 * lift, flare=0.6, curl=0.6, turns=1.2, bangs=5, steps=16)
    elif style == "loose":
        do.fall(23, lift=0.7 * lift, flare=0.8 if covered else 2.6, curl=0.8, turns=2.0, steps=16, count=7)
    elif style == "queue":
        do.comb(QUEUE, part=-0.35, lift=0.55 * lift)
    elif style == "plait":
        do.comb(SHOULDER, part=0.3, lift=0.5 * lift, reach=0.45, near=0.3)
    elif style == "knot":
        do.comb(KNOT, part=0.0, lift=0.7 * lift)
        bun(trim, tint)
    else:
        raise ValueError(f"Unknown haircut {style}")


def receding(do):
    """Two rows wrap the ears and nape and leave the dome bare."""
    for row, (top, low, width, shade) in enumerate(((1.3, 2.4, 2.0, 0.88), (1.12, 2.0, 1.7, 1.03))):
        count = 13 - 2 * row
        for i in range(count):
            f = 2 * i / (count - 1) - 1
            do.add((np.pi + 1.8 * f, top + 0.1 * abs(f)), (np.pi + 1.8 * f + 0.1 * (-1) ** i, low - 0.4 * abs(f)),
                   width, shade, lift=0.45 + 0.35 * row, flick=0.7, sway=0.4 * (-1) ** i, curl=0.25, phase=i,
                   root_width=0.12, base=-1.1, steps=12)


def bun(trim, tint):
    """A knot of three broad coils over a round core."""
    trim.bead([0, 2, -11.4], [5.2, 4.9, 4.4], 0.8 * tint, n=12)
    f = np.linspace(0, 1, 16)
    for i in range(4):
        a = f * 4.4 + i * np.pi / 2
        r = 4.6 - 2.6 * f
        path = np.column_stack([r * np.cos(a), 2 + r * np.sin(a), -12.2 - 3.6 * np.sin(1.5 * f)])
        trim.cord(path, 0.05 + 1.7 * np.sin(0.35 + 2.75 * f) ** 0.7, tint * (0.92 + 0.06 * i), n=6)
