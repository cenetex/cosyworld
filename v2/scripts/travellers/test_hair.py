"""Exercise traveller flow, loose attachments and the versioned casting slots."""

import json
import unittest
from hashlib import sha256

import numpy as np
from build import HERE, POND
from geometry import Trim, local
from glb import Pattern
from greek_cast import greek_cast
from greek_hair import Jaw
from hair_flow import hair_loose, paint_hair
from neck import hits
from portrait import accessories, hair, sculpt
from residents import HEADWEAR, STYLES, resident

RECIPES = json.loads((HERE / "recipes.json").read_text())


class Hair(unittest.TestCase):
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
