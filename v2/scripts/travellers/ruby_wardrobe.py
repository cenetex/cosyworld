"""Ruby High schoolwear in traveller bind space, in centimetres."""

import numpy as np
from geometry import local, rgb, world
from greek_wardrobe import panel
from hair_flow import TAIL_LOCKS
from wardrobe import dye

GOLD = "f6b33f"
FEET = (("L", 17.8, -2.4, [14, 59, -0.3], [6, 98, 0]),
        ("R", -9, 2.4, [-8.6, 59, 4.5], [-8, 98, 0]))


def haircut(trim, recipe):
    role = recipe["school"]
    tint = rgb(recipe["hairColor"])
    if role == "lyra":
        # Lift the loose queue to a high ponytail. Its two spring joints
        # are fitted after this step, using the reshaped guide centres.
        start = next(i for i, p in enumerate(trim.parts) if len(p[0]) == 15*5)
        for i, (p, _, colors, _, _) in enumerate(trim.parts[start - 2:start + TAIL_LOCKS]):
            q = local(p)
            t = np.repeat(np.linspace(0, 1, 15), 5) if i >= 2 else 0
            q[:, 1] += 13 - 39 * t
            q[:, 2] -= 1 + 7 * np.sin(2.5 * t)
            q[:, 0] -= 6 * t
            p[:] = world(q)
            if i == 1:
                colors[:] = rgb("292132")
        for side in (-1, 1):
            trim.cord([[8 * side, 4, 5], [8 * side, -3, 6], [9 * side, -14, 8],
                       [10 * side, -21, 9]], [1.1, 1.9, 1.2, .1], tint)
    if role == "ravi":
        # Rework the silver-tipped coils of the original older traveller.
        for p, _, colors, _, _ in trim.parts:
            if len(p) == 50:
                colors[:] = tint * np.clip(colors.mean(1, keepdims=True) * 24, .8, 1.5)
    if role in ("ruby", "noor"):
        # Keep a blunt fringe over the brow and long, turned-in locks by the jaw.
        for side in (-1, 1):
            for i in range(6):
                x = side*(9.5+.45*np.sin(i))
                trim.cord([[x*.8, 5, 5-2*i], [x, 0, 5-2*i],
                           [x+side*1.2, -10, 4-2*i], [x+side, -15-.21*i, 4-2*i]],
                          [1.4, 2.1, 2.1, 1.2], tint*(.82+.08*i))
        for i in range(-4, 5):
            x = i * 1.7
            trim.cord([[x * .65, 10, 5], [x * .84, 8, 10.4],
                       [x, 5, 11.65 - .048*x*x], [x + .4, 3.55 - .06*abs(x), 11.4 - .056*x*x]],
                      [.8, 1.58, 1.35, .67], tint * (1 + .15 * (i % 3)), flat=.66)
    if role == "sally-science":
        for i in range(12):
            t = i*np.pi/11
            f = np.linspace(0, 1, 12)
            q = np.column_stack([(11 + 3*f)*np.cos(t) + 1.6*np.cos(11*f+i),
                                 -1 - f*(21+3*np.sin(i)), -10*np.sin(t) + 2*np.sin(10*f+i)])
            trim.cord(q, 2.6*(1-f**4)+.1, tint*(.62+.11*(i%7)), n=5)
        trim.loop([0, 7, 0], [12.5, 12], .98, "174045", axis=1)
        for side in (-1, 1):
            x = 4.8 * side
            trim.bead([x, 7, 12.8], [5.2, 3.46, 1.15], "45979a", n=16)
            trim.loop([x, 7, 12.8], [5.08, 3.4], .65, "16424c", steps=24)
            trim.loop([x, 7, 13.3], [4.84, 3.14], .29, GOLD, steps=24)
            trim.cord([[x-2, 6.5, 14.1], [x, 9, 14.0]], .27, "fff2ba")


