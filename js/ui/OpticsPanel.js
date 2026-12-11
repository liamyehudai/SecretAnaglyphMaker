import { h, Fragment, useEffect, useRef, useState } from '../core/reactive.js';
import { ArrowLeftRight, EyeOff, Info, Lock, Maximize2, Monitor, Printer, Sliders, Sparkles, Unlock, Wand2, } from '../core/icons.js';
import { canvasInchesToUnit, canvasUnitToInches, formatCanvasUnitValue, getStudioArtworkSizeIn, } from '../engine/printExporter.js';
import { SliderValueInput } from './SliderValueInput.js';
const STUDIO_CANVAS_PRESETS = [
    { label: 'Poker 2.5×3.5"', wIn: 2.5, hIn: 3.5 },
    { label: '4×6"', wIn: 4, hIn: 6 },
    { label: '5×7"', wIn: 5, hIn: 7 },
    { label: 'Square 5×5"', wIn: 5, hIn: 5 },
    { label: '8×10"', wIn: 8, hIn: 10 },
    { label: 'Letter 8.5×11"', wIn: 8.5, hIn: 11 },
];
export const OpticsPanel = ({ optics, pair, onChange, isDarkGrid, printPpi = 300, }) => {
    const update = (patch) => onChange({ ...optics, ...patch });
    const artworkSizeIn = getStudioArtworkSizeIn(optics);
    const canvasUnit = optics.canvasUnit ?? 'in';
    const safePpi = Math.max(36, printPpi);
    const formattedW = formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, safePpi);
    const formattedH = formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, safePpi);
    const formattedSize = `${formattedW}×${formattedH} ${canvasUnit}`;
    const [aspectLocked, setAspectLocked] = useState(false);
    const [wDraft, setWDraft] = useState(() => formattedW);
    const [hDraft, setHDraft] = useState(() => formattedH);
    const editingAxisRef = useRef(null);
    useEffect(() => {
        if (editingAxisRef.current !== 'width') {
            setWDraft(formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, safePpi));
        }
        if (editingAxisRef.current !== 'height') {
            setHDraft(formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, safePpi));
        }
    }, [artworkSizeIn.width, artworkSizeIn.height, canvasUnit, safePpi]);
    const applyArtworkSizeInches = (targetWIn, targetHIn) => {
        const clampedWIn = Number(Math.max(0.5, Math.min(36, targetWIn)).toFixed(4));
        const clampedHIn = Number(Math.max(0.5, Math.min(36, targetHIn)).toFixed(4));
        const aspect = clampedWIn / Math.max(0.05, clampedHIn);
        const maxPreviewDim = 860;
        const nextCanvasW = Math.max(240, Math.min(1200, aspect >= 1 ? maxPreviewDim : Math.round(maxPreviewDim * aspect)));
        const nextCanvasH = Math.max(240, Math.min(1200, aspect >= 1 ? Math.round(maxPreviewDim / aspect) : maxPreviewDim));
        update({
            artworkWidthIn: clampedWIn,
            artworkHeightIn: clampedHIn,
            canvasWidth: nextCanvasW,
            canvasHeight: nextCanvasH,
        });
    };
    const handleDimChange = (axis, raw) => {
        if (axis === 'width')
            setWDraft(raw);
        else
            setHDraft(raw);
        const parsed = parseFloat(raw);
        if (!Number.isFinite(parsed) || parsed <= 0)
            return;
        const inches = canvasUnitToInches(parsed, canvasUnit, safePpi);
        if (inches < 0.5 || inches > 36)
            return;
        const aspect = artworkSizeIn.width / Math.max(0.05, artworkSizeIn.height);
        if (axis === 'width') {
            const nextHIn = aspectLocked
                ? Math.max(0.5, Math.min(36, inches / aspect))
                : artworkSizeIn.height;
            applyArtworkSizeInches(inches, nextHIn);
        }
        else {
            const nextWIn = aspectLocked
                ? Math.max(0.5, Math.min(36, inches * aspect))
                : artworkSizeIn.width;
            applyArtworkSizeInches(nextWIn, inches);
        }
    };
    const commitDim = (axis, raw) => {
        editingAxisRef.current = null;
        const parsed = parseFloat(raw);
        if (!Number.isFinite(parsed) || parsed <= 0) {
            setWDraft(formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, safePpi));
            setHDraft(formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, safePpi));
            return;
        }
        const clampedIn = Math.max(0.5, Math.min(36, canvasUnitToInches(parsed, canvasUnit, safePpi)));
        const aspect = artworkSizeIn.width / Math.max(0.05, artworkSizeIn.height);
        const nextWIn = axis === 'width'
            ? clampedIn
            : aspectLocked
                ? Math.max(0.5, Math.min(36, clampedIn * aspect))
                : artworkSizeIn.width;
        const nextHIn = axis === 'height'
            ? clampedIn
            : aspectLocked
                ? Math.max(0.5, Math.min(36, clampedIn / aspect))
                : artworkSizeIn.height;
        applyArtworkSizeInches(nextWIn, nextHIn);
        setWDraft(formatCanvasUnitValue(nextWIn, canvasUnit, safePpi));
        setHDraft(formatCanvasUnitValue(nextHIn, canvasUnit, safePpi));
    };
    const unitMin = Number(canvasInchesToUnit(0.5, canvasUnit, safePpi).toFixed(canvasUnit === 'px' ? 0 : 2));
    const unitMax = Number(canvasInchesToUnit(36, canvasUnit, safePpi).toFixed(canvasUnit === 'px' ? 0 : 1));
    const unitStep = canvasUnit === 'px' ? 10 : canvasUnit === 'mm' ? 1 : 0.1;
    const blendModes = [
        {
            id: 'channel-multiply',
            name: 'Pass-Channel Only (Pro Stealth)',
            desc: `Modulates ONLY ${pair.passChannelChar} while leaving ${pair.blockChannelLabel} camouflage 100% intact. Hardest to spot with the naked eye.`,
        },
        {
            id: 'subtractive-cmy',
            name: `Subtractive ${pair.secretInkName} Ink Overprint`,
            desc: `Simulates real translucent ${pair.secretInkName.toLowerCase()} ink multiply-printed under camouflage so strokes never break.`,
        },
        {
            id: 'ink-weave',
            name: 'Ink-Weave Veil',
            desc: 'Weights secret modulation heavier onto camouflage strokes and softer inside open white gaps.',
        },
    ];
    return (h("div", { className: "flex flex-col gap-2.5" },
        h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden", style: { borderColor: `${pair.lensAColor}44` } },
            h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                    h(Info, { size: 14, style: { color: pair.lensAColor } }),
                    h("span", null,
                        pair.name,
                        " Optical Calibration")),
                !isDarkGrid && (h("button", { type: "button", className: "chip-btn", onClick: () => update({
                        strength: pair.recommendedStrength,
                        isoLuminanceComp: pair.recommendedIsoComp,
                        hueStealth: pair.recommendedHueStealth,
                    }), title: `Reset to optimal ${pair.name} depth & iso-luminant compensation` },
                    h(Wand2, { size: 11 }),
                    " Sweet Spot"))),
            h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]", style: { color: 'var(--text-secondary)' } }, pair.opticsTip))),
        !isDarkGrid && (h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
            h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                    h(Sparkles, { size: 14 }),
                    h("span", null, "Chromatic Embedding Science"))),
            h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                h("div", { className: "flex flex-col gap-1.5" }, blendModes.map((m) => (h("button", { key: m.id, type: "button", className: `radio-card ${optics.blendScience === m.id ? 'active' : ''}`, onClick: () => update({ blendScience: m.id }) },
                    h("div", { className: "text-[12px] font-semibold text-ink mb-[3px]" }, m.name),
                    h("div", { className: "text-[11px] leading-[1.4] text-ink-secondary" }, m.desc)))))))),
        !isDarkGrid && (h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
            h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                    h(EyeOff, { size: 14 }),
                    h("span", null, "Illusion Stealth & Perceptual Tuning"))),
            h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                h("div", { className: "flex flex-col gap-[5px]" },
                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                        h("span", null, "Secret Depth (Stealth \u2194 Contrast)"),
                        h(SliderValueInput, { value: optics.strength, min: 0.01, max: 1.0, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Secret Depth percentage", onChange: (v) => update({ strength: v }) })),
                    h("input", { type: "range", min: 0.01, max: 1.0, step: 0.01, value: optics.strength, onChange: (e) => update({ strength: Number(e.target.value) }) }),
                    h("div", { className: "flex justify-between text-[10px] text-ink-muted" },
                        h("span", null, "1% Whisper"),
                        h("span", null,
                            "Sweet Spot: ",
                            Math.round(pair.recommendedStrength * 100),
                            "%"),
                        h("span", null, "100% Max"))),
                h("div", { className: "flex flex-col gap-[5px]" },
                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                        h("span", null, "Iso-Luminant Compensation"),
                        h(SliderValueInput, { value: optics.isoLuminanceComp, min: 0, max: 1, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Iso-Luminant Compensation percentage", onChange: (v) => update({ isoLuminanceComp: v }) })),
                    h("input", { type: "range", min: 0, max: 1, step: 0.01, value: optics.isoLuminanceComp, onChange: (e) => update({ isoLuminanceComp: Number(e.target.value) }) }),
                    h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" },
                        "Gently lifts blocked channels (",
                        pair.blockChannelLabel,
                        ") when lowering",
                        ' ',
                        pair.passChannelChar,
                        " so naked-eye perceived brightness stays flat while the",
                        ' ',
                        pair.lensAName,
                        " stays sharp.")),
                h("div", { className: "flex flex-col gap-[5px]" },
                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                        h("span", null, pair.id === 'green-magenta'
                            ? 'Anti-Magenta Hue Stealth (Cool Blue-Teal Shift)'
                            : 'Opponent Hue Stealth'),
                        h(SliderValueInput, { value: optics.hueStealth, min: 0, max: 1, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Hue Stealth percentage", onChange: (v) => update({ hueStealth: v }) })),
                    h("input", { type: "range", min: 0, max: 1, step: 0.01, value: optics.hueStealth, onChange: (e) => update({ hueStealth: Number(e.target.value) }) }),
                    h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" }, pair.id === 'green-magenta'
                        ? 'Eliminates loud pink/magenta contrast on open gaps by shifting secret strokes into calm sky-blue/seafoam — blending naturally into Blue-Green textures while leaving the Green channel untouched!'
                        : `Softens clashing ${pair.secretInkName.toLowerCase()} saturation inside open paper gaps without affecting the ${pair.lensAName} channel.`)),
                h("div", { className: "flex flex-col gap-[5px]" },
                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                        h("span", null, "Micro-Grain Edge Disruption"),
                        h(SliderValueInput, { value: optics.edgeDisruption, min: 0, max: 0.9, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Micro-Grain Edge Disruption percentage", onChange: (v) => update({ edgeDisruption: v }) })),
                    h("input", { type: "range", min: 0, max: 0.9, step: 0.01, value: optics.edgeDisruption, onChange: (e) => update({ edgeDisruption: Number(e.target.value) }) }),
                    h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" }, "Shatters smooth secret letter contours with subtle pixel grain matching the camouflage texture."))))),
        h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
            h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                    h(Sliders, { size: 14 }),
                    h("span", null, "Target Viewing Medium"))),
            h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                h("div", { className: "grid grid-cols-2 gap-[7px]" }, [
                    {
                        id: 'screen',
                        icon: h(Monitor, { size: 15 }),
                        title: 'Digital Screen',
                        desc: `Pure RGB ${pair.passChannelChar}=255 precision for OLED/LCD & digital decoder lenses`,
                    },
                    {
                        id: 'print',
                        icon: h(Printer, { size: 15 }),
                        title: 'Physical Print (CMYK)',
                        desc: pair.printTip,
                    },
                ].map((m) => (h("button", { key: m.id, type: "button", className: `medium-card ${optics.targetMedium === m.id ? 'active' : ''}`, onClick: () => update({ targetMedium: m.id }) },
                    h("div", { className: "flex items-center gap-1.5 text-[11.5px] font-semibold text-ink mb-1" },
                        m.icon,
                        h("span", null, m.title)),
                    h("p", null, m.desc))))))),
        h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
            h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                    h(Maximize2, { size: 14 }),
                    h("span", null, "Canvas Print Size")),
                h("span", { className: "font-mono text-[10px] text-ink-muted" }, formattedSize)),
            h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                h("div", { className: "grid grid-cols-4 gap-[5px]" }, ['in', 'cm', 'mm', 'px'].map((u) => (h("button", { key: u, type: "button", className: `mini-mode-btn ${canvasUnit === u ? 'active' : ''}`, onClick: () => {
                        editingAxisRef.current = null;
                        update({ canvasUnit: u });
                    }, title: u === 'in'
                        ? 'Inches (default artwork print size)'
                        : u === 'cm'
                            ? 'Centimeters'
                            : u === 'mm'
                                ? 'Millimeters'
                                : `Pixels @ ${safePpi} PPI` }, u)))),
                h("div", { style: {
                        display: 'grid',
                        gridTemplateColumns: '1fr auto 1fr auto',
                        gap: 6,
                        alignItems: 'end',
                    } },
                    h("div", { className: "flex flex-col gap-[5px]", style: { gap: 3 } },
                        h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "studio-canvas-w" },
                            "Width (",
                            canvasUnit,
                            ")"),
                        h("input", { id: "studio-canvas-w", type: "number", min: unitMin, max: unitMax, step: unitStep, className: "studio-input font-mono text-[12px]", value: wDraft, onFocus: () => {
                                editingAxisRef.current = 'width';
                            }, onChange: (e) => handleDimChange('width', e.target.value), onBlur: () => commitDim('width', wDraft), onKeyDown: (e) => {
                                if (e.key === 'Enter')
                                    e.currentTarget.blur();
                            } })),
                    h("button", { type: "button", className: `chip-btn ${aspectLocked ? 'active' : ''}`, style: { padding: '6px 7px', marginBottom: 1 }, onClick: () => setAspectLocked((v) => !v), title: aspectLocked
                            ? 'Aspect ratio locked (click to unlock)'
                            : 'Aspect ratio unlocked (click to lock)' }, aspectLocked ? h(Lock, { size: 12 }) : h(Unlock, { size: 12 })),
                    h("div", { className: "flex flex-col gap-[5px]", style: { gap: 3 } },
                        h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "studio-canvas-h" },
                            "Height (",
                            canvasUnit,
                            ")"),
                        h("input", { id: "studio-canvas-h", type: "number", min: unitMin, max: unitMax, step: unitStep, className: "studio-input font-mono text-[12px]", value: hDraft, onFocus: () => {
                                editingAxisRef.current = 'height';
                            }, onChange: (e) => handleDimChange('height', e.target.value), onBlur: () => commitDim('height', hDraft), onKeyDown: (e) => {
                                if (e.key === 'Enter')
                                    e.currentTarget.blur();
                            } })),
                    h("button", { type: "button", className: "chip-btn", style: { padding: '6px 7px', marginBottom: 1 }, onClick: () => {
                            editingAxisRef.current = null;
                            applyArtworkSizeInches(artworkSizeIn.height, artworkSizeIn.width);
                        }, title: "Swap Width & Height (Portrait \u2194 Landscape)" },
                        h(ArrowLeftRight, { size: 12 }))),
                h("div", { className: "flex flex-wrap gap-[5px]" }, STUDIO_CANVAS_PRESETS.map((sz) => (h("button", { key: sz.label, type: "button", className: `chip-btn ${Math.abs(artworkSizeIn.width - sz.wIn) < 0.02 &&
                        Math.abs(artworkSizeIn.height - sz.hIn) < 0.02
                        ? 'active'
                        : ''}`, onClick: () => {
                        editingAxisRef.current = null;
                        applyArtworkSizeInches(sz.wIn, sz.hIn);
                    } }, sz.label)))),
                h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" },
                    "Physical ",
                    h("strong", null, "artwork print size"),
                    " (not paper size)",
                    ' ',
                    canvasUnit === 'px'
                        ? `• ${safePpi} PPI (${formatCanvasUnitValue(artworkSizeIn.width, 'in')}×${formatCanvasUnitValue(artworkSizeIn.height, 'in')} in)`
                        : `• ${Math.round(artworkSizeIn.width * safePpi)}×${Math.round(artworkSizeIn.height * safePpi)} px @ ${safePpi} PPI`,
                    ".")))));
};
