import { h, Fragment, useEffect, useMemo, useRef, useState } from '../core/reactive.js';
import { Check, Download, Loader2, Printer, RotateCcw, Scissors, Sparkles, X, } from '../core/icons.js';
import { computePrintLayout, DEFAULT_PRINT_SETTINGS, formatUnitValue, inchesToUnit, PPI_PRESETS, PRINT_PAPER_PRESETS, unitToInches, } from '../engine/printExporter.js';
import { SliderValueInput } from './SliderValueInput.js';
export const PrintExportModal = ({ open, onClose, previewCanvas, artworkSizeIn, projectLabel, settings, onChangeSettings, onExportPrintPNG, }) => {
    const previewRef = useRef(null);
    const [isExporting, setIsExporting] = useState(false);
    const [exportStatus, setExportStatus] = useState(null);
    const [exportError, setExportError] = useState(null);
    // Local text drafts so users can type decimals smoothly without cursor jumps
    const [widthDraft, setWidthDraft] = useState(() => formatUnitValue(settings.widthIn, settings.unit));
    const [heightDraft, setHeightDraft] = useState(() => formatUnitValue(settings.heightIn, settings.unit));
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
        if (!open)
            return;
        const onKey = (e) => {
            if (e.defaultPrevented)
                return;
            if (e.key === 'Escape' && !isExporting)
                onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, isExporting, onClose]);
    const artworkAspect = useMemo(() => {
        if (!previewCanvas || previewCanvas.height === 0)
            return 0.7;
        return previewCanvas.width / previewCanvas.height;
    }, [previewCanvas]);
    const layout = useMemo(() => computePrintLayout(settings, artworkAspect, artworkSizeIn), [settings, artworkAspect, artworkSizeIn]);
    // Draw live WYSIWYG physical paper sheet preview
    useEffect(() => {
        if (!open)
            return;
        const c = previewRef.current;
        if (!c)
            return;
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
        const ctx = c.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        // 1. Paper surface (White paper or Transparency checkerboard)
        if (settings.background === 'white') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, cssW, cssH);
        }
        else {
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
                const corners = [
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
    if (!open)
        return null;
    const handleSelectPreset = (presetId) => {
        if (presetId === 'custom') {
            onChangeSettings((prev) => ({ ...prev, presetId: 'custom' }));
            return;
        }
        const preset = PRINT_PAPER_PRESETS.find((p) => p.id === presetId);
        if (!preset)
            return;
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
    const handleOrientation = (nextOrient) => {
        onChangeSettings((prev) => {
            if (nextOrient === prev.orientation)
                return prev;
            return {
                ...prev,
                orientation: nextOrient,
                widthIn: prev.heightIn,
                heightIn: prev.widthIn,
            };
        });
    };
    const handleCommitDim = (axis, raw) => {
        if (axis === 'width')
            setWidthDraft(raw);
        else
            setHeightDraft(raw);
        const parsed = parseFloat(raw);
        if (!Number.isFinite(parsed) || parsed <= 0)
            return;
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
        }
        catch (err) {
            setExportError(err instanceof Error ? err.message : 'Print PNG export failed.');
        }
        finally {
            setIsExporting(false);
        }
    };
    const isDefaultLetter300 = settings.presetId === 'us-letter' &&
        settings.orientation === 'portrait' &&
        settings.ppi === 300 &&
        settings.fitMode === 'actual';
    return (h("div", { className: "fixed inset-0 z-[120] bg-[#06070b]/80 backdrop-blur-md flex items-center justify-center p-5", role: "dialog", "aria-modal": "true", "aria-label": "Print Size & PPI PNG Export", onMouseDown: (e) => {
            if (e.target === e.currentTarget && !isExporting)
                onClose();
        } },
        h("div", { className: "w-full max-w-[860px] max-h-[calc(100vh-40px)] flex flex-col bg-surface border border-white/[0.16] rounded-[14px] shadow-[0_28px_80px_rgba(0,0,0,0.78)] overflow-hidden" },
            h("div", { className: "flex items-center justify-between gap-3 px-[18px] py-3.5 border-b border-white/[0.08] bg-white/[0.02]" },
                h("div", { className: "flex items-center gap-[11px]" },
                    h("div", { className: "w-[34px] h-[34px] rounded-[9px] bg-[var(--pair-a-soft)] border border-[var(--pair-a-border)] text-white inline-flex items-center justify-center shrink-0" },
                        h(Printer, { size: 16 })),
                    h("div", null,
                        h("h2", { className: "m-0 font-display text-[15px] font-bold text-ink" }, "Print Setup & PNG Export"),
                        h("p", { className: "mt-0.5 mb-0 text-[11px] text-ink-muted" },
                            projectLabel,
                            " \u2022 Renders at native print resolution with embedded PNG PPI metadata"))),
                h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", style: { padding: 6 }, disabled: isExporting, onClick: onClose, "aria-label": "Close print dialog" },
                    h(X, { size: 16 }))),
            h("div", { className: "grid grid-cols-[350px_1fr] max-[980px]:grid-cols-1 gap-0 overflow-y-auto min-h-0 flex-1" },
                h("div", { className: "print-preview-pane p-[18px] border-r border-white/[0.08] max-[980px]:border-r-0 max-[980px]:border-b flex flex-col gap-3.5" },
                    h("div", { className: "flex-1 min-h-[280px] flex flex-col items-center justify-center gap-3" },
                        h("div", { className: "p-0 rounded-[3px] shadow-[0_18px_44px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.14)] leading-none" },
                            h("canvas", { ref: previewRef, className: "block rounded-[2px]" })),
                        h("div", { className: "inline-flex items-center gap-[7px] px-[11px] py-1 rounded-full bg-[#0f1118]/90 border border-white/[0.08] font-mono text-[11px] text-ink-secondary" },
                            h("span", null,
                                formatUnitValue(layout.pageWidthIn, settings.unit),
                                " \u00D7",
                                ' ',
                                formatUnitValue(layout.pageHeightIn, settings.unit),
                                " ",
                                settings.unit),
                            h("span", { className: "text-ink-muted font-normal" }, "\u2022"),
                            h("span", null, settings.orientation === 'portrait' ? 'Portrait' : 'Landscape'),
                            h("span", { className: "text-ink-muted font-normal" }, "\u2022"),
                            h("span", null,
                                settings.ppi,
                                " PPI"))),
                    h("div", { className: "grid grid-cols-2 gap-[7px]" },
                        h("div", { className: "bg-card border border-white/[0.08] rounded-[8px] px-[9px] py-[7px] flex flex-col gap-0.5" },
                            h("span", { className: "text-[9.5px] font-semibold uppercase tracking-[0.04em] text-ink-muted" }, "Output PNG Pixels"),
                            h("span", { className: "font-mono text-[11.5px] font-semibold text-ink" },
                                layout.pageWidthPx.toLocaleString(),
                                " \u00D7 ",
                                layout.pageHeightPx.toLocaleString(),
                                " px")),
                        h("div", { className: "bg-card border border-white/[0.08] rounded-[8px] px-[9px] py-[7px] flex flex-col gap-0.5" },
                            h("span", { className: "text-[9.5px] font-semibold uppercase tracking-[0.04em] text-ink-muted" }, "Physical Paper"),
                            h("span", { className: "font-mono text-[11.5px] font-semibold text-ink" },
                                layout.pageWidthIn.toFixed(2).replace(/\.00$/, ''),
                                " \u00D7",
                                ' ',
                                layout.pageHeightIn.toFixed(2).replace(/\.00$/, ''),
                                " in",
                                ' ',
                                h("span", { className: "text-ink-muted font-medium text-[10.5px]" },
                                    "(",
                                    Math.round(layout.pageWidthIn * 25.4),
                                    "\u00D7",
                                    Math.round(layout.pageHeightIn * 25.4),
                                    " mm)"))),
                        h("div", { className: "bg-card border border-white/[0.08] rounded-[8px] px-[9px] py-[7px] flex flex-col gap-0.5" },
                            h("span", { className: "text-[9.5px] font-semibold uppercase tracking-[0.04em] text-ink-muted" }, settings.fitMode === 'actual' ? 'Canvas Print Size (1:1)' : 'Artwork Print Size'),
                            h("span", { className: "font-mono text-[11.5px] font-semibold text-ink" },
                                formatUnitValue(layout.artWidthIn, settings.unit),
                                " \u00D7",
                                ' ',
                                formatUnitValue(layout.artHeightIn, settings.unit),
                                " ",
                                settings.unit)),
                        h("div", { className: "bg-card border border-white/[0.08] rounded-[8px] px-[9px] py-[7px] flex flex-col gap-0.5" },
                            h("span", { className: "text-[9.5px] font-semibold uppercase tracking-[0.04em] text-ink-muted" }, "File Density"),
                            h("span", { className: "font-mono text-[11.5px] font-semibold text-ink" },
                                settings.ppi,
                                " PPI",
                                ' ',
                                h("span", { className: "text-ink-muted font-medium text-[10.5px]" },
                                    "(",
                                    layout.megapixels.toFixed(1),
                                    " MP)")))),
                    settings.fitMode === 'actual' && layout.exceedsPrintable && (h("div", { className: "px-2.5 py-[7px] rounded-[8px] bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] leading-[1.35]" },
                        "Canvas artwork (",
                        formatUnitValue(layout.artWidthIn, settings.unit),
                        " \u00D7",
                        ' ',
                        formatUnitValue(layout.artHeightIn, settings.unit),
                        " ",
                        settings.unit,
                        ") exceeds the printable paper area and will clip at the margins. Switch to",
                        ' ',
                        h("strong", null, "Fit Paper"),
                        ", reduce margins, or choose a larger paper size.")),
                    layout.isLargeRender && (h("div", { className: "px-2.5 py-[7px] rounded-[8px] bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] leading-[1.35]" },
                        "Large print canvas (",
                        layout.megapixels.toFixed(1),
                        " MP) \u2014 rendering may take a few extra seconds."))),
                h("div", { className: "px-5 py-[18px] flex flex-col gap-3.5" },
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("div", { className: "flex items-center justify-between gap-2" },
                            h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "print-paper-preset" }, "Paper Size"),
                            !isDefaultLetter300 && (h("button", { type: "button", className: "link-btn", onClick: () => onChangeSettings({ ...DEFAULT_PRINT_SETTINGS }) }, "US Letter 300 PPI"))),
                        h("select", { id: "print-paper-preset", className: "studio-select", value: settings.presetId, onChange: (e) => handleSelectPreset(e.target.value) },
                            ['US Standard', 'Photo & Card', 'ISO Metric'].map((cat) => (h("optgroup", { key: cat, label: cat }, PRINT_PAPER_PRESETS.filter((p) => p.category === cat).map((p) => (h("option", { key: p.id, value: p.id },
                                p.label,
                                " \u2014 ",
                                p.dimsNote)))))),
                            h("option", { value: "custom" }, "Custom Size"))),
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("div", { className: "grid grid-cols-[1fr_1fr_122px] gap-2 items-end" },
                            h("div", { className: "flex flex-col gap-1" },
                                h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "print-width-input" },
                                    "Width (",
                                    settings.unit,
                                    ")"),
                                h("input", { id: "print-width-input", type: "number", step: settings.unit === 'mm' ? 1 : 0.1, min: settings.unit === 'mm' ? 15 : 0.5, max: settings.unit === 'mm' ? 1500 : 60, className: "studio-input font-mono text-[12px]", value: widthDraft, onChange: (e) => handleCommitDim('width', e.target.value) })),
                            h("div", { className: "flex flex-col gap-1" },
                                h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "print-height-input" },
                                    "Height (",
                                    settings.unit,
                                    ")"),
                                h("input", { id: "print-height-input", type: "number", step: settings.unit === 'mm' ? 1 : 0.1, min: settings.unit === 'mm' ? 15 : 0.5, max: settings.unit === 'mm' ? 1500 : 60, className: "studio-input font-mono text-[12px]", value: heightDraft, onChange: (e) => handleCommitDim('height', e.target.value) })),
                            h("div", { className: "flex flex-col gap-1" },
                                h("span", { className: "text-[11px] font-medium text-ink-secondary" }, "Unit"),
                                h("div", { className: "grid grid-cols-3 gap-[5px]" }, ['in', 'mm', 'cm'].map((u) => (h("button", { key: u, type: "button", className: `mini-mode-btn ${settings.unit === u ? 'active' : ''}`, onClick: () => onChangeSettings((prev) => ({ ...prev, unit: u })) }, u)))))),
                        h("div", { className: "flex items-center flex-wrap gap-1.5", style: { marginTop: 6 } },
                            h("button", { type: "button", className: `chip-btn ${settings.orientation === 'portrait' ? 'active' : ''}`, onClick: () => handleOrientation('portrait') }, "Portrait"),
                            h("button", { type: "button", className: `chip-btn ${settings.orientation === 'landscape' ? 'active' : ''}`, onClick: () => handleOrientation('landscape') }, "Landscape"))),
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("div", { className: "flex items-center justify-between gap-2" },
                            h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "print-ppi-input" }, "Print Resolution (PPI / DPI)"),
                            h(SliderValueInput, { id: "print-ppi-input", value: settings.ppi, min: 72, max: 600, inputMin: 36, inputMax: 1200, step: 1, decimals: 0, unit: "PPI", ariaLabel: "Print resolution in PPI", onChange: (v) => onChangeSettings((prev) => ({ ...prev, ppi: Math.round(v) })) })),
                        h("input", { type: "range", min: 72, max: 600, step: 1, value: Math.min(600, Math.max(72, settings.ppi)), onChange: (e) => onChangeSettings((prev) => ({ ...prev, ppi: Number(e.target.value) })) }),
                        h("div", { className: "grid grid-cols-4 gap-[5px]" }, PPI_PRESETS.map((p) => (h("button", { key: p, type: "button", className: `mini-mode-btn ${settings.ppi === p ? 'active' : ''}`, onClick: () => onChangeSettings((prev) => ({ ...prev, ppi: p })) },
                            p,
                            " PPI",
                            p === 300 ? ' ★' : ''))))),
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("span", { className: "text-[11px] font-medium text-ink-secondary" }, "Artwork Placement on Paper"),
                        h("div", { className: "grid grid-cols-4 gap-[5px]" }, [
                            { id: 'actual', label: 'Actual (1:1)' },
                            { id: 'fit', label: 'Fit Paper' },
                            { id: 'fill', label: 'Fill / Bleed' },
                            { id: 'stretch', label: 'Stretch' },
                        ].map((m) => (h("button", { key: m.id, type: "button", className: `mini-mode-btn ${settings.fitMode === m.id ? 'active' : ''}`, onClick: () => onChangeSettings((prev) => ({ ...prev, fitMode: m.id })) }, m.label)))),
                        settings.fitMode === 'actual' && artworkSizeIn && (h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]", style: { marginTop: 4 } },
                            "Prints your canvas at its exact physical artwork size (",
                            formatUnitValue(artworkSizeIn.width, settings.unit),
                            " \u00D7",
                            ' ',
                            formatUnitValue(artworkSizeIn.height, settings.unit),
                            " ",
                            settings.unit,
                            ") centered on the paper \u2014 independent of paper size.")),
                        h("div", { className: "flex flex-col gap-[5px]", style: { marginTop: 8 } },
                            h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                h("span", null, "Page Margin"),
                                h(SliderValueInput, { value: settings.marginIn, min: 0, max: 1.0, step: 0.05, toDisplay: (rawIn) => inchesToUnit(rawIn, settings.unit), fromDisplay: (disp) => unitToInches(disp, settings.unit), decimals: settings.unit === 'mm' ? 1 : 2, unit: settings.unit, ariaLabel: `Page margin in ${settings.unit}`, onChange: (v) => onChangeSettings((prev) => ({ ...prev, marginIn: v })) })),
                            h("input", { type: "range", min: 0, max: 1.0, step: 0.05, value: settings.marginIn, onChange: (e) => onChangeSettings((prev) => ({ ...prev, marginIn: Number(e.target.value) })) }),
                            h("div", { className: "flex items-center flex-wrap gap-1.5", style: { marginTop: 3 } }, [
                                { val: 0, label: 'Borderless' },
                                { val: 0.25, label: `0.25" (${Math.round(inchesToUnit(0.25, 'mm'))}mm)` },
                                { val: 0.5, label: '0.5"' },
                            ].map((m) => (h("button", { key: m.val, type: "button", className: `chip-btn ${Math.abs(settings.marginIn - m.val) < 0.01 ? 'active' : ''}`, onClick: () => onChangeSettings((prev) => ({ ...prev, marginIn: m.val })) }, m.label)))))),
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("span", { className: "text-[11px] font-medium text-ink-secondary" }, "Paper & Optical Print Calibration"),
                        h("div", { className: "flex items-center flex-wrap gap-1.5" },
                            [
                                { id: 'white', label: 'White Paper' },
                                { id: 'transparent', label: 'Transparent PNG' },
                            ].map((bg) => (h("button", { key: bg.id, type: "button", className: `chip-btn ${settings.background === bg.id ? 'active' : ''}`, onClick: () => onChangeSettings((prev) => ({ ...prev, background: bg.id })) }, bg.label))),
                            h("button", { type: "button", className: `chip-btn ${settings.cropMarks ? 'active' : ''}`, disabled: settings.marginIn < 0.08, title: settings.marginIn < 0.08
                                    ? 'Add at least 0.1" margin to enable crop marks'
                                    : 'Draw hairline corner trim marks around the artwork', onClick: () => onChangeSettings((prev) => ({ ...prev, cropMarks: !prev.cropMarks })) },
                                h(Scissors, { size: 11 }),
                                " Crop Marks"),
                            h("button", { type: "button", className: `chip-btn ${settings.cmykPrintBoost ? 'active' : ''}`, title: "Calibrate ink contrast for physical CMYK inkjet/laser printing under color lenses", onClick: () => onChangeSettings((prev) => ({
                                    ...prev,
                                    cmykPrintBoost: !prev.cmykPrintBoost,
                                })) },
                                h(Sparkles, { size: 11 }),
                                " Print Ink Boost"))),
                    exportStatus && (h("div", { className: "flex items-center gap-2 px-[11px] py-2 rounded-[8px] bg-green-500/15 border border-green-500/40 text-green-300 text-[11.5px] leading-[1.35]" },
                        h(Check, { size: 14, style: { flexShrink: 0 } }),
                        h("span", null, exportStatus))),
                    exportError && h("p", { className: "m-0 text-[11px] text-[#ff8080]" }, exportError))),
            h("div", { className: "flex items-center justify-between gap-3 px-[18px] py-3 border-t border-white/[0.08] bg-white/[0.02]" },
                h("button", { type: "button", className: "btn-secondary", disabled: isExporting, onClick: () => onChangeSettings({ ...DEFAULT_PRINT_SETTINGS }), title: "Reset to American Letter (8.5 \u00D7 11 in) at 300 PPI" },
                    h(RotateCcw, { size: 13 }),
                    " Reset Default"),
                h("div", { className: "flex items-center gap-2" },
                    h("button", { type: "button", className: "btn-secondary", disabled: isExporting, onClick: onClose }, "Close"),
                    h("button", { type: "button", className: "btn-primary", disabled: isExporting, onClick: handleDoExport }, isExporting ? (h(Fragment, null,
                        h(Loader2, { size: 14, className: "animate-spin" }),
                        h("span", null,
                            "Rendering ",
                            layout.pageWidthPx,
                            "\u00D7",
                            layout.pageHeightPx,
                            " PNG\u2026"))) : (h(Fragment, null,
                        h(Download, { size: 14 }),
                        h("span", null,
                            "Export Print PNG (",
                            layout.pageWidthPx,
                            "\u00D7",
                            layout.pageHeightPx,
                            ")")))))))));
};
