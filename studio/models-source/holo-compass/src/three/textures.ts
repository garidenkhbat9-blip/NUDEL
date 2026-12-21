import * as THREE from 'three';

function configureTex<T extends THREE.Texture>(
  tex: T,
  maxAnisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): T {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

const _textureCache = new Map<string, unknown>();

function markShared<T>(value: T): T {
  if (value instanceof THREE.Texture) {
    value.userData.shared = true;
  } else if (value && typeof value === 'object') {
    Object.values(value as Record<string, unknown>).forEach((v) => {
      if (v instanceof THREE.Texture) v.userData.shared = true;
    });
  }
  return value;
}

function cachedTexture<T>(key: string, factory: () => T): T {
  if (_textureCache.has(key)) {
    return _textureCache.get(key) as T;
  }
  const value = markShared(factory());
  _textureCache.set(key, value);
  return value;
}

/** Deterministic pseudo-random helper for crisp repeatable procedural textures */
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Converts a grayscale height canvas into a tangent-space normal DataTexture using Sobel gradients */
export function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.DataTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const ctx = heightCanvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      out[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  return configureTex(tex, maxAnisotropy, false, repeatX, repeatY);
}

/** Soft radial contact shadow for grounding floating/resting 3D structures */
export function createContactShadowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  return cachedTexture(`contact-shadow:${maxAnisotropy}`, () => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(2, 6, 16, 0.78)');
    grad.addColorStop(0.5, 'rgba(2, 6, 16, 0.34)');
    grad.addColorStop(1, 'rgba(2, 6, 16, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    return configureTex(new THREE.CanvasTexture(canvas), maxAnisotropy, true);
  });
}

/** Architectural basalt & inlaid brass scale-model plinth maps (color + normal + roughness) */
export function createArchitecturalPlinthMaps(maxAnisotropy: number) {
  return cachedTexture(`plinth:${maxAnisotropy}`, () => {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = size;
    heightCanvas.height = size;
    const hCtx = heightCanvas.getContext('2d')!;

    cCtx.fillStyle = '#18202c';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    // Subtle natural stone grain & mineral aggregate
    for (let i = 0; i < 4500; i++) {
      const x = hash2(i, 1.3) * size;
      const y = hash2(i, 7.9) * size;
      const r = 1 + hash2(i, 3.1) * 2.2;
      const bright = hash2(i, 5.7) > 0.5;
      cCtx.fillStyle = bright ? 'rgba(226, 232, 240, 0.035)' : 'rgba(2, 6, 23, 0.08)';
      cCtx.fillRect(x, y, r, r);

      hCtx.fillStyle = bright ? 'rgba(200,200,200,0.09)' : 'rgba(60,60,60,0.09)';
      hCtx.fillRect(x, y, r, r);
    }

    // Carved stone slab seams (4x4 architectural paving tiles)
    const step = size / 4;
    cCtx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
    cCtx.lineWidth = 2;
    hCtx.strokeStyle = '#303030';
    hCtx.lineWidth = 3;

    for (let i = 0; i <= 4; i++) {
      const p = i * step;
      cCtx.beginPath();
      cCtx.moveTo(p, 0);
      cCtx.lineTo(p, size);
      cCtx.moveTo(0, p);
      cCtx.lineTo(size, p);
      cCtx.stroke();

      hCtx.beginPath();
      hCtx.moveTo(p, 0);
      hCtx.lineTo(p, size);
      hCtx.moveTo(0, p);
      hCtx.lineTo(size, p);
      hCtx.stroke();
    }

    // Fine hairline brass architectural survey lines
    cCtx.strokeStyle = 'rgba(217, 179, 108, 0.14)';
    cCtx.lineWidth = 1;
    cCtx.strokeRect(1, 1, size - 2, size - 2);

    const map = configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true, 12, 12);
    const normalMap = heightCanvasToNormalTexture(heightCanvas, 1.6, maxAnisotropy, 12, 12);

    return { map, normalMap };
  });
}

