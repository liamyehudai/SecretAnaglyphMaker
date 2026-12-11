import { ChromaticPairConfig, StudioProject } from '../types';
import { CHROMATIC_PAIRS } from './colorSystems';
import { composeArtwork, createFilteredCanvas } from './compositor';

function triggerDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Exports clean high-resolution PNG of the color-reveal artwork (1x, 2x, or 3x print DPI).
 */
export function exportArtworkPNG(
  project: StudioProject,
  loadedSecretImage: HTMLImageElement | null,
  loadedCustomLogo: HTMLImageElement | null,
  drawingCanvas: HTMLCanvasElement | null,
  scaleMultiplier: 1 | 2 | 3 = 2
): void {
  const { canvas } = composeArtwork(
    project,
    loadedSecretImage,
    loadedCustomLogo,
    drawingCanvas,
    scaleMultiplier
  );
  const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  triggerDownload(
    canvas.toDataURL('image/png'),
    `chromaveil-${project.optics.pairId}-${project.camouflage.engine}-${scaleMultiplier}x-${ts}.png`
  );
}

/**
 * Exports a side-by-side Verification Proof (Naked Eye on Left | Active Decoder Lens Revealed on Right).
 */
export function exportRevealProofPNG(
  project: StudioProject,
  loadedSecretImage: HTMLImageElement | null,
  loadedCustomLogo: HTMLImageElement | null,
  drawingCanvas: HTMLCanvasElement | null
): void {
  const pair: ChromaticPairConfig = CHROMATIC_PAIRS[project.optics.pairId];
  const { canvas } = composeArtwork(
    project,
    loadedSecretImage,
    loadedCustomLogo,
    drawingCanvas,
    1
  );
  const filtered = createFilteredCanvas(canvas, 'lens-a', pair, 0);

  const pad = 36;
  const headerH = 54;
  const out = document.createElement('canvas');
  out.width = canvas.width * 2 + pad * 3;
  out.height = canvas.height + headerH + pad * 2;
  const ctx = out.getContext('2d')!;

  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, out.width, out.height);

  ctx.fillStyle = '#e6e8f0';
  ctx.font = '700 20px "Space Grotesk", sans-serif';
  ctx.fillText('NAKED EYE VIEW', pad, 38);
  ctx.fillStyle = pair.lensAColor;
  ctx.fillText(`${pair.lensAName.toUpperCase()} REVEAL PROOF`, pad * 2 + canvas.width, 38);

  ctx.drawImage(canvas, pad, headerH);
  ctx.drawImage(filtered, pad * 2 + canvas.width, headerH);

  triggerDownload(
    out.toDataURL('image/png'),
    `chromaveil-${pair.id}-reveal-proof-${project.camouflage.engine}.png`
  );
}

/**
 * Exports a print-ready card sheet on crisp white paper with subtle crop marks & pair-matched viewer cue.
 */
export function exportPrintSheetPNG(
  project: StudioProject,
  loadedSecretImage: HTMLImageElement | null,
  loadedCustomLogo: HTMLImageElement | null,
  drawingCanvas: HTMLCanvasElement | null
): void {
  const pair: ChromaticPairConfig = CHROMATIC_PAIRS[project.optics.pairId];
  const printProject: StudioProject = {
    ...project,
    optics: {
      ...project.optics,
      targetMedium: 'print',
    },
  };
  const { canvas } = composeArtwork(
    printProject,
    loadedSecretImage,
    loadedCustomLogo,
    drawingCanvas,
    2
  );

  const margin = 110;
  const footer = 100;
  const out = document.createElement('canvas');
  out.width = canvas.width + margin * 2;
  out.height = canvas.height + margin * 2 + footer;
  const ctx = out.getContext('2d')!;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);

  ctx.drawImage(canvas, margin, margin);

  // Subtle crop marks at corners
  ctx.strokeStyle = '#999999';
  ctx.lineWidth = 2;
  const mark = 32;
  const gap = 12;
  const x0 = margin;
  const y0 = margin;
  const x1 = margin + canvas.width;
  const y1 = margin + canvas.height;

  const corners: [number, number, number, number][] = [
    [x0, y0, -1, -1],
    [x1, y0, 1, -1],
    [x0, y1, -1, 1],
    [x1, y1, 1, 1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * gap, cy);
    ctx.lineTo(cx + dx * (gap + mark), cy);
    ctx.moveTo(cx, cy + dy * gap);
    ctx.lineTo(cx, cy + dy * (gap + mark));
    ctx.stroke();
  }

  ctx.fillStyle = '#444444';
  ctx.font = '600 28px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(pair.printInstructionText, out.width / 2, y1 + 68);

  triggerDownload(
    out.toDataURL('image/png'),
    `chromaveil-${pair.id}-print-card-${project.camouflage.engine}.png`
  );
}
