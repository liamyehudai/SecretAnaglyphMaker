import { CanvasSizeUnit, MultiZoneState, StudioProject } from '../types';
import { composeArtwork } from './compositor';
import {
  buildAllZoneTextures,
  compositeMultiZoneCard,
  getMultiZoneArtworkSizeIn,
} from './multiZoneCompositor';

export type PrintUnit = 'in' | 'mm' | 'cm';
export type PrintOrientation = 'portrait' | 'landscape';
export type PrintFitMode = 'actual' | 'fit' | 'fill' | 'stretch';
export type PrintBackgroundMode = 'white' | 'transparent';

export interface PrintPaperPreset {
  id: string;
  label: string;
  category: 'US Standard' | 'Photo & Card' | 'ISO Metric';
  widthIn: number;
  heightIn: number;
  dimsNote: string;
}

export interface PrintExportSettings {
  presetId: string; // preset id or 'custom'
  widthIn: number; // Always stored canonically in inches (portrait-or-current orientation width)
  heightIn: number; // Always stored canonically in inches (current orientation height)
  unit: PrintUnit;
  orientation: PrintOrientation;
  ppi: number;
  fitMode: PrintFitMode;
  marginIn: number;
  background: PrintBackgroundMode;
  cropMarks: boolean;
  cmykPrintBoost: boolean;
}

export interface PrintLayoutMetrics {
  pageWidthIn: number;
  pageHeightIn: number;
  pageWidthPx: number;
  pageHeightPx: number;
  marginPx: number;
  printableX: number;
  printableY: number;
  printableW: number;
  printableH: number;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  artWidthIn: number;
  artHeightIn: number;
  exceedsPrintable: boolean;
  megapixels: number;
  isLargeRender: boolean;
}

export const PRINT_PAPER_PRESETS: PrintPaperPreset[] = [
  {
    id: 'us-letter',
    label: 'US Letter (American)',
    category: 'US Standard',
    widthIn: 8.5,
    heightIn: 11,
    dimsNote: '8.5 × 11 in',
  },
  {
    id: 'us-legal',
    label: 'US Legal',
    category: 'US Standard',
    widthIn: 8.5,
    heightIn: 14,
    dimsNote: '8.5 × 14 in',
  },
  {
    id: 'us-tabloid',
    label: 'US Tabloid / Ledger',
    category: 'US Standard',
    widthIn: 11,
    heightIn: 17,
    dimsNote: '11 × 17 in',
  },
  {
    id: 'half-letter',
    label: 'Half Letter / Statement',
    category: 'US Standard',
    widthIn: 5.5,
    heightIn: 8.5,
    dimsNote: '5.5 × 8.5 in',
  },
  {
    id: 'photo-4x6',
    label: '4×6 Postcard / Photo',
    category: 'Photo & Card',
    widthIn: 4,
    heightIn: 6,
    dimsNote: '4 × 6 in',
  },
  {
    id: 'card-5x7',
    label: '5×7 Greeting Card',
    category: 'Photo & Card',
    widthIn: 5,
    heightIn: 7,
    dimsNote: '5 × 7 in',
  },
  {
    id: 'frame-8x10',
    label: '8×10 Frame Print',
    category: 'Photo & Card',
    widthIn: 8,
    heightIn: 10,
    dimsNote: '8 × 10 in',
  },
  {
    id: 'poker-card',
    label: 'Poker / Playing Card',
    category: 'Photo & Card',
    widthIn: 2.5,
    heightIn: 3.5,
    dimsNote: '2.5 × 3.5 in',
  },
  {
    id: 'iso-a4',
    label: 'A4 (ISO)',
    category: 'ISO Metric',
    widthIn: 210 / 25.4,
    heightIn: 297 / 25.4,
    dimsNote: '210 × 297 mm',
  },
  {
    id: 'iso-a5',
    label: 'A5 (ISO)',
    category: 'ISO Metric',
    widthIn: 148 / 25.4,
    heightIn: 210 / 25.4,
    dimsNote: '148 × 210 mm',
  },
  {
    id: 'iso-a3',
    label: 'A3 (ISO)',
    category: 'ISO Metric',
    widthIn: 297 / 25.4,
    heightIn: 420 / 25.4,
    dimsNote: '297 × 420 mm',
  },
];

