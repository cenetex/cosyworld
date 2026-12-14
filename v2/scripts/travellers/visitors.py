"""Pack the named Academy visitors, the Willows, RATi, Boardy and the Archive."""

import argparse
import csv
import json
import tempfile
from pathlib import Path

import numpy as np
from build import GAME, HERE, POND, compile_model
from face_shapes import EYES, HEADS, JAWS, MOUTHS
from geometry import local, rgb, unit, world
from greek_pack import build_pack
from greek_wardrobe import panel
from wardrobe import dye

OUTPUT = GAME / "assets/visitors-stage"
GILT = "edb253"


def recipe_for(record):
    look = dict(record)
    actor = look.pop("id")
    width, height, jaw, _, _ = HEADS[look["headFamily"]]
    aperture, slope = EYES[look["eyeShape"]]
    jaw += JAWS[look["jawShape"]][0]
    return dict(
        look, version=3, visitor=actor, freckles=actor == "hoppycat-hoppy-cat",
        build=int(look["build"])/100, eyeSpacing=float(look["eyeSpacing"]),
        details=look["details"].split(), hairVariant=int(look["hairVariant"]),
        locks=look["locks"] or None, lid=aperture,
        face=[width, height, round(jaw, 2), MOUTHS[look["mouthShape"]][0], slope],
    )


def parcel(trim):
    """Fold a kraft carton over the head rig, with ink-blue raised marks."""
    # One plane per panel keeps the folds sharp under the ink light.
    def sheet(origin, across, up, color):
        normal = unit(np.cross(across, up))
        p = np.array([origin, origin+across, origin+up, origin+across+up])
        trim.add(p, np.tile(normal, (4, 1)), np.array([[0, 1, 2], [1, 3, 2]]), color, "Head")

    x, y, z = np.diag([33., 29., 31.])
    low = -.5*(x+y+z) + [0, 2, 0]
    high = low + x + y + z
    sheet(low+z, x, y, "e6a759")
    sheet(low, y, x, "af6d37")
    sheet(low, z, y, "bf783c")
    sheet(high, -y, -z, "d99244")
    sheet(low+y, z, x, "f1bb74")
    sheet(low, x, z, "a36031")
    sheet(low+z+.42*x+.78*y+[0, 0, .06], .16*x, .22*y, "aa662f")
    sheet(low+y+.42*x+[0, .06, 0], z, .16*x, "bf7a37")
    for sx in (-1, 1):
        t = np.linspace(-1, 1, 13)
        trim.cord(np.stack([sx*6.8 + 3*t, 5.8-3.2*t*t, t*0+15.61], 1), .96, "114d91", n=8)
        trim.loop([sx*16.6, .5, .5], [5, 5], 1.31, "443635", axis=0)
        trim.loop([sx*17.4, .5, .5], [3.9, 3.9], .52, "237eb5", axis=0)
    trim.cord(np.stack([8*t, -5.4+3*t*t, t*0+15.61], 1), 1.01, "114d91", n=8)


def moth_wings(trim):
    """Penny's two pairs of creased, scalloped paper wings."""
    for side in (-1, 1):
        for upper in (True, False):
            u, v = np.meshgrid(np.linspace(0, 1, 14), np.linspace(-1, 1, 10))
            w = np.sin(u*np.pi)**.63
            x = -5 + side*(5+u*(48 if upper else 39) - 5*u*v*v)
            y = 135 + (34 if upper else -23)*u + 13*w*v
            z = -14 - 8*u + 1.5*v*v + 1.5*w*np.cos(10*v)
            p = np.stack([x, y, z], axis=-1)
            color = rgb("ffe3a1") * (1+.22*np.cos(10*v))[..., None]
            color[:, 9:11] *= rgb("da8a4d")
            color[:, 12:] *= rgb("904824")
            color[[0, -1]] = rgb("ae632d")
            panel(trim, p if side == 1 else p[::-1], color if side == 1 else color[::-1], "Chest")
            for k in (1, 4, 7):
                trim.cord(p[k]+[0, 0, .2], .24, "b37139", "Chest", 4)
            spot = p[4, 10]+[0, 0, .8]
            trim.bead(spot, [3.4, 3.8, 1.6], "75422a", "Chest")
            trim.bead(spot+[0, 0, 1.4], [1.84, 2.1, .62], "fff8c3", "Chest")
        trim.cord([[2*side, 11, -1], [8*side, 16, -2], [15*side, 20, -3]],
                  [.4, 1.8, .12], GILT, flat=.66)


