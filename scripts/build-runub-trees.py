import json
import hashlib
import math
import sys
from pathlib import Path

import osmium
from pyproj import Transformer
from shapely.geometry import Point, Polygon, box, mapping, shape
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree


ROOT = Path(__file__).resolve().parent.parent
PBF = ROOT / "data" / "osm" / "mongolia-latest.osm.pbf"
OUTPUT = ROOT / "public" / "data" / "runub-trees.geojson"
FOREST_OUTPUT = ROOT / "public" / "data" / "runub-forest.geojson"
REGION = (106.69, 47.69, 107.21, 48.04)
GREEN_AREA_MIN_M2 = 150.0
SCATTER_GRID_M = 1_500.0

# MANUAL TREE OVERRIDES: edit only these two lists to tune a local area.
# Coordinates are [longitude, latitude] in WGS84, in order around the boundary.
# Paste the map click logger's coordinate pairs into "coordinates". The last
# pair may repeat the first; Polygon closes the ring automatically either way.
# No-tree zones win over low-density zones, including on polygon boundaries.
NO_TREE_ZONES_WGS84 = [
    # To clear an area, uncomment this entry and replace the coordinate array
    # with at least three clicked points around its boundary:
    # {
    #     "name": "Clear area",
    #     "coordinates": [[lng, lat], [lng, lat], [lng, lat]],
    # },
]
LOW_DENSITY_ZONES_WGS84 = [
    {
        # Local OSM botanical garden boundary, way/906853508 (area/1813707016).
        # This is east of downtown, NOT National Garden Park south of downtown.
        "name": "Mongolian National Botanical Garden",
        "density_multiplier": 0.35,  # Retain ~35%; 0 removes all, 1 keeps all.
        # PASTE YOUR GARDEN BOUNDARY HERE: replace the entire coordinates array
        # below with the latest [tree-zone coordinates] array from the console.
        "coordinates": [
            [106.9960254, 47.9090501], [106.9960579, 47.9088403],
            [106.9970377, 47.9085023], [106.9979809, 47.9084151],
            [106.9997615, 47.9083552], [106.9997656, 47.9082734],
            [107.0039856, 47.9084805], [107.0042823, 47.9101946],
            [107.0022447, 47.9113556], [107.0018148, 47.9115407],
            [107.0015034, 47.9116997], [107.0010999, 47.9118942],
            [107.0003070, 47.9122609], [107.0000817, 47.9123346],
            [106.9997786, 47.9124461], [106.9996311, 47.9124964],
            [106.9994292, 47.9125691], [106.9989317, 47.9127337],
            [106.9964788, 47.9126151], [106.9965370, 47.9121919],
            [106.9967756, 47.9103095], [106.9967531, 47.9102805],
            [106.9960640, 47.9102491], [106.9960498, 47.9096523],
            [106.9960254, 47.9090501],
        ],
    },
]
# These match src/runub-trees.ts. Only override-zone candidates use these
# spacings; the existing city-wide polygon scatter and renderer stay unchanged.
ZONE_TREE_AREA_M2 = {"forest": 65.0, "wood": 65.0, "park": 220.0, "green": 500.0}

TO_METERS = Transformer.from_crs("EPSG:4326", "EPSG:32648", always_xy=True)
TO_LON_LAT = Transformer.from_crs("EPSG:32648", "EPSG:4326", always_xy=True)
REGION_WGS84 = box(*REGION)
GEOJSON_FACTORY = osmium.geom.GeoJSONFactory()

GREEN_NATURAL = {"wood", "scrub", "grassland"}
GREEN_LANDUSE = {"forest", "grass", "meadow", "orchard", "recreation_ground"}
OBSTACLE_LEISURE = {
    "pitch",
    "playground",
    "sports_centre",
    "swimming_pool",
}
HARD_SURFACES = {"asphalt", "concrete", "paving_stones", "paved"}
AREA_TAG_FILTER = osmium.filter.TagFilter(
    *(
        [(key, value) for key, values in {
            "natural": GREEN_NATURAL | {"water"},
            "landuse": GREEN_LANDUSE | {"water", "basin", "reservoir"},
            "landcover": {"trees"},
            "leisure": {"park", "garden"} | OBSTACLE_LEISURE,
            "amenity": {"parking", "fountain"},
            "place": {"square"},
            "surface": HARD_SURFACES,
            "building": {"yes", "apartments", "house", "residential", "commercial",
                         "industrial", "retail", "office", "school", "public",
                         "warehouse", "detached", "civic", "hotel"},
        }.items() for value in values]
    )
)


