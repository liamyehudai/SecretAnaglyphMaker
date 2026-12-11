import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  Grid3X3,
  Loader2,
  Printer,
  Scan,
  Sparkles,
  X,
} from 'lucide-react';
import { ChromaticPairId, MultiZoneTextureConfig } from '../types';
import { CHROMATIC_PAIRS } from '../engine/colorSystems';
import { applyOpticalFilterToImageData } from '../engine/compositor';
import {
  CalibrationSheetOptions,
  createDefaultCalibrationOptions,
  exportAllCalibrationPNGs,
  exportCalibrationPagePNG,
  printAllThreeCalibrationPages,
  renderCalibrationPageCanvas,
} from '../engine/calibrationSheet';
import { SliderValueInput } from './SliderValueInput';

interface CalibrationPrintModalProps {
  open: boolean;
  onClose: () => void;
  initialTexture?: Partial<MultiZoneTextureConfig>;
  initialPalettes?: Partial<CalibrationSheetOptions['palettes']>;
}

const PAGE_TABS: { id: ChromaticPairId; label: string; color: string; short: string }[] = [
  { id: 'red-cyan', label: 'Page 1: Red', short: 'Red', color: '#ff3b3b' },
  { id: 'green-magenta', label: 'Page 2: Green', short: 'Green', color: '#00e68a' },
  { id: 'blue-yellow', label: 'Page 3: Blue', short: 'Blue', color: '#3b7bff' },
];