/** Quilted wool felt & woven Mongolian Khana rope bands (color + normal) */
export function createGerFeltPBRMaps(maxAnisotropy: number) {
  const w = 512;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hCtx = heightCanvas.getContext('2d')!;

  // Warm unbleached natural sheep wool felt
  cCtx.fillStyle = '#ebe4d6';
  cCtx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#787878';
  hCtx.fillRect(0, 0, w, h);

  // Wool fibers
  for (let i = 0; i < 3600; i++) {
    const x = hash2(i, 2.1) * w;
    const y = hash2(i, 4.7) * h;
    const len = 3 + hash2(i, 8.3) * 5;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(166, 152, 130, 0.16)' : 'rgba(255, 252, 245, 0.28)';
    cCtx.fillRect(x, y, len, 1.4);
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(110,110,110,0.18)' : 'rgba(175,175,175,0.18)';
    hCtx.fillRect(x, y, len, 1.4);
  }

  // Authentic diamond quilted stitching & horsehair rope bands (бүслүүр)
  cCtx.strokeStyle = 'rgba(140, 124, 102, 0.22)';
  cCtx.lineWidth = 1.2;
  hCtx.strokeStyle = '#484848';
  hCtx.lineWidth = 2.0;
  for (let x = -h; x < w + h; x += 32) {
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x + h, h);
    cCtx.moveTo(x + h, 0);
    cCtx.lineTo(x, h);
    cCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x + h, h);
    hCtx.moveTo(x + h, 0);
    hCtx.lineTo(x, h);
    hCtx.stroke();
  }

  // Traditional navy & ochre ornamental border trim
  cCtx.fillStyle = '#1e3a5f';
  cCtx.fillRect(0, 16, w, 16);
  cCtx.fillStyle = '#c88a2e';
  cCtx.fillRect(0, 34, w, 5);
  cCtx.fillStyle = '#7c2d12';
  cCtx.fillRect(0, h - 24, w, 10);

  // Braided rope band in height map
  hCtx.fillStyle = '#c8c8c8';
  hCtx.fillRect(0, 16, w, 16);
  hCtx.fillRect(0, h - 26, w, 12);

  // Subtle Ulzii geometric motif along blue frieze
  cCtx.fillStyle = '#f3d38b';
  for (let x = 12; x < w; x += 28) {
    cCtx.beginPath();
    cCtx.moveTo(x, 19);
    cCtx.lineTo(x + 7, 24);
    cCtx.lineTo(x, 29);
    cCtx.lineTo(x - 7, 24);
    cCtx.closePath();
    cCtx.fill();
  }

  return {
    map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true),
    normalMap: heightCanvasToNormalTexture(heightCanvas, 2.2, maxAnisotropy),
  };
}

/** Architectural timber wood grain & plank seams (color + normal) */
export function createTimberPBRMaps(maxAnisotropy: number, baseHex = '#6b3e26', repeatX = 1, repeatY = 1) {
  return cachedTexture(`timber:${maxAnisotropy}:${baseHex}:${repeatX}:${repeatY}`, () => {
    const size = 256;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = size;
    heightCanvas.height = size;
    const hCtx = heightCanvas.getContext('2d')!;

    cCtx.fillStyle = baseHex;
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#888888';
    hCtx.fillRect(0, 0, size, size);

    // Wood grain streaks
    for (let i = 0; i < 420; i++) {
      const y = hash2(i, 1.9) * size;
      const x = hash2(i, 4.3) * size;
      const w = 30 + hash2(i, 6.1) * 90;
      cCtx.fillStyle = i % 2 === 0 ? 'rgba(20, 8, 2, 0.14)' : 'rgba(255, 220, 180, 0.07)';
      cCtx.fillRect(x, y, w, 1.5);
      hCtx.fillStyle = i % 2 === 0 ? 'rgba(60,60,60,0.18)' : 'rgba(180,180,180,0.1)';
      hCtx.fillRect(x, y, w, 1.5);
    }

    // Plank joints
    const planks = 6;
    for (let p = 0; p < planks; p++) {
      const py = (p * size) / planks;
      cCtx.fillStyle = 'rgba(10, 5, 2, 0.55)';
      cCtx.fillRect(0, py, size, 2);
      hCtx.fillStyle = '#202020';
      hCtx.fillRect(0, py, size, 2.5);
    }

    return {
      map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true, repeatX, repeatY),
      normalMap: heightCanvasToNormalTexture(heightCanvas, 2.1, maxAnisotropy, repeatX, repeatY),
    };
  });
}