export const DEFAULT_PRINT_SETTINGS: PrintExportSettings = {
  presetId: 'us-letter',
  widthIn: 8.5,
  heightIn: 11,
  unit: 'in',
  orientation: 'portrait',
  ppi: 300,
  fitMode: 'actual',
  marginIn: 0.25,
  background: 'white',
  cropMarks: false,
  cmykPrintBoost: true,
};

export const PPI_PRESETS = [72, 150, 300, 600] as const;

export function inchesToUnit(inches: number, unit: PrintUnit): number {
  if (unit === 'mm') return inches * 25.4;
  if (unit === 'cm') return inches * 2.54;
  return inches;
}

export function unitToInches(value: number, unit: PrintUnit): number {
  if (unit === 'mm') return value / 25.4;
  if (unit === 'cm') return value / 2.54;
  return value;
}

export function formatUnitValue(inches: number, unit: PrintUnit): string {
  const v = inchesToUnit(inches, unit);
  if (unit === 'mm') return v.toFixed(1).replace(/\.0$/, '');
  return v.toFixed(2).replace(/0$/, '').replace(/\.0$/, '');
}

export function canvasInchesToUnit(inches: number, unit: CanvasSizeUnit, ppi = 300): number {
  if (unit === 'px') return inches * Math.max(36, ppi);
  if (unit === 'mm') return inches * 25.4;
  if (unit === 'cm') return inches * 2.54;
  return inches;
}

export function canvasUnitToInches(value: number, unit: CanvasSizeUnit, ppi = 300): number {
  if (unit === 'px') return value / Math.max(36, ppi);
  if (unit === 'mm') return value / 25.4;
  if (unit === 'cm') return value / 2.54;
  return value;
}

export function formatCanvasUnitValue(inches: number, unit: CanvasSizeUnit, ppi = 300): string {
  const v = canvasInchesToUnit(inches, unit, ppi);
  if (unit === 'px') return String(Math.round(v));
  if (unit === 'mm') return v.toFixed(1).replace(/\.0$/, '');
  return v.toFixed(2).replace(/0$/, '').replace(/\.0$/, '');
}

export function getStudioArtworkSizeIn(optics: StudioProject['optics']): {
  width: number;
  height: number;
} {
  if (
    optics.artworkWidthIn &&
    optics.artworkHeightIn &&
    optics.artworkWidthIn > 0 &&
    optics.artworkHeightIn > 0
  ) {
    return { width: optics.artworkWidthIn, height: optics.artworkHeightIn };
  }
  return {
    width: Number((optics.canvasWidth / 150).toFixed(2)),
    height: Number((optics.canvasHeight / 150).toFixed(2)),
  };
}

/**
 * Computes exact physical & pixel placement of the artwork onto the configured print page.
 * In 'actual' mode (default), the canvas's physical artwork size (`artworkSizeIn`) is printed
 * 1:1 centered on the chosen paper sheet rather than stretched to paper size!
 */