def school_skirt(trim, recipe, tags):
    role = recipe["school"]
    length, width = {"lyra": (74, 26), "indra": (32, 32), "ruby": (67, 24)}[role]
    t = np.arange(64) * np.pi / 32
    u = np.linspace(0, 1, 10)[:, None]
    pleat = np.sin(t * 16 - .27 * u)
    fold = pleat * (.22 if role == "ruby" else 1.32)
    lift = .39 * pleat
    if recipe.get("stageSculpt"):
        sweep = (1 - u)**2
        pleat = np.sin(16 * t + sweep * (.74 + .43 * np.sin(3 * t)))
        fold = pleat * (.32 if role == "ruby" else 1.62) * (1 - .58 * u)
        lift = sweep * (.58 * pleat + 1.53 * np.cos(t - .24) + .68 * np.cos(3 * t))
    r = (1-u) * width + u * (13 if role == "indra" else 15) + fold
    points = np.stack([
        -3*u + r * np.cos(t),
        length + (110-length)*u + lift,
        1 - (.70*r + 1.8) * np.sin(t),
    ], axis=-1)
    color = rgb(recipe["trousers"]) * (1 + .18 * fold[..., None])
    color[0] *= .63
    tags["apron"].append(len(trim.parts))
    tags["fabric"][len(trim.parts)] = .63
    panel(trim, points, color, "Drape", True)


def school_legs(body, trim, recipe, tags):
    role, trousers = recipe["school"], recipe["trousers"]
    body.remove("trousers", "shinsR", "shinsL")
    # Move the short jacket pattern's trouser cuffs down to the shoes.
    for p, _, colors, _, bone in trim.parts:
        if bone.startswith("Shin."):
            p[:, 1] = .12 + (p[:, 1] - .38)*.55
            p[:, 0] = (.178 if bone == "Shin.L" else -.09) + (p[:, 0] - p[:, 0].mean())*.79
            colors[:] = rgb(recipe["shoes"])
    if role != "mika":
        school_skirt(trim, recipe, tags)
    # Keep a continuous fitted lining below the pleats as the leg bends.
    trim.lathe([(88, 8, 6, 0), (94, 15, 10, 0), (106, 15, 11, 0),
                (112, 12, 10, 0)], trousers, "Hips", 20, [-2, 0, 0])
    for side, x, z, knee, hip in FEET:
        shin, thigh = "Shin." + side, "Thigh." + side
        skin = recipe["skin"]
        middle = np.array([x, 11, z]) * .34 + np.array(knee) * .66
        trim.cord([[x, 6, z], [x, 14, z], middle, knee], [3.9, 3.8, 5.35, 4.9], skin, shin, 12)
        trim.bead(knee, [5.05] * 3, skin, thigh, 12)
        hem = {"lyra": 73, "indra": 60, "ruby": 67, "mika": 60}[role]
        lining = np.array(knee) + (np.array(hip)-knee)*(hem-59)/39
        trim.cord([knee, lining], [5, 5.9], skin, thigh, 12)
        trim.cord([lining, hip], [6.1, 8.6], trousers, thigh, 12)
        if role == "mika":
            leg = np.array(knee)
            trim.cord([leg, leg+[0, 3, 0], hip, np.array(hip)+[0, 2, 0]],
                      [9.7, 9.96, 9.05, 7.5], trousers, thigh, 16)
            trim.cord([leg+[0, 2, 0], leg+[0, 2.65, 0]], 10, "866c51", thigh, 16)
            sign = 1 if side == "L" else -1
            pocket = leg+[sign*6.6, 12, 6]
            trim.bead(pocket, [3.9, 7.5, 4.5], trousers, thigh)
            trim.bead(pocket + [sign, 4.8, .7], [3, 3, 4.8], "99845e", thigh)
            continue
        sock = "f4f4ff" if role == "lyra" else trousers
        hem = {"lyra": 48, "ruby": 40, "indra": 19}[role]
        top = np.array([x, 9, z]) * (1-(hem-9)/50) + np.array(knee) * ((hem-9)/50)
        trim.cord([[x, 7, z], [x, 14, z], top-[0, 2, 0], top],
                  [4.3, 4.4, 5.99, 5.77], sock, shin, 14)
        if role == "ruby":
            trim.lathe([(7, 5.5, 6, 0), (24, 5.9, 6, 0), (25, 6, 6.1, 0)],
                       recipe["shoes"], shin, 12, [x, 0, z])
            for y in (12, 16, 20):
                for direction in (-1, 1):
                    trim.cord([[x-2.7, y, z+5.7], [x+2.7, y+3*direction, z+5.7]],
                              .37, "6e2b42", shin)


