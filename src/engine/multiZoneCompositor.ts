import {
  BlackZoneStyle,
  ChromaticPairId,
  MultiZoneState,
  MultiZoneTextureConfig,
  PathAnchor,
  PathTextLayer,
  SecretImageLayer,
  SvgZoneObject,
  ZoneColorId,
  ZoneRevealSettings,
} from '../types';
import { CHROMATIC_PAIRS, enforcePassChannelFloor, getActivePalette } from './colorSystems';
import { applyOpticalFilterToImageData } from './compositor';
import { renderPathTextLayer } from './pathTextEngine';
import { createPRNG, hash2D } from './prng';
import {
  getSecretImageDrawMetrics,
  renderProcessedImageToMask,
  renderSecretMask,
} from './secretRenderer';
import { applyZoneObjectTransform, getObjectRenderParts } from './svgZoneParser';

const MATRIX_CHARSETS: Record<'binary' | 'hex' | 'symbols' | 'suits' | 'suits-plus', string[]> = {
  binary: ['0', '1'],
  hex: Array.from('0123456789ABCDEF'),
  symbols: Array.from('01#@%&*+=<>/?$§'),
  suits: ['♥\uFE0E', '♣\uFE0E', '♠\uFE0E', '♦\uFE0E', '﹩', '𓃟'],
  'suits-plus': [
    '♥\uFE0E',
    '♣\uFE0E',
    '♠\uFE0E',
    '♦\uFE0E',
    '﹩',
    '𓃟',
    '\uAA5C',
    '\u221E',
    '\u058D',
    '\u273A',
    'a',
    'G',
  ],
};

function parseCustomGlyphs(raw: string): string[] {
  const forceTextSet = new Set(['♥', '♣', '♠', '♦']);
  return Array.from(raw)
    .filter((ch) => ch !== '\uFE0F' && ch !== '\uFE0E')
    .map((ch) => (forceTextSet.has(ch) ? `${ch}\uFE0E` : ch));
}

const LUM_WEIGHTS: [number, number, number] = [0.299, 0.587, 0.114];

export interface CachedBaseCamo {
  width: number;
  height: number;
  redCamo: Uint8ClampedArray;
  greenCamo: Uint8ClampedArray;
  blueCamo: Uint8ClampedArray;
  black: Uint8ClampedArray;
}

export interface CachedZoneTextures {
  width: number;
  height: number;
  red: Uint8ClampedArray;
  green: Uint8ClampedArray;
  blue: Uint8ClampedArray;
  black: Uint8ClampedArray;
}

/**
 * Generates ONE uniform Binary/Suits Mosaic layer using a deterministic PRNG sequence
 * so EVERY mosaic tile & EVERY character glyph sits at the EXACT same sub-pixel position
 * across Red, Green, Blue, and Black zones — allowing digits/suits to seamlessly straddle
 * multiple color zones and switch hue cleanly right at the vector line!
 */