export function computePrintLayout(
  settings: PrintExportSettings,
  artworkAspect: number,
  artworkSizeIn?: { width: number; height: number } | null
): PrintLayoutMetrics {
  const safeWIn = Math.max(0.5, Math.min(60, Number.isFinite(settings.widthIn) ? settings.widthIn : 8.5));
  const safeHIn = Math.max(0.5, Math.min(60, Number.isFinite(settings.heightIn) ? settings.heightIn : 11));
  const safePpi = Math.max(36, Math.min(1200, Math.round(Number.isFinite(settings.ppi) ? settings.ppi : 300)));

  const pageWidthPx = Math.max(100, Math.round(safeWIn * safePpi));
  const pageHeightPx = Math.max(100, Math.round(safeHIn * safePpi));

  // Clamp margin so printable region always stays >= 25% of smaller page side
  const maxMarginIn = Math.min(safeWIn, safeHIn) * 0.35;
  const clampedMarginIn = Math.max(0, Math.min(maxMarginIn, settings.marginIn));
  const marginPx = Math.round(clampedMarginIn * safePpi);

  const printableX = marginPx;
  const printableY = marginPx;
  const printableW = Math.max(16, pageWidthPx - marginPx * 2);
  const printableH = Math.max(16, pageHeightPx - marginPx * 2);
  const printableAspect = printableW / printableH;
  const artAspect = Math.max(0.1, Math.min(10, artworkAspect || 1));

  let drawW = printableW;
  let drawH = printableH;

  if (
    settings.fitMode === 'actual' &&
    artworkSizeIn &&
    artworkSizeIn.width > 0 &&
    artworkSizeIn.height > 0
  ) {
    drawW = Math.max(4, Math.round(artworkSizeIn.width * safePpi));
    drawH = Math.max(4, Math.round(artworkSizeIn.height * safePpi));
  } else if (settings.fitMode === 'fit' || settings.fitMode === 'actual') {
    if (artAspect > printableAspect) {
      drawW = printableW;
      drawH = Math.round(printableW / artAspect);
    } else {
      drawH = printableH;
      drawW = Math.round(printableH * artAspect);
    }
  } else if (settings.fitMode === 'fill') {
    if (artAspect > printableAspect) {
      drawH = printableH;
      drawW = Math.round(printableH * artAspect);
    } else {
      drawW = printableW;
      drawH = Math.round(printableW / artAspect);
    }
  }

  const drawX = Math.round(printableX + (printableW - drawW) / 2);
  const drawY = Math.round(printableY + (printableH - drawH) / 2);

  const exceedsPrintable = drawW > printableW + 1 || drawH > printableH + 1;
  const megapixels = (pageWidthPx * pageHeightPx) / 1_000_000;

  return {
    pageWidthIn: safeWIn,
    pageHeightIn: safeHIn,
    pageWidthPx,
    pageHeightPx,
    marginPx,
    printableX,
    printableY,
    printableW,
    printableH,
    drawX,
    drawY,
    drawW,
    drawH,
    artWidthIn: drawW / safePpi,
    artHeightIn: drawH / safePpi,
    exceedsPrintable,
    megapixels,
    isLargeRender: megapixels > 20 || Math.max(pageWidthPx, pageHeightPx) > 4800,
  };
}

// ============================================================
// PNG pHYs CHUNK INJECTOR (Embeds exact physical PPI / DPI)
// ============================================================

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Injects (or replaces) a valid PNG `pHYs` chunk right after `IHDR` so Photoshop,
 * macOS Preview, Illustrator, and print shops read the exact chosen PPI (e.g. 300 PPI)
 * and exact physical paper dimensions (e.g. 8.5 × 11 in) automatically!
 */
export function injectPngPpiChunk(pngBytes: Uint8Array, ppi: number): Uint8Array {
  // Verify 8-byte PNG signature
  if (
    pngBytes.length < 33 ||
    pngBytes[0] !== 0x89 ||
    pngBytes[1] !== 0x50 ||
    pngBytes[2] !== 0x4e ||
    pngBytes[3] !== 0x47
  ) {
    return pngBytes;
  }

  const ppm = Math.max(1, Math.round(ppi / 0.0254)); // pixels per meter (300 PPI => 11811)

  // Build 21-byte pHYs chunk: [len(4)][type(4)][xPpm(4)][yPpm(4)][unit=1(1)][crc(4)]
  const physChunk = new Uint8Array(21);
  const physView = new DataView(physChunk.buffer);
  physView.setUint32(0, 9, false); // data length = 9
  physChunk[4] = 0x70; // 'p'
  physChunk[5] = 0x48; // 'H'
  physChunk[6] = 0x59; // 'Y'
  physChunk[7] = 0x73; // 's'
  physView.setUint32(8, ppm, false);
  physView.setUint32(12, ppm, false);
  physChunk[16] = 1; // unit specifier: 1 = meter
  const physCrc = crc32(physChunk.subarray(4, 17));
  physView.setUint32(17, physCrc, false);

  // Walk chunks: copy signature + IHDR, insert pHYs right after IHDR, skip any prior pHYs
  const chunks: Uint8Array[] = [pngBytes.subarray(0, 8)];
  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let offset = 8;
  let inserted = false;

  while (offset + 12 <= pngBytes.length) {
    const dataLen = view.getUint32(offset, false);
    const totalLen = 12 + dataLen;
    if (offset + totalLen > pngBytes.length) break;

    const type =
      String.fromCharCode(
        pngBytes[offset + 4],
        pngBytes[offset + 5],
        pngBytes[offset + 6],
        pngBytes[offset + 7]
      );

    if (type !== 'pHYs') {
      chunks.push(pngBytes.subarray(offset, offset + totalLen));
    }

    if (type === 'IHDR' && !inserted) {
      chunks.push(physChunk);
      inserted = true;
    }

    offset += totalLen;
  }

  const outLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(outLen);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export async function canvasToPngBlobWithPpi(
  canvas: HTMLCanvasElement,
  ppi: number
): Promise<Blob> {
  const rawBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode print PNG from canvas.'));
    }, 'image/png');
  });
  const rawBuffer = await rawBlob.arrayBuffer();
  const withPhys = injectPngPpiChunk(new Uint8Array(rawBuffer), ppi);
  return new Blob([withPhys.buffer as ArrayBuffer], { type: 'image/png' });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Composites an already-rendered high-res artwork canvas onto the final physical page canvas
 * (with optional white paper background, exact margin clipping, and hairline crop marks).
 */
