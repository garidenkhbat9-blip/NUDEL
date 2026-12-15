"""Read-only audit of local OSM geometry and the actual tree assets."""
import hashlib
import json
import runpy
from collections import Counter
from pathlib import Path

import osmium
from shapely.geometry import shape, mapping
from shapely.ops import transform

ROOT = Path(__file__).resolve().parents[1]
generator = runpy.run_path(str(ROOT / 'scripts/build-runub-trees.py'))
garden = generator['project_override_zones']()[0][0]
garden_wgs84 = transform(generator['TO_LON_LAT'].transform, garden)
nearby = garden_wgs84.buffer(.003)
output = ROOT / '.restore/root-repair-seasons-20261027'
output.mkdir(parents=True, exist_ok=True)
report = {}
for name in ['runub-trees', 'runub-forest']:
    path = ROOT / f'public/data/{name}.geojson'
    data = json.loads(path.read_text(encoding='utf8'))
    points = Counter()
    overlap = Counter()
    polygons = 0
    for feature in data['features']:
        geometry = transform(generator['TO_METERS'].transform, shape(feature['geometry']))
        if geometry.geom_type == 'Point':
            if garden.covers(geometry):
                points[feature['properties'].get('source', 'unknown')] += 1
        elif geometry.intersects(garden):
            area = geometry.intersection(garden).area
            if area > .01:
                polygons += 1
                overlap[feature['properties'].get('kind', 'unknown')] += area
    report[name] = {'feature_count': len(data['features']), 'mtime_ns': path.stat().st_mtime_ns,
                    'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
                    'points_inside_garden_by_source': points, 'scatter_polygons': polygons,
                    'scatter_area_m2': overlap}
factory = osmium.geom.GeoJSONFactory()
features = []
for obj in osmium.FileProcessor(generator['PBF']).with_locations('sparse_file_array').with_areas():
    if not isinstance(obj, osmium.osm.Area):
        continue
    tags = dict(obj.tags)
    if not any(key in tags for key in ['landuse', 'natural', 'leisure', 'building', 'amenity', 'surface']):
        continue
    try:
        geometry = shape(json.loads(factory.create_multipolygon(obj)))
        if geometry.is_valid and geometry.intersects(nearby):
            features.append({'type': 'Feature', 'properties': {**tags, 'osm_area_id': obj.id}, 'geometry': mapping(geometry)})
    except (RuntimeError, ValueError):
        pass
(output / 'garden-landuse.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': features}), encoding='utf8')
report['mapped_landuse'] = [{'id': f['properties']['osm_area_id'], 'tags': f['properties'],
    'inside_m2': round(transform(generator['TO_METERS'].transform, shape(f['geometry'])).intersection(garden).area, 2)}
    for f in features if not f['properties'].get('building')]
(output / 'garden-audit.json').write_text(json.dumps(report, indent=2), encoding='utf8')
print(json.dumps(report, indent=2), flush=True)
