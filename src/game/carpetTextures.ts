import { CarpetPreset, hash2D } from './rules';

export interface MaskGrid {
  width: number;
  height: number;
  /** RGBA byte buffer: R = dirt (0..255), G = wetness (0..255), B = spray foam (0..255), A = stubbornness tint (0..255) */
  data: Uint8Array;
  /** Per-pixel resistance factor (1.0 = normal mud, up to 2.2 = stubborn oily/mossy grime) */
  resistance: Float32Array;
  initialDirtSum: number;
  currentDirtSum: number;
}

/**
 * Generates an intricate, vibrant procedural Persian rug with a central gold diamond
 * medallion, scalloped floral corners, multi-guard ornamental borders, and wool weave grain.
 */
export function createPersianCarpetCanvas(
  preset: CarpetPreset,
  width = 1024,
  height = 1408
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const cx = width * 0.5;
  const cy = height * 0.5;

  // Base crimson field with subtle center-lit warmth
  const bgGrad = ctx.createRadialGradient(cx, cy, width * 0.08, cx, cy, height * 0.62);
  bgGrad.addColorStop(0, preset.primary);
  bgGrad.addColorStop(0.75, preset.primaryDark);
  bgGrad.addColorStop(1, '#3d090d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle repeating floral trellis inside main field
  const drawSmallMotif = (x: number, y: number, s: number, color: string, alpha: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.65, 0);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.65, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = preset.ivory;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  for (let gy = 160; gy < height - 160; gy += 64) {
    for (let gx = 150; gx < width - 150; gx += 64) {
      const offsetX = ((gy / 64) % 2) * 32;
      const px = gx + offsetX;
      if (px > 140 && px < width - 140) {
        drawSmallMotif(px, gy, 11, preset.gold, 0.34);
        drawSmallMotif(px, gy, 5.5, preset.accent, 0.45);
      }
    }
  }

  // Outer multi-band ornamental guard borders
  const borderBands = [
    { inset: 0, width: 18, fill: preset.primaryDark },
    { inset: 18, width: 14, fill: preset.gold },
    { inset: 32, width: 22, fill: preset.ivory },
    { inset: 54, width: 68, fill: preset.border },
    { inset: 122, width: 18, fill: preset.gold },
    { inset: 140, width: 12, fill: preset.accent },
    { inset: 152, width: 8, fill: preset.ivory },
  ];

  for (const b of borderBands) {
    ctx.strokeStyle = b.fill;
    ctx.lineWidth = b.width;
    const half = b.width * 0.5;
    ctx.strokeRect(
      b.inset + half,
      b.inset + half,
      width - (b.inset + half) * 2,
      height - (b.inset + half) * 2
    );
  }

  // Repeating lotus rosettes inside main navy border band
  const drawBorderRosette = (x: number, y: number, r: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = preset.gold;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.55, r * 0.28, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = preset.primary;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = preset.ivory;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const bOffset = 88;
  for (let x = bOffset; x <= width - bOffset; x += 62) {
    drawBorderRosette(x, bOffset, 20);
    drawBorderRosette(x, height - bOffset, 20);
  }
  for (let y = bOffset + 62; y < height - bOffset - 30; y += 62) {
    drawBorderRosette(bOffset, y, 20);
    drawBorderRosette(width - bOffset, y, 20);
  }

  // Thin diamond vine inside the ivory guard stripe
  ctx.fillStyle = preset.primary;
  for (let x = 52; x <= width - 52; x += 26) {
    ctx.fillRect(x - 3, 40, 6, 6);
    ctx.fillRect(x - 3, height - 46, 6, 6);
  }
  for (let y = 52; y <= height - 52; y += 26) {
    ctx.fillRect(40, y - 3, 6, 6);
    ctx.fillRect(width - 46, y - 3, 6, 6);
  }

  // Corner spandrels (quarter medallions in all four corners of inner field)
  const fi = 160;
  const drawSpandrel = (sx: number, sy: number, scaleX: number, scaleY: number) => {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(scaleX, scaleY);
    ctx.fillStyle = preset.border;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(175, 0);
    ctx.quadraticCurveTo(130, 80, 95, 110);
    ctx.quadraticCurveTo(60, 140, 0, 195);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = preset.gold;
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.fillStyle = preset.accent;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(118, 0);
    ctx.quadraticCurveTo(85, 58, 0, 128);
    ctx.closePath();
    ctx.fill();

    drawBorderRosette(44, 48, 22);
    ctx.restore();
  };

  drawSpandrel(fi, fi, 1, 1);
  drawSpandrel(width - fi, fi, -1, 1);
  drawSpandrel(fi, height - fi, 1, -1);
  drawSpandrel(width - fi, height - fi, -1, -1);

  // Inner diamond frame enclosing the central medallion
  const drawDiamond = (rx: number, ry: number, fill: string, stroke?: string, lw = 0) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx, cy);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke && lw > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  };

  // Top & bottom hanging pendant finials along vertical axis
  const drawPendant = (dir: 1 | -1) => {
    ctx.save();
    ctx.translate(cx, cy + dir * 395);
    ctx.fillStyle = preset.gold;
    ctx.beginPath();
    ctx.moveTo(0, dir * -40);
    ctx.lineTo(44, dir * 18);
    ctx.lineTo(0, dir * 82);
    ctx.lineTo(-44, dir * 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = preset.border;
    ctx.beginPath();
    ctx.moveTo(0, dir * -24);
    ctx.lineTo(28, dir * 18);
    ctx.lineTo(0, dir * 64);
    ctx.lineTo(-28, dir * 18);
    ctx.closePath();
    ctx.fill();
    drawBorderRosette(0, dir * 18, 16);
    ctx.restore();
  };

  drawPendant(-1);
  drawPendant(1);

  // Layered Royal Gold Diamond Medallion
  drawDiamond(295, 365, preset.gold, preset.ivory, 7);
  drawDiamond(266, 330, preset.border, preset.gold, 8);

  // Scalloped serrated teeth around medallion
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = preset.gold;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const x = Math.cos(a) * 208;
    const y = Math.sin(a) * 255;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  drawDiamond(214, 266, preset.ivory, preset.gold, 6);
  drawDiamond(184, 228, preset.primary, preset.gold, 8);
  drawDiamond(130, 160, preset.accent, preset.ivory, 6);

  // Luminous golden 16-point sunburst star emblem at exact center
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = preset.gold;
  ctx.beginPath();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const rad = i % 2 === 0 ? 112 : 60;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad * 1.18;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = preset.ivory;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = preset.border;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = preset.gold;
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = preset.ivory;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 20, Math.sin(a) * 20, 11, 5.5, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = preset.primary;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tactile woven wool warp/weft fiber micro-grain overlay
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = 64;
  grainCanvas.height = 64;
  const gctx = grainCanvas.getContext('2d')!;
  for (let y = 0; y < 64; y += 2) {
    for (let x = 0; x < 64; x += 2) {
      const n = hash2D(x, y, 71);
      const v = Math.floor(110 + n * 55);
      gctx.fillStyle = (x + y) % 4 === 0 ? `rgba(${v},${v},${v},0.16)` : `rgba(25,18,12,0.14)`;
      gctx.fillRect(x, y, 2, 2);
    }
  }
  const pattern = ctx.createPattern(grainCanvas, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, width, height);
  }

  // Soft vertical cloth hanging fold highlights/shadows (subtle realism)
  const foldGrad = ctx.createLinearGradient(0, 0, width, 0);
  foldGrad.addColorStop(0.0, 'rgba(0,0,0,0.22)');
  foldGrad.addColorStop(0.14, 'rgba(255,236,195,0.06)');
  foldGrad.addColorStop(0.32, 'rgba(0,0,0,0.08)');
  foldGrad.addColorStop(0.5, 'rgba(255,244,210,0.07)');
  foldGrad.addColorStop(0.7, 'rgba(0,0,0,0.09)');
  foldGrad.addColorStop(0.86, 'rgba(255,232,190,0.05)');
  foldGrad.addColorStop(1.0, 'rgba(0,0,0,0.24)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(0, 0, width, height);

  return canvas;
}

/**
 * Generates a realistic multi-layered mud, clay, dust, and dried silt texture
 * that covers the carpet and peels away dramatically under the water jet.
 */
export function createMudTextureCanvas(width = 512, height = 704): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Smooth velvety matte milk-chocolate clay mud base
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#9d795b');
  baseGrad.addColorStop(0.45, '#8c684b');
  baseGrad.addColorStop(1, '#75533a');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // Soft rounded pillowy clay mud blotches (zero harsh grit!)
  for (let i = 0; i < 360; i++) {
    const x = hash2D(i, 1, 901) * width;
    const y = hash2D(i, 2, 901) * height;
    const r = 20 + hash2D(i, 3, 901) * 58;
    const dark = hash2D(i, 4, 901);
    const tone =
      dark > 0.68
        ? 'rgba(102, 72, 49, 0.42)'
        : dark > 0.34
          ? 'rgba(182, 146, 112, 0.36)'
          : 'rgba(136, 98, 69, 0.38)';
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, tone);
    g.addColorStop(0.75, tone.replace(/0\.\d+\)/, '0.16)'));
    g.addColorStop(1, 'rgba(136,98,69,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gentle soft rounded clay drips
  for (let i = 0; i < 64; i++) {
    const x = hash2D(i, 5, 412) * width;
    const y = hash2D(i, 6, 412) * height * 0.56;
    const h = 80 + hash2D(i, 7, 412) * 210;
    const w = 18 + hash2D(i, 8, 412) * 32;
    ctx.save();
    ctx.translate(x, y + h * 0.5);
    ctx.scale(w / Math.max(1, h), 1);
    const g = ctx.createRadialGradient(0, 0, h * 0.08, 0, 0, h * 0.5);
    g.addColorStop(0, 'rgba(92, 63, 41, 0.28)');
    g.addColorStop(0.6, 'rgba(128, 92, 64, 0.12)');
    g.addColorStop(1, 'rgba(128, 92, 64, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Soft tiny clay biscuit speckles instead of sharp sand noise
  for (let i = 0; i < 1200; i++) {
    const x = hash2D(i, 9, 777) * width;
    const y = hash2D(i, 10, 777) * height;
    const sz = 2 + hash2D(i, 11, 777) * 3.5;
    const bright = hash2D(i, 12, 777);
    ctx.fillStyle = bright > 0.45 ? 'rgba(214, 184, 148, 0.26)' : 'rgba(84, 58, 38, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, sz * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

/**
 * Generates warm honey beechwood grain texture for the rounded clay toy display frame.
 */
export function createWoodTextureCanvas(width = 512, height = 512): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e5be8d';
  ctx.fillRect(0, 0, width, height);

  for (let y = 0; y < height; y++) {
    const wave = Math.sin(y * 0.06) * 14 + Math.sin(y * 0.16) * 5;
    const n = hash2D(Math.floor(wave), y, 505);
    const r = Math.floor(214 + n * 24 + Math.sin(y * 0.04) * 8);
    const g = Math.floor(172 + n * 20 + Math.sin(y * 0.04) * 6);
    const b = Math.floor(124 + n * 16);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, width, 1);
  }

  // Soft delicate honey-wood fibers
  ctx.fillStyle = 'rgba(166, 114, 68, 0.16)';
  for (let i = 0; i < 600; i++) {
    const x = hash2D(i, 1, 313) * width;
    const y = hash2D(i, 2, 313) * height;
    const len = 24 + hash2D(i, 3, 313) * 80;
    ctx.fillRect(x, y, len, 1.5);
  }

  return canvas;
}

/**
 * Generates a warm cozy peach-cream & soft sage-green miniature toy studio backdrop.
 */
export function createBackdropCanvas(width = 512, height = 512): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Harmonious warm oatmeal-cream / milk-tea craft studio backdrop (makes mint gun & coral tassels pop!)
  const sideGrad = ctx.createLinearGradient(0, 0, width, height);
  sideGrad.addColorStop(0.0, '#efe3d2');
  sideGrad.addColorStop(0.50, '#e5d4bf');
  sideGrad.addColorStop(1.0, '#d6c0a6');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, width, height);

  // Soft warm sunlit studio spotlight halo right behind the hanging rug rack
  const g = ctx.createRadialGradient(
    width * 0.5,
    height * 0.36,
    width * 0.05,
    width * 0.5,
    height * 0.42,
    height * 0.68
  );
  g.addColorStop(0, 'rgba(255, 250, 240, 0.42)');
  g.addColorStop(0.48, 'rgba(255, 238, 214, 0.14)');
  g.addColorStop(1, 'rgba(155, 128, 102, 0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // Subtle soft butter-cream bokeh warmth
  const orbs = [
    { x: 0.18, y: 0.20, r: 0.22, c: 'rgba(255, 244, 224, 0.20)' },
    { x: 0.82, y: 0.22, r: 0.22, c: 'rgba(246, 228, 206, 0.18)' },
    { x: 0.50, y: 0.14, r: 0.26, c: 'rgba(255, 250, 238, 0.18)' },
  ];
  for (const orb of orbs) {
    const og = ctx.createRadialGradient(
      orb.x * width,
      orb.y * height,
      4,
      orb.x * width,
      orb.y * height,
      orb.r * width
    );
    og.addColorStop(0, orb.c);
    og.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = og;
    ctx.fillRect(0, 0, width, height);
  }

  return canvas;
}

/**
 * Generates a soft translucent water droplet sprite texture for splash particles.
 */
export function createWaterDropSpriteCanvas(size = 64): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  const g = ctx.createRadialGradient(c * 0.85, c * 0.8, size * 0.04, c, c, c);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.35, 'rgba(218, 244, 255, 0.92)');
  g.addColorStop(0.7, 'rgba(145, 215, 248, 0.45)');
  g.addColorStop(1, 'rgba(120, 200, 245, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/**
 * Generates a seamless woven Persian wool relief heightmap canvas for GLSL micro-normals.
 */
export function createWoolWeaveCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ny = (y / size) * Math.PI * 2;
    for (let x = 0; x < size; x++) {
      const nx = (x / size) * Math.PI * 2;
      // Tight hand-knotted warp & weft alternating ridges
      const warp = Math.sin(nx * 24) * 0.5 + 0.5;
      const weft = Math.sin(ny * 18 + Math.floor((x / size) * 24) * 1.1) * 0.5 + 0.5;
      const knot = (warp * 0.58 + weft * 0.42);
      const fuzz = (hash2D(x, y, 71) - 0.5) * 0.14;
      const v = Math.max(0, Math.min(255, Math.round((knot * 0.85 + 0.08 + fuzz) * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Generates a softly feathered out-of-focus deep forest-green architectural pillar
 * silhouette to create natural shallow-depth-of-field bokeh behind the stage.
 */
export function createSoftBokehPillarCanvas(width = 256, height = 512): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, width, height);

  // Soft rounded warm oatmeal-latte studio architectural pillar silhouette
  const gradX = ctx.createLinearGradient(0, 0, width, 0);
  gradX.addColorStop(0.0, 'rgba(206, 182, 156, 0.0)');
  gradX.addColorStop(0.18, 'rgba(212, 188, 162, 0.36)');
  gradX.addColorStop(0.42, 'rgba(228, 208, 184, 0.62)');
  gradX.addColorStop(0.62, 'rgba(214, 190, 164, 0.58)');
  gradX.addColorStop(0.84, 'rgba(186, 162, 138, 0.30)');
  gradX.addColorStop(1.0, 'rgba(186, 162, 138, 0.0)');
  ctx.fillStyle = gradX;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'destination-in';
  const maskY = ctx.createLinearGradient(0, 0, 0, height);
  maskY.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  maskY.addColorStop(0.12, 'rgba(255,255,255,1.0)');
  maskY.addColorStop(0.88, 'rgba(255,255,255,1.0)');
  maskY.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = maskY;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'source-over';

  return canvas;
}

/**
 * Generates an organic glistening wet stage-floor puddle texture that grows beneath the rug.
 */
export function createWetPuddleCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  // Soft base wet darkening pool
  const lobes = [
    { x: 0.5, y: 0.5, r: 0.44, a: 0.72 },
    { x: 0.34, y: 0.52, r: 0.28, a: 0.55 },
    { x: 0.68, y: 0.48, r: 0.26, a: 0.55 },
    { x: 0.48, y: 0.62, r: 0.22, a: 0.42 },
  ];
  for (const l of lobes) {
    const g = ctx.createRadialGradient(l.x * size, l.y * size, 4, l.x * size, l.y * size, l.r * size);
    g.addColorStop(0, `rgba(26, 36, 38, ${l.a})`);
    g.addColorStop(0.65, `rgba(38, 48, 48, ${l.a * 0.55})`);
    g.addColorStop(1, 'rgba(38, 48, 48, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Warm overhead lamp specular sheen reflected inside the puddle
  const sheen = ctx.createRadialGradient(c * 0.96, c * 0.86, 4, c, c * 0.92, size * 0.34);
  sheen.addColorStop(0, 'rgba(255, 236, 194, 0.55)');
  sheen.addColorStop(0.4, 'rgba(220, 238, 245, 0.22)');
  sheen.addColorStop(1, 'rgba(200, 228, 242, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  return canvas;
}

/**
 * Generates an analog brass pressure washer gauge face texture with crisp ticks,
 * safe/high/max pressure arc zones, and dark needle indicator.
 */
export function createPressureGaugeCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;
  const r = size * 0.46;

  // Cream porcelain dial face with subtle outer vignette
  const bg = ctx.createRadialGradient(c * 0.92, c * 0.88, 6, c, c, r);
  bg.addColorStop(0, '#fffaf0');
  bg.addColorStop(0.75, '#f2e6cb');
  bg.addColorStop(1, '#cfbd96');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();

  // Pressure arc bands (emerald normal -> brass high -> crimson peak)
  const drawArc = (a0: number, a1: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = size * 0.045;
    ctx.beginPath();
    ctx.arc(c, c, r * 0.72, a0, a1);
    ctx.stroke();
  };
  drawArc(Math.PI * 0.75, Math.PI * 1.4, '#2f7f67');
  drawArc(Math.PI * 1.4, Math.PI * 1.88, '#d59a32');
  drawArc(Math.PI * 1.88, Math.PI * 2.25, '#c13a2a');

  // Tick marks around perimeter
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const a = Math.PI * 0.75 + t * Math.PI * 1.5;
    const isMajor = i % 4 === 0;
    const inner = r * (isMajor ? 0.58 : 0.68);
    const outer = r * 0.84;
    ctx.strokeStyle = '#2a2219';
    ctx.lineWidth = isMajor ? size * 0.022 : size * 0.011;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * inner, c + Math.sin(a) * inner);
    ctx.lineTo(c + Math.cos(a) * outer, c + Math.sin(a) * outer);
    ctx.stroke();
  }

  // Crisp indicator needle
  const na = Math.PI * 1.55;
  ctx.strokeStyle = '#b42d22';
  ctx.lineWidth = size * 0.032;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c - Math.cos(na) * r * 0.14, c - Math.sin(na) * r * 0.14);
  ctx.lineTo(c + Math.cos(na) * r * 0.68, c + Math.sin(na) * r * 0.68);
  ctx.stroke();

  // Brass center cap
  ctx.fillStyle = '#332515';
  ctx.beginPath();
  ctx.arc(c, c, size * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e5b85c';
  ctx.beginPath();
  ctx.arc(c, c, size * 0.03, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

/** Generates a subtle grayscale wood grain heightmap for PBR bumpMap richness. */
export function createWoodBumpCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const grain =
        Math.sin(x * 0.24 + Math.sin(y * 0.045) * 3.1) * 0.5 +
        Math.sin(x * 0.68 + y * 0.018) * 0.25 +
        (hash2D(x, y, 29) - 0.5) * 0.25;
      const v = Math.max(0, Math.min(255, Math.round(128 + grain * 80)));
      const idx = (y * size + x) * 4;
      d[idx] = v;
      d[idx + 1] = v;
      d[idx + 2] = v;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Generates subtle brushed stainless steel anisotropy streaks for gun lance & fittings. */
export function createBrushedMetalCanvas(size = 256): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d4dadd';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    const shade = 200 + Math.round((hash2D(y, 3, 97) - 0.5) * 44);
    ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 7})`;
    ctx.fillRect(0, y, size, 1.5);
  }
  return canvas;
}

/**
 * Initializes the mutable dirt/wetness/foam/stubbornness mask DataTexture buffer.
 * Generates distinctly uneven multi-tier dirtiness across the rug:
 *  - light dust zones (0.42..0.58) faintly hinting at the pattern underneath
 *  - medium mud patches (0.72..0.88) designed for 3-pass progressive rinsing
 *  - heavy stubborn oil/moss grime spots & lower mud apron (0.94..1.0, higher resistance)
 */
export function createMaskGrid(width = 256, height = 352): MaskGrid {
  const data = new Uint8Array(width * height * 4);
  const resistance = new Float32Array(width * height);
  let dirtSum = 0;

  const stubbornSpots = [
    { u: 0.22, v: 0.74, rx: 0.13, ry: 0.095, weight: 0.96 },
    { u: 0.79, v: 0.68, rx: 0.12, ry: 0.105, weight: 0.92 },
    { u: 0.26, v: 0.30, rx: 0.13, ry: 0.095, weight: 0.90 },
    { u: 0.74, v: 0.25, rx: 0.12, ry: 0.09, weight: 0.95 },
    { u: 0.52, v: 0.14, rx: 0.20, ry: 0.08, weight: 0.86 },
    { u: 0.16, v: 0.48, rx: 0.09, ry: 0.12, weight: 0.78 },
    { u: 0.84, v: 0.44, rx: 0.09, ry: 0.11, weight: 0.75 },
  ];

  // Lighter dusty windows so the player instantly reads uneven grime depth across the carpet
  const lightZones = [
    { u: 0.48, v: 0.80, rx: 0.18, ry: 0.12, relief: 0.34 },
    { u: 0.62, v: 0.54, rx: 0.15, ry: 0.11, relief: 0.28 },
    { u: 0.37, v: 0.45, rx: 0.14, ry: 0.11, relief: 0.26 },
  ];

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      const pIdx = y * width + x;
      const idx = pIdx * 4;

      // Broad uneven grime waves + vertical streak variance
      const wave =
        Math.sin(u * 11.0 + v * 7.5) * 0.10 +
        Math.cos(u * 21.0 - v * 15.0) * 0.06 +
        Math.sin(u * 35.0 + 0.8) * 0.035;

      // Heavy gravity-settled mud apron near the bottom tassels
      const bottomApron = Math.max(0, 1 - v / 0.28);
      const edgeHeavy = Math.pow(Math.hypot((u - 0.5) * 1.4, (v - 0.5) * 1.2), 1.45) * 0.10;

      // Faint center peek around medallion to spark anticipation
      const centerPeek = Math.exp(-Math.pow((u - 0.5) * 6.0, 2) - Math.pow((v - 0.52) * 5.0, 2)) * 0.26;

      let lightRelief = 0;
      for (const lz of lightZones) {
        const dx = (u - lz.u) / lz.rx;
        const dy = (v - lz.v) / lz.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.8) {
          lightRelief = Math.max(lightRelief, Math.exp(-d2 * 1.45) * lz.relief);
        }
      }

      // Evaluate stubborn oil/moss patches with organic rippled perimeter
      let stubborn = 0;
      const warp = Math.sin(u * 27.0 + v * 19.0) * 0.18 + Math.cos(u * 17.0 - v * 29.0) * 0.14;
      for (const spot of stubbornSpots) {
        const dx = (u - spot.u) / spot.rx;
        const dy = (v - spot.v) / spot.ry;
        const dist = Math.hypot(dx, dy) + warp * 0.34;
        if (dist < 1.15) {
          const s = Math.max(0, 1 - dist / 1.15);
          stubborn = Math.max(stubborn, Math.pow(s, 0.72) * spot.weight);
        }
      }

      const dirtFloat = Math.min(
        1,
        Math.max(
          0.38,
          0.79 + edgeHeavy + wave + bottomApron * 0.22 - centerPeek - lightRelief + stubborn * 0.24
        )
      );
      const dirtByte = Math.round(dirtFloat * 255);
      const stubbornByte = Math.round(Math.min(1, stubborn + bottomApron * 0.25) * 255);

      data[idx] = dirtByte;         // R: dirt remaining (0 = clean, 255 = thick mud)
      data[idx + 1] = 0;            // G: wetness (0 = dry, 255 = soaked)
      data[idx + 2] = 0;            // B: thick snow foam (0 = bare, 255 = creamy foam)
      data[idx + 3] = stubbornByte; // A: stubborn dark oil/moss tint

      resistance[pIdx] = 0.92 + stubborn * 1.25 + bottomApron * 0.28;
      dirtSum += dirtByte;
    }
  }

  return {
    width,
    height,
    data,
    resistance,
    initialDirtSum: dirtSum,
    currentDirtSum: dirtSum,
  };
}

/** Fast strided foam coverage percentage (0..100) for HUD feedback. */
export function computeFoamPercent(mask: MaskGrid): number {
  const { data } = mask;
  let foamSum = 0;
  let count = 0;
  const stride = 32; // sample every 8th pixel
  for (let i = 2; i < data.length; i += stride) {
    foamSum += data[i];
    count += 1;
  }
  if (count === 0) return 0;
  return Math.min(100, Math.max(0, (foamSum / (count * 255)) * 100));
}

/**
 * Applies thick creamy snow foam onto the rug mask (channel B).
 * Foam clings visually and softens stubborn mud resistance down toward 0.86
 * so the subsequent pressurized rinse carves cleanly right through!
 */
export function stampFoam(
  mask: MaskGrid,
  u: number,
  v: number,
  radiusUv: number,
  amount = 1.0
): number {
  const { width, height, data, resistance } = mask;
  const cx = u * (width - 1);
  const cy = v * (height - 1);
  const rx = radiusUv * width;
  const maxR = rx * 1.44;

  const minX = Math.max(0, Math.floor(cx - maxR - 2));
  const maxX = Math.min(width - 1, Math.ceil(cx + maxR + 2));
  const minY = Math.max(0, Math.floor(cy - maxR - 2));
  const maxY = Math.min(height - 1, Math.ceil(cy + maxR + 2));

  let added = 0;
  const timeSeed = ((u * 997 + v * 613) * 13) | 0;

  for (let y = minY; y <= maxY; y++) {
    const dyNorm = (y - cy) / Math.max(1, rx);
    for (let x = minX; x <= maxX; x++) {
      const dxNorm = (x - cx) / Math.max(1, rx);
      const dist = Math.hypot(dxNorm, dyNorm);
      // Billowing pressurized nozzle contour instead of a smooth flat circle
      const angle = Math.atan2(dyNorm, dxNorm);
      const clumpNoise = hash2D(x >> 2, y >> 2, 47) * 0.22;
      const edgeWarp =
        0.90 +
        clumpNoise +
        0.12 * Math.sin(angle * 4.0 + u * 19.0) +
        0.09 * Math.cos(angle * 7.0 - v * 23.0);
      const nd = dist / edgeWarp;
      if (nd >= 1.38) continue;

      const pIdx = y * width + x;
      const idx = pIdx * 4;

      let deposit = 0;
      if (nd < 1.02) {
        // Creamy bubbly foam core with organic billowing mounds
        const uFade = Math.max(0, 1 - nd / 1.02);
        const core = uFade * uFade * (3 - 2 * uFade);
        const mound = 0.68 + 0.44 * hash2D(x >> 2, y >> 2, 83);
        const fine = 0.80 + 0.34 * hash2D(x >> 1, y >> 1, 29 + (timeSeed & 7));
        deposit = core * mound * fine * amount * 108;
      } else {
        // Grouped puffy overspray foam clumps (2x2–3x3 soft splats, never sharp salt grains!)
        const gx = x >> 1;
        const gy = y >> 1;
        const splatRand = hash2D(gx, gy, 101 + (timeSeed & 7));
        const rimProb = Math.max(0, 1 - (nd - 1.02) / 0.36);
        if (splatRand > 1.0 - rimProb * 0.42) {
          const softEdge = 0.55 + 0.45 * hash2D(x, y, 59);
          deposit = softEdge * rimProb * amount * 106;
        }
      }

      if (deposit <= 0.5) continue;

      const oldFoam = data[idx + 2];
      const nextFoam = Math.min(255, oldFoam + Math.round(deposit));
      if (nextFoam > oldFoam) {
        data[idx + 2] = nextFoam;
        added += nextFoam - oldFoam;
      }

      // Gently dampen carpet fibers beneath the sprayed foam
      const wetBoost = nd < 1.02 ? 124 : 78;
      data[idx + 1] = Math.min(255, Math.max(data[idx + 1], wetBoost));

      // Soften stubborn mud resistance where foam has soaked in!
      if (resistance[pIdx] > 0.86) {
        resistance[pIdx] = Math.max(0.86, resistance[pIdx] - Math.min(1, deposit / 96) * amount * 0.22);
      }
    }
  }

  return added;
}

/**
 * Simulates real gravity dripping of thick accumulated snow foam downward over the vertical rug.
 * Runs fast (zero allocations) and forms plump organic teardrop fingers that visibly ooze down!
 */
export function simulateFoamDrip(mask: MaskGrid, dt: number): boolean {
  const { width, height, data } = mask;
  let changed = false;
  const subSteps = Math.min(3, Math.max(1, Math.round(dt * 36)));

  for (let step = 0; step < subSteps; step++) {
    // Iterate bottom-to-top (y=1 -> height-1) so foam moves downward smoothly without teleporting
    for (let y = 1; y < height; y++) {
      const rowOff = y * width;
      const belowOff = (y - 1) * width;
      for (let x = 0; x < width; x++) {
        const pIdx = rowOff + x;
        const idx = pIdx * 4;
        const foam = data[idx + 2];
        // Light lacy foam stays clinging; thick piled-up foam pulls loose and drips down!
        if (foam < 118) continue;

        // Smooth wide organic vertical drip fingers (~5–9px wide channels spaced naturally)
        const wave = Math.sin(x * 0.34) * 0.5 + 0.5;
        const wave2 = Math.sin(x * 0.13 + 1.8) * 0.5 + 0.5;
        const fingerMask = wave * 0.62 + wave2 * 0.38;
        const colJitter = hash2D(x >> 2, 17, 73);
        const channelStrength = fingerMask * 0.72 + colJitter * 0.28;
        if (channelStrength < 0.58 && foam < 205) continue;

        const belowIdx = (belowOff + x) * 4;
        const belowFoam = data[belowIdx + 2];
        if (belowFoam >= 250) continue;

        // Only drip vigorously down open edges or saturated pools so fingers extend visibly!
        const excess = (foam - 118) / 137;
        const tipBoost = belowFoam < 100 ? 1.55 : 0.88;
        const transfer = Math.round((10 + excess * 36) * channelStrength * tipBoost);
        if (transfer <= 0) continue;

        const actualMove = Math.min(transfer, foam - 92, 253 - belowFoam);
        if (actualMove <= 0) continue;

        data[belowIdx + 2] += actualMove;
        // Leave a slightly thinner glistening trail behind the plump dripping head!
        data[idx + 2] = Math.max(92, foam - Math.round(actualMove * 0.42));
        if (data[belowIdx + 1] < 138) data[belowIdx + 1] = 138;
        changed = true;
      }
    }
  }

  return changed;
}

/**
 * Stamps a high-pressure circular feathered water jet blast into the mask buffer.
 * Calibrated for satisfying 3-stage progressive washing:
 *   Pass 1 fades heavy mud & wets wool,
 *   Pass 2 fractures remaining silt into speckles,
 *   Pass 3 reveals spotless glossy Persian carpet.
 * Spraying over snow foam grants up to ~1.9x cleaning boost and rinses the foam away!
 */
export function stampMask(
  mask: MaskGrid,
  u: number,
  v: number,
  radiusUv: number,
  strength: number,
  stubbornPower = 1.0
): { removed: number; foamRinsed: number } {
  const { width, height, data, resistance } = mask;

  const cx = u * (width - 1);
  const cy = v * (height - 1);
  const rx = radiusUv * width;
  // Physical rug height = width * aspect, and pixel height = pixel width * aspect,
  // so world-space circular blasts are already isotropic in pixel coordinates!
  const ry = rx;
  const maxR = rx * 1.36;

  const minX = Math.max(0, Math.floor(cx - maxR - 2));
  const maxX = Math.min(width - 1, Math.ceil(cx + maxR + 2));
  const minY = Math.max(0, Math.floor(cy - maxR - 2));
  const maxY = Math.min(height - 1, Math.ceil(cy + maxR + 2));

  let removed = 0;
  let foamRinsed = 0;

  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    const dyNorm = dy / Math.max(1, ry);
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      const dxNorm = dx / Math.max(1, rx);
      const dist = Math.hypot(dxNorm, dyNorm);

      // Slight organic jagged spray rim using trigonometric ruffle
      const angle = Math.atan2(dyNorm, dxNorm);
      const edgeWarp = 1.0 + 0.08 * Math.sin(angle * 7.0 + u * 25.0) + 0.05 * Math.cos(angle * 13.0 - v * 21.0);
      const nd = dist / edgeWarp;

      if (nd >= 1.25) continue;

      const pIdx = y * width + x;
      const idx = pIdx * 4;
      const oldDirt = data[idx];
      const oldWet = data[idx + 1];
      const oldFoam = data[idx + 2];

      // Wetness splashes wider than the core cleaning radius
      if (nd < 1.24) {
        const wetAdd = (1 - nd / 1.24) * 210;
        const nextWet = Math.min(255, Math.max(oldWet, oldWet * 0.52 + wetAdd));
        data[idx + 1] = nextWet;
      }

      if (nd < 1.0) {
        const falloff = Math.pow(1 - nd, 0.62);

        // Foam soak multiplier: pre-foamed areas melt away nearly twice as fast!
        const foamFrac = oldFoam / 255;
        const foamBoost = 1.0 + foamFrac * 0.92;

        // Sweep away thick snow foam right under the water blast
        if (oldFoam > 0) {
          const nextFoam = Math.max(0, oldFoam - Math.round(falloff * strength * 420));
          foamRinsed += oldFoam - nextFoam;
          data[idx + 2] = nextFoam;
        }

        // Core pressurized jet peels dirt across 3 satisfying visual stages:
        // ~0.82 -> ~0.51 (faded) -> ~0.21 (speckles) -> 0.00 (spotless)
        if (oldDirt > 0) {
          const effResistance = Math.max(0.72, resistance[pIdx] / Math.max(0.35, stubbornPower));
          const delta = Math.round((falloff * strength * 168 * foamBoost) / effResistance);
          const rawNext = Math.max(0, oldDirt - delta);
          // Snap sub-visual residue (<= ~5.5%) cleanly to 0 so true 100% is never blocked by ghost pixels
          const nextDirt = rawNext <= 14 ? 0 : rawNext;
          data[idx] = nextDirt;
          removed += oldDirt - nextDirt;

          // Gradually soften stubborn grime tint as it gets blasted off
          if (data[idx + 3] > 0) {
            data[idx + 3] = Math.max(0, data[idx + 3] - Math.round(falloff * stubbornPower * foamBoost * 34));
          }
        }
      }
    }
  }

  // Gravity downward mud-water drip trails flowing below the sprayed spot
  const dripCount = 3;
  for (let d = 0; d < dripCount; d++) {
    const seed = Math.sin((u * 97.3 + v * 53.7 + d * 19.1) * 12.9898);
    const offsetX = seed * rx * 0.72;
    const xPos = Math.round(cx + offsetX);
    if (xPos < 1 || xPos >= width - 1) continue;
    const dripLen = Math.round(rx * (0.85 + Math.abs(Math.cos(seed * 7.3)) * 1.15));
    const startY = Math.max(0, Math.round(cy - ry * 0.35));
    for (let step = 0; step < dripLen; step++) {
      const yy = startY - step;
      if (yy < 0) break;
      const taper = 1 - step / dripLen;
      const wetBoost = Math.round(taper * 96);
      const washSmall = Math.round(taper * strength * 10);
      for (let ox = -1; ox <= 1; ox++) {
        const xx = xPos + ox;
        if (xx < 0 || xx >= width) continue;
        const pIdx = yy * width + xx;
        const idx = pIdx * 4;
        const side = ox === 0 ? 1 : 0.45;
        data[idx + 1] = Math.min(255, Math.max(data[idx + 1], data[idx + 1] + Math.round(wetBoost * side * 0.25)));
        if (data[idx] > 40 && ox === 0) {
          const dVal = Math.min(data[idx], Math.round(washSmall / resistance[pIdx]));
          data[idx] -= dVal;
          removed += dVal;
        }
      }
    }
  }

  mask.currentDirtSum = Math.max(0, mask.currentDirtSum - removed);
  return { removed, foamRinsed };
}