export function composePrintSheetCanvas(
  artworkCanvas: HTMLCanvasElement,
  settings: PrintExportSettings,
  artworkSizeIn?: { width: number; height: number } | null
): { canvas: HTMLCanvasElement; layout: PrintLayoutMetrics } {
  const aspect = artworkCanvas.width / Math.max(1, artworkCanvas.height);
  const layout = computePrintLayout(settings, aspect, artworkSizeIn);

  const page = document.createElement('canvas');
  page.width = layout.pageWidthPx;
  page.height = layout.pageHeightPx;
  const ctx = page.getContext('2d')!;

  if (settings.background === 'white') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, page.width, page.height);
  } else {
    ctx.clearRect(0, 0, page.width, page.height);
  }

  // Draw artwork clipped cleanly to printable margin rect (important for Fill / Bleed mode)
  ctx.save();
  ctx.beginPath();
  ctx.rect(layout.printableX, layout.printableY, layout.printableW, layout.printableH);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(artworkCanvas, layout.drawX, layout.drawY, layout.drawW, layout.drawH);
  ctx.restore();

  // Optional hairline trim / crop marks around the actual artwork perimeter
  if (settings.cropMarks && layout.marginPx >= Math.round(settings.ppi * 0.08)) {
    const x0 = Math.max(layout.printableX, layout.drawX);
    const y0 = Math.max(layout.printableY, layout.drawY);
    const x1 = Math.min(layout.printableX + layout.printableW, layout.drawX + layout.drawW);
    const y1 = Math.min(layout.printableY + layout.printableH, layout.drawY + layout.drawH);

    const gap = Math.max(4, Math.round(settings.ppi * 0.04));
    const markLen = Math.max(10, Math.min(layout.marginPx - gap - 2, Math.round(settings.ppi * 0.16)));

    if (markLen >= 6) {
      ctx.save();
      ctx.strokeStyle = '#555555';
      ctx.lineWidth = Math.max(1, Math.round(settings.ppi / 240));
      const corners: [number, number, number, number][] = [
        [x0, y0, -1, -1],
        [x1, y0, 1, -1],
        [x0, y1, -1, 1],
        [x1, y1, 1, 1],
      ];
      for (const [cx, cy, dx, dy] of corners) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * gap, cy);
        ctx.lineTo(cx + dx * (gap + markLen), cy);
        ctx.moveTo(cx, cy + dy * gap);
        ctx.lineTo(cx, cy + dy * (gap + markLen));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  return { canvas: page, layout };
}

function buildPrintFilename(prefix: string, settings: PrintExportSettings): string {
  const slug = prefix
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-|-$/g, '') || 'chromaveil';
  const presetTag = settings.presetId === 'custom' ? 'custom' : settings.presetId;
  const wLabel = formatUnitValue(settings.widthIn, settings.unit);
  const hLabel = formatUnitValue(settings.heightIn, settings.unit);
  return `${slug}-${presetTag}-${wLabel}x${hLabel}${settings.unit}-${Math.round(settings.ppi)}ppi.png`;
}

