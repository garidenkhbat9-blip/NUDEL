import { Color, Float32BufferAttribute, Mesh, OrthographicCamera, PlaneGeometry, Scene, WebGLRenderer, WebGLRenderTarget } from 'three';
import { createFacadeMaterial } from '../../src/buildings/building-facades';

// Exercise the production shader in real WebGL, isolated from live tile timing.
export function renderFacade(pixelWidth: number, pixelHeight: number, neon = false) {
  const size = 256, width = 28, height = 62;
  const renderer = new WebGLRenderer({ antialias: false });
  renderer.setSize(size, size); document.body.replaceChildren(renderer.domElement);
  const scene = new Scene(); scene.background = new Color(0);
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.getAttribute('uv'), count = uv.count;
  const sizes: number[] = [];
  for (let i = 0; i < count; i++) { uv.setXY(i, uv.getX(i) * width, uv.getY(i) * height); sizes.push(width, height); }
  geometry.setAttribute('wallSize', new Float32BufferAttribute(sizes, 2));
  geometry.setAttribute('wallSeed', new Float32BufferAttribute(new Float32Array(count).fill(42), 1));
  geometry.setAttribute('windowOffset', new Float32BufferAttribute(new Float32Array(count), 1));
  geometry.setAttribute('detailBorn', new Float32BufferAttribute(new Float32Array(count), 1));
  const material = createFacadeMaterial();
  material.uniforms.uWindows.value = 1; material.uniforms.uDensity.value = 1; material.uniforms.uTime.value = 1000;
  material.uniforms.uGlass.value.set('#FFFFFF'); // Pixel coverage, independent of theme brightness.
  material.uniforms.uNeon.value = Number(neon);
  scene.add(new Mesh(geometry, material));
  const spanX = width * size / pixelWidth, spanY = height * size / pixelHeight;
  const camera = new OrthographicCamera(-spanX / 2, spanX / 2, spanY / 2, -spanY / 2, .1, 1000);
  camera.position.z = 100;
  const target = new WebGLRenderTarget(size, size);
  renderer.setRenderTarget(target); renderer.render(scene, camera);
  const pixels = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  const minX = Math.max(0, Math.floor((size - pixelWidth) / 2)), maxX = Math.min(size, Math.ceil((size + pixelWidth) / 2));
  let lit = 0, sum = 0, rowBands = 0, previousLit = false, maxRun = 0, rowRun = 0, maxRowRun = 0;
  for (let y = 0; y < size; y++) {
    let row = 0, run = 0;
    for (let x = minX; x < maxX; x++) {
      const value = pixels[(y * size + x) * 4] / 255;
      row += value; sum += value;
      if (value > .15) { lit++; run++; maxRun = Math.max(maxRun, run); } else run = 0;
    }
    const rowLit = row / (maxX - minX) > .15;
    rowRun = rowLit ? rowRun + 1 : 0; maxRowRun = Math.max(maxRowRun, rowRun);
    if (rowLit && !previousLit) rowBands++;
    previousLit = rowLit;
  }
  renderer.setRenderTarget(null); renderer.render(scene, camera);
  const result = { lit, mean: sum / (pixelWidth * Math.min(size, pixelHeight)), rowBands, maxRun, maxRowRun };
  target.dispose(); geometry.dispose(); material.dispose(); renderer.dispose();
  return result;
}