export function renderUniformBinaryLayer(
  width: number,
  height: number,
  tex: MultiZoneTextureConfig,
  colors: string[],
  bgColor: string,
  glyphOutlineColor: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;

  const rand = createPRNG(tex.seed);
  // IMPORTANT: always consume the EXACT same random calls regardless of palette length!
  const pickNormalized = () => {
    const r = rand();
    return colors[Math.min(colors.length - 1, Math.floor(r * colors.length))];
  };

  const resScale = width / 680;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  // Layer 1: Uniform Pixel Mosaic Grid
  const cell = Math.max(5, Math.round(10 * tex.scale * resScale));
  const cols = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const fillProb = 0.45 + tex.density * 0.32;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const doFill = rand() < fillProb;
      const color = pickNormalized(); // Always consume PRNG slot so every zone stays 100% in lockstep!
      if (doFill) {
        ctx.fillStyle = color;
        ctx.fillRect(col * cell, r * cell, cell + 0.5, cell + 0.5);
      }
    }
  }

  // Layer 2: Uniform Matrix Glyphs (0/1, Hex, Cipher, Suits ♥♣♠♦﹩𓃟, or Custom)
  const customGlyphs =
    tex.matrixCharset === 'custom' ? parseCustomGlyphs(tex.matrixCustomChars.trim()) : [];
  const glyphs =
    tex.matrixCharset === 'custom' && customGlyphs.length > 0
      ? customGlyphs
      : MATRIX_CHARSETS[tex.matrixCharset === 'custom' ? 'binary' : tex.matrixCharset];

  const isWideGlyphSet =
    tex.matrixCharset === 'suits' ||
    tex.matrixCharset === 'suits-plus' ||
    (tex.matrixCharset === 'custom' && glyphs.some((g) => (g.codePointAt(0) ?? 0) > 127));

  const fontSize = Math.max(10, Math.round(23 * tex.scale * resScale));
  const stepX = fontSize * (isWideGlyphSet ? 0.94 : 0.62);
  const stepY = fontSize * (isWideGlyphSet ? 1.24 : 1.18);

  ctx.font = isWideGlyphSet
    ? `700 ${fontSize}px "Apple Symbols", "Noto Sans Symbols 2", "Noto Sans Cham", "Noto Sans Armenian", "Noto Sans Egyptian Hieroglyphs", "Segoe UI Symbol", "JetBrains Mono", sans-serif`
    : `700 ${fontSize}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.5, 2.7 * resScale);

  const primaryColor = colors[0];
  const secondaryColor = colors[Math.min(1, colors.length - 1)];

  for (let y = stepY * 0.5; y < height + stepY * 0.5; y += stepY) {
    for (let x = stepX * 0.5; x < width + stepX * 0.5; x += stepX) {
      const ch = glyphs[Math.floor(rand() * glyphs.length)];
      const jx = (rand() - 0.5) * tex.chaos * stepX * 0.25;
      const jy = (rand() - 0.5) * tex.chaos * stepY * 0.15;
      const usePrimary = rand() > 0.35;

      ctx.strokeStyle = glyphOutlineColor;
      ctx.strokeText(ch, x + jx, y + jy);
      ctx.fillStyle = usePrimary ? primaryColor : secondaryColor;
      ctx.fillText(ch, x + jx, y + jy);
    }
  }

  return c;
}

/**
 * Builds just the pure uniform Binary/Suits Mosaic camouflage buffer for one pair (no secrets yet),
 * so typing on paths or dragging Pen Tool anchor handles never has to re-rasterize the mosaic!
 */
function buildBaseCamoPixelsForPair(
  pairId: ChromaticPairId,
  paletteId: string,
  tex: MultiZoneTextureConfig,
  width: number,
  height: number
): Uint8ClampedArray {
  const pair = CHROMATIC_PAIRS[pairId];
  const palette = getActivePalette(pair, paletteId, tex.targetMedium);
  const bgColor = enforcePassChannelFloor(palette.bgColor, pair);
  const colors = palette.colors.map((hex) => enforcePassChannelFloor(hex, pair));
  const camoCanvas = renderUniformBinaryLayer(width, height, tex, colors, bgColor, bgColor);
  return camoCanvas.getContext('2d')!.getImageData(0, 0, width, height).data;
}

/**
 * Builds & caches all 4 aligned base camouflage layers (independent of secrets & object positions).
 */
export function buildAllBaseCamo(
  state: MultiZoneState,
  scaleMultiplier = 1
): CachedBaseCamo {
  const { width, height } = getCardCanvasSize(
    state.cardRect,
    state.texture.baseHeight,
    scaleMultiplier
  );
  return {
    width,
    height,
    redCamo: buildBaseCamoPixelsForPair('red-cyan', state.zones.red.paletteId, state.texture, width, height),
    greenCamo: buildBaseCamoPixelsForPair('green-magenta', state.zones.green.paletteId, state.texture, width, height),
    blueCamo: buildBaseCamoPixelsForPair('blue-yellow', state.zones.blue.paletteId, state.texture, width, height),
    black: buildBlackZonePixels(state.texture.blackStyle, state.texture, width, height),
  };
}

/**
 * Renders one chromatic reveal zone (Red/Cyan, Green/Magenta, or Blue/Yellow)
 * by applying that zone's secret text/image AND any Type-on-a-Path layers targeting that zone
 * onto a copy of the cached base camouflage buffer!
 */
function embedSecretsIntoZonePixels(
  baseCamo: Uint8ClampedArray,
  pairId: ChromaticPairId,
  zoneKey: 'red' | 'green' | 'blue',
  settings: ZoneRevealSettings,
  pathTexts: PathTextLayer[],
  secretImages: SecretImageLayer[],
  secretImageElements: Record<string, HTMLImageElement>,
  tex: MultiZoneTextureConfig,
  width: number,
  height: number,
  loadedImg: HTMLImageElement | null
): Uint8ClampedArray {
  const pair = CHROMATIC_PAIRS[pairId];
  const d = new Uint8ClampedArray(baseCamo);

  // 1. Render standard zone secret mask (flat text + legacy single zone image if present)
  const secretMask = renderSecretMask(
    {
      text: {
        enabled: settings.secretTextEnabled,
        text: settings.secretText,
        fontFamily: settings.fontFamily,
        fontSize: settings.fontSize,
        fontWeight: settings.fontWeight,
        italic: settings.italic,
        outlineOnly: false,
        outlineWidth: 3,
        lineHeight: settings.lineHeight,
        letterSpacing: 1,
        align: 'center',
        offsetX: settings.offsetX,
        offsetY: settings.offsetY,
        rotation: settings.rotation,
      },
      image: {
        enabled: settings.secretImageEnabled,
        dataUrl: settings.secretImageUrl,
        fileName: settings.secretImageName,
        processMode: settings.secretImageMode,
        scale: settings.secretImageScale,
        offsetX: settings.offsetX,
        offsetY: settings.offsetY,
        rotation: settings.rotation,
        contrast: 1.25,
        brightness: 0,
        threshold: settings.secretImageThreshold,
        invert: settings.secretImageInvert,
      },
      stamp: { id: 'none', scale: 1, offsetX: 0, offsetY: 0, strokeOnly: true },
      drawingEnabled: false,
      dualLayer: { enabled: false, text: '', fontSize: 48, strength: 0.4 },
    },
    width,
    height,
    loadedImg,
    null
  );

  // 2. Merge all visible Type-on-a-Path layers AND Multi-Image Secret layers assigned to this zone (or 'all')!
  const matchingPaths = pathTexts.filter(
    (pt) => pt.visible && pt.anchors.length >= 2 && (pt.targetZone === zoneKey || pt.targetZone === 'all')
  );
  const matchingImages = secretImages.filter(
    (im) =>
      im.visible &&
      (im.targetZone === zoneKey || im.targetZone === 'all') &&
      secretImageElements[im.id]?.complete &&
      secretImageElements[im.id]?.naturalWidth > 0
  );

  if (matchingPaths.length > 0 || matchingImages.length > 0) {
    const pCanvas = document.createElement('canvas');
    pCanvas.width = width;
    pCanvas.height = height;
    const pctx = pCanvas.getContext('2d')!;

    for (const imLayer of matchingImages) {
      const imgEl = secretImageElements[imLayer.id];
      if (!imgEl) continue;
      renderProcessedImageToMask(
        pctx,
        imgEl,
        {
          enabled: true,
          dataUrl: imLayer.dataUrl,
          fileName: imLayer.name,
          processMode: imLayer.processMode,
          scale: imLayer.scale,
          offsetX: imLayer.offsetX,
          offsetY: imLayer.offsetY,
          rotation: imLayer.rotation,
          contrast: imLayer.contrast,
          brightness: imLayer.brightness,
          threshold: imLayer.threshold,
          invert: imLayer.invert,
        },
        width,
        height
      );
    }

    for (const ptLayer of matchingPaths) {
      renderPathTextLayer(pctx, ptLayer, width, height, '#000000');
    }

    const pData = pctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < secretMask.length; i++) {
      const a = pData[i * 4 + 3] / 255;
      if (a > secretMask[i]) secretMask[i] = a;
    }
  }

  const passIdx = pair.passIndex;
  const [b0, b1] = pair.blockIndices;
  const wPass = LUM_WEIGHTS[passIdx];
  const wB0 = LUM_WEIGHTS[b0];
  const wB1 = LUM_WEIGHTS[b1];
  const [isoW0, isoW1] = pair.isoBoostWeights;

  const effectiveStrength =
    tex.targetMedium === 'print'
      ? Math.min(0.95, settings.strength * 1.15 + 0.05)
      : settings.strength;
  const isoComp = settings.isoLuminanceComp;
  const hueStealth = settings.hueStealth;
  const edgeDisrupt = settings.edgeDisruption;
  const seed = tex.seed;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const i = row + x;
      let s = secretMask[i];
      if (s <= 0.004) continue;

      if (edgeDisrupt > 0.01) {
        const grain = hash2D(x >> 1, y >> 1, seed);
        const mod = 1 - edgeDisrupt * 0.42 + grain * edgeDisrupt * 0.56;
        s = Math.max(0, Math.min(1, s * mod));
      }

      const idx = i * 4;
      const rgb: [number, number, number] = [d[idx], d[idx + 1], d[idx + 2]];
      const cPass = rgb[passIdx];
      const cB0 = rgb[b0];
      const cB1 = rgb[b1];

      let dropFactor = s * effectiveStrength;
      if (pair.id === 'green-magenta' && hueStealth > 0.05) {
        const inkCoverage = 1 - Math.min(cB0, cB1) / 255;
        const strokeBias = 0.52 + 0.72 * inkCoverage;
        dropFactor *= 1 - hueStealth + hueStealth * strokeBias;
      }

      const deltaPass = cPass * dropFactor;
      const newPass = Math.max(0, cPass - deltaPass);
      let newB0 = cB0;
      let newB1 = cB1;

      if (isoComp > 0.01) {
        const lumLoss = wPass * deltaPass * isoComp;
        const headroom0 = 255 - newB0;
        const boost0 = Math.min(headroom0, (lumLoss * isoW0) / wB0);
        newB0 += boost0;
        const remLum = Math.max(0, lumLoss - boost0 * wB0);
        const headroom1 = 255 - newB1;
        const boost1 = Math.min(headroom1, (remLum * isoW1) / wB1);
        newB1 += boost1;
      }

      if (hueStealth > 0.01) {
        if (pair.id === 'green-magenta') {
          const targetRed = newPass * 0.96;
          if (newB1 > targetRed) {
            newB1 -= (newB1 - targetRed) * 0.85 * hueStealth * s;
          }
          newB0 = Math.min(255, newB0 + (255 - newB0) * 0.45 * hueStealth * s);
        } else if (pair.id === 'blue-yellow') {
          const targetWarm = newPass + (255 - newPass) * 0.72;
          if (newB0 > targetWarm && newB1 > targetWarm) {
            newB0 -= (newB0 - targetWarm) * 0.45 * hueStealth * s;
          }
        } else if (pair.id === 'red-cyan') {
          const targetCool = newPass + (255 - newPass) * 0.65;
          if (newB0 > targetCool) {
            newB0 -= (newB0 - targetCool) * 0.35 * hueStealth * s;
          }
        }
      }

      rgb[passIdx] = newPass;
      rgb[b0] = newB0;
      rgb[b1] = newB1;

      d[idx] = Math.round(rgb[0]);
      d[idx + 1] = Math.round(rgb[1]);
      d[idx + 2] = Math.round(rgb[2]);
    }
  }

  return d;
}

/**
 * Generates the Black Zone pixel buffer in one of 3 artistic styles while keeping
 * the exact same matrix grid alignment when matrix style is active!
 */
function buildBlackZonePixels(
  style: BlackZoneStyle,
  tex: MultiZoneTextureConfig,
  width: number,
  height: number
): Uint8ClampedArray {
  if (style === 'solid-black') {
    const buf = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = 12;
      buf[i + 1] = 12;
      buf[i + 2] = 15;
      buf[i + 3] = 255;
    }
    return buf;
  }

  if (style === 'inverted-matrix') {
    // Pitch-black silhouette with crisp silver/charcoal matrix glyphs flowing right through it!
    const c = renderUniformBinaryLayer(
      width,
      height,
      tex,
      ['#262830', '#1c1e24', '#333642', '#17191f', '#2c2f3b'],
      '#0b0c0f',
      '#0b0c0f'
    );
    return c.getContext('2d')!.getImageData(0, 0, width, height).data;
  }

  // 'dark-matrix': High-contrast monochrome black/charcoal/gray mosaic + crisp black glyphs on light gray-white!
  const c = renderUniformBinaryLayer(
    width,
    height,
    tex,
    ['#14151a', '#2d3038', '#4b4f5c', '#747a8a', '#9ea4b3', '#1f2128'],
    '#e4e6eb',
    '#e4e6eb'
  );
  return c.getContext('2d')!.getImageData(0, 0, width, height).data;
}

/**
 * Computes card pixel dimensions matching the exact aspect ratio of the SVG's blue rectangle!
 */
export function getCardCanvasSize(
  cardRect: { width: number; height: number },
  baseHeight: number,
  scaleMultiplier = 1
): { width: number; height: number } {
  const aspect = cardRect.width / Math.max(1, cardRect.height);
  const height = Math.max(200, Math.round(baseHeight * scaleMultiplier));
  const width = Math.max(200, Math.round(height * aspect));
  return { width, height };
}

/**
 * Embeds all zone secrets & Type-on-a-Path layers into the cached base camouflage buffers.
 */
export function buildAllZoneTextures(
  state: MultiZoneState,
  loadedImages: {
    shared: HTMLImageElement | null;
    red: HTMLImageElement | null;
    green: HTMLImageElement | null;
    blue: HTMLImageElement | null;
  },
  secretImageElements: Record<string, HTMLImageElement>,
  scaleMultiplier = 1,
  precomputedBase?: CachedBaseCamo | null
): CachedZoneTextures {
  const base =
    precomputedBase && scaleMultiplier === 1
      ? precomputedBase
      : buildAllBaseCamo(state, scaleMultiplier);

  const { width, height } = base;

  const redCfg = state.useSharedSecret
    ? { ...state.sharedSecret, paletteId: state.zones.red.paletteId, strength: state.zones.red.strength, isoLuminanceComp: state.zones.red.isoLuminanceComp, hueStealth: state.zones.red.hueStealth }
    : state.zones.red;
  const greenCfg = state.useSharedSecret
    ? { ...state.sharedSecret, paletteId: state.zones.green.paletteId, strength: state.zones.green.strength, isoLuminanceComp: state.zones.green.isoLuminanceComp, hueStealth: state.zones.green.hueStealth }
    : state.zones.green;
  const blueCfg = state.useSharedSecret
    ? { ...state.sharedSecret, paletteId: state.zones.blue.paletteId, strength: state.zones.blue.strength, isoLuminanceComp: state.zones.blue.isoLuminanceComp, hueStealth: state.zones.blue.hueStealth }
    : state.zones.blue;

  const redImg = state.useSharedSecret ? loadedImages.shared : loadedImages.red;
  const greenImg = state.useSharedSecret ? loadedImages.shared : loadedImages.green;
  const blueImg = state.useSharedSecret ? loadedImages.shared : loadedImages.blue;

  return {
    width,
    height,
    red: embedSecretsIntoZonePixels(base.redCamo, 'red-cyan', 'red', redCfg, state.pathTexts, state.secretImages, secretImageElements, state.texture, width, height, redImg),
    green: embedSecretsIntoZonePixels(base.greenCamo, 'green-magenta', 'green', greenCfg, state.pathTexts, state.secretImages, secretImageElements, state.texture, width, height, greenImg),
    blue: embedSecretsIntoZonePixels(base.blueCamo, 'blue-yellow', 'blue', blueCfg, state.pathTexts, state.secretImages, secretImageElements, state.texture, width, height, blueImg),
    black: base.black,
  };
}

const ZONE_MAP_COLORS: Record<ZoneColorId, string> = {
  red: '#ff0000',
  green: '#00ff00',
  blue: '#0000ff',
  black: '#000000',
};

/**
 * Super-fast (~3ms) vector zone-map rasterizer + pixel multiplexer!
 * Each pixel on the card picks its exact color from Red, Green, Blue, or Black uniform texture
 * right at the razor-sharp vector boundary of every SVG object!
 */
export function compositeMultiZoneCard(
  objects: SvgZoneObject[],
  cardRect: { x: number; y: number; width: number; height: number },
  textures: CachedZoneTextures
): HTMLCanvasElement {
  const { width, height, red, green, blue, black } = textures;

  // Step 1: Rasterize crisp vector zone map in exact z-order
  const zCanvas = document.createElement('canvas');
  zCanvas.width = width;
  zCanvas.height = height;
  const zctx = zCanvas.getContext('2d')!;

  // Default card base is Blue zone
  zctx.fillStyle = ZONE_MAP_COLORS.blue;
  zctx.fillRect(0, 0, width, height);

  for (const obj of objects) {
    if (!obj.visible) continue;
    // The background card canvas ("Blue Card Canvas") always expands/resizes edge-to-edge with the canvas!
    if (obj.isBackground) {
      zctx.fillStyle = ZONE_MAP_COLORS[obj.zone];
      zctx.fillRect(0, 0, width, height);
      continue;
    }
    const parts = getObjectRenderParts(obj);
    for (const part of parts) {
      zctx.save();
      applyZoneObjectTransform(zctx, obj, cardRect, width, height, part.baseMatrix);
      const path = new Path2D(part.pathData);
      const col = ZONE_MAP_COLORS[part.zone];

      if (part.hasFill) {
        zctx.fillStyle = col;
        zctx.fill(path, part.fillRule ?? 'nonzero');
      }
      if (part.hasStroke) {
        zctx.strokeStyle = col;
        zctx.lineWidth = Math.max(0.05, part.strokeWidth * obj.strokeWidthScale);
        zctx.lineCap = part.strokeLinecap;
        zctx.lineJoin = part.strokeLinejoin;
        zctx.stroke(path);
      }
      zctx.restore();
    }
  }

  const zData = zctx.getImageData(0, 0, width, height).data;

  // Step 2: Multiplex pixel-for-pixel from the 4 aligned uniform textures!
  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const octx = outCanvas.getContext('2d')!;
  const outImg = octx.createImageData(width, height);
  const od = outImg.data;

  for (let i = 0; i < od.length; i += 4) {
    const zr = zData[i];
    const zg = zData[i + 1];
    const zb = zData[i + 2];

    let src: Uint8ClampedArray;
    if (zr + zg + zb < 96) {
      src = black;
    } else if (zr >= zg && zr >= zb) {
      src = red;
    } else if (zg >= zr && zg >= zb) {
      src = green;
    } else {
      src = blue;
    }

    od[i] = src[i];
    od[i + 1] = src[i + 1];
    od[i + 2] = src[i + 2];
    od[i + 3] = 255;
  }

  octx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Draws clean Figma-style selection highlight around the currently selected SVG object.
 */
export function drawSelectedObjectOutline(
  ctx: CanvasRenderingContext2D,
  obj: SvgZoneObject,
  cardRect: { x: number; y: number; width: number; height: number },
  canvasW: number,
  canvasH: number
): void {
  const parts = getObjectRenderParts(obj);
  const canvasScale = canvasW / Math.max(1e-4, cardRect.width);

  for (const part of parts) {
    ctx.save();
    applyZoneObjectTransform(ctx, obj, cardRect, canvasW, canvasH, part.baseMatrix);
    const path = new Path2D(part.pathData);
    const [a, b, c, d] = part.baseMatrix;
    const matScale = Math.max(1e-5, Math.sqrt(Math.abs(a * d - b * c)) || Math.hypot(a, b));
    const invPx = 1 / Math.max(1e-5, canvasScale * Math.max(0.05, obj.scale) * matScale);

    // High-contrast dark halo underneath crisp white dashes so selection pops on bright mosaics
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    ctx.lineWidth = 4.6 * invPx;
    ctx.setLineDash([]);
    ctx.stroke(path);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4 * invPx;
    ctx.setLineDash([7 * invPx, 5 * invPx]);
    ctx.stroke(path);
    ctx.restore();
  }
}

export type SecretImageHitResult =
  | { type: 'corner'; layerId: string }
  | { type: 'body'; layerId: string }
  | null;

/**
 * Hit-tests movable Hidden Image Layers in Select/Move mode:
 *  - Priority 1: 4 corner scale handles on the currently selected image layer
 *  - Priority 2: Inside any visible image layer's rotated bounding box (topmost first)
 */
export function hitTestSecretImageLayers(
  layers: SecretImageLayer[],
  imageElements: Record<string, HTMLImageElement>,
  selectedImageId: string | null,
  px: number,
  py: number,
  width: number,
  height: number,
  preferredZone?: 'red' | 'green' | 'blue' | null
): SecretImageHitResult {
  const toLocal = (layer: SecretImageLayer, img: HTMLImageElement) => {
    const m = getSecretImageDrawMetrics(img, layer.scale, layer.offsetX, layer.offsetY, width, height);
    const rad = (-layer.rotation * Math.PI) / 180;
    const dx = px - m.cx;
    const dy = py - m.cy;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    return { lx, ly, halfW: m.drawW / 2, halfH: m.drawH / 2 };
  };

  if (selectedImageId) {
    const sel = layers.find((l) => l.id === selectedImageId && l.visible);
    const img = sel ? imageElements[sel.id] : null;
    if (sel && img && img.naturalWidth > 0) {
      const { lx, ly, halfW, halfH } = toLocal(sel, img);
      const corners = [
        [-halfW, -halfH],
        [halfW, -halfH],
        [halfW, halfH],
        [-halfW, halfH],
      ];
      for (const [cx, cy] of corners) {
        if (Math.hypot(lx - cx, ly - cy) <= 13) {
          return { type: 'corner', layerId: sel.id };
        }
      }
      // Keep dragging the selected image's body when it matches the active lens (or no lens filter)
      const selMatchesLens =
        !preferredZone || sel.targetZone === preferredZone || sel.targetZone === 'all';
      if (selMatchesLens && Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
        return { type: 'body', layerId: sel.id };
      }
    }
  }

  const checkPass = (onlyPreferred: boolean): SecretImageHitResult => {
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (!layer.visible) continue;
      if (preferredZone) {
        const matches = layer.targetZone === preferredZone || layer.targetZone === 'all';
        if (onlyPreferred && !matches) continue;
        if (!onlyPreferred && matches) continue;
      }
      const img = imageElements[layer.id];
      if (!img || img.naturalWidth === 0) continue;
      const { lx, ly, halfW, halfH } = toLocal(layer, img);
      if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
        return { type: 'body', layerId: layer.id };
      }
    }
    return null;
  };

  if (preferredZone) {
    return checkPass(true) ?? checkPass(false);
  }
  return checkPass(false);
}

/**
 * Draws an interactive rotated bounding box, label tag, and 4 corner resize handles
 * for Hidden Image Layers in Select/Move mode (so even stealth-hidden images are easy to position!).
 */
export function drawSecretImageOverlay(
  ctx: CanvasRenderingContext2D,
  layer: SecretImageLayer,
  img: HTMLImageElement,
  width: number,
  height: number,
  accentColor: string,
  isSelected: boolean,
  opacity = 1
): void {
  if (!img.complete || img.naturalWidth === 0) return;
  const { cx, cy, drawW, drawH } = getSecretImageDrawMetrics(
    img,
    layer.scale,
    layer.offsetX,
    layer.offsetY,
    width,
    height
  );

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(cx, cy);
  ctx.rotate((layer.rotation * Math.PI) / 180);

  const x = -drawW / 2;
  const y = -drawH / 2;

  // Subtle ghost preview inside the guide box ONLY when selected in Select/Move mode
  // so the user can position stealth-hidden images precisely onto Red/Green/Blue zones!
  if (isSelected) {
    ctx.save();
    ctx.globalAlpha = 0.24 * opacity;
    ctx.drawImage(img, x, y, drawW, drawH);
    ctx.restore();
  }

  // Dark halo + dashed box
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.lineWidth = isSelected ? 4 : 2.5;
  ctx.setLineDash([]);
  ctx.strokeRect(x, y, drawW, drawH);

  ctx.strokeStyle = isSelected ? accentColor : 'rgba(255, 255, 255, 0.65)';
  ctx.lineWidth = isSelected ? 2 : 1.2;
  ctx.setLineDash([7, 5]);
  ctx.strokeRect(x, y, drawW, drawH);
  ctx.setLineDash([]);

  if (isSelected) {
    // 4 interactive corner resize handles
    const corners = [
      [x, y],
      [x + drawW, y],
      [x + drawW, y + drawH],
      [x, y + drawH],
    ];
    for (const [hx, hy] of corners) {
      ctx.beginPath();
      ctx.rect(hx - 5.5, hy - 5.5, 11, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#090a0e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Crisp compact badge above top-left corner
    const tag = `${layer.name} (${Math.round(layer.scale * 100)}%)`;
    ctx.font = '600 11px "Inter", sans-serif';
    const tw = Math.min(200, ctx.measureText(tag).width + 14);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y - 24, tw, 19, 5);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, x + 7, y - 14.5, tw - 12);
  }

  ctx.restore();
}

export type FlatSecretZoneKey = 'red' | 'green' | 'blue' | 'shared';

export interface FlatTextTarget {
  zoneKey: FlatSecretZoneKey;
  label: string;
  settings: ZoneRevealSettings;
}

export type FlatTextHitResult =
  | { type: 'corner'; zoneKey: FlatSecretZoneKey }
  | { type: 'body'; zoneKey: FlatSecretZoneKey }
  | null;

/**
 * Computes exact rotated bounding metrics for a Flat Zone Secret Text block
 * matching `renderSecretMask` in `secretRenderer.ts`.
 */
export function getFlatSecretTextMetrics(
  ctx: CanvasRenderingContext2D,
  settings: ZoneRevealSettings,
  width: number,
  height: number
): { cx: number; cy: number; boxW: number; boxH: number; rotation: number } {
  const scaledFontSize = settings.fontSize * (width / 800);
  const fontStyle = settings.italic ? 'italic' : 'normal';
  const letterSpacing = 1 * (width / 800);

  ctx.save();
  ctx.font = `${fontStyle} ${settings.fontWeight} ${scaledFontSize}px ${settings.fontFamily}`;
  const lines = settings.secretText.split('\n');
  let maxLineW = 0;
  for (const line of lines) {
    const chars = Array.from(line);
    let lw = 0;
    for (let i = 0; i < chars.length; i++) {
      lw += ctx.measureText(chars[i]).width + (i < chars.length - 1 ? letterSpacing : 0);
    }
    if (lw > maxLineW) maxLineW = lw;
  }
  ctx.restore();

  const stepY = scaledFontSize * settings.lineHeight;
  const textH = (lines.length - 1) * stepY + scaledFontSize;
  const padX = Math.max(14, scaledFontSize * 0.34);
  const padY = Math.max(10, scaledFontSize * 0.26);

  return {
    cx: width / 2 + settings.offsetX * width,
    cy: height / 2 + settings.offsetY * height,
    boxW: Math.max(54, maxLineW + padX * 2),
    boxH: Math.max(30, textH + padY * 2),
    rotation: settings.rotation,
  };
}

/**
 * Hit-tests enabled Flat Zone Secret Text blocks (prioritizing selected corner handles
 * and the active color lens's matching zone).
 */
export function hitTestFlatSecretText(
  ctx: CanvasRenderingContext2D,
  targets: FlatTextTarget[],
  selectedFlatZone: FlatSecretZoneKey | null,
  px: number,
  py: number,
  width: number,
  height: number,
  preferredZone?: 'red' | 'green' | 'blue' | null
): FlatTextHitResult {
  const toLocal = (settings: ZoneRevealSettings) => {
    const m = getFlatSecretTextMetrics(ctx, settings, width, height);
    const rad = (-m.rotation * Math.PI) / 180;
    const dx = px - m.cx;
    const dy = py - m.cy;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    return { lx, ly, halfW: m.boxW / 2, halfH: m.boxH / 2 };
  };

  if (selectedFlatZone) {
    const sel = targets.find((t) => t.zoneKey === selectedFlatZone);
    if (sel) {
      const { lx, ly, halfW, halfH } = toLocal(sel.settings);
      const corners = [
        [-halfW, -halfH],
        [halfW, -halfH],
        [halfW, halfH],
        [-halfW, halfH],
      ];
      for (const [cx, cy] of corners) {
        if (Math.hypot(lx - cx, ly - cy) <= 13) {
          return { type: 'corner', zoneKey: sel.zoneKey };
        }
      }
      const selMatchesLens =
        !preferredZone || sel.zoneKey === preferredZone || sel.zoneKey === 'shared';
      if (selMatchesLens && Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
        return { type: 'body', zoneKey: sel.zoneKey };
      }
    }
  }

  const checkPass = (onlyPreferred: boolean): FlatTextHitResult => {
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      if (preferredZone) {
        const matches = t.zoneKey === preferredZone || t.zoneKey === 'shared';
        if (onlyPreferred && !matches) continue;
        if (!onlyPreferred && matches) continue;
      }
      const { lx, ly, halfW, halfH } = toLocal(t.settings);
      if (Math.abs(lx) <= halfW && Math.abs(ly) <= halfH) {
        return { type: 'body', zoneKey: t.zoneKey };
      }
    }
    return null;
  };

  if (preferredZone) {
    return checkPass(true) ?? checkPass(false);
  }
  return checkPass(false);
}

/**
 * Draws an interactive rotated bounding box, 4 corner font-size handles, and compact zone badge
 * around a Flat Zone Secret Text block so users can drag, resize, or double-click edit it directly
 * on top of the Red / Green / Blue lens or Naked Eye view!
 */
export function drawFlatSecretTextOverlay(
  ctx: CanvasRenderingContext2D,
  target: FlatTextTarget,
  width: number,
  height: number,
  accentColor: string,
  isSelected: boolean,
  opacity = 1
): void {
  const { cx, cy, boxW, boxH, rotation } = getFlatSecretTextMetrics(
    ctx,
    target.settings,
    width,
    height
  );

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(cx, cy);
  ctx.rotate((rotation * Math.PI) / 180);

  const x = -boxW / 2;
  const y = -boxH / 2;

  // High-contrast dark outer halo + bright dashed frame
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.lineWidth = isSelected ? 4 : 2.8;
  ctx.setLineDash([]);
  ctx.strokeRect(x, y, boxW, boxH);

  ctx.strokeStyle = isSelected ? accentColor : opacity >= 0.85 ? accentColor : 'rgba(255, 255, 255, 0.68)';
  ctx.lineWidth = isSelected ? 2 : 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(x, y, boxW, boxH);
  ctx.setLineDash([]);

  if (isSelected) {
    const corners = [
      [x, y],
      [x + boxW, y],
      [x + boxW, y + boxH],
      [x, y + boxH],
    ];
    for (const [hx, hy] of corners) {
      ctx.beginPath();
      ctx.rect(hx - 5, hy - 5, 10, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#090a0e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const tag = `${target.label} • ${target.settings.fontSize}px`;
    ctx.font = '600 11px "Inter", sans-serif';
    const tw = Math.min(200, ctx.measureText(tag).width + 14);
    ctx.fillStyle = 'rgba(10, 12, 18, 0.92)';
    ctx.beginPath();
    ctx.roundRect(x, y - 24, tw, 19, 5);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, x + 7, y - 14.5, tw - 12);
  }

  ctx.restore();
}

/**
 * Exports a 4-panel Tri-Lens Reveal Proof Sheet (Naked Eye | Red Lens | Green Lens | Blue Lens)!
 */
export function exportTriLensProofPNG(
  state: MultiZoneState,
  loadedImages: {
    shared: HTMLImageElement | null;
    red: HTMLImageElement | null;
    green: HTMLImageElement | null;
    blue: HTMLImageElement | null;
  },
  secretImageElements: Record<string, HTMLImageElement>
): void {
  const textures = buildAllZoneTextures(state, loadedImages, secretImageElements, 1);
  const baseCanvas = compositeMultiZoneCard(state.objects, state.cardRect, textures);

  const makeFiltered = (pairId: ChromaticPairId) => {
    const c = document.createElement('canvas');
    c.width = baseCanvas.width;
    c.height = baseCanvas.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(baseCanvas, 0, 0);
    const id = ctx.getImageData(0, 0, c.width, c.height);
    applyOpticalFilterToImageData(id, 'lens-a', CHROMATIC_PAIRS[pairId], 0);
    ctx.putImageData(id, 0, 0);
    return c;
  };

  const panels = [
    { label: 'NAKED EYE', color: '#f1f3f9', canvas: baseCanvas },
    { label: 'RED LENS (RED/CYAN ZONE)', color: '#ff3b3b', canvas: makeFiltered('red-cyan') },
    { label: 'GREEN LENS (GREEN/MAGENTA ZONE)', color: '#00e68a', canvas: makeFiltered('green-magenta') },
    { label: 'BLUE LENS (BLUE/YELLOW ZONE)', color: '#3b7bff', canvas: makeFiltered('blue-yellow') },
  ];

  const pad = 28;
  const headerH = 44;
  const out = document.createElement('canvas');
  out.width = baseCanvas.width * 4 + pad * 5;
  out.height = baseCanvas.height + headerH + pad * 2;
  const ctx = out.getContext('2d')!;

  ctx.fillStyle = '#0c0e14';
  ctx.fillRect(0, 0, out.width, out.height);

  panels.forEach((p, idx) => {
    const x = pad + idx * (baseCanvas.width + pad);
    ctx.fillStyle = p.color;
    ctx.font = '700 16px "Space Grotesk", sans-serif';
    ctx.fillText(p.label, x, 32);
    ctx.drawImage(p.canvas, x, headerH);
  });

  const link = document.createElement('a');
  link.href = out.toDataURL('image/png');
  link.download = `chromaveil-${state.svgTitle.toLowerCase().replace(/\s+/g, '-')}-tri-lens-proof.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Exports clean high-res PNG (1x, 2x, 3x) of the Multi-Zone card!
 */
