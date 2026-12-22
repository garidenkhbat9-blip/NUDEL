import { BufferGeometry, Color, Float32BufferAttribute, FrontSide, ShaderMaterial } from "three";
import type { BuildingTheme } from "./building-style";
import { BUILDING_LOD } from "./building-lod";
import { ENVIRONMENT_THEMES } from "../environment-theme";

// A wall is just two triangles. All windows, mullions and edge lights are drawn
// procedurally in one shared overlay pass, with no individual window meshes.
const OUTWARD_WOUND = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
const INWARD_WOUND = [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]];

export function facadeGeometry(
  rings: number[][][], base: number, height: number, seed: number,
  /** Edges that are no wall (a map tile's cut through the building): no windows there. */
  isCut?: (ringIndex: number, edgeIndex: number) => boolean,
): BufferGeometry {
  const positions: number[] = [], uv: number[] = [], sizes: number[] = [], seeds: number[] = [], offsets: number[] = [];
  rings.forEach((ring, ringIndex) => {
    const area = ring.reduce((sum, a, i) => {
      const b = ring[(i + 1) % ring.length];
      return sum + a[0] * b[2] - b[0] * a[2];
    }, 0);
    const sign = Math.sign(area) * (ringIndex === 0 ? 1 : -1);
    let perimeter = 0;
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz);
      const start = perimeter;
      perimeter += length;
      // Curved/slender towers can have genuine facets below half a metre.
      // Skip only degenerate edges; pane coordinates continue around the ring.
      if (length < 0.02 || isCut?.(ringIndex, i)) return;
      // Offset along the actual wall normal, including courtyard walls. This
      // avoids both z-fighting and the old center-to-edge alignment error.
      const nx = sign * dz / length * 0.12, nz = -sign * dx / length * 0.12;
      // Wind every wall's triangles to face out of the building, so the panes are drawn from
      // outside only: from inside a building (the camera zoomed into it) they would float in
      // the air, since the native walls are not drawn from inside either.
      for (const [u, v] of sign > 0 ? INWARD_WOUND : OUTWARD_WOUND) {
        positions.push(a[0] + dx * u + nx, base + (height - base) * v, a[2] + dz * u + nz);
        uv.push(length * u, (height - base) * v);
        sizes.push(length, height - base);
        seeds.push(seed % 997 + ringIndex * 7);
        offsets.push(start);
      }
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setAttribute("wallSize", new Float32BufferAttribute(sizes, 2));
  geometry.setAttribute("wallSeed", new Float32BufferAttribute(seeds, 1));
  geometry.setAttribute("windowOffset", new Float32BufferAttribute(offsets, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createFacadeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    side: FrontSide, forceSinglePass: true, transparent: true, depthTest: true, depthWrite: false,
    // Depth bias toward the camera on top of the 12 cm normal offset: keeps the
    // overlay ahead of the native wall it covers on low-precision mobile depth
    // buffers and at grazing angles. Geometry is unchanged.
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    toneMapped: false,
    uniforms: {
      uWindows: { value: 0 }, uDensity: { value: 0 }, uRoof: { value: 0 },
      uTime: { value: 0 }, uNight: { value: 0 },
      // Neon is the only style: the shader's Neon branches are always on.
      uNeon: { value: 1 },
      uGlass: { value: new Color() }, uWarm: { value: new Color() },
      uCool: { value: new Color() }, uEdge: { value: new Color() },
      uOccupied: { value: 0 }, uTowerOccupied: { value: 0 },
    },
    vertexShader: `
      attribute vec2 wallSize;
      attribute float wallSeed;
      attribute float windowOffset;
      attribute float detailBorn;
      varying vec2 vUv, vSize;
      varying float vSeed, vBorn, vOffset;
      void main() {
        vUv = uv; vSize = wallSize; vSeed = wallSeed;
        vOffset = windowOffset;
        vBorn = detailBorn;
        vec4 world = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform float uWindows, uDensity, uRoof, uTime, uNight, uNeon;
      uniform float uOccupied, uTowerOccupied;
      uniform vec3 uGlass, uWarm, uCool, uEdge;
      varying vec2 vUv, vSize;
      varying float vSeed, vBorn, vOffset;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vSeed) * 43758.5453); }
      float stripeIntegral(float x, float start, float end) {
        return floor(x) * (end - start) + clamp(fract(x) - start, 0.0, end - start);
      }
      float filteredStripe(float x, float pixel, float start, float end) {
        // Integrate coverage over a pixel instead of widening distant panes.
        return clamp((stripeIntegral(x + pixel * 0.5, start, end)
          - stripeIntegral(x - pixel * 0.5, start, end)) / pixel, 0.0, 1.0);
      }
      float filteredBand(float x, float pixel, float start, float end) {
        return clamp((min(x + pixel * 0.5, end) - max(x - pixel * 0.5, start)) / pixel, 0.0, 1.0);
      }
      void main() {
        // Fixed metres at every zoom: zoom changes visibility, never pane size,
        // floor spacing, window IDs or occupancy. No bands that grow into walls.
        float lowRise = 1.0 - step(12.0, vSize.y);
        float highRise = step(45.0, vSize.y);
        vec2 cell = mix(vec2(3.4, 3.2), vec2(4.2, 3.4), lowRise);
        cell = mix(cell, vec2(2.8, 3.1), highRise);
        // Continue across narrow facets of round/complex towers.
        vec2 grid = vec2(vUv.x + vOffset, vUv.y) / cell;
        vec2 pixel = max(fwidth(grid), vec2(0.0001));
        float rows = filteredStripe(grid.y, pixel.y, 0.28, 0.72);
        float columns = filteredStripe(grid.x, pixel.x, 0.19, 0.81);
        float roomResolution = 1.0 - smoothstep(0.35, 1.0, max(pixel.x, pixel.y));
        float pane = mix(0.5, hash(floor(grid) + 23.0), roomResolution);
        float distantDensity = 0.20 + 0.25 * pane;
        float density = mix(distantDensity, mix(0.72, 1.0, pane), uDensity);
        density *= mix(1.0, 0.55, lowRise);
        float windows = rows * columns * density * uWindows;
        float edgeDistance = min(vUv.x, vSize.x - vUv.x);
        float roofDistance = vSize.y - vUv.y;
        // Filter thin roof/corner lines over the actual pixel footprint too.
        // An unfiltered 20 cm strip can alternate between invisible and bright
        // as camera motion moves it across pixel centers.
        vec2 wallPixel = max(fwidth(vUv), vec2(0.0001));
        float roofEdge = filteredBand(vUv.y, wallPixel.y, vSize.y - mix(0.24, 0.55, uNeon), vSize.y);
        float corner = max(filteredBand(vUv.x, wallPixel.x, 0.0, 0.20),
          filteredBand(vUv.x, wallPixel.x, vSize.x - 0.20, vSize.x));
        float edge = max(roofEdge,
          corner * uDensity
            * highRise * step(2.5, vSize.x) * mix(0.4, 1.0, uNeon)) * uRoof;
        // Accent only a stable selection of buildings. Soft, metre-sized halos
        // share the wall pass; no bloom buffer, extra meshes, or zoom thresholds.
        float signature = hash(vec2(7.0, 19.0));
        float selected = step(mix(0.72, 0.40, highRise), signature);
        float roofHalo = filteredBand(vUv.y, wallPixel.y, vSize.y - 1.25, vSize.y);
        edge = mix(edge, max(edge, roofHalo * uRoof * 0.20)
          * mix(0.10, 1.0, selected), uNeon);
        // A single light belt on selected tall facades adds scale and identity;
        // it shares the same continuous LOD and pixel coverage as the roof trim.
        float belt = filteredBand(vUv.y, wallPixel.y, vSize.y * 0.78 - 0.16, vSize.y * 0.78 + 0.16);
        edge = max(edge, belt * highRise * selected * uNeon * uDensity * 0.65);
        // Tiny buildings get a quiet horizontal trim instead of dense panes.
        float bandPixel = max(fwidth(vUv.y), 0.0001);
        float bandCenter = vSize.y * 0.55;
        float band = clamp((min(vUv.y + bandPixel * 0.5, bandCenter + 0.09)
          - max(vUv.y - bandPixel * 0.5, bandCenter - 0.09)) / bandPixel, 0.0, 1.0)
          * lowRise * max(uWindows, uRoof * 0.4) * 0.45;
        edge = max(edge, band * mix(1.0, 0.55, uNeon));
        if (vUv.y < 2.1 || roofDistance < 1.0 || (vSize.x >= 2.5 && edgeDistance < 0.7)) windows = 0.0;
        // Suppress subpixel patterns rather than letting distant grids shimmer.
        // Narrow/oblique walls retain readable rows when individual columns
        // become subpixel. Fully unresolved floors still fade out quietly.
        windows *= mix(1.0 - smoothstep(0.35, 1.0, pixel.y),
          mix(0.12, 1.0, 1.0 - smoothstep(0.35, 1.0, pixel.y)), uNeon);
        float arrival = smoothstep(0.0, ${BUILDING_LOD.arrivalMs.toFixed(1)}, uTime - vBorn);
        float alpha = max(windows, edge) * arrival;
        if (alpha < 0.001) discard;
        float occupancy = mix(uOccupied, uTowerOccupied, highRise);
        float occupied = mix(occupancy, step(1.0 - occupancy, hash(floor(grid))), roomResolution);
        vec3 lit = mix(uWarm, uCool, mix(0.42, step(0.58, hash(floor(grid) + 11.0)), roomResolution));
        // Neon towers prefer cyan; a minority of low/mid-rise facades get ivory
        // interiors. Choose per building, not random opposing hues per window.
        float coolBuilding = step(mix(0.38, 0.12, highRise), hash(vec2(3.0, 5.0)));
        lit = mix(lit, mix(uWarm, uCool, coolBuilding), uNeon);
        vec3 glass = mix(uGlass, lit, max(uNight, uNeon * 0.55) * occupied);
        vec3 accent = mix(uEdge, mix(uEdge, vec3(0.318, 0.202, 1.0),
          step(0.87, signature) * 0.65), uNeon);
        vec3 color = mix(glass, accent, step(windows, edge));
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

export function setFacadePalette(material: ShaderMaterial, theme: BuildingTheme): void {
  const night = theme.endsWith("night");
  const colors = ENVIRONMENT_THEMES[theme].windows;
  material.uniforms.uNight.value = Number(night);
  material.uniforms.uGlass.value.set(colors.glass);
  material.uniforms.uWarm.value.set(colors.warm);
  material.uniforms.uCool.value.set(colors.cool);
  material.uniforms.uEdge.value.set(colors.edge);
  material.uniforms.uOccupied.value = colors.occupied;
  material.uniforms.uTowerOccupied.value = colors.towerOccupied;
}