def knitwear(body, metal, trim, recipe, tags):
    role, cloth, dark = recipe["school"], recipe["cloth"], recipe["lining"]
    body.remove("lapels", "waistcoat", "coat", "shirt")
    metal.remove("lapels", "shirt")
    if role == "lyra":
        body.remove("belt")
        metal.remove("belt")
        tags["fabric"][len(trim.parts)] = .7
        trim.lathe([(100, 20, 17.5, 0), (104, 20, 17.5, 0), (109, 21, 17.7, 0),
                    (123, 18.5, 15, 0), (137, 18.5, 14, 0), (145, 16, 12, 0),
                    (149, 9, 9, 0)], cloth, "Chest", 32, [-4, 0, 0], .023)
        trim.loop([-4, 102, 0], [17.6, 20.3], .59, dark, "Chest", axis=1, steps=32)
        trim.bead([-6, 139, -12], [16, 12, 8], dark, "Chest", 16)
        for y, color in ((142, dark), (145, cloth), (148, cloth)):
            trim.cord([[-14, y+2, -9], [-20, y, 0], [-15, y-3, 13], [-6, y-5, 16],
                       [4, y-3, 13], [9, y, 0], [3, y+2, -9]], 2.5, color, "Chest", 9)
        for side in (-1, 1):
            x = -6 + side*3.7
            trim.cord([[x, 146, 13], [x, 139, 16.4], [x+side, 127+side, 16.4]],
                      .47, "faf9f6", "Chest")
            trim.bead([x+side, 127+side, 16.4], [.58, 1.6, .58], dark, "Chest")
        trim.cord([[-17, 112, 15.8], [-12, 120, 16.8], [2, 120, 16.8], [7, 112, 15.8]],
                  .47, dark, "Chest")
        return
    varsity = role in ("ravi", "mika")
    trim.lathe([(108, 14, 12, 0), (126, 14, 12, 0), (137, 15, 12, 0),
                (143, 14, 11, 0), (147, 7, 7, 0)], recipe["shirt"], "Chest", 24, [-5, 0, 0])
    # The two edges of the open front share a continuous back. The plaid
    # follows the curved fabric between each placket and the side seam.
    y = np.linspace(99, 147, 33)[:, None]
    edge = .28 + .16*np.clip((y-137)/10, 0, 1)
    t = edge + (2*np.pi-2*edge)*np.linspace(0, 1, 65)
    width = np.interp(y, [99, 111, 123, 138, 143, 147], [20, 18, 16, 18, 16, 9])
    radius = width + .25 * np.sin(t*9+y*.07)
    lift = .25 * np.cos(7 * t)
    if recipe.get("stageSculpt"):
        opening = np.maximum(0, np.cos(t))
        collar = np.clip((y - 138) / 9, 0, 1)
        slack = np.clip((116 - y) / 17, 0, 1)
        lift += slack * (2.1 * opening**4 - .9 * np.sin(3 * t))
        lift -= collar * 3.1 * opening**3
        radius += .82 * slack * np.sin(6 * t + .13 * y) + .96 * collar**2
    x = -3 - .066*(y-99) + radius*np.sin(t)
    z = (radius*.52+5) * np.cos(t)
    points = np.stack([x, y + lift, z], axis=-1)
    colors = rgb(cloth) * (1 + .11*np.sin(9*t+y*.07)[..., None])
    if role == "sami":
        plaid = (np.cos(y*.82) + np.cos(t*11))
        colors *= (.65 + .34*np.tanh(2*plaid))[..., None]
        for slot in ("sleeveL", "sleeveR"):
            section = body.section(slot)
            a, b, c = body.p[section].T * 100
            stripe = np.cos(b*.83) + np.cos((a+.4*c)*.83)
            body.color[section] *= (.63 + .33 * np.tanh(2*stripe))[:, None]
    colors[:, (0, -1)] = rgb(dark)
    colors[:3] = rgb(dark)
    if varsity:
        colors[1] = rgb(GOLD)
    tags["fabric"][len(trim.parts)] = .7
    panel(trim, points, colors, "Chest")
    for offset, color in ((0, dark), (1, GOLD if varsity else cloth), (2, cloth)):
        trim.cord(points[-1]+[0, offset, 0], .91, color, "Chest", 5)
    if role == "ravi":
        # An appliqué school initial on the chest of the varsity jacket.
        for radius, color in ((.91, "7f1730"), (.64, "ffe2a2")):
            for coords in (((24, 6), (29, 6), (29, 9), (27, 9), (27, 6)),
                           ((27, 7), (24, 9))):
                trim.cord([points[i, j]+[.8, 0, .8] for i, j in coords], radius, color, "Chest")
    for i in range(4, 29, 5):
        trim.bead(points[i, 1], [.77, .77, .77], GOLD if varsity else dark, "Chest")
    for j in (3, -4):
        trim.cord([points[6, j], points[11, j+np.sign(j)*3]],
                  .66, "ffe1a5" if varsity else dark, "Chest")


