# Manual tree density zones

Edit the two lists near the top of `scripts/build-runub-trees.py`:

- `NO_TREE_ZONES_WGS84`: polygons that must contain no tree placements.
- `LOW_DENSITY_ZONES_WGS84`: polygons with a `density_multiplier` between 0 and 1.

The active low-density polygon is the local OSM Botanical Garden boundary east of downtown (way **906853508**, approximately **107.000, 47.910**). It retains about **35%** of local candidates. It is distinct from National Garden Park south of downtown. The no-tree list is initially empty.

## Collect and paste coordinates

1. Run the Vite development server and open `http://localhost:5173/?tree-coordinates=1`.
2. Open browser DevTools → Console. Click around the desired boundary in order.
3. Copy the latest `[tree-zone coordinates]` array.
4. Paste that array as the value of `"coordinates"` inside a zone dictionary in either list. Coordinates are **longitude first, latitude second**. The generator closes the polygon automatically. Reload the page to start a new ring.
5. Rebuild using the Python environment with `scripts/requirements-osm-processing.txt` installed. On this Windows machine: `py -3 scripts/build-runub-trees.py`.
6. Reload the map to load the regenerated `public/data/runub-trees.geojson` and `public/data/runub-forest.geojson`. Run `npm run build` again if serving the production `dist` folder.

Example low-density entry (replace the coordinates with your own collected array):

```python
{
    "name": "My garden zone",
    "density_multiplier": 0.35,
    "coordinates": [
        [107.0000, 47.9100],
        [107.0010, 47.9100],
        [107.0010, 47.9110],
        [107.0000, 47.9110],
    ],
},
```

A no-tree entry has the same `name` and `coordinates` fields and no multiplier. Paste it **between the outer brackets of `NO_TREE_ZONES_WGS84`**, replacing the commented example:

```python
{
    "name": "Clear area",
    "coordinates": [
        [107.0000, 47.9100],
        [107.0010, 47.9100],
        [107.0010, 47.9110],
        [107.0000, 47.9110],
    ],
},
```

These example coordinates are not an additional active zone. For the existing garden, find the comment `PASTE YOUR GARDEN BOUNDARY HERE` in the Python generator and replace only that entry's `coordinates` array. To add a separate low-density area, append another dictionary inside `LOW_DENSITY_ZONES_WGS84`. Leave both lists empty to disable all manual overrides on the next rebuild.

## Scope and reproducibility

The generator validates WGS84 polygons and projects them to its existing **EPSG:32648** meter space. No-tree zones take precedence, including their boundaries. Overlapping low-density zones use the lowest multiplier. Lowering a multiplier keeps a subset of the same candidates; repeat builds are deterministic.

Most existing trees are scattered by the browser from the generated vegetation polygons. The override pass therefore removes zone interiors from those scatter polygons, then generates thinned point candidates only inside the zones. Explicit OSM tree nodes are filtered too. A point-only filter would leave the browser-generated canopy intact.

Untouched features pass through verbatim; the geometry outside a touched polygon's zone remains available to the same existing browser scatter grid. Global density, model weights, tree LOD, obstacles, forest classification and city-wide scatter settings are unchanged. Points inside edited zones have a new deterministic local layout. The multiplier controls candidate probability, so exact on-screen ratios can differ due to distance and the existing renderer's tree limit.

The temporary logger block in `src/main.ts` is marked `TEMPORARY boundary collector`. Remove that block when finished, or simply omit the query parameter. It is disabled in production builds and leaves the existing click interaction intact.

Validation: `py -3 -m unittest discover -s tests -p test_tree_zones.py`.