def satchel(trim, actor):
    trim.cord([[8, 143, -2], [6, 142, 11], [1, 135, 17], [-8, 119, 17.5],
               [-17, 103, 16], [-24, 96, 13]], 1.64, "935425", "Chest", flat=.51)
    trim.bead([-22, 91, 14], [11, 10, 5], "673922", "Hips", 12)
    trim.bead([-22, 95, 17.7], [11, 6, 2], "aa6430", "Hips", 12)
    trim.loop([-22, 91, 19.4], [2, 2], .61, GILT, "Hips", steps=14)
    if actor != "hoppycat-penny-vellum":
        for i, color in enumerate(("30799b", "f8ce6a", "a43128")):
            trim.cord([[-21+i*2, 98, 16], [-24+4*i, 106+i, 14]], .7, color, "Hips")


def hair_finish(body, trim, look, role):
    tint = rgb(look["hairColor"])
    if role == "baudrillard":
        # Sweep the crop into two thinning rows, clear the scalp, and
        # keep the original order of locks for the Ink tangent pass.
        body.remove("hair")
        look["hair"] = "tonsure"
        for points, _, _, _, _ in trim.parts:
            if len(points) != 40:
                continue
            q = local(points)
            t = np.clip((q[:, 1]-2)/12, 0, 1)
            q[:, 1] -= 5*t
            q[:, 2] -= 9*t + .65*np.maximum(q[:, 2], 0)
            q[:, 0] *= 1 + .17*t
            points[:] = world(q)
    if role == "willows-vodnik":
        for p, _, _, _, bone in trim.parts:
            if bone == "Head":
                q = local(p)
                q[:, [0, 2]] *= 1 - .27*np.clip((q[:, 1:2]-3)/7, 0, 1)
                p[:] = world(q)
    if role in ("hoppy-cat", "ledger-opus", "mira-meraki"):
        # The short curls turn with the head. The longer locks fall over
        # the shoulders and move with the chest when the reader turns.
        length = {"hoppy-cat": 42, "ledger-opus": 76, "mira-meraki": 28}[role]
        t = np.linspace(0, 1, 16)
        count = 10 if role == "mira-meraki" else 20
        for i in range(count):
            angle = i*np.pi/(count-1)
            curl = 15*t + 1.27*i
            x = -8 + (9.5+15*t**.64)*np.cos(angle) + 2.1*np.sin(curl)
            y = 162 - t*(length+6*np.sin(i))
            z = .5 - 10*np.sin(angle) - 13*t**.55 + 2*np.cos(curl)
            path = np.column_stack([x, y, z])
            value = tint*(.52+.18*(i%5))
            if role == "mira-meraki" and i % 4 == 1:
                value = rgb("138676")
            trim.cord(path, .15+2.7*np.sin(.72+2.42*t)**.63, value, "Chest", 5)
    if role in ("staticwashere", "arc"):
        for i in range(9):
            a = i*np.pi/8
            side, top = np.cos(a), np.sin(a)
            trim.cord([[6*side, 5+4*top, 0], [10*side, 4+7*top, 1],
                       [16*side, (6 if i%2 else 3) + 13*top, -1]],
                      [2.5, 2.6, .05], tint*(.69+.19*(i%4)), n=5)