export function exportMultiZonePNG(
  state: MultiZoneState,
  loadedImages: {
    shared: HTMLImageElement | null;
    red: HTMLImageElement | null;
    green: HTMLImageElement | null;
    blue: HTMLImageElement | null;
  },
  secretImageElements: Record<string, HTMLImageElement>,
  scaleMultiplier: 1 | 2 | 3 = 2
): void {
  const textures = buildAllZoneTextures(state, loadedImages, secretImageElements, scaleMultiplier);
  const canvas = compositeMultiZoneCard(state.objects, state.cardRect, textures);
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `chromaveil-${state.svgTitle.toLowerCase().replace(/\s+/g, '-')}-${scaleMultiplier}x.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function createDefaultZoneSettings(pairId: ChromaticPairId): ZoneRevealSettings {
  const pair = CHROMATIC_PAIRS[pairId];
  const sampleText =
    pairId === 'red-cyan'
      ? 'RED SPIRAL\nSECRET'
      : pairId === 'green-magenta'
      ? 'OINK!'
      : 'LOOK THROUGH\nALL THREE\nLENSES';

  return {
    paletteId: pairId === 'blue-yellow' ? 'mint-sky-aqua' : pair.palettes[0].id,
    strength: pair.recommendedStrength,
    isoLuminanceComp: pair.recommendedIsoComp,
    hueStealth: pair.recommendedHueStealth,
    edgeDisruption: 0.16,
    secretTextEnabled: true,
    secretText: sampleText,
    fontFamily: '"Space Grotesk", sans-serif',
    fontSize: pairId === 'green-magenta' ? 62 : 52,
    fontWeight: 800,
    italic: false,
    lineHeight: 1.25,
    offsetX: 0,
    offsetY: pairId === 'blue-yellow' ? -0.26 : pairId === 'red-cyan' ? 0.28 : 0.01,
    rotation: 0,
    secretImageEnabled: false,
    secretImageUrl: null,
    secretImageName: null,
    secretImageMode: 'edge-art',
    secretImageScale: 0.9,
    secretImageThreshold: 135,
    secretImageInvert: false,
  };
}

export function createPathTextLayer(
  anchors: PathAnchor[],
  targetZone: 'red' | 'green' | 'blue' | 'all' = 'red',
  name = 'Type on Path',
  text = 'SECRET MESSAGE ON PATH'
): PathTextLayer {
  return {
    id: `pathtext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    visible: true,
    targetZone,
    anchors,
    smooth: true,
    offsetX: 0,
    offsetY: 0,
    text,
    fontFamily: '"Space Grotesk", sans-serif',
    fontSize: 34,
    fontWeight: 800,
    italic: false,
    letterSpacing: 2,
    startOffset: 0.5,
    align: 'center',
    baselineOffset: 5,
    flipSide: false,
    reversePath: false,
    repeatToFill: false,
    includeStrokeInSecret: false,
    secretStrokeWidth: 2.5,
  };
}