/** Brushed anodized bronze / patinated architectural metal maps */
export function createBrushedBronzeMaps(maxAnisotropy: number) {
  return cachedTexture(`bronze:${maxAnisotropy}`, () => {
    const size = 256;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = size;
    heightCanvas.height = size;
    const hCtx = heightCanvas.getContext('2d')!;

    cCtx.fillStyle = '#c58b36';
    cCtx.fillRect(0, 0, size, size);
    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 900; i++) {
      const y = hash2(i, 2.4) * size;
      cCtx.fillStyle = i % 3 === 0 ? 'rgba(255, 236, 179, 0.1)' : 'rgba(69, 39, 10, 0.1)';
      cCtx.fillRect(0, y, size, 1);
      hCtx.fillStyle = i % 2 === 0 ? 'rgba(175,175,175,0.18)' : 'rgba(90,90,90,0.18)';
      hCtx.fillRect(0, y, size, 1);
    }

    return {
      map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true),
      normalMap: heightCanvasToNormalTexture(heightCanvas, 1.4, maxAnisotropy),
    };
  });
}

/** Mongolian Alhan Khee laser-cut brass fretwork texture */
export function createAlhanKheeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1b1410';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#f3b74f';
  ctx.lineWidth = 5;
  ctx.lineCap = 'square';

  const cell = 64;
  for (let x = 0; x < w; x += cell) {
    ctx.beginPath();
    ctx.moveTo(x + 6, h - 18);
    ctx.lineTo(x + 6, 20);
    ctx.lineTo(x + cell - 10, 20);
    ctx.lineTo(x + cell - 10, h - 32);
    ctx.lineTo(x + 22, h - 32);
    ctx.lineTo(x + 22, 40);
    ctx.lineTo(x + 38, 40);
    ctx.lineTo(x + 38, 68);
    ctx.stroke();
  }

  return configureTex(new THREE.CanvasTexture(canvas), maxAnisotropy, true, 3, 1);
}

/** Precision engraved brass & glass astrolabe compass dial texture */
export function createCompassDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Subtle translucent slate disc with engraved concentric astronomical rings
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, 488, 0, Math.PI * 2);
  ctx.fill();

  const rings = [484, 460, 410, 320, 210, 96];
  rings.forEach((r, idx) => {
    ctx.strokeStyle = idx % 2 === 0 ? 'rgba(217, 168, 78, 0.85)' : 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = idx === 0 ? 5 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 144 precision degree vernier ticks
  for (let i = 0; i < 144; i++) {
    const a = (i / 144) * Math.PI * 2;
    const isMajor = i % 12 === 0;
    const isMid = i % 4 === 0;
    const r1 = isMajor ? 416 : isMid ? 434 : 446;
    const r2 = 458;
    ctx.strokeStyle = isMajor ? '#fcd34d' : 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = isMajor ? 3.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
  }

  // Compass rose 8-point geometric star
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(245, 194, 107, 0.7)' : 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = i % 2 === 0 ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96);
    ctx.lineTo(cx + Math.cos(a) * 320, cy + Math.sin(a) * 320);
    ctx.stroke();
  }

  const labels = ['ЗҮҮН', 'ӨМНӨ', 'БАРУУН', 'ХОЙД'];
  ctx.fillStyle = '#fde68a';
  ctx.font = '600 28px Manrope, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  labels.forEach((lbl, idx) => {
    const a = (idx * Math.PI) / 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 364, cy + Math.sin(a) * 364);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  });

  return configureTex(new THREE.CanvasTexture(canvas), maxAnisotropy, true);
}

/** Zaisan Memorial inner mosaic frieze texture */
export function createZaisanMosaicTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, '#102a4c');
  skyGrad.addColorStop(0.65, '#1e4e79');
  skyGrad.addColorStop(1, '#7c2d12');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  // Golden sun bursts around mosaic ring
  for (let x = 128; x < w; x += 256) {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(x, 112, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 3;
    for (let r = 0; r < 8; r++) {
      const a = (r / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 40, 112 + Math.sin(a) * 40);
      ctx.lineTo(x + Math.cos(a) * 64, 112 + Math.sin(a) * 64);
      ctx.stroke();
    }
  }

  // Stylized Bogd Khan steppe ridge silhouette
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 32) {
    const peak = 165 + Math.sin(x * 0.025) * 28 + Math.cos(x * 0.06) * 14;
    ctx.lineTo(x, peak);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Top and bottom geometric mosaic tile borders
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillRect(0, h - 14, w, 14);

  // Vertical mosaic tile seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x < w; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  return configureTex(new THREE.CanvasTexture(canvas), maxAnisotropy, true);
}