def tags_dict(tags):
    return {tag.k: tag.v for tag in tags}


def is_green_area(tags):
    return classify_green(tags) is not None


def classify_green(tags):
    if tags.get("natural") == "wood":
        return "wood"
    if tags.get("landuse") == "forest":
        return "forest"
    if tags.get("leisure") == "park":
        return "park"
    if (
        tags.get("natural") in {"scrub", "grassland"}
        or tags.get("landuse")
        in {"grass", "meadow", "orchard", "recreation_ground"}
        or tags.get("landcover") == "trees"
        or tags.get("leisure") == "garden"
    ):
        return "green"
    return None


def obstacle_padding(tags):
    highway = tags.get("highway")
    if tags.get("amenity") == "fountain":
        return 14.0
    if highway in {"motorway", "trunk"}:
        return 16.0
    if highway in {"primary", "secondary", "tertiary"}:
        return 10.0
    if highway in {"residential", "service", "unclassified"}:
        return 8.0
    if highway in {"footway", "path", "steps", "cycleway", "pedestrian"}:
        return 5.0
    if highway:
        return 8.0
    if tags.get("building"):
        return 5.0
    if tags.get("waterway") or tags.get("natural") == "water":
        return 8.0
    if tags.get("landuse") in {"water", "basin", "reservoir"}:
        return 8.0
    if tags.get("amenity") == "parking" or tags.get("place") == "square":
        return 5.0
    if tags.get("leisure") in OBSTACLE_LEISURE:
        return 5.0
    if tags.get("surface") in HARD_SURFACES:
        return 4.0
    return 5.0


def is_obstacle_area(tags):
    return bool(
        tags.get("building")
        or tags.get("natural") == "water"
        or tags.get("landuse") in {"water", "basin", "reservoir"}
        or tags.get("amenity") in {"parking", "fountain"}
        or tags.get("leisure") in OBSTACLE_LEISURE
        or tags.get("place") == "square"
        or tags.get("highway")
        or tags.get("surface") in HARD_SURFACES
    )


def geometry_from_area(area):
    try:
        geojson = GEOJSON_FACTORY.create_multipolygon(area)
        geometry = shape(json.loads(geojson))
        if not geometry.is_valid:
            geometry = geometry.make_valid()
        return geometry
    except (RuntimeError, ValueError, json.JSONDecodeError):
        return None


def in_region(geometry):
    return geometry is not None and not geometry.is_empty and geometry.intersects(
        REGION_WGS84
    )


def project_clipped(geometry):
    return transform(TO_METERS.transform, geometry.intersection(REGION_WGS84))


def way_line(way):
    try:
        return shape(json.loads(GEOJSON_FACTORY.create_linestring(way)))
    except (RuntimeError, ValueError, json.JSONDecodeError):
        return None


