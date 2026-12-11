import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Loader2,
  Printer,
  RotateCcw,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import {
  computePrintLayout,
  DEFAULT_PRINT_SETTINGS,
  formatUnitValue,
  inchesToUnit,
  PPI_PRESETS,
  PRINT_PAPER_PRESETS,
  PrintBackgroundMode,
  PrintExportSettings,
  PrintFitMode,
  PrintOrientation,
  PrintUnit,
  unitToInches,
} from '../engine/printExporter';
import { SliderValueInput } from './SliderValueInput';

interface PrintExportModalProps {
  open: boolean;
  onClose: () => void;
  previewCanvas: HTMLCanvasElement | null;
  artworkSizeIn?: { width: number; height: number } | null;
  projectLabel: string;
  settings: PrintExportSettings;
  onChangeSettings: React.Dispatch<React.SetStateAction<PrintExportSettings>>;
  onExportPrintPNG: (
    settings: PrintExportSettings
  ) => Promise<{ widthPx: number; heightPx: number; filename: string }>;
}

export const PrintExportModal: React.FC<PrintExportModalProps> = ({
  open,
  onClose,
  previewCanvas,
  artworkSizeIn,
  projectLabel,
  settings,
  onChangeSettings,
  onExportPrintPNG,
}) => {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Local text drafts so users can type decimals smoothly without cursor jumps
  const [widthDraft, setWidthDraft] = useState(() =>
    formatUnitValue(settings.widthIn, settings.unit)
  );
  const [heightDraft, setHeightDraft] = useState(() =>
    formatUnitValue(settings.heightIn, settings.unit)
  );

  // Keep string inputs synced whenever unit / preset / orientation / external settings update
  useEffect(() => {
    setWidthDraft(formatUnitValue(settings.widthIn, settings.unit));
    setHeightDraft(formatUnitValue(settings.heightIn, settings.unit));
  }, [settings.widthIn, settings.heightIn, settings.unit, open]);

  // Clear transient status when reopening
  useEffect(() => {
    if (open) {
      setExportStatus(null);
      setExportError(null);
    }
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

  const artworkAspect = useMemo(() => {
    if (!previewCanvas || previewCanvas.height === 0) return 0.7;
    return previewCanvas.width / previewCanvas.height;
  }, [previewCanvas]);

  const layout = useMemo(
    () => computePrintLayout(settings, artworkAspect, artworkSizeIn),
    [settings, artworkAspect, artworkSizeIn]
  );

  // Draw live WYSIWYG physical paper sheet preview
  useEffect(() => {
    if (!open) return;
    const c = previewRef.current;
    if (!c) return;

    const maxBoxW = 300;
    const maxBoxH = 380;
    const pageAspect = layout.pageWidthIn / Math.max(0.01, layout.pageHeightIn);

    let cssW = maxBoxW;
    let cssH = cssW / pageAspect;
    if (cssH > maxBoxH) {
      cssH = maxBoxH;
      cssW = cssH * pageAspect;
    }

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.max(60, Math.round(cssW * dpr));
    c.height = Math.max(60, Math.round(cssH * dpr));
    c.style.width = `${Math.round(cssW)}px`;
    c.style.height = `${Math.round(cssH)}px`;

    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Paper surface (White paper or Transparency checkerboard)
    if (settings.background === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cssW, cssH);
    } else {
      const sq = 10;
      for (let y = 0; y < cssH; y += sq) {
        for (let x = 0; x < cssW; x += sq) {
          ctx.fillStyle = (Math.floor(x / sq) + Math.floor(y / sq)) % 2 === 0 ? '#2b2f3c' : '#1d202b';
          ctx.fillRect(x, y, sq, sq);
        }
      }
    }

    const sx = cssW / layout.pageWidthPx;
    const sy = cssH / layout.pageHeightPx;

    const px = layout.printableX * sx;
    const py = layout.printableY * sy;
    const pw = layout.printableW * sx;
    const ph = layout.printableH * sy;
    const dx = layout.drawX * sx;
    const dy = layout.drawY * sy;
    const dw = layout.drawW * sx;
    const dh = layout.drawH * sy;

    // 2. Clipped live artwork preview
    if (previewCanvas) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(previewCanvas, dx, dy, dw, dh);
      ctx.restore();
    }

    // 3. Subtle printable margin guide (if margin > 0)
    if (layout.marginPx > 0) {
      ctx.save();
      ctx.strokeStyle =
        settings.background === 'white' ? 'rgba(0, 140, 220, 0.35)' : 'rgba(0, 229, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(px + 0.5, py + 0.5, Math.max(1, pw - 1), Math.max(1, ph - 1));
      ctx.restore();
    }

    // 4. Optional hairline crop/trim marks preview
    if (settings.cropMarks && layout.marginPx >= Math.round(settings.ppi * 0.08)) {
      const x0 = Math.max(px, dx);
      const y0 = Math.max(py, dy);
      const x1 = Math.min(px + pw, dx + dw);
      const y1 = Math.min(py + ph, dy + dh);
      const gap = Math.max(2, layout.marginPx * sx * 0.18);
      const len = Math.max(5, Math.min(layout.marginPx * sx - gap - 1, 12));

      if (len >= 3) {
        ctx.save();
        ctx.strokeStyle = settings.background === 'white' ? '#444444' : '#e2e8f0';
        ctx.lineWidth = 1;
        const corners: [number, number, number, number][] = [
          [x0, y0, -1, -1],
          [x1, y0, 1, -1],
          [x0, y1, -1, 1],
          [x1, y1, 1, 1],
        ];
        for (const [cx, cy, dirX, dirY] of corners) {
          ctx.beginPath();
          ctx.moveTo(cx + dirX * gap, cy);
          ctx.lineTo(cx + dirX * (gap + len), cy);
          ctx.moveTo(cx, cy + dirY * gap);
          ctx.lineTo(cx, cy + dirY * (gap + len));
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [open, previewCanvas, settings, layout]);

  if (!open) return null;

  const handleSelectPreset = (presetId: string) => {
    if (presetId === 'custom') {
      onChangeSettings((prev) => ({ ...prev, presetId: 'custom' }));
      return;
    }
    const preset = PRINT_PAPER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeSettings((prev) => {
      const isLand = prev.orientation === 'landscape';
      const nextW = isLand
        ? Math.max(preset.widthIn, preset.heightIn)
        : Math.min(preset.widthIn, preset.heightIn);
      const nextH = isLand
        ? Math.min(preset.widthIn, preset.heightIn)
        : Math.max(preset.widthIn, preset.heightIn);
      return {
        ...prev,
        presetId: preset.id,
        widthIn: nextW,
        heightIn: nextH,
      };
    });
  };

  const handleOrientation = (nextOrient: PrintOrientation) => {
    onChangeSettings((prev) => {
      if (nextOrient === prev.orientation) return prev;
      return {
        ...prev,
        orientation: nextOrient,
        widthIn: prev.heightIn,
        heightIn: prev.widthIn,
      };
    });
  };

  const handleCommitDim = (axis: 'width' | 'height', raw: string) => {
    if (axis === 'width') setWidthDraft(raw);
    else setHeightDraft(raw);
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    onChangeSettings((prev) => {
      const inches = Math.max(0.5, Math.min(60, unitToInches(parsed, prev.unit)));
      const nextW = axis === 'width' ? inches : prev.widthIn;
      const nextH = axis === 'height' ? inches : prev.heightIn;
      return {
        ...prev,
        presetId: 'custom',
        widthIn: nextW,
        heightIn: nextH,
        orientation: nextW > nextH ? 'landscape' : 'portrait',
      };
    });
  };

  const handleDoExport = async () => {
    setIsExporting(true);
    setExportError(null);
    setExportStatus(null);
    // Let React paint the spinner before heavy synchronous canvas rendering begins
    await new Promise((r) => window.setTimeout(r, 35));
    try {
      const res = await onExportPrintPNG(settings);
      setExportStatus(`Exported ${res.filename} (${res.widthPx}×${res.heightPx} px @ ${settings.ppi} PPI)`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Print PNG export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const isDefaultLetter300 =
    settings.presetId === 'us-letter' &&
    settings.orientation === 'portrait' &&
    settings.ppi === 300 &&
    settings.fitMode === 'actual';

  return (
    <div
      className="print-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Print Size & PPI PNG Export"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isExporting) onClose();
      }}
    >
      <div className="print-modal-card">
        {/* HEADER */}
        <div className="print-modal-header">
          <div className="print-modal-title-group">
            <div className="print-modal-icon">
              <Printer size={16} />
            </div>
            <div>
              <h2 className="print-modal-title">Print Setup &amp; PNG Export</h2>
              <p className="print-modal-sub">
                {projectLabel} • Renders at native print resolution with embedded PNG PPI metadata
              </p>
            </div>
          </div>
          <button
            type="button"
            className="layer-icon-btn"
            style={{ padding: 6 }}
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close print dialog"
          >
            <X size={16} />
          </button>
        </div>

        {/* BODY: 2-COLUMN PREVIEW + CONTROLS */}
        <div className="print-modal-body">
          {/* LEFT: LIVE PAPER SHEET PREVIEW */}
          <div className="print-preview-pane">
            <div className="print-preview-stage">
              <div className="print-sheet-shadow">
                <canvas ref={previewRef} className="print-preview-canvas" />
              </div>
              <div className="print-sheet-caption">
                <span>
                  {formatUnitValue(layout.pageWidthIn, settings.unit)} ×{' '}
                  {formatUnitValue(layout.pageHeightIn, settings.unit)} {settings.unit}
                </span>
                <span className="tri-sep">•</span>
                <span>{settings.orientation === 'portrait' ? 'Portrait' : 'Landscape'}</span>
                <span className="tri-sep">•</span>
                <span>{settings.ppi} PPI</span>
              </div>
            </div>

            <div className="print-specs-grid">
              <div className="print-spec-cell">
                <span className="print-spec-label">Output PNG Pixels</span>
                <span className="print-spec-val">
                  {layout.pageWidthPx.toLocaleString()} × {layout.pageHeightPx.toLocaleString()} px
                </span>
              </div>
              <div className="print-spec-cell">
                <span className="print-spec-label">Physical Paper</span>
                <span className="print-spec-val">
                  {layout.pageWidthIn.toFixed(2).replace(/\.00$/, '')} ×{' '}
                  {layout.pageHeightIn.toFixed(2).replace(/\.00$/, '')} in{' '}
                  <span className="print-spec-muted">
                    ({Math.round(layout.pageWidthIn * 25.4)}×{Math.round(layout.pageHeightIn * 25.4)} mm)
                  </span>
                </span>
              </div>
              <div className="print-spec-cell">
                <span className="print-spec-label">
                  {settings.fitMode === 'actual' ? 'Canvas Print Size (1:1)' : 'Artwork Print Size'}
                </span>
                <span className="print-spec-val">
                  {formatUnitValue(layout.artWidthIn, settings.unit)} ×{' '}
                  {formatUnitValue(layout.artHeightIn, settings.unit)} {settings.unit}
                </span>
              </div>
              <div className="print-spec-cell">
                <span className="print-spec-label">File Density</span>
                <span className="print-spec-val">
                  {settings.ppi} PPI{' '}
                  <span className="print-spec-muted">({layout.megapixels.toFixed(1)} MP)</span>
                </span>
              </div>
            </div>

            {settings.fitMode === 'actual' && layout.exceedsPrintable && (
              <div className="print-notice-warn">
                Canvas artwork ({formatUnitValue(layout.artWidthIn, settings.unit)} ×{' '}
                {formatUnitValue(layout.artHeightIn, settings.unit)} {settings.unit}) exceeds the
                printable paper area and will clip at the margins. Switch to{' '}
                <strong>Fit Paper</strong>, reduce margins, or choose a larger paper size.
              </div>
            )}

            {layout.isLargeRender && (
              <div className="print-notice-warn">
                Large print canvas ({layout.megapixels.toFixed(1)} MP) — rendering may take a few
                extra seconds.
              </div>
            )}
          </div>

          {/* RIGHT: SIZE, PPI & LAYOUT CONTROLS */}
          <div className="print-controls-pane">
            {/* PAPER PRESET */}
            <div className="print-control-group">
              <div className="print-group-head">
                <label className="field-label" htmlFor="print-paper-preset">
                  Paper Size
                </label>
                {!isDefaultLetter300 && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => onChangeSettings({ ...DEFAULT_PRINT_SETTINGS })}
                  >
                    US Letter 300 PPI
                  </button>
                )}
              </div>
              <select
                id="print-paper-preset"
                className="studio-select"
                value={settings.presetId}
                onChange={(e) => handleSelectPreset(e.target.value)}
              >
                {(['US Standard', 'Photo & Card', 'ISO Metric'] as const).map((cat) => (
                  <optgroup key={cat} label={cat}>
                    {PRINT_PAPER_PRESETS.filter((p) => p.category === cat).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} — {p.dimsNote}
                      </option>
                    ))}
                  </optgroup>
                ))}
                <option value="custom">Custom Size</option>
              </select>
            </div>

            {/* WIDTH / HEIGHT + UNITS + ORIENTATION */}
            <div className="print-control-group">
              <div className="print-inline-row">
                <div className="print-dim-field">
                  <label className="field-label" htmlFor="print-width-input">
                    Width ({settings.unit})
                  </label>
                  <input
                    id="print-width-input"
                    type="number"
                    step={settings.unit === 'mm' ? 1 : 0.1}
                    min={settings.unit === 'mm' ? 15 : 0.5}
                    max={settings.unit === 'mm' ? 1500 : 60}
                    className="studio-input mono-input"
                    value={widthDraft}
                    onChange={(e) => handleCommitDim('width', e.target.value)}
                  />
                </div>
                <div className="print-dim-field">
                  <label className="field-label" htmlFor="print-height-input">
                    Height ({settings.unit})
                  </label>
                  <input
                    id="print-height-input"
                    type="number"
                    step={settings.unit === 'mm' ? 1 : 0.1}
                    min={settings.unit === 'mm' ? 15 : 0.5}
                    max={settings.unit === 'mm' ? 1500 : 60}
                    className="studio-input mono-input"
                    value={heightDraft}
                    onChange={(e) => handleCommitDim('height', e.target.value)}
                  />
                </div>
                <div className="print-unit-field">
                  <span className="field-label">Unit</span>
                  <div className="mode-grid-3">
                    {(['in', 'mm', 'cm'] as PrintUnit[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        className={`mini-mode-btn ${settings.unit === u ? 'active' : ''}`}
                        onClick={() => onChangeSettings((prev) => ({ ...prev, unit: u }))}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="toolbar-row" style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className={`chip-btn ${settings.orientation === 'portrait' ? 'active' : ''}`}
                  onClick={() => handleOrientation('portrait')}
                >
                  Portrait
                </button>
                <button
                  type="button"
                  className={`chip-btn ${settings.orientation === 'landscape' ? 'active' : ''}`}
                  onClick={() => handleOrientation('landscape')}
                >
                  Landscape
                </button>
              </div>
            </div>

            {/* RESOLUTION (PPI / DPI) */}
            <div className="print-control-group">
              <div className="print-group-head">
                <label className="field-label" htmlFor="print-ppi-input">
                  Print Resolution (PPI / DPI)
                </label>
                <SliderValueInput
                  id="print-ppi-input"
                  value={settings.ppi}
                  min={72}
                  max={600}
                  inputMin={36}
                  inputMax={1200}
                  step={1}
                  decimals={0}
                  unit="PPI"
                  ariaLabel="Print resolution in PPI"
                  onChange={(v) => onChangeSettings((prev) => ({ ...prev, ppi: Math.round(v) }))}
                />
              </div>

              <input
                type="range"
                min={72}
                max={600}
                step={1}
                value={Math.min(600, Math.max(72, settings.ppi))}
                onChange={(e) =>
                  onChangeSettings((prev) => ({ ...prev, ppi: Number(e.target.value) }))
                }
              />

              <div className="mode-grid-4">
                {PPI_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`mini-mode-btn ${settings.ppi === p ? 'active' : ''}`}
                    onClick={() => onChangeSettings((prev) => ({ ...prev, ppi: p }))}
                  >
                    {p} PPI{p === 300 ? ' ★' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* ARTWORK PLACEMENT & MARGINS */}
            <div className="print-control-group">
              <span className="field-label">Artwork Placement on Paper</span>
              <div className="mode-grid-4">
                {(
                  [
                    { id: 'actual', label: 'Actual (1:1)' },
                    { id: 'fit', label: 'Fit Paper' },
                    { id: 'fill', label: 'Fill / Bleed' },
                    { id: 'stretch', label: 'Stretch' },
                  ] as { id: PrintFitMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`mini-mode-btn ${settings.fitMode === m.id ? 'active' : ''}`}
                    onClick={() => onChangeSettings((prev) => ({ ...prev, fitMode: m.id }))}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {settings.fitMode === 'actual' && artworkSizeIn && (
                <p className="helper-copy" style={{ marginTop: 4 }}>
                  Prints your canvas at its exact physical artwork size (
                  {formatUnitValue(artworkSizeIn.width, settings.unit)} ×{' '}
                  {formatUnitValue(artworkSizeIn.height, settings.unit)} {settings.unit}) centered
                  on the paper — independent of paper size.
                </p>
              )}

              <div className="slider-row" style={{ marginTop: 8 }}>
                <div className="slider-meta">
                  <span>Page Margin</span>
                  <SliderValueInput
                    value={settings.marginIn}
                    min={0}
                    max={1.0}
                    step={0.05}
                    toDisplay={(rawIn) => inchesToUnit(rawIn, settings.unit)}
                    fromDisplay={(disp) => unitToInches(disp, settings.unit)}
                    decimals={settings.unit === 'mm' ? 1 : 2}
                    unit={settings.unit}
                    ariaLabel={`Page margin in ${settings.unit}`}
                    onChange={(v) => onChangeSettings((prev) => ({ ...prev, marginIn: v }))}
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.0}
                  step={0.05}
                  value={settings.marginIn}
                  onChange={(e) =>
                    onChangeSettings((prev) => ({ ...prev, marginIn: Number(e.target.value) }))
                  }
                />
                <div className="toolbar-row" style={{ marginTop: 3 }}>
                  {[
                    { val: 0, label: 'Borderless' },
                    { val: 0.25, label: `0.25" (${Math.round(inchesToUnit(0.25, 'mm'))}mm)` },
                    { val: 0.5, label: '0.5"' },
                  ].map((m) => (
                    <button
                      key={m.val}
                      type="button"
                      className={`chip-btn ${Math.abs(settings.marginIn - m.val) < 0.01 ? 'active' : ''}`}
                      onClick={() => onChangeSettings((prev) => ({ ...prev, marginIn: m.val }))}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* PAPER BACKGROUND & PRINT OPTIONS */}
            <div className="print-control-group">
              <span className="field-label">Paper &amp; Optical Print Calibration</span>
              <div className="toolbar-row">
                {(
                  [
                    { id: 'white', label: 'White Paper' },
                    { id: 'transparent', label: 'Transparent PNG' },
                  ] as { id: PrintBackgroundMode; label: string }[]
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    className={`chip-btn ${settings.background === bg.id ? 'active' : ''}`}
                    onClick={() => onChangeSettings((prev) => ({ ...prev, background: bg.id }))}
                  >
                    {bg.label}
                  </button>
                ))}
                <button
                  type="button"
                  className={`chip-btn ${settings.cropMarks ? 'active' : ''}`}
                  disabled={settings.marginIn < 0.08}
                  title={
                    settings.marginIn < 0.08
                      ? 'Add at least 0.1" margin to enable crop marks'
                      : 'Draw hairline corner trim marks around the artwork'
                  }
                  onClick={() =>
                    onChangeSettings((prev) => ({ ...prev, cropMarks: !prev.cropMarks }))
                  }
                >
                  <Scissors size={11} /> Crop Marks
                </button>
                <button
                  type="button"
                  className={`chip-btn ${settings.cmykPrintBoost ? 'active' : ''}`}
                  title="Calibrate ink contrast for physical CMYK inkjet/laser printing under color lenses"
                  onClick={() =>
                    onChangeSettings((prev) => ({
                      ...prev,
                      cmykPrintBoost: !prev.cmykPrintBoost,
                    }))
                  }
                >
                  <Sparkles size={11} /> Print Ink Boost
                </button>
              </div>
            </div>

            {exportStatus && (
              <div className="print-status-good">
                <Check size={14} style={{ flexShrink: 0 }} />
                <span>{exportStatus}</span>
              </div>
            )}
            {exportError && <p className="error-copy">{exportError}</p>}
          </div>
        </div>

        {/* FOOTER */}
        <div className="print-modal-footer">
          <button
            type="button"
            className="btn-secondary"
            disabled={isExporting}
            onClick={() => onChangeSettings({ ...DEFAULT_PRINT_SETTINGS })}
            title="Reset to American Letter (8.5 × 11 in) at 300 PPI"
          >
            <RotateCcw size={13} /> Reset Default
          </button>

          <div className="print-footer-actions">
            <button
              type="button"
              className="btn-secondary"
              disabled={isExporting}
              onClick={onClose}
            >
              Close
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={isExporting}
              onClick={handleDoExport}
            >
              {isExporting ? (
                <>
                  <Loader2 size={14} className="spin-icon" />
                  <span>Rendering {layout.pageWidthPx}×{layout.pageHeightPx} PNG…</span>
                </>
              ) : (
                <>
                  <Download size={14} />
                  <span>
                    Export Print PNG ({layout.pageWidthPx}×{layout.pageHeightPx})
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