/** Blue Sky Tower architectural curtain-wall glazing & mullion maps (color + normal) */
export function createCurtainWallMaps(maxAnisotropy: number) {
  return cachedTexture(`curtain-wall:${maxAnisotropy}`, () => {
    const size = 512;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = size;
    colorCanvas.height = size;
    const cCtx = colorCanvas.getContext('2d')!;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = size;
    heightCanvas.height = size;
    const hCtx = heightCanvas.getContext('2d')!;

    const glassGrad = cCtx.createLinearGradient(0, 0, 0, size);
    glassGrad.addColorStop(0, '#2563eb');
    glassGrad.addColorStop(0.35, '#0284c7');
    glassGrad.addColorStop(0.75, '#0369a1');
    glassGrad.addColorStop(1, '#0c2340');
    cCtx.fillStyle = glassGrad;
    cCtx.fillRect(0, 0, size, size);

    hCtx.fillStyle = '#686868';
    hCtx.fillRect(0, 0, size, size);

    const cols = 5;
    const rows = 8;
    const cw = size / cols;
    const rh = size / rows;

    // Sleek architectural office bays with crisp horizontal spandrel depth
    for (let r = 0; r < rows; r++) {
      const spandrelH = Math.max(8, rh * 0.24);
      // Dark spandrel slab band between floors
      cCtx.fillStyle = '#0c1f38';
      cCtx.fillRect(0, r * rh, size, spandrelH);
      cCtx.fillStyle = '#38bdf8';
      cCtx.globalAlpha = 0.22;
      cCtx.fillRect(0, r * rh + spandrelH, size, 2);
      cCtx.globalAlpha = 1;
      hCtx.fillStyle = '#a8a8a8';
      hCtx.fillRect(0, r * rh, size, spandrelH);

      for (let c = 0; c < cols; c++) {
        const px = c * cw + 4;
        const py = r * rh + spandrelH + 3;
        const pw = cw - 8;
        const ph = rh - spandrelH - 6;

        // Subtle sky reflection gradient inside each large glass bay
        const paneGrad = cCtx.createLinearGradient(0, py, 0, py + ph);
        paneGrad.addColorStop(0, 'rgba(125, 211, 252, 0.22)');
        paneGrad.addColorStop(1, 'rgba(12, 35, 64, 0.16)');
        cCtx.fillStyle = paneGrad;
        cCtx.fillRect(px, py, pw, ph);

        const lit = hash2(c * 3.1, r * 5.7);
        if (lit > 0.58) {
          cCtx.fillStyle =
            lit > 0.85
              ? 'rgba(254, 240, 138, 0.42)'
              : lit > 0.72
                ? 'rgba(125, 211, 252, 0.36)'
                : 'rgba(56, 189, 248, 0.22)';
          cCtx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
        }
      }
    }

    // Crisp slim anodized aluminum vertical mullions
    cCtx.strokeStyle = '#091526';
    cCtx.lineWidth = 4;
    hCtx.strokeStyle = '#d4d4d4';
    hCtx.lineWidth = 4;

    for (let c = 0; c <= cols; c++) {
      const x = c * cw;
      cCtx.beginPath();
      cCtx.moveTo(x, 0);
      cCtx.lineTo(x, size);
      cCtx.stroke();
      hCtx.beginPath();
      hCtx.moveTo(x, 0);
      hCtx.lineTo(x, size);
      hCtx.stroke();
    }

    const map = configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true, 1, 1);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    const normalMap = heightCanvasToNormalTexture(heightCanvas, 1.8, maxAnisotropy, 1, 1);
    normalMap.wrapS = THREE.RepeatWrapping;
    normalMap.wrapT = THREE.RepeatWrapping;

    return { map, normalMap };
  });
}

