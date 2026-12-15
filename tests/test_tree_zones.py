import importlib.util
import unittest
from pathlib import Path

from shapely.geometry import Point, box, shape
from shapely.ops import transform, unary_union

spec = importlib.util.spec_from_file_location("tree_generator", Path(__file__).resolve().parents[1] / "scripts/build-runub-trees.py")
trees = importlib.util.module_from_spec(spec)
spec.loader.exec_module(trees)


class TreeZoneTests(unittest.TestCase):
    def setUp(self):
        self.land = box(650000, 5300000, 652000, 5302000)
        self.low = box(650100, 5300100, 651900, 5301900)
        self.clear = box(650500, 5300500, 650700, 5300700)
        self.untouched = trees.make_geojson_feature(box(653000, 5300000, 653500, 5300500), {"kind": "park"})
        self.features = {"urban": [trees.make_geojson_feature(self.land, {"kind": "park"}), self.untouched], "forest": []}

    def test_projection_and_invalid_configuration(self):
        zones = trees.project_override_zones([], [{"coordinates": [[107, 47.9], [107.001, 47.9], [107.001, 47.901]], "density_multiplier": .35}])
        self.assertGreater(zones[0][0].area, 1000)
        self.assertLess(zones[0][0].area, 10000)
        for multiplier in [-1, 1.1, float("nan")]:
            with self.assertRaises(ValueError):
                trees.project_override_zones([], [{"coordinates": [[107, 47.9], [107.001, 47.9], [107.001, 47.901]], "density_multiplier": multiplier}])

    def test_exclusion_wins_in_overlaps_and_on_boundaries(self):
        zones = [(self.low, .35), (self.clear, 0)]
        self.assertEqual(trees.zone_density(Point(650500, 5300500), zones), 0)
        self.assertFalse(trees.keep_zone_tree(Point(650600, 5300600), "mapped/1", zones))
        self.assertEqual(trees.zone_density(Point(650200, 5300200), zones), .35)
        self.assertEqual(trees.zone_density(Point(654000, 5304000), zones), 1)
        self.assertEqual(trees.zone_density(Point(650200, 5300200), [(self.low, .5), (self.low, .35)]), .35)

    def test_stable_probability_and_monotonic_thinning(self):
        point = Point(650200, 5300200)
        kept = {i for i in range(10000) if trees.keep_zone_tree(point, str(i), [(self.low, .35)])}
        denser = {i for i in range(10000) if trees.keep_zone_tree(point, str(i), [(self.low, .7)])}
        self.assertTrue(3300 < len(kept) < 3700)
        self.assertTrue(kept < denser)
        self.assertEqual(kept, {i for i in reversed(range(10000)) if trees.keep_zone_tree(point, str(i), [(self.low, .35)])})

    def test_only_zone_interiors_change_and_scatter_cannot_refill_them(self):
        zones = [(self.low, .35), (self.clear, 0)]
        result = trees.apply_density_overrides(self.features, zones)
        self.assertEqual(result, trees.apply_density_overrides(self.features, zones))
        self.assertIn(self.untouched, result["urban"])
        polygon_parts, points = [], []
        for feature in result["urban"]:
            geometry = transform(trees.TO_METERS.transform, shape(feature["geometry"]))
            if geometry.geom_type == "Point":
                points.append(geometry)
                self.assertTrue(self.low.covers(geometry))
                self.assertFalse(self.clear.covers(geometry))
            else:
                polygon_parts.append(geometry)
        self.assertGreater(len(points), 1000)
        remaining = unary_union(polygon_parts)
        self.assertLess(remaining.intersection(self.low).area, .01)
        original = unary_union([transform(trees.TO_METERS.transform, shape(f["geometry"])) for f in self.features["urban"]])
        self.assertLess(remaining.symmetric_difference(original.difference(self.low)).area, .01)

    def test_mapped_nodes_and_noop_configuration(self):
        inside = trees.make_geojson_feature(Point(650600, 5300600), {"kind": "tree", "osm_id": "node/1"})
        outside = trees.make_geojson_feature(Point(650050, 5300050), {"kind": "tree", "osm_id": "node/2"})
        features = {"urban": [inside, outside], "forest": []}
        result = trees.apply_density_overrides(features, [(self.clear, 0)])
        self.assertEqual(result["urban"], [outside])
        self.assertIs(trees.apply_density_overrides(features, []), features)
        self.assertIs(trees.apply_density_overrides(features, [(self.low, 1)]), features)


if __name__ == "__main__":
    unittest.main()