export const CalibrationPrintModal: React.FC<CalibrationPrintModalProps> = ({
  open,
  onClose,
  initialTexture,
  initialPalettes,
}) => {
  const [activePair, setActivePair] = useState<ChromaticPairId>('red-cyan');
  const [twoPageIdx, setTwoPageIdx] = useState<0 | 1>(0);
  const [previewLens, setPreviewLens] = useState<'naked' | 'lens-a' | 'pass-pure'>('naked');
  const [options, setOptions] = useState<CalibrationSheetOptions>(() =>
    createDefaultCalibrationOptions(initialTexture, initialPalettes)
  );
  const [isExporting, setIsExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // Sync defaults from active workspace each time modal opens
  useEffect(() => {
    if (open) {
      setStatusMsg(null);
      setErrorMsg(null);
      setOptions((prev) =>
        createDefaultCalibrationOptions(
          { ...prev.texture, ...initialTexture },
          { ...prev.palettes, ...initialPalettes }
        )
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape' && !isExporting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isExporting, onClose]);

  // Render crisp preview of the currently selected color sheet (at ~0.36x print scale for instant updates)
  useEffect(() => {
    if (!open) return;
    const out = previewCanvasRef.current;
    if (!out) return;

    const effectivePair: ChromaticPairId =
      options.layoutMode === 'blue-100-colors'
        ? 'blue-yellow'
        : options.layoutMode === 'green-100-colors' ||
          options.layoutMode === 'green-dark-100-colors' ||
          options.layoutMode === 'green-classic-100-colors' ||
          options.layoutMode === 'green-variants-100' ||
          options.layoutMode === 'green-variants-100-2x'
        ? 'green-magenta'
        : activePair;
    const previewScale = Math.min(0.42, 1200 / Math.max(1, options.heightIn * options.ppi));
    const sheet = renderCalibrationPageCanvas(effectivePair, options, previewScale, twoPageIdx);

    if (previewLens !== 'naked') {
      const sctx = sheet.getContext('2d')!;
      const id = sctx.getImageData(0, 0, sheet.width, sheet.height);
      applyOpticalFilterToImageData(id, previewLens, CHROMATIC_PAIRS[effectivePair], 0);
      sctx.putImageData(id, 0, 0);
    }

    out.width = sheet.width;
    out.height = sheet.height;
    const ctx = out.getContext('2d')!;
    ctx.clearRect(0, 0, out.width, out.height);
    ctx.drawImage(sheet, 0, 0);
  }, [open, activePair, twoPageIdx, previewLens, options]);

  if (!open) return null;

  const runAction = async (fn: () => Promise<string>) => {
    setIsExporting(true);
    setStatusMsg(null);
    setErrorMsg(null);
    await new Promise((r) => window.setTimeout(r, 35));
    try {
      const msg = await fn();
      setStatusMsg(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const pagePxW = Math.round(options.widthIn * options.ppi);
  const pagePxH = Math.round(options.heightIn * options.ppi);
  const isBlue100 = options.layoutMode === 'blue-100-colors';
  const isGreen100 = options.layoutMode === 'green-100-colors';
  const isGreenDark100 = options.layoutMode === 'green-dark-100-colors';
  const isGreenClassic100 = options.layoutMode === 'green-classic-100-colors';
  const isGreenVariants100 = options.layoutMode === 'green-variants-100';
  const isGreenVariants100TwoPage = options.layoutMode === 'green-variants-100-2x';
  const isSingleColor100 =
    isBlue100 ||
    isGreen100 ||
    isGreenDark100 ||
    isGreenClassic100 ||
    isGreenVariants100 ||
    isGreenVariants100TwoPage;
  const is225 = options.layoutMode === '225-sweep';
  const effectivePair: ChromaticPairId = isBlue100
    ? 'blue-yellow'
    : isGreen100 ||
      isGreenDark100 ||
      isGreenClassic100 ||
      isGreenVariants100 ||
      isGreenVariants100TwoPage
    ? 'green-magenta'
    : activePair;
  const activeTabMeta = PAGE_TABS.find((t) => t.id === effectivePair)!;

  return (
    <div
      className="print-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Optical Calibration Print Sheets"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isExporting) onClose();
      }}
    >
      <div className="print-modal-card" style={{ width: 'min(1040px, 96vw)' }}>
        <div className="print-modal-header">
          <div className="print-modal-title-group">
            <div className="print-modal-icon">
              <Grid3X3 size={16} />
            </div>
            <div>
              <h2 className="print-modal-title">
                {isBlue100
                  ? 'Blue 100 Light-Color Calibration Print'
                  : isGreenVariants100TwoPage
                  ? 'Green 100 Color Variants — 2× Text (18% / 24% Stealth)'
                  : isGreenVariants100
                  ? 'Green 100 Color Variants (8% / 14% Stealth)'
                  : isGreenClassic100
                  ? 'Green 100 Classic-DNA Calibration Print'
                  : isGreenDark100
                  ? 'Green 100 Darker-Green Calibration Print'
                  : isGreen100
                  ? 'Green 100 Light-Color Calibration Print'
                  : is225
                  ? '225-Combination Optical Calibration Prints'
                  : '216-Combination Optical Calibration Prints'}
              </h2>
              <p className="print-modal-sub">
                {isBlue100
                  ? '1 US Letter Page (Blue / Yellow) • 10 Hue Families × 10 Lightness Lifts (Soft Periwinkle & lighter) • Dual 55%/80% Depth'
                  : isGreenVariants100TwoPage
                  ? '2 US Letter Pages (50 tests/page: B1–B5 & B6–B10) • 2× Large "Test" Font • Dual 18% / 24% Stealth Depth'
                  : isGreenVariants100
                  ? '1 US Letter Page (Green / Magenta) • 10 Foreground Palettes × 10 G=216 Paper Tints • Dual 8% / 14% Stealth Depth'
                  : isGreenClassic100
                  ? '1 US Letter Page (Green / Magenta) • 10 Classic-DNA High-Contrast Families × 10 Fine G-Ceilings (236→146) • Dual 15%/24% Depth'
                  : isGreenDark100
                  ? '1 US Letter Page (Green / Magenta) • 10 Dark-Green Families × 10 Darkness Lifts (L→R) • Dual 15%/24% Depth'
                  : isGreen100
                  ? '1 US Letter Page (Green / Magenta) • 10 Hue Families (G=216 base + G=255 bright) × 10 Lightness Lifts • Dual 15%/24% Depth'
                  : is225
                  ? '3 US Letter Pages (Red, Green, Blue) • 3 Iso (0/50/100) × 3 Hue (0/50/100) × 25 Depth (4–100% +4%)'
                  : '3 US Letter Pages (Red, Green, Blue) • 6×6×6 grid • Red/Blue Depth 0–100% (+20%), Green Depth 5–20% / 10–15%'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="layer-icon-btn"
            style={{ padding: 6 }}
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close calibration print dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div className="print-modal-body">
          {/* LEFT: LIVE SHEET PREVIEW + SIMULATED LENS */}
          <div className="print-preview-pane">
            {isGreenVariants100TwoPage ? (
              <div className="toolbar-row" style={{ width: '100%', justifyContent: 'center' }}>
                {(
                  [
                    { idx: 0 as const, label: 'Page 1: B1–B5 (50 tests)' },
                    { idx: 1 as const, label: 'Page 2: B6–B10 (50 tests)' },
                  ]
                ).map((pg) => (
                  <button
                    key={pg.idx}
                    type="button"
                    className={`chip-btn ${twoPageIdx === pg.idx ? 'active' : ''}`}
                    style={
                      twoPageIdx === pg.idx
                        ? { borderColor: '#00e68a', backgroundColor: '#00e68a26' }
                        : undefined
                    }
                    onClick={() => setTwoPageIdx(pg.idx)}
                  >
                    <span className="zone-dot" style={{ backgroundColor: '#00e68a' }} />
                    {pg.label}
                  </button>
                ))}
              </div>
            ) : !isSingleColor100 ? (
              <div className="toolbar-row" style={{ width: '100%', justifyContent: 'center' }}>
                {PAGE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`chip-btn ${activePair === tab.id ? 'active' : ''}`}
                    style={
                      activePair === tab.id
                        ? { borderColor: tab.color, backgroundColor: `${tab.color}26` }
                        : undefined
                    }
                    onClick={() => setActivePair(tab.id)}
                  >
                    <span className="zone-dot" style={{ backgroundColor: tab.color }} />
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="print-preview-stage" style={{ padding: 12 }}>
              <div className="print-sheet-shadow">
                <canvas
                  ref={previewCanvasRef}
                  className="print-preview-canvas"
                  style={{ maxWidth: 330, maxHeight: 428, width: 'auto', height: 'auto' }}
                />
              </div>
              <div className="toolbar-row" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className={`mini-pill ${previewLens === 'naked' ? 'active' : ''}`}
                  onClick={() => setPreviewLens('naked')}
                >
                  <Eye size={11} /> Naked Eye
                </button>
                <button
                  type="button"
                  className={`mini-pill ${previewLens === 'lens-a' ? 'active' : ''}`}
                  style={
                    previewLens === 'lens-a'
                      ? { borderColor: activeTabMeta.color, backgroundColor: `${activeTabMeta.color}26` }
                      : undefined
                  }
                  onClick={() => setPreviewLens('lens-a')}
                >
                  <Scan size={11} /> {activeTabMeta.short} Lens
                </button>
                <button
                  type="button"
                  className={`mini-pill ${previewLens === 'pass-pure' ? 'active' : ''}`}
                  onClick={() => setPreviewLens('pass-pure')}
                >
                  Pure {CHROMATIC_PAIRS[effectivePair].passChannelChar}
                </button>
              </div>
            </div>

            <div className="print-specs-grid">
              <div className="print-spec-cell">
                <span className="print-spec-label">Combinations / Page</span>
                <span className="print-spec-val">
                  {isGreenVariants100TwoPage
                    ? '50 / page (2 pages = 100)'
                    : isSingleColor100
                    ? '100 Colors (10×10)'
                    : is225
                    ? '225 (3 × 3 × 25)'
                    : '216 (12 × 18 grid)'}
                </span>
              </div>
              <div className="print-spec-cell">
                <span className="print-spec-label">Output Resolution</span>
                <span className="print-spec-val">
                  {pagePxW.toLocaleString()} × {pagePxH.toLocaleString()} px
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT: CALIBRATION OPTIONS */}
          <div className="print-controls-pane">
            <div className="print-control-group">
              <span className="field-label">Calibration Grid Mode</span>
              <div className="toolbar-row" style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  className={`chip-btn ${is225 ? 'active' : ''}`}
                  onClick={() => setOptions((p) => ({ ...p, layoutMode: '225-sweep' }))}
                >
                  225 Sweep
                </button>
                <button
                  type="button"
                  className={`chip-btn ${isGreenVariants100TwoPage ? 'active' : ''}`}
                  onClick={() => {
                    setActivePair('green-magenta');
                    setTwoPageIdx(0);
                    setOptions((p) => ({ ...p, layoutMode: 'green-variants-100-2x' }));
                  }}
                >
                  Green 2× (18/24, 2p)
                </button>
                <button
                  type="button"
                  className={`chip-btn ${isGreenVariants100 ? 'active' : ''}`}
                  onClick={() => {
                    setActivePair('green-magenta');
                    setOptions((p) => ({ ...p, layoutMode: 'green-variants-100' }));
                  }}
                >
                  Green 100 Variants (8/14)
                </button>
                <button
                  type="button"
                  className={`chip-btn ${isGreenClassic100 ? 'active' : ''}`}
                  onClick={() => {
                    setActivePair('green-magenta');
                    setOptions((p) => ({ ...p, layoutMode: 'green-classic-100-colors' }));
                  }}
                >
                  Green 100 Classic+
                </button>
                <button
                  type="button"
                  className={`chip-btn ${isGreenDark100 ? 'active' : ''}`}
                  onClick={() => {
                    setActivePair('green-magenta');
                    setOptions((p) => ({ ...p, layoutMode: 'green-dark-100-colors' }));
                  }}
                >
                  Green 100 Dark
                </button>
                <button
                  type="button"
                  className={`chip-btn ${isGreen100 ? 'active' : ''}`}
                  onClick={() => {
                    setActivePair('green-magenta');
                    setOptions((p) => ({ ...p, layoutMode: 'green-100-colors' }));
                  }}
                >
                  Green 100 Light
                </button>
                <button
                  type="button"
                  className={`chip-btn ${isBlue100 ? 'active' : ''}`}
                  onClick={() => {
                    setActivePair('blue-yellow');
                    setOptions((p) => ({ ...p, layoutMode: 'blue-100-colors' }));
                  }}
                >
                  Blue 100 Light
                </button>
                <button
                  type="button"
                  className={`chip-btn ${options.layoutMode === '216-matrix' ? 'active' : ''}`}
                  onClick={() => setOptions((p) => ({ ...p, layoutMode: '216-matrix' }))}
                >
                  216 Matrix
                </button>
              </div>

              <label className="field-label" htmlFor="cal-word-input">
                Test Word
              </label>
              <input
                id="cal-word-input"
                type="text"
                className="studio-input"
                value={options.word}
                onChange={(e) => setOptions((p) => ({ ...p, word: e.target.value }))}
                placeholder="Test"
              />
              <p className="helper-copy">
                {isBlue100 ? (
                  <>
                    Tests <strong>100 light-blue color combinations</strong> (10 pastel/cyan/periwinkle
                    hue families × 10 white-lift lightness levels, starting at{' '}
                    <strong>Soft Periwinkle &amp; Lilac</strong> in cell <code>#01</code> and
                    getting progressively lighter). Each swatch embeds <strong>55% Depth</strong> on
                    top and <strong>80% Depth</strong> on bottom.
                  </>
                ) : isGreenVariants100TwoPage ? (
                  <>
                    Splits the exact same <strong>100 Green Color Variants</strong> across{' '}
                    <strong>2 US Letter pages</strong> (Page 1: <code>B1–B5</code>, Page 2:{' '}
                    <code>B6–B10</code>) with <strong>2× larger text</strong>. Each swatch embeds{' '}
                    <strong>18% Depth</strong> on top and <strong>24% Depth</strong> on bottom
                    (Iso 0%, Hue 0%).
                  </>
                ) : isGreenVariants100 ? (
                  <>
                    Tests <strong>100 genuinely different Green color combinations</strong> (10
                    Classic-DNA foreground palettes <code>V1–V10</code> × 10 distinct{' '}
                    <code>G=216</code> paper/outline tints <code>B1–B10</code>, no light→dark ramp;
                    cell <code>#01</code> is Classic Base). Embeds <strong>8% Depth</strong> on top
                    and <strong>14% Depth</strong> on bottom (Iso 0%, Hue 0%).
                  </>
                ) : isGreenClassic100 ? (
                  <>
                    Tests <strong>100 high-contrast Classic-DNA Green combinations</strong> built
                    around what Classic Base does right (wide Yellow-Gold → Lime → Emerald → Cyan
                    hue chaos + strong light/dark contrast) across 10 fine Green ceilings (
                    <code>G=236 → 146</code>, with exact Classic Base in cell <code>#03</code>).
                    Embeds <strong>15% Depth</strong> on top and <strong>24% Depth</strong> on
                    bottom (Iso 0%, Hue 0%).
                  </>
                ) : isGreenDark100 ? (
                  <>
                    Tests <strong>100 darker-green combinations</strong> with a progressive{' '}
                    <strong>darkness lift left → right</strong> (<code>D1</code> base →{' '}
                    <code>D10 +66% darker</code>) across 10 deep forest/jade/teal families so the
                    green camouflage matches dark Magenta stealth. Each swatch embeds{' '}
                    <strong>15% Depth</strong> on top and <strong>24% Depth</strong> on bottom
                    (Iso 0%, Hue 0% pure Magenta).
                  </>
                ) : isGreen100 ? (
                  <>
                    Tests <strong>100 light-green color combinations</strong> (<code>G1</code> starts
                    at your current <code>G=216</code> Emerald preset in cell <code>#01</code>;{' '}
                    <code>G2–G10</code> test bright <code>G=255</code> mint, lime, seafoam &amp;
                    pastel greens on white/tinted paper across 10 lightness levels). Each swatch
                    embeds <strong>15% Depth</strong> on top and <strong>24% Depth</strong> on bottom
                    (Iso 50%, Hue 50%).
                  </>
                ) : is225 ? (
                  <>
                    Each color page packs <strong>225 tests</strong>: 3 Iso-Lum Comp (0, 50, 100%)
                    × 3 Hue Stealth (0, 50, 100%) across 25 Secret Depth rows (4, 8, 12, …, 100%)
                    with exact <code>D, I, H</code> labels under every cell.
                  </>
                ) : (
                  <>
                    Each page packs 6 blocks (Red/Blue Depth 0–100% by 20%; Green Depth{' '}
                    {options.greenDepthPreset === '10-15'
                      ? '10, 11, 12, 13, 14, 15%'
                      : '5, 8, 11, 14, 17, 20%'}
                    ), each containing a 6×6 grid of Iso-Lum Comp (rows) × Hue Stealth (cols) with
                    exact <code>D, I, H</code> labels under every cell.
                  </>
                )}
              </p>
              {options.layoutMode === '216-matrix' && (
                <div className="toolbar-row" style={{ marginTop: 6 }}>
                  <span className="field-label" style={{ margin: 0 }}>
                    Green Depth:
                  </span>
                  <button
                    type="button"
                    className={`chip-btn ${options.greenDepthPreset === '5-20' ? 'active' : ''}`}
                    onClick={() => setOptions((p) => ({ ...p, greenDepthPreset: '5-20' }))}
                  >
                    5–20% (+3)
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${options.greenDepthPreset === '10-15' ? 'active' : ''}`}
                    onClick={() => setOptions((p) => ({ ...p, greenDepthPreset: '10-15' }))}
                  >
                    10–15% (+1)
                  </button>
                </div>
              )}
            </div>

            <div className="print-control-group">
              <span className="field-label">Camouflage Matrix Texture</span>
              <div className="mode-grid-3">
                {(['suits-plus', 'suits', 'binary', 'hex', 'symbols', 'custom'] as const).map(
                  (cs) => (
                    <button
                      key={cs}
                      type="button"
                      className={`mini-mode-btn ${options.texture.matrixCharset === cs ? 'active' : ''}`}
                      onClick={() =>
                        setOptions((p) => ({
                          ...p,
                          texture: { ...p.texture, matrixCharset: cs },
                        }))
                      }
                      title={
                        cs === 'suits-plus'
                          ? '♥ ♣ ♠ ♦ ﹩ 𓃟 ꩜ ∞ ֍ ✺ a G'
                          : cs === 'suits'
                          ? '♥ ♣ ♠ ♦ ﹩ 𓃟'
                          : undefined
                      }
                    >
                      {cs === 'suits-plus'
                        ? 'Suits+'
                        : cs === 'suits'
                        ? 'Suits'
                        : cs === 'binary'
                        ? '0 / 1'
                        : cs === 'hex'
                        ? 'Hex'
                        : cs === 'symbols'
                        ? 'Cipher'
                        : 'Custom'}
                    </button>
                  )
                )}
              </div>
              {options.texture.matrixCharset === 'custom' && (
                <input
                  type="text"
                  className="studio-input"
                  style={{
                    marginTop: 6,
                    fontFamily:
                      '"Apple Symbols", "Noto Sans Symbols 2", "Noto Sans Cham", "Noto Sans Armenian", "Noto Sans Egyptian Hieroglyphs", "Segoe UI Symbol", "JetBrains Mono", sans-serif',
                  }}
                  value={options.texture.matrixCustomChars}
                  onChange={(e) =>
                    setOptions((p) => ({
                      ...p,
                      texture: { ...p.texture, matrixCustomChars: e.target.value },
                    }))
                  }
                  placeholder="♥♣♠♦﹩𓃟꩜∞֍✺aG"
                />
              )}

              <div className="dual-sliders" style={{ marginTop: 8 }}>
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Mosaic Density</span>
                    <SliderValueInput
                      value={options.texture.density}
                      min={0.2}
                      max={1.0}
                      step={0.01}
                      displayScale={100}
                      decimals={0}
                      unit="%"
                      ariaLabel="Mosaic Density percentage"
                      onChange={(v) =>
                        setOptions((p) => ({
                          ...p,
                          texture: { ...p.texture, density: v },
                        }))
                      }
                    />
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.0}
                    step={0.01}
                    value={options.texture.density}
                    onChange={(e) =>
                      setOptions((p) => ({
                        ...p,
                        texture: { ...p.texture, density: Number(e.target.value) },
                      }))
                    }
                  />
                </div>
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Edge Disruption</span>
                    <SliderValueInput
                      value={options.edgeDisruption}
                      min={0}
                      max={0.6}
                      step={0.01}
                      displayScale={100}
                      decimals={0}
                      unit="%"
                      ariaLabel="Edge Disruption percentage"
                      onChange={(v) => setOptions((p) => ({ ...p, edgeDisruption: v }))}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.6}
                    step={0.01}
                    value={options.edgeDisruption}
                    onChange={(e) =>
                      setOptions((p) => ({ ...p, edgeDisruption: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>
            </div>

            {!isSingleColor100 && (
              <div className="print-control-group">
                <span className="field-label">Per-Page Color Palettes</span>
                {(
                  [
                    { key: 'red', pairId: 'red-cyan', label: 'Red Page', color: '#ff3b3b' },
                    { key: 'green', pairId: 'green-magenta', label: 'Green Page', color: '#00e68a' },
                    { key: 'blue', pairId: 'blue-yellow', label: 'Blue Page', color: '#3b7bff' },
                  ] as const
                ).map(({ key, pairId, label, color }) => (
                  <div className="field-row" key={key} style={{ marginTop: 4 }}>
                    <label
                      className="field-label"
                      style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}
                    >
                      <span className="zone-dot" style={{ backgroundColor: color }} />
                      {label}
                    </label>
                    <select
                      className="studio-select"
                      value={options.palettes[key]}
                      onChange={(e) =>
                        setOptions((p) => ({
                          ...p,
                          palettes: { ...p.palettes, [key]: e.target.value },
                        }))
                      }
                    >
                      {CHROMATIC_PAIRS[pairId].palettes.map((pal) => (
                        <option key={pal.id} value={pal.id}>
                          {pal.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}

            <div className="print-control-group">
              <span className="field-label">Print Calibration &amp; Resolution</span>
              <div className="toolbar-row">
                <button
                  type="button"
                  className={`chip-btn ${options.cmykPrintBoost ? 'active' : ''}`}
                  onClick={() => setOptions((p) => ({ ...p, cmykPrintBoost: !p.cmykPrintBoost }))}
                  title="Matches the Print modal's CMYK Print Ink Boost toggle (turn OFF for raw unboosted 0–100% steps)"
                >
                  <Sparkles size={11} /> Print Ink Boost ({options.cmykPrintBoost ? 'ON' : 'OFF'})
                </button>
                {([150, 300] as const).map((ppiVal) => (
                  <button
                    key={ppiVal}
                    type="button"
                    className={`chip-btn ${options.ppi === ppiVal ? 'active' : ''}`}
                    onClick={() => setOptions((p) => ({ ...p, ppi: ppiVal }))}
                  >
                    {ppiVal} PPI{ppiVal === 300 ? ' ★' : ''}
                  </button>
                ))}
              </div>
              <p className="helper-copy" style={{ marginTop: 4 }}>
                {options.cmykPrintBoost
                  ? 'ON matches the Print modal default (CMYK safe floors + contrast boost). Turn OFF for raw unboosted depth steps.'
                  : is225
                  ? 'OFF tests exact raw 4%, 8%, 12%, …, 100% depth steps without CMYK print boost.'
                  : 'OFF tests exact raw depth steps without CMYK print boost.'}
              </p>
            </div>

            {statusMsg && (
              <div className="print-status-good">
                <Check size={14} style={{ flexShrink: 0 }} />
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && <p className="error-copy">{errorMsg}</p>}
          </div>
        </div>

        <div className="print-modal-footer">
          {isGreenVariants100TwoPage ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={isExporting}
              onClick={() =>
                runAction(async () => {
                  const res = await exportCalibrationPagePNG('green-magenta', options, twoPageIdx);
                  return `Exported ${res.filename} (${res.widthPx}×${res.heightPx} px @ ${options.ppi} PPI)`;
                })
              }
            >
              <Download size={13} /> Download Page {twoPageIdx + 1} PNG
            </button>
          ) : !isSingleColor100 ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={isExporting}
              onClick={() =>
                runAction(async () => {
                  const res = await exportCalibrationPagePNG(activePair, options);
                  return `Exported ${res.filename} (${res.widthPx}×${res.heightPx} px @ ${options.ppi} PPI)`;
                })
              }
            >
              <Download size={13} /> Download {activeTabMeta.short} PNG
            </button>
          ) : (
            <div />
          )}

          <div className="print-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={isExporting}
              onClick={() =>
                runAction(async () => {
                  await printAllThreeCalibrationPages(options);
                  return isBlue100
                    ? 'Opened Blue 100 Light-Color print sheet — ready to print or Save as PDF!'
                    : isGreenVariants100TwoPage
                    ? 'Opened 2-page Green 100 Variants (18%/24%, 2× text) print sheet — ready to print or Save as PDF!'
                    : isGreenVariants100
                    ? 'Opened Green 100 Color Variants (8%/14%) print sheet — ready to print or Save as PDF!'
                    : isGreenClassic100
                    ? 'Opened Green 100 Classic-DNA print sheet — ready to print or Save as PDF!'
                    : isGreenDark100
                    ? 'Opened Green 100 Darker-Green print sheet — ready to print or Save as PDF!'
                    : isGreen100
                    ? 'Opened Green 100 Light-Color print sheet — ready to print or Save as PDF!'
                    : 'Opened 3-page print sheet (Red, Green, Blue) — ready to print or Save as PDF!';
                })
              }
            >
              <Printer size={13} />{' '}
              {isGreenVariants100TwoPage
                ? 'Print Both Pages / PDF'
                : isSingleColor100
                ? 'Print Page / PDF'
                : 'Print All 3 Pages / PDF'}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isExporting}
              onClick={() =>
                runAction(async () => {
                  if (isGreenVariants100TwoPage) {
                    const files = await exportAllCalibrationPNGs(options);
                    return `Exported both Green 2× PNG pages (${files.length} files @ ${options.ppi} PPI)`;
                  }
                  if (isSingleColor100) {
                    const res = await exportCalibrationPagePNG(effectivePair, options);
                    return `Exported ${res.filename} (${res.widthPx}×${res.heightPx} px @ ${options.ppi} PPI)`;
                  }
                  const files = await exportAllCalibrationPNGs(options);
                  return `Exported all 3 PNG pages (${files.length} files @ ${options.ppi} PPI)`;
                })
              }
            >
              {isExporting ? (
                <>
                  <Loader2 size={14} className="spin-icon" />
                  <span>Rendering…</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>
                    {isBlue100
                      ? 'Download Blue 100 PNG'
                      : isGreenVariants100TwoPage
                      ? 'Download Both Pages (PNG)'
                      : isGreenVariants100
                      ? 'Download Green 100 Variants PNG'
                      : isGreenClassic100
                      ? 'Download Green Classic+ 100 PNG'
                      : isGreenDark100
                      ? 'Download Green Dark 100 PNG'
                      : isGreen100
                      ? 'Download Green 100 PNG'
                      : 'Download All 3 PNGs (R + G + B)'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