/** Brushed titanium mecha armor plating with recessed panel seams, hex bolts, and hazard trim */
export function createMechaArmorMaps(maxAnisotropy: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  // Forged dark slate titanium base
  cCtx.fillStyle = '#2b3648';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#848484';
  hCtx.fillRect(0, 0, size, size);

  // Subtle brushed metal micro-grain
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 3.3) * size;
    const y = hash2(i, 9.1) * size;
    const len = 18 + hash2(i, 5.2) * 44;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(203, 213, 225, 0.045)' : 'rgba(15, 23, 42, 0.08)';
    cCtx.fillRect(x, y, len, 1.5);
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(170,170,170,0.09)' : 'rgba(95,95,95,0.09)';
    hCtx.fillRect(x, y, len, 1.5);
  }

  // Heavy structural armor panel seams
  cCtx.strokeStyle = '#0f172a';
  cCtx.lineWidth = 4;
  hCtx.strokeStyle = '#242424';
  hCtx.lineWidth = 5;

  const panels = [0, 128, 256, 384, 512];
  for (const p of panels) {
    cCtx.beginPath();
    cCtx.moveTo(p, 0);
    cCtx.lineTo(p, size);
    cCtx.moveTo(0, p);
    cCtx.lineTo(size, p);
    cCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(p, 0);
    hCtx.lineTo(p, size);
    hCtx.moveTo(0, p);
    hCtx.lineTo(size, p);
    hCtx.stroke();
  }

  // Diagonal chamfer cut lines & bolted rivets
  for (let py = 0; py < 4; py++) {
    for (let px = 0; px < 4; px++) {
      const ox = px * 128;
      const oy = py * 128;
      // Corner rivets
      const corners: [number, number][] = [
        [ox + 12, oy + 12],
        [ox + 116, oy + 12],
        [ox + 12, oy + 116],
        [ox + 116, oy + 116],
      ];
      corners.forEach(([rx, ry]) => {
        cCtx.fillStyle = '#94a3b8';
        cCtx.beginPath();
        cCtx.arc(rx, ry, 3, 0, Math.PI * 2);
        cCtx.fill();

        hCtx.fillStyle = '#e8e8e8';
        hCtx.beginPath();
        hCtx.arc(rx, ry, 3.5, 0, Math.PI * 2);
        hCtx.fill();
      });
    }
  }

  // Subtle amber industrial accent stripe along lower trim
  cCtx.fillStyle = 'rgba(217, 155, 56, 0.72)';
  cCtx.fillRect(0, 488, size, 12);

  return {
    map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true, 1, 1),
    normalMap: heightCanvasToNormalTexture(heightCanvas, 2.2, maxAnisotropy, 1, 1),
  };
}

/** Natural Tuul riverbed sand, gravel, and smooth wet river cobbles (color + normal) */
export function createRiverbedPBRMaps(maxAnisotropy: number) {
  const w = 512;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hCtx = heightCanvas.getContext('2d')!;

  // Gradient across channel width (V axis): sandy gravel shallows -> deeper dark slate channel center
  const baseGrad = cCtx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#4f4a3f');
  baseGrad.addColorStop(0.18, '#323c3e');
  baseGrad.addColorStop(0.5, '#11222c');
  baseGrad.addColorStop(0.82, '#323c3e');
  baseGrad.addColorStop(1.0, '#4f4a3f');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = '#686868';
  hCtx.fillRect(0, 0, w, h);

  // Fine sand & silt speckles
  for (let i = 0; i < 3200; i++) {
    const x = hash2(i, 1.7) * w;
    const y = hash2(i, 6.3) * h;
    const r = 1 + hash2(i, 9.1) * 2.2;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(180, 165, 138, 0.14)' : 'rgba(12, 24, 34, 0.22)';
    cCtx.fillRect(x, y, r, r);
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(155,155,155,0.16)' : 'rgba(70,70,70,0.16)';
    hCtx.fillRect(x, y, r, r);
  }

  // Smooth river cobbles & pebbles
  for (let i = 0; i < 520; i++) {
    const x = hash2(i, 4.1) * w;
    const y = hash2(i, 8.9) * h;
    const rx = 2.8 + hash2(i, 2.3) * 6.5;
    const ry = 2.0 + hash2(i, 5.5) * 4.5;
    const rot = hash2(i, 7.2) * Math.PI;
    const tone = hash2(i, 3.8);
    const col =
      tone > 0.68
        ? 'rgba(120, 114, 102, 0.48)'
        : tone > 0.34
          ? 'rgba(64, 76, 84, 0.52)'
          : 'rgba(30, 41, 52, 0.58)';

    cCtx.save();
    cCtx.translate(x, y);
    cCtx.rotate(rot);
    cCtx.fillStyle = col;
    cCtx.beginPath();
    cCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    cCtx.fill();
    cCtx.restore();

    hCtx.save();
    hCtx.translate(x, y);
    hCtx.rotate(rot);
    hCtx.fillStyle = tone > 0.5 ? 'rgba(215,215,215,0.45)' : 'rgba(175,175,175,0.42)';
    hCtx.beginPath();
    hCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    hCtx.fill();
    hCtx.restore();
  }

  return {
    map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true, 9, 1),
    normalMap: heightCanvasToNormalTexture(heightCanvas, 2.4, maxAnisotropy, 9, 1),
  };
}