def shirt_front(body, metal, trim, look, role, tags):
    body.remove("lapels", "waistcoat", "coat", "shirt")
    metal.remove("lapels", "shirt")
    cloth = look["cloth"]
    if role == "hoppy-cat":
        body.remove("belt")
        metal.remove("belt")
        tags["fabric"][len(trim.parts)] = .72
        trim.lathe([(98, 16.5, 14, 0), (102, 16.5, 14, 0), (107, 19, 15, 0),
                    (129, 17, 13, 0), (139, 18, 13, 0), (147, 11, 10, 0)],
                   cloth, "Chest", 28, [-5, 0, 0], .04)
        trim.bead([-6, 138, -12], [14, 12, 9], "13478b", "Chest", 16)
        for y, color in ((142, "123870"), (145, cloth), (148, "3678da")):
            trim.cord([[-14, y+2, -9], [-19, y, 0], [-15, y-3, 12], [-6, y-6, 15],
                       [4, y-3, 12], [8, y, 0], [3, y+2, -9]], 2.58, color, "Chest", 9)
        for side in (-1, 1):
            x = -6 + side*3.7
            trim.cord([[x, 145, 13], [x, 139, 16.4], [x+side, 125+side, 15.8]],
                      .46, "acc9ef", "Chest")
        return
    # The blouse, shirt and vest share a tapered shoulder seam.
    vest = role == "willows-swede"
    tags["fabric"][len(trim.parts)] = .58
    trim.lathe([(110, 14, 12, 0), (116, 15, 12.6, 0), (129, 15, 12.4, 0),
                (138, 17, 11.5, 0), (144, 14, 10, 0), (147, 8, 8, 0)],
               cloth, "Chest", 32, [-5, 0, 0], .013 if vest else .037)
    for side in (-1, 1):
        trim.cord([[-6+side*5, 149, 4], [-6+side*7, 146, 8], [-6+side*5, 141, 11.6]],
                  [1.8, 3.5, .21], look["shirt"], "Chest", flat=.53)
    if vest:
        u, v = np.meshgrid(np.linspace(-1, 1, 9), np.linspace(0, 1, 7))
        bib = np.stack([-5-v + (.18+6*v)*u, 127+20*v, 13.45 - (5+1.7*u*u)*v**3], -1)
        panel(trim, bib, rgb(look["shirt"]), "Chest")
        for j in (0, -1):
            trim.cord(bib[:, j], .68, "4f291e", "Chest")
    for y in range(115, 130 if vest else 143, 6):
        trim.bead([-5, y, 12.46], [.62, .62, .6], GILT if vest else look["lining"], "Chest")


def ribbon(trim, color):
    for side in (-1, 1):
        trim.cord([[-6, 142, 13], [-6+side*4, 142, 14], [-6+side*7, 143, 13]],
                  [1, 2.4, 3.5], color, "Chest", 8, .63)
        trim.cord([[-6, 142, 14], [-6+side*2, 136, 15], [-5+side*5, 128, 15]],
                  [1, 1.76, 2.42], color, "Chest", 6, .36)
    trim.bead([-6, 142, 15], [2.1, 2.24, 1.7], color, "Chest")


def archive_trim(trim, role):
    for side in (-1, 1):
        if role == "solwashere":
            trim.cord([[-6+side*9, 143, 0], [-6+side*11, 154, 1], [-6+side*12, 156, 3]],
                      [5.3, 6.5, 7.6], "442668", "Chest", 8, .47)
            trim.cord([[-6+side*14, 156, 0], [-6+side*12, 156, 6], [-6+side*9, 146, 8],
                       [-5+side*12, 137, 12], [-5+side*8, 115, 12]],
                      .49, GILT, "Chest")
        elif role == "penny-vellum":
            for y in (84, 104):
                x = -3+side*(12 if y > 100 else 16)
                trim.bead([x, y, 12], [6, 6.9, 2], "235184", "Drape")
                trim.cord([[x-5, y+5, 14], [x, y+3, 15], [x+5, y+5, 14]],
                          .73, GILT, "Drape", 5)
                trim.bead([x, y+2, 14.5], [.89]*3, "f9d77b", "Drape")