def dress(body, metal, trim, recipe, tags):
    role = recipe["school"]
    haircut(trim, recipe)
    body.remove("ties", "bootTopL", "bootTopR")
    metal.remove("boots", "tieBuckle")
    dye(body, "boots", recipe["shoes"])
    for side in ("L", "R"):
        dye(body, "shins" + side, recipe["trousers"])
        dye(body, "sleeve" + side, "ffedc1" if role == "ravi" else recipe["cloth"])
        dye(body, "cuff" + side, recipe["lining"])
    for side in ("L", "R"):
        sleeve = body.p[body.section("sleeve" + side)]
        if recipe["cut"] == "short":
            sleeve[:, 1] -= .026*np.clip((sleeve[:, 1]-1.36)*12, 0, 1)
    if role in ("lyra", "indra", "ruby", "mika"):
        school_legs(body, trim, recipe, tags)
    if recipe["cut"] == "short":
        knitwear(body, metal, trim, recipe, tags)
    if role in ("noor", "professor-edward"):
        coat = body.p[body.section("coat")]
        low = np.maximum(0, 1.11 - coat[:, 1])
        coat[:, 1] += low*.53
        coat[:, [0, 2]] *= 1 - .79*low[:, None]
        trim.lathe([(129, 9, 11.8, 0), (143, 10, 10, 0), (146, 7, 8, 0),
                    (153, 5.8, 5.8, 0)], recipe["shirt"], "Chest", 20, [-6, 0, 0])
    if role in ("ruby", "sally-science"):
        coat = body.p[body.section("coat")]
        coat[:, 1] += .29*np.maximum(0, 1.04-coat[:, 1])
    if role == "professor-edward":
        trim.cord([[-6, 146, 9], [-5.8, 143, 11.3], [-5.3, 136, 12.6],
                   [-4, 117, 13], [-4, 114, 13]], [2.6, 1.6, 2, 2.7, .12],
                  "27452c", "Chest", 7, .45)
    if role == "ruby":
        trim.cord([[-10, 148, 5], [-6, 138, 11], [-1, 148, 5]], .32, GOLD, "Chest")
        trim.bead([-6, 138, 11], [1.46, 2.07, 1.2], "c42347", "Chest")