class UlaanbaatarFeatures(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.green = []
        self.obstacles = []
        self.tree_points = []
        self.counts = {
            "areas_seen": 0,
            "green_areas": 0,
            "forest_areas": 0,
            "forest_relations": 0,
            "forest_ways": 0,
            "obstacle_areas": 0,
            "tree_nodes": 0,
            "obstacle_ways": 0,
            "geometry_errors": 0,
        }

    def node(self, node):
        if not node.location.valid():
            return
        longitude = node.location.lon
        latitude = node.location.lat
        if not REGION_WGS84.covers(Point(longitude, latitude)):
            return

        tags = tags_dict(node.tags)
        if tags.get("natural") == "tree":
            self.tree_points.append(
                (Point(longitude, latitude), f"node/{node.id}")
            )
            self.counts["tree_nodes"] += 1
        if tags.get("amenity") == "fountain":
            self.obstacles.append(
                (
                    transform(
                        TO_METERS.transform, Point(longitude, latitude)
                    ).buffer(obstacle_padding(tags)),
                    f"node/{node.id}",
                )
            )

    def way(self, way):
        tags = tags_dict(way.tags)
        if not (tags.get("highway") or tags.get("waterway")):
            return

        geometry = way_line(way)
        if not in_region(geometry):
            return

        projected = project_clipped(geometry)
        self.obstacles.append(
            (
                projected.buffer(obstacle_padding(tags)),
                f"way/{way.id}",
            )
        )
        self.counts["obstacle_ways"] += 1

    def area(self, area):
        self.counts["areas_seen"] += 1
        tags = tags_dict(area.tags)
        green = is_green_area(tags)
        obstacle = is_obstacle_area(tags)
        if not green and not obstacle:
            return

        geometry = geometry_from_area(area)
        if not in_region(geometry):
            if geometry is None:
                self.counts["geometry_errors"] += 1
            return
        if classify_green(tags) in {"forest", "wood"}:
            self.counts["forest_areas"] += 1
            if area.from_way():
                self.counts["forest_ways"] += 1
            else:
                self.counts["forest_relations"] += 1

        projected = project_clipped(geometry)
        if projected.is_empty:
            return

        source_id = f"area/{area.id}"
        if green:
            green_tags = dict(tags)
            green_tags["_green_type"] = classify_green(tags)
            self.green.append(
                (projected, green_tags, source_id, float(projected.area))
            )
            self.counts["green_areas"] += 1
        if obstacle:
            self.obstacles.append(
                (
                    projected.buffer(obstacle_padding(tags)),
                    source_id,
                )
            )
            self.counts["obstacle_areas"] += 1


def polygon_parts(geometry):
    if geometry.is_empty:
        return []
    if geometry.geom_type == "Polygon":
        return [geometry]
    if geometry.geom_type in {"MultiPolygon", "GeometryCollection"}:
        return [
            part
            for child in geometry.geoms
            for part in polygon_parts(child)
        ]
    return []


def split_for_scattering(geometry):
    min_x, min_y, max_x, max_y = geometry.bounds
    first_x = math.floor(min_x / SCATTER_GRID_M)
    last_x = math.floor(max_x / SCATTER_GRID_M)
    first_y = math.floor(min_y / SCATTER_GRID_M)
    last_y = math.floor(max_y / SCATTER_GRID_M)
    for grid_x in range(first_x, last_x + 1):
        for grid_y in range(first_y, last_y + 1):
            cell = box(
                grid_x * SCATTER_GRID_M,
                grid_y * SCATTER_GRID_M,
                (grid_x + 1) * SCATTER_GRID_M,
                (grid_y + 1) * SCATTER_GRID_M,
            )
            clipped = geometry.intersection(cell)
            for part in polygon_parts(clipped):
                if part.area >= GREEN_AREA_MIN_M2:
                    yield part, f"{grid_x}:{grid_y}"


def make_geojson_feature(geometry, properties):
    geometry_wgs84 = transform(
        TO_LON_LAT.transform, geometry
    ).intersection(REGION_WGS84)
    return {
        "type": "Feature",
        "geometry": mapping(geometry_wgs84),
        "properties": properties,
    }


def project_override_zones(no_tree_zones=None, low_density_zones=None):
    """Validate editable WGS84 rings once, then use the project's UTM meters."""
    no_tree_zones = NO_TREE_ZONES_WGS84 if no_tree_zones is None else no_tree_zones
    low_density_zones = LOW_DENSITY_ZONES_WGS84 if low_density_zones is None else low_density_zones
    projected = []
    for zones, exclude in ((no_tree_zones, True), (low_density_zones, False)):
        for zone in zones:
            name = zone.get("name", "unnamed override")
            coordinates = zone["coordinates"]
            if any(len(p) != 2 or not (-180 <= p[0] <= 180 and -90 <= p[1] <= 90) for p in coordinates):
                raise ValueError(f"Invalid [longitude, latitude] pair in {name}")
            polygon = Polygon(coordinates)
            if polygon.is_empty or not polygon.is_valid or polygon.area <= 0:
                raise ValueError(f"Invalid override polygon: {name}")
            multiplier = 0.0 if exclude else float(zone["density_multiplier"])
            if not math.isfinite(multiplier) or not 0 <= multiplier <= 1:
                raise ValueError(f"density_multiplier must be between 0 and 1: {name}")
            projected.append((transform(TO_METERS.transform, polygon), multiplier))
    return projected


def zone_density(point, zones):
    # In overlaps use the most restrictive multiplier, never compound reductions.
    return min((density for polygon, density in zones if polygon.covers(point)), default=1.0)


def stable_fraction(key):
    # Per-candidate randomness: editing a zone never consumes a global RNG stream
    # or changes unrelated trees. Lower multipliers retain a subset of the same trees.
    digest = hashlib.blake2b(key.encode("utf-8"), digest_size=8).digest()
    return int.from_bytes(digest, "big") / 2**64


def keep_zone_tree(point, key, zones):
    return stable_fraction(f"keep:{key}") < zone_density(point, zones)


def apply_density_overrides(datasets, zones=None):
    """Restrict changes to manual zones, after the existing OSM cleanup/scatter split.

    The browser scatters trees from polygons, so merely thinning OSM point nodes
    would leave most garden trees untouched. Remove ONLY zone interiors from
    scatter polygons and replace them with locally generated, thinned points.
    Outside zones the browser keeps its existing kind-based scatter grid.
    """
    zones = project_override_zones() if zones is None else zones
    zones = [(polygon, density) for polygon, density in zones if density < 1]
    if not zones:
        return datasets
    affected_area = unary_union([polygon for polygon, _ in zones])
    result = {}
    report = {"polygons_changed": 0, "mapped_trees_removed": 0, "candidates": 0, "zone_trees": 0}
    for dataset, features in datasets.items():
        output, added_keys = [], set()
        mapped_points = [transform(TO_METERS.transform, shape(f["geometry"]))
                         for f in features if f["geometry"]["type"] == "Point"]
        mapped_index = STRtree(mapped_points)
        for feature in features:
            wgs84 = shape(feature["geometry"])
            geometry = transform(TO_METERS.transform, wgs84)
            if not geometry.intersects(affected_area):
                output.append(feature)  # Preserve untouched features verbatim.
                continue
            if geometry.geom_type == "Point":
                key = feature["properties"].get("osm_id", wgs84.wkt)
                if keep_zone_tree(geometry, str(key), zones):
                    output.append(feature)
                else:
                    report["mapped_trees_removed"] += 1
                continue
            report["polygons_changed"] += 1
            outside = geometry.difference(affected_area)
            if not outside.is_empty:
                output.append(make_geojson_feature(outside, feature["properties"]))
            kind = feature["properties"]["kind"]
            area_per_tree = ZONE_TREE_AREA_M2[kind]
            # Match the existing browser rule: mapped tree-rich polygons do not
            # receive additional scatter. Manual thinning still applies to nodes.
            if len(mapped_index.query(geometry, predicate="intersects")) >= .1 * geometry.area / area_per_tree:
                continue
            inside = geometry.intersection(affected_area)
            spacing = math.sqrt(area_per_tree)
            min_x, min_y, max_x, max_y = inside.bounds
            for x in range(math.floor(min_x / spacing), math.floor(max_x / spacing) + 1):
                for y in range(math.floor(min_y / spacing), math.floor(max_y / spacing) + 1):
                    key = f"zone:{kind}:{x}:{y}"
                    if key in added_keys:
                        continue
                    point = Point((x + .1 + .8 * stable_fraction(f"x:{key}")) * spacing,
                                  (y + .1 + .8 * stable_fraction(f"y:{key}")) * spacing)
                    if not inside.covers(point):
                        continue
                    report["candidates"] += 1
                    if not keep_zone_tree(point, key, zones):
                        continue
                    added_keys.add(key)
                    tree = make_geojson_feature(point, {"kind": "tree", "source": "manual-zone-scatter"})
                    tree["id"] = key
                    output.append(tree)
                    report["zone_trees"] += 1
        result[dataset] = output
    print("Manual tree density overrides:", json.dumps(report, sort_keys=True), flush=True)
    return result


def build_tree_datasets(green, obstacles, tree_points):
    if not green:
        raise RuntimeError(
            "No mapped vegetation polygons overlap the configured Ulaanbaatar region."
        )
    if not obstacles:
        print(
            "WARNING: no mapped exclusion geometries found in the selected region.",
            file=sys.stderr,
        )

    obstacle_tree = STRtree([geometry for geometry, _ in obstacles])
    forest_union = unary_union([
        geometry
        for geometry, tags, _, _ in green
        if tags["_green_type"] in {"forest", "wood"}
    ])
    park_union = unary_union([
        geometry
        for geometry, tags, _, _ in green
        if tags["_green_type"] == "park"
    ])
    polygon_features = {"forest": [], "urban": []}
    clean_geometries = {"forest": [], "urban": []}
    urban_by_type = {"park": [], "green": []}
    polygon_counts = {"forest": 0, "wood": 0, "park": 0, "green": 0}

    print(
        f"Preparing OSM polygons: {len(green):,} vegetation polygons, "
        f"{len(obstacles):,} indexed exclusions",
        flush=True,
    )
    for index, (geometry, tags, source_id, area_m2) in enumerate(green, start=1):
        if index % 250 == 0:
            print(
                f"  polygon cleanup {index:,}/{len(green):,}",
                flush=True,
            )
        green_type = tags["_green_type"]
        if area_m2 < GREEN_AREA_MIN_M2:
            continue

        if green_type not in {"forest", "wood"}:
            if not forest_union.is_empty:
                geometry = geometry.difference(forest_union)
            if green_type == "green" and not park_union.is_empty:
                geometry = geometry.difference(park_union)
        if geometry.is_empty:
            continue
        nearby_obstacles = [
            obstacle_tree.geometries[int(candidate)]
            for candidate in obstacle_tree.query(geometry)
        ]
        if nearby_obstacles:
            geometry = geometry.difference(unary_union(nearby_obstacles))

        parts = [
            part for part in polygon_parts(geometry)
            if part.area >= GREEN_AREA_MIN_M2
        ]
        if not parts:
            continue

        cleaned = unary_union(parts)
        if not cleaned.is_valid:
            cleaned = cleaned.make_valid()
        parts = polygon_parts(cleaned)
        if not parts:
            continue

        dataset = "forest" if green_type in {"forest", "wood"} else "urban"
        polygon_counts[green_type] += 1
        if dataset == "forest":
            clean_geometries[dataset].extend(parts)
        else:
            urban_by_type[green_type].extend(parts)

    forest_clean = unary_union(clean_geometries["forest"])
    clean_geometries["forest"] = polygon_parts(forest_clean)
    polygon_features["forest"] = [
        make_geojson_feature(
            grid_part,
            {
                "kind": "forest",
                "green_type": "forest",
                "source": "osm-forest-union",
                "scatter_cell": grid_key,
            },
        )
        for part in clean_geometries["forest"]
        for grid_part, grid_key in split_for_scattering(part)
    ]
    for green_type, geometries in urban_by_type.items():
        if not geometries:
            continue
        merged = unary_union(geometries)
        parts = polygon_parts(merged)
        clean_geometries["urban"].extend(parts)
        polygon_features["urban"].extend(
            make_geojson_feature(
                grid_part,
                {
                    "kind": green_type,
                    "green_type": green_type,
                    "source": "osm-area-union",
                    "scatter_cell": grid_key,
                },
            )
            for part in parts
            for grid_part, grid_key in split_for_scattering(part)
        )

    safe_trees = {"forest": [], "urban": []}
    tree_counts = {"forest": 0, "urban": 0, "excluded": 0}
    safe_tree = {
        name: STRtree(geometries) if geometries else None
        for name, geometries in clean_geometries.items()
    }
    for index, (point_wgs84, osm_id) in enumerate(tree_points, start=1):
        if index % 1_000 == 0:
            print(
                f"  mapped tree nodes {index:,}/{len(tree_points):,}",
                flush=True,
            )
        point = transform(TO_METERS.transform, point_wgs84)
        if len(obstacle_tree.query(point, predicate="intersects")):
            tree_counts["excluded"] += 1
            continue

        assigned = False
        for dataset in ("forest", "urban"):
            tree_index = safe_tree[dataset]
            if tree_index is None:
                continue
            if any(
                tree_index.geometries[int(candidate)].covers(point)
                for candidate in tree_index.query(point)
            ):
                longitude, latitude = point_wgs84.coords[0]
                safe_trees[dataset].append(
                    {
                        "type": "Feature",
                        "geometry": {
                            "type": "Point",
                            "coordinates": [longitude, latitude],
                        },
                        "properties": {
                            "kind": "tree",
                            "source": "osm-tree",
                            "osm_id": osm_id,
                        },
                    }
                )
                tree_counts[dataset] += 1
                assigned = True
                break
        if not assigned:
            tree_counts["excluded"] += 1

    datasets = {
        "forest": polygon_features["forest"] + safe_trees["forest"],
        "urban": polygon_features["urban"] + safe_trees["urban"],
    }
    datasets = apply_density_overrides(datasets)
    print("Polygon features by kind:", json.dumps(polygon_counts, sort_keys=True))
    print(
        "Merged polygon components:",
        json.dumps(
            {
                "forest": len(polygon_features["forest"]),
                "park_and_green": len(polygon_features["urban"]),
                "scatter_grid_m": SCATTER_GRID_M,
            },
            sort_keys=True,
        ),
    )
    print("OSM tree points by dataset:", json.dumps(tree_counts, sort_keys=True))
    print("Vegetation polygons cleaned of roads, buildings, water and hard surfaces")
    return datasets, polygon_counts, tree_counts


def coverage_report(datasets):
    forest_features = datasets["forest"]
    sites = {
        "Bogd Khan south": box(106.75, 47.69, 107.08, 47.85),
        "Bogd Khan north": box(106.75, 47.85, 107.08, 47.93),
        "Central Ulaanbaatar": box(106.86, 47.88, 106.98, 47.95),
    }
    result = {}
    for name, bounds in sites.items():
        site_projected = transform(TO_METERS.transform, bounds)
        features_in_site = 0
        area_m2 = 0.0
        for feature in forest_features:
            if feature["geometry"]["type"] not in {"Polygon", "MultiPolygon"}:
                continue
            geometry = transform(
                TO_METERS.transform, shape(feature["geometry"])
            )
            intersection = geometry.intersection(site_projected)
            if not intersection.is_empty and intersection.area > 0:
                features_in_site += 1
                area_m2 += intersection.area
        result[name] = {
            "polygon_features": features_in_site,
            "forest_km2": round(area_m2 / 1_000_000, 3),
        }
    return result


def validate_datasets(datasets, obstacles):
    obstacle_tree = STRtree([geometry for geometry, _ in obstacles])
    results = {"outside_region": 0, "overlapping_exclusions": 0}
    polygon_total = 0
    for features in datasets.values():
        for feature in features:
            geometry = shape(feature["geometry"])
            if geometry.geom_type == "Point":
                geometry = transform(TO_METERS.transform, geometry)
                candidates = obstacle_tree.query(
                    geometry, predicate="intersects"
                )
                results["overlapping_exclusions"] += bool(len(candidates))
                continue
            if not REGION_WGS84.covers(geometry):
                results["outside_region"] += 1
            geometry = transform(TO_METERS.transform, geometry)
            polygon_total += 1
            for candidate in obstacle_tree.query(geometry):
                obstacle = obstacle_tree.geometries[int(candidate)]
                if geometry.intersection(obstacle).area > 0.01:
                    results["overlapping_exclusions"] += 1
                    break

    if results["outside_region"] or results["overlapping_exclusions"]:
        raise RuntimeError(
            "Output geometry validation failed: "
            f"polygons={polygon_total}, "
            f"outside_region={results['outside_region']}, "
            f"overlapping_exclusions={results['overlapping_exclusions']}"
        )
    results["polygon_features_checked"] = polygon_total
    return results


def write_dataset(path, features, name):
    collection = {
        "type": "FeatureCollection",
        "name": name,
        "features": features,
    }
    serialized = json.dumps(collection, separators=(",", ":"), ensure_ascii=False)
    temporary_output = path.with_suffix(".geojson.tmp")
    temporary_output.write_text(serialized, encoding="utf-8")
    try:
        temporary_output.replace(path)
    except PermissionError:
        path.write_text(serialized, encoding="utf-8")
        temporary_output.unlink()


def main():
    if not PBF.is_file():
        raise FileNotFoundError(
            f"Missing local OSM extract: {PBF}. Place the Geofabrik PBF at this path; "
            "this generator does not use Overpass."
        )

    size = PBF.stat().st_size
    if size < 1_000_000:
        raise RuntimeError(f"PBF file is unexpectedly small ({size} bytes): {PBF}")

    print(f"Reading local PBF: {PBF} ({size:,} bytes)", flush=True)
    print(f"Region [west, south, east, north]: {REGION}", flush=True)
    handler = UlaanbaatarFeatures()
    processor = (
        osmium.FileProcessor(PBF)
        .with_locations("sparse_file_array")
        .with_areas(AREA_TAG_FILTER)
    )
    for index, obj in enumerate(processor, start=1):
        if index % 1_000_000 == 0:
            print(f"  parsed {index:,} OSM objects", flush=True)
        if isinstance(obj, osmium.osm.Node):
            handler.node(obj)
        elif isinstance(obj, osmium.osm.Way):
            handler.way(obj)
        elif isinstance(obj, osmium.osm.Area):
            handler.area(obj)

    print(
        "OSM extraction counts:",
        json.dumps(handler.counts, sort_keys=True),
        flush=True,
    )
    if not handler.green:
        raise RuntimeError("No actual vegetation polygons were found in this region.")

    datasets, polygon_counts, tree_counts = build_tree_datasets(
        handler.green,
        handler.obstacles,
        handler.tree_points,
    )
    total_polygons = sum(len(dataset) for dataset in datasets.values())
    if total_polygons < 10 or len(datasets["forest"]) == 0:
        raise RuntimeError(
            f"Only {total_polygons} clean vegetation features were generated."
        )

    validation = validate_datasets(datasets, handler.obstacles)
    if not datasets["urban"]:
        raise RuntimeError("No safe park or green polygons remain after exclusions.")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    write_dataset(FOREST_OUTPUT, datasets["forest"], "RunUB OSM forest polygons")
    write_dataset(OUTPUT, datasets["urban"], "RunUB OSM parks and green polygons")
    print(f"Forest GeoJSON: {FOREST_OUTPUT}")
    print(
        f"  features={len(datasets['forest']):,}, "
        f"bytes={FOREST_OUTPUT.stat().st_size:,}"
    )
    print(f"Park/green GeoJSON: {OUTPUT}")
    print(f"  features={len(datasets['urban']):,}, bytes={OUTPUT.stat().st_size:,}")
    print("Polygon features by kind:", json.dumps(polygon_counts, sort_keys=True))
    print("OSM tree points by dataset:", json.dumps(tree_counts, sort_keys=True))
    print("Forest coverage:", json.dumps(coverage_report(datasets), sort_keys=True))
    print("Geometry validation:", json.dumps(validation, sort_keys=True))
    print(
        "Coverage caveat: only OSM-mapped vegetation inside the configured "
        "bbox is used; no forest geometry is invented."
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"\nTREE BUILD FAILED: {error}", file=sys.stderr)
        sys.exit(1)