/** Organic natural tree bark with furrowed ridges & birch/oak lenticels (color + normal) */
export function createBarkPBRMaps(maxAnisotropy: number) {
  return cachedTexture(`bark:${maxAnisotropy}`, () => {
    const w = 256;
    const h = 256;
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = w;
    colorCanvas.height = h;
    const cCtx = colorCanvas.getContext('2d')!;

    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = w;
    heightCanvas.height = h;
    const hCtx = heightCanvas.getContext('2d')!;

    // Rich silver-birch / urban ash warm gray-brown bark base
    const grad = cCtx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#6a5b4e');
    grad.addColorStop(0.5, '#7c6d5e');
    grad.addColorStop(1, '#6a5b4e');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, w, h);

    hCtx.fillStyle = '#808080';
    hCtx.fillRect(0, 0, w, h);

    // Vertical fibrous bark furrows
    for (let i = 0; i < 650; i++) {
      const x = hash2(i, 2.9) * w;
      const y = hash2(i, 5.1) * h;
      const len = 14 + hash2(i, 7.4) * 38;
      const width = 1.5 + hash2(i, 1.8) * 2.8;
      const dark = hash2(i, 4.2) > 0.45;
      cCtx.fillStyle = dark ? 'rgba(38, 28, 20, 0.34)' : 'rgba(182, 168, 148, 0.22)';
      cCtx.fillRect(x, y, width, len);
      hCtx.fillStyle = dark ? 'rgba(42,42,42,0.45)' : 'rgba(205,205,205,0.3)';
      hCtx.fillRect(x, y, width, len);
    }

    // Subtle horizontal bark knots / lenticels
    for (let i = 0; i < 160; i++) {
      const x = hash2(i, 8.7) * w;
      const y = hash2(i, 3.6) * h;
      const lw = 8 + hash2(i, 6.9) * 20;
      cCtx.fillStyle = 'rgba(32, 24, 18, 0.42)';
      cCtx.fillRect(x, y, lw, 2);
      hCtx.fillStyle = 'rgba(35,35,35,0.5)';
      hCtx.fillRect(x, y, lw, 2.2);
    }

    return {
      map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true, 1, 2),
      normalMap: heightCanvasToNormalTexture(heightCanvas, 2.6, maxAnisotropy, 1, 2),
    };
  });
}

/** Rough-hewn warm pinkish-cream craggy granite boulder PBR maps */
export function createBoulderGraniteMaps(maxAnisotropy: number) {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hCtx = heightCanvas.getContext('2d')!;

  // Warm rose-cream Mongolian granite base
  cCtx.fillStyle = '#c8b6a6';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // Broad chiseled quarry fracture bands
  for (let i = 0; i < 420; i++) {
    const x = hash2(i, 1.3) * size;
    const y = hash2(i, 4.9) * size;
    const w = 14 + hash2(i, 7.1) * 42;
    const h = 8 + hash2(i, 2.7) * 28;
    const tone = hash2(i, 9.4);
    cCtx.fillStyle =
      tone > 0.52 ? 'rgba(235, 220, 206, 0.24)' : 'rgba(130, 108, 92, 0.22)';
    cCtx.fillRect(x, y, w, h);
    hCtx.fillStyle = tone > 0.52 ? 'rgba(195,195,195,0.28)' : 'rgba(65,65,65,0.28)';
    hCtx.fillRect(x, y, w, h);
  }

  // Fine mineral quartz & feldspar grain
  for (let i = 0; i < 3600; i++) {
    const x = hash2(i, 3.1) * size;
    const y = hash2(i, 8.2) * size;
    const r = 1 + hash2(i, 5.5) * 2.1;
    const k = hash2(i, 6.7);
    cCtx.fillStyle =
      k > 0.65
        ? 'rgba(246, 236, 224, 0.3)'
        : k > 0.3
          ? 'rgba(155, 132, 114, 0.28)'
          : 'rgba(84, 68, 58, 0.26)';
    cCtx.fillRect(x, y, r, r);
    hCtx.fillStyle = k > 0.5 ? 'rgba(210,210,210,0.22)' : 'rgba(55,55,55,0.22)';
    hCtx.fillRect(x, y, r, r);
  }

  // Vertical & diagonal quarry chisel grooves
  cCtx.strokeStyle = 'rgba(92, 74, 62, 0.26)';
  hCtx.strokeStyle = 'rgba(42, 42, 42, 0.45)';
  cCtx.lineWidth = 2;
  hCtx.lineWidth = 2.6;
  for (let i = 0; i < 60; i++) {
    const x = hash2(i, 2.1) * size;
    const y = hash2(i, 7.6) * size;
    const dx = (hash2(i, 4.4) - 0.5) * 32;
    const dy = 24 + hash2(i, 9.8) * 58;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(x + dx, y + dy);
    cCtx.stroke();
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x + dx, y + dy);
    hCtx.stroke();
  }

  return {
    map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true, 2, 2),
    normalMap: heightCanvasToNormalTexture(heightCanvas, 2.6, maxAnisotropy, 2, 2),
  };
}