/**
 * Renders & exports an SVG Multi-Zone project at native print resolution with embedded PNG PPI metadata!
 */
export async function exportMultiZonePrintPNG(
  state: MultiZoneState,
  loadedImages: {
    shared: HTMLImageElement | null;
    red: HTMLImageElement | null;
    green: HTMLImageElement | null;
    blue: HTMLImageElement | null;
  },
  secretImageElements: Record<string, HTMLImageElement>,
  settings: PrintExportSettings
): Promise<{ widthPx: number; heightPx: number; filename: string }> {
  const artworkSizeIn = getMultiZoneArtworkSizeIn(state);
  const aspect = state.cardRect.width / Math.max(1, state.cardRect.height);
  const layout = computePrintLayout(settings, aspect, artworkSizeIn);

  // Render artwork natively at exact drawH (capped at 4200px max side so multi-buffer RAM stays safe even for posters!)
  const maxNativeSide = 4200;
  const targetH = Math.min(layout.drawH, maxNativeSide);
  const targetW = Math.round(targetH * aspect);
  const clampedH = targetW > maxNativeSide ? Math.round(maxNativeSide / aspect) : targetH;
  const nativeScale = Math.max(0.5, clampedH / Math.max(1, state.texture.baseHeight));

  const renderState: MultiZoneState = settings.cmykPrintBoost
    ? { ...state, texture: { ...state.texture, targetMedium: 'print' } }
    : state;

  const textures = buildAllZoneTextures(renderState, loadedImages, secretImageElements, nativeScale);
  const artworkCanvas = compositeMultiZoneCard(renderState.objects, renderState.cardRect, textures);
  const { canvas: pageCanvas } = composePrintSheetCanvas(artworkCanvas, settings, artworkSizeIn);

  const blob = await canvasToPngBlobWithPpi(pageCanvas, settings.ppi);
  const filename = buildPrintFilename(`chromaveil-${state.svgTitle || 'multizone'}`, settings);
  downloadBlob(blob, filename);

  return { widthPx: pageCanvas.width, heightPx: pageCanvas.height, filename };
}

/**
 * Renders & exports a Creator Studio project at native print resolution with embedded PNG PPI metadata!
 */
export async function exportStudioPrintPNG(
  project: StudioProject,
  loadedSecretImage: HTMLImageElement | null,
  loadedCustomLogo: HTMLImageElement | null,
  drawingCanvas: HTMLCanvasElement | null,
  settings: PrintExportSettings
): Promise<{ widthPx: number; heightPx: number; filename: string }> {
  const artworkSizeIn = getStudioArtworkSizeIn(project.optics);
  const aspect = project.optics.canvasWidth / Math.max(1, project.optics.canvasHeight);
  const layout = computePrintLayout(settings, aspect, artworkSizeIn);

  const maxNativeSide = 4400;
  const desiredScale = Math.max(
    layout.drawW / Math.max(1, project.optics.canvasWidth),
    layout.drawH / Math.max(1, project.optics.canvasHeight)
  );
  const maxAllowedScale =
    maxNativeSide / Math.max(project.optics.canvasWidth, project.optics.canvasHeight);
  const nativeScale = Math.max(0.5, Math.min(desiredScale, maxAllowedScale));

  const renderProject: StudioProject = settings.cmykPrintBoost
    ? { ...project, optics: { ...project.optics, targetMedium: 'print' } }
    : project;

  const { canvas: artworkCanvas } = composeArtwork(
    renderProject,
    loadedSecretImage,
    loadedCustomLogo,
    drawingCanvas,
    nativeScale
  );

  const { canvas: pageCanvas } = composePrintSheetCanvas(artworkCanvas, settings, artworkSizeIn);
  const blob = await canvasToPngBlobWithPpi(pageCanvas, settings.ppi);
  const filename = buildPrintFilename(
    `chromaveil-${project.optics.pairId}-${project.camouflage.engine}`,
    settings
  );
  downloadBlob(blob, filename);

  return { widthPx: pageCanvas.width, heightPx: pageCanvas.height, filename };
}