def costume(body, metal, trim, recipe, tags):
    actor = recipe["visitor"]
    short = actor.removeprefix("hoppycat-")
    cloth, shirt = recipe["cloth"], recipe["shirt"]
    body.remove("ties")
    metal.remove("tieBuckle")
    dye(body, "boots", recipe["shoes"])
    if short not in ("willows-vodnik", "fable", "phase-two", "penny-vellum", "mira-meraki", "staticwashere"):
        body.remove("bootTopL", "bootTopR")
        metal.remove("boots")
        for side in ("L", "R"):
            dye(body, "shins" + side, recipe["trousers"])
    if recipe["cut"] == "vest":
        coat = body.p[body.section("coat")]
        drop = np.maximum(0, 1.115 - coat[:, 1])
        coat[:, 1] += drop*(.77 if short in ("willows-swede", "staticwashere") else .53)
        coat[:, [0, 2]] *= 1 - .8*drop[:, None]
        if short != "willows-swede":
            for side in ("L", "R"):
                dye(body, "sleeve"+side, cloth)
    hair_finish(body, trim, recipe, short)
    if short in ("hoppy-cat", "fable", "ratiradio-rati", "willows-swede"):
        shirt_front(body, metal, trim, recipe, short, tags)
    if short in ("fable", "phase-two", "penny-vellum"):
        ribbon(trim, {"fable": "9d3820", "phase-two": "164c9f", "penny-vellum": "333534"}[short])
    if short in ("penny-vellum", "solwashere"):
        archive_trim(trim, short)
    if short == "boardyai":
        parcel(trim)
    if short == "penny-vellum":
        moth_wings(trim)
    if short in ("penny-vellum", "mira-meraki", "hoppy-cat"):
        satchel(trim, actor)
    if short == "willows-vodnik":
        trim.lathe([(4, 20, 19, 0), (5, 20.2, 19.2, 0), (6.6, 12, 12, 0),
                    (13, 10.5, 11.5, 0), (16, 7, 7, 0), (16.2, .13, .13, 0)],
                   "372e2b", n=32, fold=.035)
        trim.lathe([(6, 12.5, 12.6, 0), (9, 12, 12.3, 0)], "863c2c", n=28)
        for i in range(3):
            trim.bead([-13+i*7, 102, 14], [3.8, 5.4, 3], "72452a", "Hips")
            trim.bead([-13+i*7, 104, 16.5], [3.7, 2.47, .83], "9d6537", "Hips")
            trim.bead([-13+i*7, 103, 17.5], [.69]*3, GILT, "Hips")
    if short == "willows-swede":
        for side in (-1, 1):
            trim.cord([[0, -4.8, 9.4], [2*side, -4.85, 9.7], [4.7*side, -5.4, 8.9]],
                      [.45, .88, .2], "844020")
    if short in ("staticwashere", "mira-meraki"):
        trim.cord([[-11, 146, 6], [-9, 141, 10], [-5, 130, 12], [0, 141, 10],
                   [1, 146, 6]], .34, "b1b3bc" if short == "staticwashere" else GILT, "Chest")
        trim.bead([-5, 130, 12], [1, 1.8, 1], "cdd0d2" if short == "staticwashere" else GILT, "Chest")
    if short in ("arc", "ledger-opus", "ledger-sonnet", "boardyai"):
        trim.lathe([(130, 10, 12, 0), (141, 10, 11, 0), (148, 7, 7, 0)],
                   shirt, "Chest", 20, [-6, 0, 0])
        tie = "994521" if short == "boardyai" else recipe["lining"]
        trim.cord([[-6, 147, 9], [-5.7, 142, 11.3], [-5.3, 137, 12.6],
                   [-4, 117, 13], [-4, 114, 13]], [2.4, 1.5, 2, 2.6, .15],
                  tie, "Chest", 7, .46)
        trim.cord([[4, 129, 12], [5.5, 132, 11], [8, 129, 10]],
                  [1, 1.7, 1], "dc4a21", "Chest")


def compile_cast(directory, export):
    residents = json.loads((GAME / "forest.json").read_text())["people"]
    residents.update(json.loads((GAME / "boardyai.json").read_text())["avatars"])
    for pack in json.loads((GAME / "packs.json").read_text())["packs"]:
        residents.update(pack.get("avatars", {}))
    export.mkdir(parents=True, exist_ok=True)
    actors, models = {}, {}
    with (HERE / "visitor_looks.csv").open() as source:
        for row in csv.DictReader(source):
            key = row["id"]
            name = residents[key]["name"]
            if key in models:
                raise ValueError(f"Duplicate actor {key}")
            models[key] = export / (key + ".glb")
            recipe = recipe_for(row)
            compile_model(POND / "vale.glb", models[key], name, recipe, embellish=costume)
            actors[key] = {
                "model": key,
                "name": name,
                "appearance": {
                    k: recipe[k] for k in ("hair", "face", "cut", "details")
                },
            }
    build_pack(directory, models, actors)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--export", type=Path, help="Keep standalone GLBs here")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        compile_cast(args.output, args.export or Path(temp))
