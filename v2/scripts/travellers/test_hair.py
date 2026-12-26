"""Exercise traveller flow, loose attachments and the versioned casting slots."""

import json
import unittest
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from build import HERE, POND, compile_model
from geometry import Trim, local
from glb import Pattern
from greek_cast import greek_cast
from greek_hair import Jaw
from hair_flow import hair_loose, paint_hair, spiky
from headgear import jowl
from neck import hits
from portrait import accessories, hair, sculpt
from residents import HEADWEAR, STYLES, resident
from spikes import BLADES, settings

RECIPES = json.loads((HERE / "recipes.json").read_text())


SPRINGS = {"Spikes.L", "Spikes.R", "Spikes.Back"}


def spiked(look, **changes):
    return dict(RECIPES["rue"], hair="spiky", details=[], spikes=look, stageSculpt=True, **changes)


def blades(recipe):
    """The free blades as rings, with the head they grow from."""
    body, trim = Pattern(POND / "vale.glb").panel(0), Trim()
    sculpt(body, recipe)
    hair(body, trim, recipe, np.random.default_rng(0))
    return np.array([local(p[0]).reshape(-1, p[3][0, 2], 3) for p in trim.parts[-BLADES:]])


class Hair(unittest.TestCase):
    def test_spikes_follow_their_settings(self):
        tips = {k: blades(spiked(look))[:, -1].mean(1) for k, look in {
            "plain": {}, "right": {"sweep": -1}, "left": {"sweep": 1}, "tall": {"rise": 1.2},
            "short": {"length": 0.5}, "long": {"length": 1.3}}.items()}
        middle = {k: v.mean(0) for k, v in tips.items()}
        self.assertLess(middle["right"][0], middle["plain"][0] - 4)
        self.assertGreater(middle["left"][0], middle["plain"][0] + 4)
        self.assertGreater(middle["tall"][1], middle["plain"][1] + 3)
        reach = {k: np.linalg.norm(v, axis=1).mean() for k, v in tips.items()}
        self.assertLess(reach["short"] + 3, reach["long"])
        for look in ({"sweep": 2}, {"length": 0}, {"colour": 1}):
            with self.assertRaises(ValueError):
                settings({"spikes": look})

    def test_spikes_stay_smooth_and_off_the_face(self):
        for sweep in (-1, 0, 1):
            for rise in (-0.5, 0.45, 1.2):
                rings = blades(spiked({"sweep": sweep, "rise": rise, "length": 1.3}))
                path = rings.mean(2)
                step = np.diff(path, axis=1)
                step /= np.linalg.norm(step, axis=2, keepdims=True)
                self.assertGreater((step[:, 1:] * step[:, :-1]).sum(2).min(), 0.6)
                # Neighbouring rings keep their orientation, so no blade is twisted.
                wide = rings[:, 1:-2, 0] - rings[:, 1:-2, 3]
                wide /= np.linalg.norm(wide, axis=2, keepdims=True)
                self.assertGreater((wide[:, 1:] * wide[:, :-1]).sum(2).min(), 0.6)
                x, y, z = path[:, 4:].reshape(-1, 3).T
                self.assertFalse(((abs(x) < 6) & (y < 4) & (z > 7)).any())

    def test_spikes_sway_from_still_roots(self):
        with TemporaryDirectory() as folder:
            for sway, hat, springs in ((1, [], 3), (0, [], 0), (1, ["straw"], 0)):
                recipe = dict(spiked({"sway": sway}), details=hat)
                file = Path(folder, "spiky.glb")
                compile_model(POND / "vale.glb", file, "Spiky", recipe)
                pattern = Pattern(file)
                names = {pattern.joints[s["joint"]] for s in pattern.doc["skins"][0]["extras"].get("secondary", [])}
                self.assertEqual(len(names & SPRINGS), springs)
                self.check_guides(recipe)
                if not springs:
                    continue
                attrs = pattern.mesh["primitives"][0]["attributes"]
                bones = pattern.array(pattern.access[attrs["JOINTS_0"]], "B", 4)
                weights = pattern.array(pattern.access[attrs["WEIGHTS_0"]], "<f", 4)
                free = np.isin(bones, [pattern.joints.index(n) for n in SPRINGS]) & (weights > 0)
                self.assertTrue(free.any())
                # The head keeps a share of every blade, so wraps still find it.
                self.assertTrue((bones[free.any(1), 0] == pattern.joints.index("Head")).all())
                self.assertLess(weights[free].max(), 0.93)

    def test_guides(self):
        for actor, recipe in {"vale": None, **RECIPES}.items():
            with self.subTest(actor=actor):
                self.check_guides(recipe)

    def check_guides(self, recipe):
        body = Pattern(POND / "vale.glb").panel(0)
        trim = Trim()
        if recipe:
            seed = sha256(recipe["hair"].encode()).digest()
            hair(
                body,
                trim,
                recipe,
                np.random.default_rng(int.from_bytes(seed[:8], "big")),
            )
        count = len(trim.parts)
        if recipe:
            accessories(trim, recipe)
        loose = hair_loose(trim.parts, count, recipe)
        style = recipe and recipe["hair"]
        tie = None
        if style == "plait":
            self.assertEqual([group for _, group in loose], ["braid"] * 5)
            tie = count - 2
        elif style in ("queue", "ringlets"):
            self.assertEqual([group for _, group in loose], ["tail"] * 16)
            tie = count - 15
        elif spiky(recipe) and settings(recipe)["sway"]:
            self.assertEqual([i for i, _ in loose], list(range(count - BLADES, count)))
            self.assertLessEqual({group for _, group in loose}, SPRINGS)
        else:
            self.assertEqual(loose, [])

        ids = np.unique(body.faces[body.keep[body.faces].all(1)])
        first, end = body.sections["hair"]
        mask = [(ids >= first) & (ids < end)]
        for i, (points, *_) in enumerate(trim.parts):
            mask.append(np.full(len(points), i < count and i != tie))
        mask = np.concatenate(mask)
        flow = np.zeros((len(mask), 4))
        paint_hair(flow, body, ids, trim.parts, count, recipe)
        self.assertTrue(np.all(flow[~mask] == 0))
        self.assertTrue(np.all((flow[mask, 3] > 0) & (flow[mask, 3] <= 1)))
        xyz = flow[mask, :3]
        normals = np.vstack([body.normal[ids], *(p[1] for p in trim.parts)])[mask]
        np.testing.assert_allclose(np.linalg.norm(xyz, axis=1), 1, atol=1e-5)
        np.testing.assert_allclose((normals * xyz).sum(1), 0, atol=1e-4)
        colors = np.vstack([body.color[ids], *(p[2] for p in trim.parts)])[mask]
        self.assertTrue(np.all((colors >= 0) & (colors <= 1)))

    def test_stage_roots_and_tips(self):
        greek = greek_cast([
            "greek-academy-socrates", "greek-antigone", "greek-elder", "greek-creon"
        ])
        for row in [*RECIPES.values(), *greek.values()]:
            recipe = dict(row, stageSculpt=True)
            with self.subTest(style=recipe["hair"]):
                self.check_guides(recipe)
                body = Pattern(POND / "vale.glb").panel(0)
                sculpt(body, recipe)
                trim = Trim()
                hair(body, trim, recipe, np.random.default_rng(0))
                count = len(trim.parts)
                count -= len(hair_loose(trim.parts, count, recipe))
                roots = []
                for points, _, _, faces, _ in trim.parts[:count]:
                    rings = local(points).reshape(-1, faces[0, 2], 3)
                    roots.append(rings[0].mean(0))
                    tip = rings[-1] - rings[-1].mean(0)
                    self.assertLess(np.linalg.norm(tip, axis=1).max(), 0.09)
                self.assertTrue(roots)
                skin = body.faces[(body.faces < body.section("complexion").stop).all(1)]
                a, b, c = local(body.p)[skin].transpose(1, 0, 2)
                center = [0, 1.6 * recipe["face"][1], -0.3]
                ray = np.array(roots)[:, None] - center
                p = np.cross(ray, c - a)
                q = np.cross(center - a, b - a)
                det = ((b - a) * p).sum(2)
                with np.errstate(divide="ignore", invalid="ignore"):
                    u = ((center - a) * p).sum(2) / det
                    v = (ray * q).sum(2) / det
                    t = ((c - a) * q).sum(1) / det
                beyond = (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1)
                self.assertTrue(beyond.any(1).all())

    def test_beards_cover_every_chin(self):
        bearded = greek_cast([
            "greek-guard", "greek-iphis", "greek-adrastus",
            "greek-academy-aristotle", "greek-oedipus-guard", "greek-argive-guard",
        ])
        side, down = np.meshgrid(np.linspace(-0.3, 0.3, 7), np.linspace(0.4, 0.8, 9))
        way = np.stack([np.sin(side) * np.cos(down), -np.sin(down), np.cos(side) * np.cos(down)], -1).reshape(-1, 3)
        core = np.broadcast_to(Jaw.CORE, way.shape)
        for actor, row in bearded.items():
            with self.subTest(actor=actor):
                recipe = dict(row, stageSculpt=True)
                body = Pattern(POND / "vale.glb").panel(0)
                sculpt(body, recipe)
                trim = Trim()
                hair(body, trim, recipe, np.random.default_rng(0))
                accessories(trim, recipe)
                locks = [local(trim.parts[i][0])[trim.parts[i][3]] for i in sorted(trim.hair)]
                skin, *_ = hits(core, way, *trim.jaw.skin)
                beard, *_ = hits(core, way, *np.concatenate(locks).transpose(1, 0, 2))
                level = core[:, 1] + skin * way[:, 1]
                front = (skin > 0) & (level < -8.8) & (level > trim.jaw.low + 0.6)
                self.assertGreater(front.sum(), 10)
                self.assertGreater((beard - skin)[front].min(), 0.1)

    def test_straps_and_cheek_guards_clear_every_cheek(self):
        worn = greek_cast([
            "greek-argive-guard", "greek-attic-guard", "greek-guard", "greek-piraeus-pilot",
            "greek-story-sophocles-women-of-trachis-second",
        ])
        for actor, row in worn.items():
            with self.subTest(actor=actor):
                recipe = dict(row, stageSculpt=True)
                body = Pattern(POND / "vale.glb").panel(0)
                sculpt(body, recipe)
                trim = Trim()
                hair(body, trim, recipe, np.random.default_rng(0))
                hat = "brim" in recipe["details"]
                fit = jowl(trim, recipe, 0.42, 0.1) if hat else jowl(trim, recipe)
                y, z = (v.ravel() for v in np.meshgrid(np.linspace(-8, 1, 25), np.linspace(1, 5, 17)))
                start = np.stack([0 * y, recipe["face"][1] * y, z], 1)
                skin, *_ = hits(start, np.tile([1.0, 0, 0], (len(y), 1)), *trim.skin)
                self.assertGreater((fit(y, z) - skin)[skin > 0].min(), 0.02)

    def test_previous_recipes(self):
        # Fingerprint of the four original haircuts and their old slot choices.
        rows = [resident(RECIPES, "shore", f"guest-{i}", version=1) for i in range(16)]
        self.assertEqual(
            sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest(),
            "0c048e70a920c0eee69b6b7ecb92ea64af815b7e7222bb03a8f65ebd52a8c903",
        )
        rows = [resident(RECIPES, "shore", f"guest-{i}", version=2) for i in range(16)]
        self.assertEqual(
            sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest(),
            "65d43feed2bad6de0ff77f2f4afc506c63d40a119bbafaa7e0700d341eaede5d",
        )
        with self.assertRaises(ValueError):
            resident(RECIPES, "shore", "unsupported", version=5)

    def test_independent_slots(self):
        samples = [resident(RECIPES, "shore", f"guest-{i}") for i in range(2000)]
        for style in STYLES:
            rows = [row for row in samples if row["hair"] == style]
            self.assertEqual({r["hairVariant"] for r in rows}, set(range(4)))
            self.assertEqual(
                {r["lid"] for r in rows}, {r["lid"] for r in RECIPES.values()}
            )
            combinations = {
                tuple(d for d in r["details"] if d in HEADWEAR) for r in rows
            }
            self.assertEqual(len(combinations), 3 * 3 * 2)
            for variant in range(4):
                self.check_guides(
                    next(
                        r
                        for r in rows
                        if r["hairVariant"] == variant and "straw" not in r["details"]
                    )
                )
            self.check_guides(next(r for r in rows if "straw" in r["details"]))


if __name__ == "__main__":
    unittest.main()