export function createSecretImageLayer(
  dataUrl: string,
  name: string,
  targetZone: 'red' | 'green' | 'blue' | 'all' = 'red'
): SecretImageLayer {
  return {
    id: `secimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    visible: true,
    targetZone,
    dataUrl,
    processMode: 'grayscale',
    scale: 0.48,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
    contrast: 1.35,
    brightness: 0,
    threshold: 135,
    invert: false,
  };
}

export type CanvasResizeMode = 'fit' | 'canvas-only';

// Default physical artwork size of PigAndSuch.svg's blue rect (109.43895 × 159.64876 pt @ 72 pt/in)
export const DEFAULT_PIG_ARTWORK_SIZE_IN = { width: 1.52, height: 2.217 };

/**
 * Returns the canonical physical artwork print size in inches for a MultiZoneState.
 */
export function getMultiZoneArtworkSizeIn(state: MultiZoneState): {
  width: number;
  height: number;
} {
  if (
    state.artworkSizeIn &&
    state.artworkSizeIn.width > 0 &&
    state.artworkSizeIn.height > 0
  ) {
    return state.artworkSizeIn;
  }
  const aspect = state.cardRect.width / Math.max(1e-4, state.cardRect.height);
  // Legacy fallback: preserve exact card aspect at a practical 5" height
  const h = 5;
  return { width: Number((h * aspect).toFixed(3)), height: h };
}

/**
 * Computes a fast, crisp interactive preview pixel height (~920px max dimension) for any artwork aspect.
 */
function computeInteractiveBaseHeight(widthIn: number, heightIn: number): number {
  const aspect = widthIn / Math.max(0.05, heightIn);
  const maxLiveDim = 920;
  const h = aspect >= 1 ? Math.round(maxLiveDim / aspect) : maxLiveDim;
  return Math.max(260, Math.min(1100, h));
}

/**
 * Remaps all Multi-Zone state coordinates from `prev.cardRect` to an exact `newCardRect`,
 * `newArtworkSizeIn` (physical print size in inches), and interactive `newBaseHeight`.
 */
function remapStateToCardRect(
  prev: MultiZoneState,
  newCardRect: { x: number; y: number; width: number; height: number },
  newArtworkSizeIn: { width: number; height: number },
  newBaseHeight: number
): MultiZoneState {
  const oldRect = prev.cardRect;
  const dx = newCardRect.x - oldRect.x;
  const dy = newCardRect.y - oldRect.y;
  const ratioX = oldRect.width / Math.max(1e-4, newCardRect.width);
  const ratioY = oldRect.height / Math.max(1e-4, newCardRect.height);

  const nextObjects = prev.objects.map((obj) => {
    if (obj.isBackground) {
      return {
        ...obj,
        bbox: {
          x: 0,
          y: 0,
          width: newCardRect.width,
          height: newCardRect.height,
          cx: newCardRect.width / 2,
          cy: newCardRect.height / 2,
        },
      };
    }
    return {
      ...obj,
      bbox: {
        ...obj.bbox,
        x: obj.bbox.x - dx,
        y: obj.bbox.y - dy,
        cx: obj.bbox.cx - dx,
        cy: obj.bbox.cy - dy,
      },
    };
  });

  const mapNormX = (nx: number) =>
    (oldRect.x + nx * oldRect.width - newCardRect.x) / Math.max(1e-4, newCardRect.width);
  const mapNormY = (ny: number) =>
    (oldRect.y + ny * oldRect.height - newCardRect.y) / Math.max(1e-4, newCardRect.height);

  const nextPathTexts = prev.pathTexts.map((pt) => ({
    ...pt,
    anchors: pt.anchors.map((a) => ({
      x: mapNormX(a.x),
      y: mapNormY(a.y),
      handleIn: a.handleIn ? { x: mapNormX(a.handleIn.x), y: mapNormY(a.handleIn.y) } : null,
      handleOut: a.handleOut ? { x: mapNormX(a.handleOut.x), y: mapNormY(a.handleOut.y) } : null,
    })),
    offsetX: pt.offsetX * ratioX,
    offsetY: pt.offsetY * ratioY,
    fontSize: Math.max(10, Math.min(120, Number((pt.fontSize * ratioX).toFixed(1)))),
    baselineOffset: Math.round(pt.baselineOffset * ratioX),
  }));

  const nextSecretImages = prev.secretImages.map((im) => ({
    ...im,
    offsetX: Math.max(-0.55, Math.min(0.55, im.offsetX * ratioX)),
    offsetY: Math.max(-0.55, Math.min(0.55, im.offsetY * ratioY)),
  }));

  const remapZone = (z: ZoneRevealSettings): ZoneRevealSettings => ({
    ...z,
    offsetX: Math.max(-0.45, Math.min(0.45, z.offsetX * ratioX)),
    offsetY: Math.max(-0.45, Math.min(0.45, z.offsetY * ratioY)),
  });

  return {
    ...prev,
    cardRect: newCardRect,
    originalCardRect: prev.originalCardRect ?? oldRect,
    artworkSizeIn: {
      width: Number(newArtworkSizeIn.width.toFixed(4)),
      height: Number(newArtworkSizeIn.height.toFixed(4)),
    },
    originalArtworkSizeIn: prev.originalArtworkSizeIn ?? getMultiZoneArtworkSizeIn(prev),
    objects: nextObjects,
    pathTexts: nextPathTexts,
    secretImages: nextSecretImages,
    texture: {
      ...prev.texture,
      baseHeight: newBaseHeight,
    },
    sharedSecret: remapZone(prev.sharedSecret),
    zones: {
      red: remapZone(prev.zones.red),
      green: remapZone(prev.zones.green),
      blue: remapZone(prev.zones.blue),
    },
  };
}

/**
 * Resizes the Multi-Zone canvas AND the Blue Card Canvas to exact physical artwork dimensions
 * (`targetWidthIn × targetHeightIn` in inches), keeping foreground SVG shapes undistorted (`sx === sy`).
 */
export function resizeMultiZoneCanvasInches(
  prev: MultiZoneState,
  targetWidthIn: number,
  targetHeightIn: number,
  mode: CanvasResizeMode = 'fit'
): MultiZoneState {
  const newWIn = Math.max(0.5, Math.min(36, targetWidthIn));
  const newHIn = Math.max(0.5, Math.min(36, targetHeightIn));
  const oldSizeIn = getMultiZoneArtworkSizeIn(prev);
  if (
    Math.abs(newWIn - oldSizeIn.width) < 0.0005 &&
    Math.abs(newHIn - oldSizeIn.height) < 0.0005
  ) {
    return prev;
  }

  const oldRect = prev.cardRect;
  const oldInPerUnit = oldSizeIn.height / Math.max(1e-4, oldRect.height);
  const scaleFactor =
    mode === 'fit'
      ? Math.min(newWIn / Math.max(0.01, oldSizeIn.width), newHIn / Math.max(0.01, oldSizeIn.height))
      : 1;
  const newInPerUnit = Math.max(1e-5, oldInPerUnit * scaleFactor);

  const newCardW = newWIn / newInPerUnit;
  const newCardH = newHIn / newInPerUnit;
  const newCardRect = {
    x: oldRect.x + (oldRect.width - newCardW) / 2,
    y: oldRect.y + (oldRect.height - newCardH) / 2,
    width: newCardW,
    height: newCardH,
  };

  const newBaseHeight = computeInteractiveBaseHeight(newWIn, newHIn);
  return remapStateToCardRect(prev, newCardRect, { width: newWIn, height: newHIn }, newBaseHeight);
}

/**
 * Restores the canvas and Blue Card Canvas back to the SVG's original blue-rectangle physical size.
 */
export function resetMultiZoneCanvasSize(prev: MultiZoneState): MultiZoneState {
  const origRect = prev.originalCardRect ?? prev.cardRect;
  const origIn = prev.originalArtworkSizeIn ?? getMultiZoneArtworkSizeIn(prev);
  const newBaseHeight = computeInteractiveBaseHeight(origIn.width, origIn.height);
  return remapStateToCardRect(prev, { ...origRect }, { ...origIn }, newBaseHeight);
}

export function createInitialMultiZoneState(): MultiZoneState {
  // Starter curved arc path gracefully following the upper Red Spiral ring so the user can immediately
  // click it on canvas, edit the type inline, drag its anchors, or draw brand-new paths with the Pen Tool!
  const starterSpiralArc: PathAnchor[] = [
    { x: 0.17, y: 0.36 },
    { x: 0.37, y: 0.27 },
    { x: 0.63, y: 0.27 },
    { x: 0.83, y: 0.36 },
  ];

  const defaultCardRect = { x: 43.47658, y: 17.55761, width: 109.43895, height: 159.64876 };

  return {
    svgTitle: 'PigAndSuch',
    cardRect: defaultCardRect,
    originalCardRect: { ...defaultCardRect },
    artworkSizeIn: { ...DEFAULT_PIG_ARTWORK_SIZE_IN },
    originalArtworkSizeIn: { ...DEFAULT_PIG_ARTWORK_SIZE_IN },
    canvasUnit: 'in',
    objects: [],
    pathTexts: [
      {
        ...createPathTextLayer(
          starterSpiralArc,
          'red',
          'Spiral Curve Text',
          'FOLLOW THE RED SPIRAL'
        ),
        fontSize: 27,
        letterSpacing: 2.5,
        baselineOffset: 6,
      },
    ],
    secretImages: [],
    texture: {
      seed: 4219,
      density: 0.68,
      scale: 0.85,
      chaos: 0.25,
      matrixCharset: 'suits-plus',
      matrixCustomChars: '♥♣♠♦﹩𓃟꩜∞֍✺aG',
      targetMedium: 'screen',
      blackStyle: 'dark-matrix',
      baseHeight: 920,
    },
    useSharedSecret: false,
    sharedSecret: {
      ...createDefaultZoneSettings('red-cyan'),
      secretText: 'HIDDEN ACROSS\nEVERY ZONE',
      fontSize: 58,
      offsetY: 0,
    },
    zones: {
      red: {
        ...createDefaultZoneSettings('red-cyan'),
        secretTextEnabled: false,
      },
      green: createDefaultZoneSettings('green-magenta'),
      blue: createDefaultZoneSettings('blue-yellow'),
    },
  };
}
