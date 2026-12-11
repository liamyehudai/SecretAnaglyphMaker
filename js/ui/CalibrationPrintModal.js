import { h, Fragment, useEffect, useRef, useState } from '../core/reactive.js';
import { Check, Download, Eye, Grid3X3, Loader2, Printer, Scan, Sparkles, X, } from '../core/icons.js';
import { CHROMATIC_PAIRS } from '../engine/colorSystems.js';
import { applyOpticalFilterToImageData } from '../engine/compositor.js';
import { createDefaultCalibrationOptions, exportAllCalibrationPNGs, exportCalibrationPagePNG, printAllThreeCalibrationPages, renderCalibrationPageCanvas, } from '../engine/calibrationSheet.js';
import { SliderValueInput } from './SliderValueInput.js';
const PAGE_TABS = [
    { id: 'red-cyan', label: 'Page 1: Red', short: 'Red', color: '#ff3b3b' },
    { id: 'green-magenta', label: 'Page 2: Green', short: 'Green', color: '#00e68a' },
    { id: 'blue-yellow', label: 'Page 3: Blue', short: 'Blue', color: '#3b7bff' },
];
export const CalibrationPrintModal = ({ open, onClose, initialTexture, initialPalettes, }) => {
    const [activePair, setActivePair] = useState('red-cyan');
    const [twoPageIdx, setTwoPageIdx] = useState(0);
    const [previewLens, setPreviewLens] = useState('naked');
    const [options, setOptions] = useState(() => createDefaultCalibrationOptions(initialTexture, initialPalettes));
    const [isExporting, setIsExporting] = useState(false);
    const [statusMsg, setStatusMsg] = useState(null);
    const [errorMsg, setErrorMsg] = useState(null);
    const previewCanvasRef = useRef(null);
    // Sync defaults from active workspace each time modal opens
    useEffect(() => {
        if (open) {
            setStatusMsg(null);
            setErrorMsg(null);
            setOptions((prev) => createDefaultCalibrationOptions({ ...prev.texture, ...initialTexture }, { ...prev.palettes, ...initialPalettes }));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // Render crisp preview of the currently selected color sheet (at ~0.36x print scale for instant updates)
    useEffect(() => {
        if (!open)
            return;
        const out = previewCanvasRef.current;
        if (!out)
            return;
        const effectivePair = options.layoutMode === 'blue-100-colors'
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
            const sctx = sheet.getContext('2d');
            const id = sctx.getImageData(0, 0, sheet.width, sheet.height);
            applyOpticalFilterToImageData(id, previewLens, CHROMATIC_PAIRS[effectivePair], 0);
            sctx.putImageData(id, 0, 0);
        }
        out.width = sheet.width;
        out.height = sheet.height;
        const ctx = out.getContext('2d');
        ctx.clearRect(0, 0, out.width, out.height);
        ctx.drawImage(sheet, 0, 0);
    }, [open, activePair, twoPageIdx, previewLens, options]);
    if (!open)
        return null;
    const runAction = async (fn) => {
        setIsExporting(true);
        setStatusMsg(null);
        setErrorMsg(null);
        await new Promise((r) => window.setTimeout(r, 35));
        try {
            const msg = await fn();
            setStatusMsg(msg);
        }
        catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
        }
        finally {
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
    const isSingleColor100 = isBlue100 ||
        isGreen100 ||
        isGreenDark100 ||
        isGreenClassic100 ||
        isGreenVariants100 ||
        isGreenVariants100TwoPage;
    const is225 = options.layoutMode === '225-sweep';
    const effectivePair = isBlue100
        ? 'blue-yellow'
        : isGreen100 ||
            isGreenDark100 ||
            isGreenClassic100 ||
            isGreenVariants100 ||
            isGreenVariants100TwoPage
            ? 'green-magenta'
            : activePair;
    const activeTabMeta = PAGE_TABS.find((t) => t.id === effectivePair);
    return (h("div", { className: "fixed inset-0 z-[120] bg-[#06070b]/80 backdrop-blur-md flex items-center justify-center p-5", role: "dialog", "aria-modal": "true", "aria-label": "Optical Calibration Print Sheets", onMouseDown: (e) => {
            if (e.target === e.currentTarget && !isExporting)
                onClose();
        } },
        h("div", { className: "w-full max-w-[860px] max-h-[calc(100vh-40px)] flex flex-col bg-surface border border-white/[0.16] rounded-[14px] shadow-[0_28px_80px_rgba(0,0,0,0.78)] overflow-hidden", style: { width: 'min(1040px, 96vw)' } },
            h("div", { className: "flex items-center justify-between gap-3 px-[18px] py-3.5 border-b border-white/[0.08] bg-white/[0.02]" },
                h("div", { className: "flex items-center gap-[11px]" },
                    h("div", { className: "w-[34px] h-[34px] rounded-[9px] bg-[var(--pair-a-soft)] border border-[var(--pair-a-border)] text-white inline-flex items-center justify-center shrink-0" },
                        h(Grid3X3, { size: 16 })),
                    h("div", null,
                        h("h2", { className: "m-0 font-display text-[15px] font-bold text-ink" }, isBlue100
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
                                                    : '216-Combination Optical Calibration Prints'),
                        h("p", { className: "mt-0.5 mb-0 text-[11px] text-ink-muted" }, isBlue100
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
                                                    : '3 US Letter Pages (Red, Green, Blue) • 6×6×6 grid • Red/Blue Depth 0–100% (+20%), Green Depth 5–20% / 10–15%'))),
                h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", style: { padding: 6 }, disabled: isExporting, onClick: onClose, "aria-label": "Close calibration print dialog" },
                    h(X, { size: 16 }))),
            h("div", { className: "grid grid-cols-[350px_1fr] max-[980px]:grid-cols-1 gap-0 overflow-y-auto min-h-0 flex-1" },
                h("div", { className: "print-preview-pane p-[18px] border-r border-white/[0.08] max-[980px]:border-r-0 max-[980px]:border-b flex flex-col gap-3.5" },
                    isGreenVariants100TwoPage ? (h("div", { className: "flex items-center flex-wrap gap-1.5", style: { width: '100%', justifyContent: 'center' } }, ([
                        { idx: 0, label: 'Page 1: B1–B5 (50 tests)' },
                        { idx: 1, label: 'Page 2: B6–B10 (50 tests)' },
                    ]).map((pg) => (h("button", { key: pg.idx, type: "button", className: `chip-btn ${twoPageIdx === pg.idx ? 'active' : ''}`, style: twoPageIdx === pg.idx
                            ? { borderColor: '#00e68a', backgroundColor: '#00e68a26' }
                            : undefined, onClick: () => setTwoPageIdx(pg.idx) },
                        h("span", { className: "w-[9px] h-[9px] rounded-full shrink-0 shadow-[0_0_6px_rgba(0,0,0,0.4)]", style: { backgroundColor: '#00e68a' } }),
                        pg.label))))) : !isSingleColor100 ? (h("div", { className: "flex items-center flex-wrap gap-1.5", style: { width: '100%', justifyContent: 'center' } }, PAGE_TABS.map((tab) => (h("button", { key: tab.id, type: "button", className: `chip-btn ${activePair === tab.id ? 'active' : ''}`, style: activePair === tab.id
                            ? { borderColor: tab.color, backgroundColor: `${tab.color}26` }
                            : undefined, onClick: () => setActivePair(tab.id) },
                        h("span", { className: "w-[9px] h-[9px] rounded-full shrink-0 shadow-[0_0_6px_rgba(0,0,0,0.4)]", style: { backgroundColor: tab.color } }),
                        tab.label))))) : null,
                    h("div", { className: "flex-1 min-h-[280px] flex flex-col items-center justify-center gap-3", style: { padding: 12 } },
                        h("div", { className: "p-0 rounded-[3px] shadow-[0_18px_44px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.14)] leading-none" },
                            h("canvas", { ref: previewCanvasRef, className: "block rounded-[2px]", style: { maxWidth: 330, maxHeight: 428, width: 'auto', height: 'auto' } })),
                        h("div", { className: "flex items-center flex-wrap gap-1.5", style: { marginTop: 8 } },
                            h("button", { type: "button", className: `mini-pill ${previewLens === 'naked' ? 'active' : ''}`, onClick: () => setPreviewLens('naked') },
                                h(Eye, { size: 11 }),
                                " Naked Eye"),
                            h("button", { type: "button", className: `mini-pill ${previewLens === 'lens-a' ? 'active' : ''}`, style: previewLens === 'lens-a'
                                    ? { borderColor: activeTabMeta.color, backgroundColor: `${activeTabMeta.color}26` }
                                    : undefined, onClick: () => setPreviewLens('lens-a') },
                                h(Scan, { size: 11 }),
                                " ",
                                activeTabMeta.short,
                                " Lens"),
                            h("button", { type: "button", className: `mini-pill ${previewLens === 'pass-pure' ? 'active' : ''}`, onClick: () => setPreviewLens('pass-pure') },
                                "Pure ",
                                CHROMATIC_PAIRS[effectivePair].passChannelChar))),
                    h("div", { className: "grid grid-cols-2 gap-[7px]" },
                        h("div", { className: "bg-card border border-white/[0.08] rounded-[8px] px-[9px] py-[7px] flex flex-col gap-0.5" },
                            h("span", { className: "text-[9.5px] font-semibold uppercase tracking-[0.04em] text-ink-muted" }, "Combinations / Page"),
                            h("span", { className: "font-mono text-[11.5px] font-semibold text-ink" }, isGreenVariants100TwoPage
                                ? '50 / page (2 pages = 100)'
                                : isSingleColor100
                                    ? '100 Colors (10×10)'
                                    : is225
                                        ? '225 (3 × 3 × 25)'
                                        : '216 (12 × 18 grid)')),
                        h("div", { className: "bg-card border border-white/[0.08] rounded-[8px] px-[9px] py-[7px] flex flex-col gap-0.5" },
                            h("span", { className: "text-[9.5px] font-semibold uppercase tracking-[0.04em] text-ink-muted" }, "Output Resolution"),
                            h("span", { className: "font-mono text-[11.5px] font-semibold text-ink" },
                                pagePxW.toLocaleString(),
                                " \u00D7 ",
                                pagePxH.toLocaleString(),
                                " px")))),
                h("div", { className: "px-5 py-[18px] flex flex-col gap-3.5" },
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("span", { className: "text-[11px] font-medium text-ink-secondary" }, "Calibration Grid Mode"),
                        h("div", { className: "flex items-center flex-wrap gap-1.5", style: { marginBottom: 8 } },
                            h("button", { type: "button", className: `chip-btn ${is225 ? 'active' : ''}`, onClick: () => setOptions((p) => ({ ...p, layoutMode: '225-sweep' })) }, "225 Sweep"),
                            h("button", { type: "button", className: `chip-btn ${isGreenVariants100TwoPage ? 'active' : ''}`, onClick: () => {
                                    setActivePair('green-magenta');
                                    setTwoPageIdx(0);
                                    setOptions((p) => ({ ...p, layoutMode: 'green-variants-100-2x' }));
                                } }, "Green 2\u00D7 (18/24, 2p)"),
                            h("button", { type: "button", className: `chip-btn ${isGreenVariants100 ? 'active' : ''}`, onClick: () => {
                                    setActivePair('green-magenta');
                                    setOptions((p) => ({ ...p, layoutMode: 'green-variants-100' }));
                                } }, "Green 100 Variants (8/14)"),
                            h("button", { type: "button", className: `chip-btn ${isGreenClassic100 ? 'active' : ''}`, onClick: () => {
                                    setActivePair('green-magenta');
                                    setOptions((p) => ({ ...p, layoutMode: 'green-classic-100-colors' }));
                                } }, "Green 100 Classic+"),
                            h("button", { type: "button", className: `chip-btn ${isGreenDark100 ? 'active' : ''}`, onClick: () => {
                                    setActivePair('green-magenta');
                                    setOptions((p) => ({ ...p, layoutMode: 'green-dark-100-colors' }));
                                } }, "Green 100 Dark"),
                            h("button", { type: "button", className: `chip-btn ${isGreen100 ? 'active' : ''}`, onClick: () => {
                                    setActivePair('green-magenta');
                                    setOptions((p) => ({ ...p, layoutMode: 'green-100-colors' }));
                                } }, "Green 100 Light"),
                            h("button", { type: "button", className: `chip-btn ${isBlue100 ? 'active' : ''}`, onClick: () => {
                                    setActivePair('blue-yellow');
                                    setOptions((p) => ({ ...p, layoutMode: 'blue-100-colors' }));
                                } }, "Blue 100 Light"),
                            h("button", { type: "button", className: `chip-btn ${options.layoutMode === '216-matrix' ? 'active' : ''}`, onClick: () => setOptions((p) => ({ ...p, layoutMode: '216-matrix' })) }, "216 Matrix")),
                        h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "cal-word-input" }, "Test Word"),
                        h("input", { id: "cal-word-input", type: "text", className: "studio-input", value: options.word, onChange: (e) => setOptions((p) => ({ ...p, word: e.target.value })), placeholder: "Test" }),
                        h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" }, isBlue100 ? (h(Fragment, null,
                            "Tests ",
                            h("strong", null, "100 light-blue color combinations"),
                            " (10 pastel/cyan/periwinkle hue families \u00D7 10 white-lift lightness levels, starting at",
                            ' ',
                            h("strong", null, "Soft Periwinkle & Lilac"),
                            " in cell ",
                            h("code", null, "#01"),
                            " and getting progressively lighter). Each swatch embeds ",
                            h("strong", null, "55% Depth"),
                            " on top and ",
                            h("strong", null, "80% Depth"),
                            " on bottom.")) : isGreenVariants100TwoPage ? (h(Fragment, null,
                            "Splits the exact same ",
                            h("strong", null, "100 Green Color Variants"),
                            " across",
                            ' ',
                            h("strong", null, "2 US Letter pages"),
                            " (Page 1: ",
                            h("code", null, "B1\u2013B5"),
                            ", Page 2:",
                            ' ',
                            h("code", null, "B6\u2013B10"),
                            ") with ",
                            h("strong", null, "2\u00D7 larger text"),
                            ". Each swatch embeds",
                            ' ',
                            h("strong", null, "18% Depth"),
                            " on top and ",
                            h("strong", null, "24% Depth"),
                            " on bottom (Iso 0%, Hue 0%).")) : isGreenVariants100 ? (h(Fragment, null,
                            "Tests ",
                            h("strong", null, "100 genuinely different Green color combinations"),
                            " (10 Classic-DNA foreground palettes ",
                            h("code", null, "V1\u2013V10"),
                            " \u00D7 10 distinct",
                            ' ',
                            h("code", null, "G=216"),
                            " paper/outline tints ",
                            h("code", null, "B1\u2013B10"),
                            ", no light\u2192dark ramp; cell ",
                            h("code", null, "#01"),
                            " is Classic Base). Embeds ",
                            h("strong", null, "8% Depth"),
                            " on top and ",
                            h("strong", null, "14% Depth"),
                            " on bottom (Iso 0%, Hue 0%).")) : isGreenClassic100 ? (h(Fragment, null,
                            "Tests ",
                            h("strong", null, "100 high-contrast Classic-DNA Green combinations"),
                            " built around what Classic Base does right (wide Yellow-Gold \u2192 Lime \u2192 Emerald \u2192 Cyan hue chaos + strong light/dark contrast) across 10 fine Green ceilings (",
                            h("code", null, "G=236 \u2192 146"),
                            ", with exact Classic Base in cell ",
                            h("code", null, "#03"),
                            "). Embeds ",
                            h("strong", null, "15% Depth"),
                            " on top and ",
                            h("strong", null, "24% Depth"),
                            " on bottom (Iso 0%, Hue 0%).")) : isGreenDark100 ? (h(Fragment, null,
                            "Tests ",
                            h("strong", null, "100 darker-green combinations"),
                            " with a progressive",
                            ' ',
                            h("strong", null, "darkness lift left \u2192 right"),
                            " (",
                            h("code", null, "D1"),
                            " base \u2192",
                            ' ',
                            h("code", null, "D10 +66% darker"),
                            ") across 10 deep forest/jade/teal families so the green camouflage matches dark Magenta stealth. Each swatch embeds",
                            ' ',
                            h("strong", null, "15% Depth"),
                            " on top and ",
                            h("strong", null, "24% Depth"),
                            " on bottom (Iso 0%, Hue 0% pure Magenta).")) : isGreen100 ? (h(Fragment, null,
                            "Tests ",
                            h("strong", null, "100 light-green color combinations"),
                            " (",
                            h("code", null, "G1"),
                            " starts at your current ",
                            h("code", null, "G=216"),
                            " Emerald preset in cell ",
                            h("code", null, "#01"),
                            ";",
                            ' ',
                            h("code", null, "G2\u2013G10"),
                            " test bright ",
                            h("code", null, "G=255"),
                            " mint, lime, seafoam & pastel greens on white/tinted paper across 10 lightness levels). Each swatch embeds ",
                            h("strong", null, "15% Depth"),
                            " on top and ",
                            h("strong", null, "24% Depth"),
                            " on bottom (Iso 50%, Hue 50%).")) : is225 ? (h(Fragment, null,
                            "Each color page packs ",
                            h("strong", null, "225 tests"),
                            ": 3 Iso-Lum Comp (0, 50, 100%) \u00D7 3 Hue Stealth (0, 50, 100%) across 25 Secret Depth rows (4, 8, 12, \u2026, 100%) with exact ",
                            h("code", null, "D, I, H"),
                            " labels under every cell.")) : (h(Fragment, null,
                            "Each page packs 6 blocks (Red/Blue Depth 0\u2013100% by 20%; Green Depth",
                            ' ',
                            options.greenDepthPreset === '10-15'
                                ? '10, 11, 12, 13, 14, 15%'
                                : '5, 8, 11, 14, 17, 20%',
                            "), each containing a 6\u00D76 grid of Iso-Lum Comp (rows) \u00D7 Hue Stealth (cols) with exact ",
                            h("code", null, "D, I, H"),
                            " labels under every cell."))),
                        options.layoutMode === '216-matrix' && (h("div", { className: "flex items-center flex-wrap gap-1.5", style: { marginTop: 6 } },
                            h("span", { className: "text-[11px] font-medium text-ink-secondary", style: { margin: 0 } }, "Green Depth:"),
                            h("button", { type: "button", className: `chip-btn ${options.greenDepthPreset === '5-20' ? 'active' : ''}`, onClick: () => setOptions((p) => ({ ...p, greenDepthPreset: '5-20' })) }, "5\u201320% (+3)"),
                            h("button", { type: "button", className: `chip-btn ${options.greenDepthPreset === '10-15' ? 'active' : ''}`, onClick: () => setOptions((p) => ({ ...p, greenDepthPreset: '10-15' })) }, "10\u201315% (+1)")))),
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("span", { className: "text-[11px] font-medium text-ink-secondary" }, "Camouflage Matrix Texture"),
                        h("div", { className: "grid grid-cols-3 gap-[5px]" }, ['suits-plus', 'suits', 'binary', 'hex', 'symbols', 'custom'].map((cs) => (h("button", { key: cs, type: "button", className: `mini-mode-btn ${options.texture.matrixCharset === cs ? 'active' : ''}`, onClick: () => setOptions((p) => ({
                                ...p,
                                texture: { ...p.texture, matrixCharset: cs },
                            })), title: cs === 'suits-plus'
                                ? '♥ ♣ ♠ ♦ ﹩ 𓃟 ꩜ ∞ ֍ ✺ a G'
                                : cs === 'suits'
                                    ? '♥ ♣ ♠ ♦ ﹩ 𓃟'
                                    : undefined }, cs === 'suits-plus'
                            ? 'Suits+'
                            : cs === 'suits'
                                ? 'Suits'
                                : cs === 'binary'
                                    ? '0 / 1'
                                    : cs === 'hex'
                                        ? 'Hex'
                                        : cs === 'symbols'
                                            ? 'Cipher'
                                            : 'Custom')))),
                        options.texture.matrixCharset === 'custom' && (h("input", { type: "text", className: "studio-input", style: {
                                marginTop: 6,
                                fontFamily: '"Apple Symbols", "Noto Sans Symbols 2", "Noto Sans Cham", "Noto Sans Armenian", "Noto Sans Egyptian Hieroglyphs", "Segoe UI Symbol", "JetBrains Mono", sans-serif',
                            }, value: options.texture.matrixCustomChars, onChange: (e) => setOptions((p) => ({
                                ...p,
                                texture: { ...p.texture, matrixCustomChars: e.target.value },
                            })), placeholder: "\u2665\u2663\u2660\u2666\uFE69\uD80C\uDCDF\uAA5C\u221E\u058D\u273AaG" })),
                        h("div", { className: "grid grid-cols-2 gap-2.5", style: { marginTop: 8 } },
                            h("div", { className: "flex flex-col gap-[5px]" },
                                h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                    h("span", null, "Mosaic Density"),
                                    h(SliderValueInput, { value: options.texture.density, min: 0.2, max: 1.0, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Mosaic Density percentage", onChange: (v) => setOptions((p) => ({
                                            ...p,
                                            texture: { ...p.texture, density: v },
                                        })) })),
                                h("input", { type: "range", min: 0.2, max: 1.0, step: 0.01, value: options.texture.density, onChange: (e) => setOptions((p) => ({
                                        ...p,
                                        texture: { ...p.texture, density: Number(e.target.value) },
                                    })) })),
                            h("div", { className: "flex flex-col gap-[5px]" },
                                h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                    h("span", null, "Edge Disruption"),
                                    h(SliderValueInput, { value: options.edgeDisruption, min: 0, max: 0.6, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Edge Disruption percentage", onChange: (v) => setOptions((p) => ({ ...p, edgeDisruption: v })) })),
                                h("input", { type: "range", min: 0, max: 0.6, step: 0.01, value: options.edgeDisruption, onChange: (e) => setOptions((p) => ({ ...p, edgeDisruption: Number(e.target.value) })) })))),
                    !isSingleColor100 && (h("div", { className: "flex flex-col gap-1.5" },
                        h("span", { className: "text-[11px] font-medium text-ink-secondary" }, "Per-Page Color Palettes"),
                        [
                            { key: 'red', pairId: 'red-cyan', label: 'Red Page', color: '#ff3b3b' },
                            { key: 'green', pairId: 'green-magenta', label: 'Green Page', color: '#00e68a' },
                            { key: 'blue', pairId: 'blue-yellow', label: 'Blue Page', color: '#3b7bff' },
                        ].map(({ key, pairId, label, color }) => (h("div", { className: "flex flex-col gap-[5px]", key: key, style: { marginTop: 4 } },
                            h("label", { className: "text-[11px] font-medium text-ink-secondary", style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 } },
                                h("span", { className: "w-[9px] h-[9px] rounded-full shrink-0 shadow-[0_0_6px_rgba(0,0,0,0.4)]", style: { backgroundColor: color } }),
                                label),
                            h("select", { className: "studio-select", value: options.palettes[key], onChange: (e) => setOptions((p) => ({
                                    ...p,
                                    palettes: { ...p.palettes, [key]: e.target.value },
                                })) }, CHROMATIC_PAIRS[pairId].palettes.map((pal) => (h("option", { key: pal.id, value: pal.id }, pal.name))))))))),
                    h("div", { className: "flex flex-col gap-1.5" },
                        h("span", { className: "text-[11px] font-medium text-ink-secondary" }, "Print Calibration & Resolution"),
                        h("div", { className: "flex items-center flex-wrap gap-1.5" },
                            h("button", { type: "button", className: `chip-btn ${options.cmykPrintBoost ? 'active' : ''}`, onClick: () => setOptions((p) => ({ ...p, cmykPrintBoost: !p.cmykPrintBoost })), title: "Matches the Print modal's CMYK Print Ink Boost toggle (turn OFF for raw unboosted 0\u2013100% steps)" },
                                h(Sparkles, { size: 11 }),
                                " Print Ink Boost (",
                                options.cmykPrintBoost ? 'ON' : 'OFF',
                                ")"),
                            [150, 300].map((ppiVal) => (h("button", { key: ppiVal, type: "button", className: `chip-btn ${options.ppi === ppiVal ? 'active' : ''}`, onClick: () => setOptions((p) => ({ ...p, ppi: ppiVal })) },
                                ppiVal,
                                " PPI",
                                ppiVal === 300 ? ' ★' : '')))),
                        h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]", style: { marginTop: 4 } }, options.cmykPrintBoost
                            ? 'ON matches the Print modal default (CMYK safe floors + contrast boost). Turn OFF for raw unboosted depth steps.'
                            : is225
                                ? 'OFF tests exact raw 4%, 8%, 12%, …, 100% depth steps without CMYK print boost.'
                                : 'OFF tests exact raw depth steps without CMYK print boost.')),
                    statusMsg && (h("div", { className: "flex items-center gap-2 px-[11px] py-2 rounded-[8px] bg-green-500/15 border border-green-500/40 text-green-300 text-[11.5px] leading-[1.35]" },
                        h(Check, { size: 14, style: { flexShrink: 0 } }),
                        h("span", null, statusMsg))),
                    errorMsg && h("p", { className: "m-0 text-[11px] text-[#ff8080]" }, errorMsg))),
            h("div", { className: "flex items-center justify-between gap-3 px-[18px] py-3 border-t border-white/[0.08] bg-white/[0.02]" },
                isGreenVariants100TwoPage ? (h("button", { type: "button", className: "btn-secondary", disabled: isExporting, onClick: () => runAction(async () => {
                        const res = await exportCalibrationPagePNG('green-magenta', options, twoPageIdx);
                        return `Exported ${res.filename} (${res.widthPx}×${res.heightPx} px @ ${options.ppi} PPI)`;
                    }) },
                    h(Download, { size: 13 }),
                    " Download Page ",
                    twoPageIdx + 1,
                    " PNG")) : !isSingleColor100 ? (h("button", { type: "button", className: "btn-secondary", disabled: isExporting, onClick: () => runAction(async () => {
                        const res = await exportCalibrationPagePNG(activePair, options);
                        return `Exported ${res.filename} (${res.widthPx}×${res.heightPx} px @ ${options.ppi} PPI)`;
                    }) },
                    h(Download, { size: 13 }),
                    " Download ",
                    activeTabMeta.short,
                    " PNG")) : (h("div", null)),
                h("div", { className: "flex items-center gap-2" },
                    h("button", { type: "button", className: "btn-secondary", disabled: isExporting, onClick: () => runAction(async () => {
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
                        }) },
                        h(Printer, { size: 13 }),
                        ' ',
                        isGreenVariants100TwoPage
                            ? 'Print Both Pages / PDF'
                            : isSingleColor100
                                ? 'Print Page / PDF'
                                : 'Print All 3 Pages / PDF'),
                    h("button", { type: "button", className: "btn-primary", disabled: isExporting, onClick: () => runAction(async () => {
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
                        }) }, isExporting ? (h(Fragment, null,
                        h(Loader2, { size: 14, className: "animate-spin" }),
                        h("span", null, "Rendering\u2026"))) : (h(Fragment, null,
                        h(Download, { size: 14 }),
                        h("span", null, isBlue100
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
                                                : 'Download All 3 PNGs (R + G + B)')))))))));
};
