import { h, Fragment, useEffect, useRef, useState } from '../core/reactive.js';
import { Activity, Circle, Eye, Glasses, Layers, Scan, ShieldCheck, SplitSquareHorizontal, Square, SunMedium, } from '../core/icons.js';
import { createFilteredCanvas } from '../engine/compositor.js';
import { SliderValueInput } from './SliderValueInput.js';
export const StudioViewport = ({ artworkCanvas, pair, telemetry, viewMode, onViewModeChange, isDrawMode, brushSize, isEraser, drawingCanvasRef, onDrawingUpdated, onDrawingStrokeEnd, }) => {
    const displayCanvasRef = useRef(null);
    const containerRef = useRef(null);
    // Interactive Spy Lens state (normalized 0..1 coordinates on canvas)
    const [lensPos, setLensPos] = useState({ x: 0.5, y: 0.5 });
    const [lensRadius, setLensRadius] = useState(145);
    const [lensShape, setLensShape] = useState('circle');
    const [lensFollowMouse, setLensFollowMouse] = useState(true);
    const [spyFilterType, setSpyFilterType] = useState('lens-a');
    const [splitX, setSplitX] = useState(0.5);
    const [draggingSplit, setDraggingSplit] = useState(false);
    const [draggingLens, setDraggingLens] = useState(false);
    // Freehand drawing tracking
    const isPaintingRef = useRef(false);
    const lastPtRef = useRef(null);
    // Cached filtered canvas so dragging/hovering the spy lens or split curtain stays 60 FPS!
    const filteredCacheRef = useRef(null);
    const viewModes = [
        { id: 'naked', label: 'Naked Eye', icon: h(Eye, { size: 14 }), tip: 'Original unfiltered image' },
        {
            id: 'spy-lens',
            label: 'Spy Lens',
            icon: h(Glasses, { size: 14 }),
            tip: `Glide a virtual ${pair.lensAShort} decoder glass across the artwork!`,
            accent: 'lens-a',
        },
        {
            id: 'split-wipe',
            label: 'Split Wipe',
            icon: h(SplitSquareHorizontal, { size: 14 }),
            tip: `Drag divider comparing Naked Eye vs ${pair.lensAName}`,
        },
        {
            id: 'lens-a',
            label: pair.lensAName,
            icon: h(Layers, { size: 14 }),
            tip: `Full realistic physical ${pair.lensAName.toLowerCase()}`,
            accent: 'lens-a',
        },
        {
            id: 'pass-pure',
            label: `Pure ${pair.passChannelChar}`,
            icon: h(Scan, { size: 14 }),
            tip: `Isolated pure ${pair.passChannelChar} channel (grayscale)`,
        },
        {
            id: 'lens-b',
            label: pair.lensBShort,
            icon: h(SunMedium, { size: 14 }),
            tip: `Opposite ${pair.lensBName} (reveals decoy or Dual-Lens Layer B)`,
            accent: 'lens-b',
        },
        {
            id: 'luminance-audit',
            label: 'Stealth Check',
            icon: h(Activity, { size: 14 }),
            tip: 'Perceptual grayscale luminance — verify no obvious brightness leak to naked eye',
        },
    ];
    useEffect(() => {
        if (!artworkCanvas) {
            filteredCacheRef.current = null;
            return;
        }
        const filterKey = viewMode === 'spy-lens' || viewMode === 'split-wipe'
            ? spyFilterType
            : viewMode === 'naked'
                ? null
                : viewMode;
        if (filterKey) {
            filteredCacheRef.current = createFilteredCanvas(artworkCanvas, filterKey, pair, 0);
        }
        else {
            filteredCacheRef.current = null;
        }
    }, [artworkCanvas, viewMode, spyFilterType, pair]);
    // Paint final viewport canvas whenever source, filter cache, lens position, or split changes
    useEffect(() => {
        const out = displayCanvasRef.current;
        if (!out || !artworkCanvas)
            return;
        if (out.width !== artworkCanvas.width || out.height !== artworkCanvas.height) {
            out.width = artworkCanvas.width;
            out.height = artworkCanvas.height;
        }
        const ctx = out.getContext('2d');
        const w = out.width;
        const h = out.height;
        ctx.clearRect(0, 0, w, h);
        if (viewMode === 'naked') {
            ctx.drawImage(artworkCanvas, 0, 0);
            return;
        }
        const filtered = filteredCacheRef.current;
        if (!filtered) {
            ctx.drawImage(artworkCanvas, 0, 0);
            return;
        }
        const activeAccentColor = spyFilterType === 'lens-b'
            ? pair.lensBColor
            : spyFilterType === 'pass-pure'
                ? '#ffffff'
                : pair.lensAColor;
        if (viewMode === 'split-wipe') {
            const cutX = Math.round(splitX * w);
            ctx.drawImage(artworkCanvas, 0, 0);
            ctx.save();
            ctx.beginPath();
            ctx.rect(cutX, 0, w - cutX, h);
            ctx.clip();
            ctx.drawImage(filtered, 0, 0);
            ctx.restore();
            // Draw crisp divider line & grab handle
            ctx.save();
            ctx.strokeStyle = activeAccentColor;
            ctx.lineWidth = Math.max(2, w / 340);
            ctx.beginPath();
            ctx.moveTo(cutX, 0);
            ctx.lineTo(cutX, h);
            ctx.stroke();
            ctx.fillStyle = '#0e1017';
            ctx.strokeStyle = activeAccentColor;
            ctx.lineWidth = Math.max(2, w / 300);
            ctx.beginPath();
            ctx.arc(cutX, h / 2, Math.max(15, w * 0.022), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = `700 ${Math.max(11, Math.round(w * 0.015))}px "Inter", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('⇄', cutX, h / 2);
            ctx.restore();
            return;
        }
        if (viewMode === 'spy-lens') {
            ctx.drawImage(artworkCanvas, 0, 0);
            const cx = lensPos.x * w;
            const cy = lensPos.y * h;
            const r = lensRadius * (w / 800);
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
            ctx.shadowBlur = 22;
            ctx.shadowOffsetY = 8;
            ctx.beginPath();
            if (lensShape === 'circle') {
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
            }
            else {
                ctx.roundRect(cx - r * 1.3, cy - r * 0.85, r * 2.6, r * 1.7, 16);
            }
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fill();
            ctx.restore();
            ctx.save();
            ctx.beginPath();
            if (lensShape === 'circle') {
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
            }
            else {
                ctx.roundRect(cx - r * 1.3, cy - r * 0.85, r * 2.6, r * 1.7, 16);
            }
            ctx.clip();
            ctx.drawImage(filtered, 0, 0);
            // Specular glass sheen
            const sheen = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.6, cy + r * 0.6);
            sheen.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
            sheen.addColorStop(0.28, 'rgba(255, 255, 255, 0.04)');
            sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(cx - r * 1.5, cy - r * 1.5, r * 3, r * 3);
            ctx.restore();
            ctx.save();
            ctx.beginPath();
            if (lensShape === 'circle') {
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
            }
            else {
                ctx.roundRect(cx - r * 1.3, cy - r * 0.85, r * 2.6, r * 1.7, 16);
            }
            ctx.strokeStyle = activeAccentColor;
            ctx.lineWidth = Math.max(3, w / 220);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
            return;
        }
        ctx.drawImage(filtered, 0, 0);
    }, [artworkCanvas, viewMode, lensPos, lensRadius, lensShape, spyFilterType, splitX, pair]);
    const getCanvasCoords = (e) => {
        const canvas = displayCanvasRef.current;
        if (!canvas)
            return { nx: 0.5, ny: 0.5, px: 0, py: 0 };
        const rect = canvas.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        return { nx, ny, px: nx * canvas.width, py: ny * canvas.height };
    };
    const paintStroke = (from, to) => {
        const drawCanvas = drawingCanvasRef.current;
        const display = displayCanvasRef.current;
        if (!drawCanvas || !display)
            return;
        const ctx = drawCanvas.getContext('2d');
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = brushSize * (drawCanvas.width / 800);
        if (isEraser) {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.strokeStyle = 'rgba(0,0,0,1)';
        }
        else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = '#000000';
        }
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
        ctx.restore();
        onDrawingUpdated();
    };
    const handlePointerDown = (e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const { nx, ny, px, py } = getCanvasCoords(e);
        if (isDrawMode) {
            isPaintingRef.current = true;
            const drawCanvas = drawingCanvasRef.current;
            if (drawCanvas && displayCanvasRef.current) {
                const sx = (px / displayCanvasRef.current.width) * drawCanvas.width;
                const sy = (py / displayCanvasRef.current.height) * drawCanvas.height;
                lastPtRef.current = { x: sx, y: sy };
                paintStroke({ x: sx, y: sy }, { x: sx + 0.1, y: sy + 0.1 });
            }
            return;
        }
        if (viewMode === 'spy-lens') {
            setDraggingLens(true);
            setLensPos({ x: nx, y: ny });
        }
        else if (viewMode === 'split-wipe') {
            setDraggingSplit(true);
            setSplitX(nx);
        }
    };
    const handlePointerMove = (e) => {
        const { nx, ny, px, py } = getCanvasCoords(e);
        if (isDrawMode && isPaintingRef.current && lastPtRef.current) {
            const drawCanvas = drawingCanvasRef.current;
            if (drawCanvas && displayCanvasRef.current) {
                const sx = (px / displayCanvasRef.current.width) * drawCanvas.width;
                const sy = (py / displayCanvasRef.current.height) * drawCanvas.height;
                paintStroke(lastPtRef.current, { x: sx, y: sy });
                lastPtRef.current = { x: sx, y: sy };
            }
            return;
        }
        if (viewMode === 'spy-lens') {
            if (draggingLens || (lensFollowMouse && e.buttons === 0)) {
                setLensPos({ x: nx, y: ny });
            }
        }
        else if (viewMode === 'split-wipe' && draggingSplit) {
            setSplitX(nx);
        }
    };
    const handlePointerUp = () => {
        const wasPainting = isPaintingRef.current;
        isPaintingRef.current = false;
        lastPtRef.current = null;
        setDraggingLens(false);
        setDraggingSplit(false);
        if (wasPainting) {
            onDrawingStrokeEnd?.();
        }
    };
    const handleWheel = (e) => {
        if (viewMode === 'spy-lens') {
            e.preventDefault();
            setLensRadius((r) => Math.max(60, Math.min(320, r - e.deltaY * 0.18)));
        }
    };
    const cursorClass = isDrawMode
        ? 'cursor-draw'
        : viewMode === 'spy-lens'
            ? 'cursor-lens'
            : viewMode === 'split-wipe'
                ? 'cursor-split'
                : '';
    return (h("div", { className: "viewport-stage", ref: containerRef },
        h("div", { className: "absolute top-3.5 right-4 flex items-center gap-2 z-[15]" },
            h("div", { className: "inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-full bg-[#0f1118]/85 backdrop-blur-md border border-white/[0.08] text-[11px]", title: "How invisible the secret is to the naked eye" },
                h(ShieldCheck, { size: 13, style: { color: pair.lensBColor } }),
                h("span", { className: "text-ink-muted font-medium" }, "Stealth"),
                h("span", { className: "font-mono font-semibold text-ink" },
                    telemetry.stealthScore,
                    "%")),
            h("div", { className: "inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-full bg-[#0f1118]/85 backdrop-blur-md border border-white/[0.08] text-[11px]", title: `Signal contrast through the ${pair.lensAName.toLowerCase()}` },
                h(Eye, { size: 13, style: { color: pair.lensAColor } }),
                h("span", { className: "text-ink-muted font-medium" }, "Reveal Clarity"),
                h("span", { className: "font-mono font-semibold text-ink" },
                    telemetry.revealClarity,
                    "%")),
            h("div", { className: "inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-full bg-[#0f1118]/85 backdrop-blur-md border border-white/[0.08] text-[11px] max-[980px]:hidden", title: `${pair.passChannelChar}-channel drop vs Naked-eye brightness drop` },
                h("span", { className: "text-ink-muted font-medium" },
                    "\u0394",
                    pair.passChannelChar),
                h("span", { className: "font-mono font-semibold text-ink" }, telemetry.passChannelDelta),
                h("span", { className: "text-ink-muted" }, "/"),
                h("span", { className: "text-ink-muted font-medium" }, "\u0394Y"),
                h("span", { className: "font-mono font-semibold text-ink" }, telemetry.nakedLuminanceDelta)),
            h("div", { className: `telemetry-badge ${telemetry.printReadiness === 'Optimal'
                    ? 'badge-good'
                    : telemetry.printReadiness === 'Good'
                        ? 'badge-ok'
                        : 'badge-warn'}`, title: `Estimated readability through physical ${pair.lensAName.toLowerCase()} cellophane` },
                "Print: ",
                telemetry.printReadiness)),
        isDrawMode && (h("div", { className: "stage-hint-pill draw-active" },
            "Freehand Sketch Active \u2014 Draw directly on the artwork (",
            isEraser ? 'Eraser' : 'Brush',
            ' ',
            brushSize,
            "px)")),
        !isDrawMode && viewMode === 'spy-lens' && (h("div", { className: "stage-hint-pill" }, lensFollowMouse
            ? `Move cursor over artwork to glide ${pair.lensAShort} lens • Scroll wheel to resize`
            : `Drag the virtual ${pair.lensAShort} lens across the canvas • Scroll wheel to resize`)),
        !isDrawMode && viewMode === 'split-wipe' && (h("div", { className: "stage-hint-pill" },
            "Drag horizontally to wipe between Naked Eye (Left) and ",
            pair.lensAName,
            " (Right)")),
        h("div", { className: "max-w-full max-h-full flex items-center justify-center rounded-[10px] shadow-[0_24px_70px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.08)] overflow-hidden bg-white" },
            h("canvas", { ref: displayCanvasRef, className: `studio-canvas ${cursorClass}`, onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerCancel: handlePointerUp, onWheel: handleWheel })),
        h("div", { className: "absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-20 max-w-[calc(100%-28px)]" },
            h("div", { className: "flex items-center gap-[3px] p-[5px] rounded-full bg-[#10121a]/92 backdrop-blur-lg border border-white/[0.16] shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-x-auto" }, viewModes.map((m) => (h("button", { key: m.id, type: "button", className: `lens-btn ${viewMode === m.id ? 'active' : ''} ${m.accent === 'lens-a' ? 'lens-a-accent' : m.accent === 'lens-b' ? 'lens-b-accent' : ''}`, onClick: () => onViewModeChange(m.id), title: m.tip },
                m.icon,
                h("span", null, m.label))))),
            (viewMode === 'spy-lens' || viewMode === 'split-wipe') && (h("div", { className: "flex items-center gap-3.5 px-3.5 py-[5px] rounded-full bg-[#0e1017]/90 backdrop-blur-md border border-white/[0.08] text-[11px]" },
                h("div", { className: "inline-flex items-center gap-[5px]" },
                    h("span", { className: "text-ink-muted font-medium" }, "Glass Type:"),
                    h("button", { type: "button", className: `mini-pill ${spyFilterType === 'lens-a' ? 'active-lens-a' : ''}`, onClick: () => setSpyFilterType('lens-a') }, pair.lensAShort),
                    h("button", { type: "button", className: `mini-pill ${spyFilterType === 'pass-pure' ? 'active' : ''}`, onClick: () => setSpyFilterType('pass-pure') },
                        "Pure ",
                        pair.passChannelChar),
                    h("button", { type: "button", className: `mini-pill ${spyFilterType === 'lens-b' ? 'active-lens-b' : ''}`, onClick: () => setSpyFilterType('lens-b') }, pair.lensBShort)),
                viewMode === 'spy-lens' && (h(Fragment, null,
                    h("div", { className: "inline-flex items-center gap-[5px]" },
                        h("button", { type: "button", className: `mini-pill ${lensShape === 'circle' ? 'active' : ''}`, onClick: () => setLensShape('circle'), title: "Round magnifying lens" },
                            h(Circle, { size: 11 }),
                            " Round"),
                        h("button", { type: "button", className: `mini-pill ${lensShape === 'card' ? 'active' : ''}`, onClick: () => setLensShape('card'), title: "Rectangular spy decoder card" },
                            h(Square, { size: 11 }),
                            " Spy Card")),
                    h("div", { className: "inline-flex items-center gap-[5px]" },
                        h("button", { type: "button", className: `mini-pill ${lensFollowMouse ? 'active' : ''}`, onClick: () => setLensFollowMouse((v) => !v), title: "Glide spy glass under cursor automatically or lock to drag-only" }, lensFollowMouse ? 'Hover Glide' : 'Drag Only')),
                    h("div", { className: "inline-flex items-center gap-[5px]" },
                        h("span", { className: "text-ink-muted font-medium" }, "Size"),
                        h("input", { type: "range", min: 65, max: 300, value: lensRadius, onChange: (e) => setLensRadius(Number(e.target.value)), className: "dock-slider" }),
                        h(SliderValueInput, { value: lensRadius, min: 65, max: 300, step: 5, decimals: 0, unit: "px", compact: true, ariaLabel: "Spy lens size in pixels", onChange: (v) => setLensRadius(Math.round(v)) })))))))));
};