/** Arched granite inscription tablet with Soyombo emblem & vertical Mongolian script columns */
export function createSukhbaatarSteleMaps(maxAnisotropy: number) {
  const w = 384;
  const h = 640;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hCtx = heightCanvas.getContext('2d')!;

  // Smooth dressed light pinkish-gray granite stone face
  const grad = cCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#cfc2b8');
  grad.addColorStop(0.5, '#bfb1a6');
  grad.addColorStop(1, '#afa094');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = '#929292';
  hCtx.fillRect(0, 0, w, h);

  // Subtle granite speckle
  for (let i = 0; i < 1600; i++) {
    const x = hash2(i, 1.9) * w;
    const y = hash2(i, 6.4) * h;
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(248, 240, 232, 0.14)' : 'rgba(65, 55, 48, 0.14)';
    cCtx.fillRect(x, y, 2, 2);
  }

  // Carved bronze Soyombo emblem in upper arched lunette
  const cx = w * 0.5;
  const drawSoyombo = (ctx: CanvasRenderingContext2D, fill: string, stroke: string) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 3;
    // Top flame (3 tongues)
    ctx.beginPath();
    ctx.moveTo(cx, 54);
    ctx.lineTo(cx - 10, 76);
    ctx.lineTo(cx + 10, 76);
    ctx.closePath();
    ctx.fill();
    // Sun & crescent moon
    ctx.beginPath();
    ctx.arc(cx, 92, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, 110, 14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.lineWidth = 5;
    ctx.stroke();
    // Two side pillars
    ctx.fillRect(cx - 28, 122, 10, 72);
    ctx.fillRect(cx + 18, 122, 10, 72);
    // Upper & lower bars + triangles + central Yin-Yang circle
    ctx.fillRect(cx - 14, 134, 28, 8);
    ctx.fillRect(cx - 14, 174, 28, 8);
    ctx.beginPath();
    ctx.arc(cx, 158, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 12, 122, 24, 9);
    ctx.fillRect(cx - 12, 185, 24, 9);
  };
  drawSoyombo(cCtx, '#1c2b24', '#1c2b24');
  drawSoyombo(hCtx, '#f4f4f4', '#f4f4f4');

  // Side vertical ornamental calligrams flanking Soyombo
  [cx - 64, cx + 64].forEach((sx) => {
    cCtx.strokeStyle = '#222e28';
    hCtx.strokeStyle = '#ebebeb';
    cCtx.lineWidth = 3.5;
    hCtx.lineWidth = 4;
    cCtx.beginPath();
    cCtx.moveTo(sx, 112);
    cCtx.lineTo(sx, 176);
    cCtx.stroke();
    hCtx.beginPath();
    hCtx.moveTo(sx, 112);
    hCtx.lineTo(sx, 176);
    hCtx.stroke();
  });

  // Vertical Traditional Mongolian Script (Монгол бичиг) columns
  const colCount = 7;
  const colSpacing = 36;
  const startX = cx - ((colCount - 1) * colSpacing) * 0.5;
  for (let c = 0; c < colCount; c++) {
    const x = startX + c * colSpacing;
    const colTop = 236;
    const colBottom = c === colCount - 1 ? 470 : 582 - (c % 2) * 18;
    // Vertical spine stroke
    cCtx.strokeStyle = '#26211e';
    cCtx.lineWidth = 3.2;
    cCtx.beginPath();
    cCtx.moveTo(x, colTop);
    cCtx.lineTo(x, colBottom);
    cCtx.stroke();

    hCtx.strokeStyle = '#2a2a2a';
    hCtx.lineWidth = 3.8;
    hCtx.beginPath();
    hCtx.moveTo(x, colTop);
    hCtx.lineTo(x, colBottom);
    hCtx.stroke();

    // Script teeth, loops & sweeping tails along each column
    for (let y = colTop + 12; y < colBottom - 10; y += 13) {
      const side = hash2(c * 11, y) > 0.32 ? 1 : -1;
      const len = 6 + hash2(c * 7, y * 1.3) * 11;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.lineTo(x + side * len, y + 4);
      cCtx.stroke();

      hCtx.beginPath();
      hCtx.moveTo(x, y);
      hCtx.lineTo(x + side * len, y + 4);
      hCtx.stroke();

      if (hash2(c, y * 2.1) > 0.72) {
        cCtx.beginPath();
        cCtx.arc(x - 4, y + 2, 4, 0, Math.PI * 2);
        cCtx.stroke();
      }
    }
  }

  return {
    map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true),
    normalMap: heightCanvasToNormalTexture(heightCanvas, 2.8, maxAnisotropy),
  };
}

/** Dark patinated bronze bas-relief plaque depicting revolutionary horsemen & banners */
export function createMonumentReliefMaps(maxAnisotropy: number) {
  const w = 512;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = w;
  heightCanvas.height = h;
  const hCtx = heightCanvas.getContext('2d')!;

  // Dark weathered bronze plate background
  const bg = cCtx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#3a2d22');
  bg.addColorStop(0.5, '#4b3b2c');
  bg.addColorStop(1, '#2d2219');
  cCtx.fillStyle = bg;
  cCtx.fillRect(0, 0, w, h);

  hCtx.fillStyle = '#555555';
  hCtx.fillRect(0, 0, w, h);

  // Recessed border molding
  cCtx.strokeStyle = '#7c6244';
  cCtx.lineWidth = 10;
  cCtx.strokeRect(8, 8, w - 16, h - 16);
  hCtx.strokeStyle = '#d4d4d4';
  hCtx.lineWidth = 12;
  hCtx.strokeRect(8, 8, w - 16, h - 16);

  // Sculpted bas-relief figures, banners, and cavalry silhouettes
  for (let i = 0; i < 16; i++) {
    const fx = 42 + i * 28 + (hash2(i, 1.4) - 0.5) * 6;
    const isMounted = i === 4 || i === 10 || i === 12;
    const figH = isMounted ? 112 : 76 + hash2(i, 3.3) * 18;
    const baseY = h - 28;

    // Raised burnished bronze highlight
    cCtx.fillStyle = i % 2 === 0 ? '#9c7b52' : '#846642';
    hCtx.fillStyle = i % 2 === 0 ? '#dedede' : '#c0c0c0';

    // Body torso
    cCtx.fillRect(fx - 7, baseY - figH * 0.65, 14, figH * 0.65);
    hCtx.fillRect(fx - 7, baseY - figH * 0.65, 14, figH * 0.65);

    // Head
    cCtx.beginPath();
    cCtx.arc(fx, baseY - figH * 0.74, 8.5, 0, Math.PI * 2);
    cCtx.fill();
    hCtx.beginPath();
    hCtx.arc(fx, baseY - figH * 0.74, 8.5, 0, Math.PI * 2);
    hCtx.fill();

    // Raised arm / banner pole
    if (i === 3 || i === 8 || i === 11) {
      cCtx.strokeStyle = '#b48f60';
      cCtx.lineWidth = 4;
      cCtx.beginPath();
      cCtx.moveTo(fx + 5, baseY - figH * 0.6);
      cCtx.lineTo(fx + 14, 34);
      cCtx.stroke();
      // Flowing banner flag
      cCtx.beginPath();
      cCtx.moveTo(fx + 14, 34);
      cCtx.quadraticCurveTo(fx + 44, 28, fx + 64, 48);
      cCtx.quadraticCurveTo(fx + 42, 66, fx + 14, 62);
      cCtx.fill();

      hCtx.fillStyle = '#ececec';
      hCtx.beginPath();
      hCtx.moveTo(fx + 14, 34);
      hCtx.quadraticCurveTo(fx + 44, 28, fx + 64, 48);
      hCtx.quadraticCurveTo(fx + 42, 66, fx + 14, 62);
      hCtx.fill();
    }
  }

  return {
    map: configureTex(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, true),
    normalMap: heightCanvasToNormalTexture(heightCanvas, 3.0, maxAnisotropy),
  };
}



