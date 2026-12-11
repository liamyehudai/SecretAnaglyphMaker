import { h, Fragment, useEffect, useRef, useState } from '../core/reactive.js';
import { Camera, CameraOff, Eye, Glasses, ImagePlus, Layers, Redo2, Scan, Sparkles, SplitSquareHorizontal, Undo2, Wand2, } from '../core/icons.js';
import { applyOpticalFilterToImageData } from '../engine/compositor.js';
import { isRedoShortcut, isUndoShortcut, redoShortcutLabel, undoShortcutLabel, useUndoRedo, } from '../engine/undoRedo.js';
import { SliderValueInput } from './SliderValueInput.js';
const BUILTIN_EXAMPLES = [
    {
        id: 'ex1',
        file: './assets/examples/example-1-binary.png',
        title: 'Example 1 — Binary Coordinates',
        presetId: 'binary-coordinates',
        recommendedComp: 0,
        recommendedContrast: false,
        recommendedBlur: 0,
        revealedContent: 'Hidden GPS coordinates embedded in an R=255 pixel & binary matrix',
        analysis: 'Pure digital R-channel mastery: the entire red/yellow/white mosaic & 0/1 binary grid stays pinned at R ≈ 255, while hidden text drops R subtly with G & B balanced for iso-luminance. Almost invisible to the naked eye; spotless under a Red lens.',
    },
    {
        id: 'ex2',
        file: './assets/examples/example-2-badge.png',
        title: 'Example 2 — Red Reveal Badge',
        presetId: 'red-reveal-badge',
        recommendedComp: 0,
        recommendedContrast: false,
        recommendedBlur: 0,
        revealedContent: 'Vanishing white decoy headline over a secret labyrinth reveal',
        analysis: 'Pure white text on a pure R=255 crimson badge shares maximum red-channel luminance — so the bold decoy headline vanishes completely through a red lens, exposing the secret message woven into the labyrinth.',
    },
    {
        id: 'ex3',
        file: './assets/examples/example-3-maze.png',
        title: 'Example 3 — Maze Postcard',
        presetId: 'maze-postcard',
        recommendedComp: 0,
        recommendedContrast: true,
        recommendedBlur: 0,
        revealedContent: 'Hidden vector map & trivia copy beneath repeating maze tiles',
        analysis: 'Combines repeating geometric maze tiles and pixel confetti noise with subtractive CMY overprint over continuous-tone silhouettes and body text. Auto-Stretch Contrast pops subtle channel differences instantly.',
    },
    {
        id: 'ex4',
        file: './assets/examples/example-4-scribble.png',
        title: 'Example 4 — Tangled Scribble Loops',
        presetId: 'tangled-scribble',
        recommendedComp: 0,
        recommendedContrast: false,
        recommendedBlur: 0,
        revealedContent: 'Hidden message camouflaged inside dense overlapping crimson coils',
        analysis: 'Dense overlapping crimson, coral & hot-pink hand-drawn Bezier loops shatter character edge continuity completely to the naked eye while remaining completely transparent to the red filter.',
    },
    {
        id: 'ex5',
        file: './assets/examples/example-5-spirograph.png',
        title: 'Example 5 — Speech Bubble Spirograph',
        presetId: 'speech-spirograph',
        recommendedComp: 0,
        recommendedContrast: false,
        recommendedBlur: 0,
        revealedContent: 'Secret text woven inside a geometric spirograph speech bubble',
        analysis: 'Custom speech-bubble shape mask filled with dense intersecting circular arcs in vermilion red, encoding subtle ink-weave secret strokes inside the tight geometric web.',
    },
];
export const DecoderLab = ({ pair, onSelectPair, onMimicPreset }) => {
    const params = new URLSearchParams(window.location.search);
    const initialEx = BUILTIN_EXAMPLES.find((e) => e.id === params.get('example')) ?? BUILTIN_EXAMPLES[0];
    const onSelectPairRef = useRef(onSelectPair);
    onSelectPairRef.current = onSelectPair;
    const pairIdRef = useRef(pair.id);
    pairIdRef.current = pair.id;
    const { present: decoderState, presentRef: decoderStateRef, set: setDecoderState, undo: undoDecoder, redo: redoDecoder, canUndo: canUndoDecoder, canRedo: canRedoDecoder, } = useUndoRedo(() => ({
        selectedExampleId: initialEx.id,
        sourceUrl: initialEx.file,
        sourceName: initialEx.title,
        pairId: pair.id,
        viewMode: 'split-wipe',
        spyType: 'lens-a',
        inkComp: initialEx.recommendedComp,
        autoContrast: initialEx.recommendedContrast,
        blurRadius: initialEx.recommendedBlur,
    }), {
        maxHistory: 60,
        mergeWindowMs: 650,
        onRestore: (restored) => {
            if (restored.pairId !== pairIdRef.current) {
                onSelectPairRef.current(restored.pairId);
            }
        },
    });
    // Record HeaderBar chromatic pair changes in Decoder Lab history too
    useEffect(() => {
        if (pair.id !== decoderStateRef.current.pairId) {
            setDecoderState((prev) => ({ ...prev, pairId: pair.id }), { merge: false });
        }
    }, [pair.id, decoderStateRef, setDecoderState]);
    // Decoder Lab Undo / Redo keyboard shortcuts
    useEffect(() => {
        const onKeyDown = (e) => {
            if (isRedoShortcut(e)) {
                e.preventDefault();
                redoDecoder();
            }
            else if (isUndoShortcut(e)) {
                e.preventDefault();
                undoDecoder();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [undoDecoder, redoDecoder]);
    const selectedExample = BUILTIN_EXAMPLES.find((e) => e.id === decoderState.selectedExampleId) ?? null;
    const { sourceUrl, sourceName, viewMode, spyType, inkComp, autoContrast, blurRadius } = decoderState;
    const [loadedImg, setLoadedImg] = useState(null);
    const [lensPos, setLensPos] = useState({ x: 0.5, y: 0.5 });
    const [lensRadius, setLensRadius] = useState(145);
    const [splitX, setSplitX] = useState(0.42);
    const [dragging, setDragging] = useState(false);
    const [rgbStats, setRgbStats] = useState(null);
    // Webcam state
    const [webcamActive, setWebcamActive] = useState(false);
    const [webcamError, setWebcamError] = useState(null);
    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const rafRef = useRef(null);
    const displayCanvasRef = useRef(null);
    const sourceCanvasRef = useRef(null);
    const filteredCanvasRef = useRef(null);
    const fileInputRef = useRef(null);
    // Load image whenever sourceUrl changes
    useEffect(() => {
        if (webcamActive)
            return;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            setLoadedImg(img);
        };
        img.src = sourceUrl;
    }, [sourceUrl, webcamActive]);
    // Process static image -> sourceCanvas + filteredCanvas + RGB channel stats
    useEffect(() => {
        if (webcamActive || !loadedImg)
            return;
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(loadedImg.naturalWidth, loadedImg.naturalHeight));
        const w = Math.max(1, Math.round(loadedImg.naturalWidth * scale));
        const h = Math.max(1, Math.round(loadedImg.naturalHeight * scale));
        const src = document.createElement('canvas');
        src.width = w;
        src.height = h;
        const sctx = src.getContext('2d');
        sctx.drawImage(loadedImg, 0, 0, w, h);
        sourceCanvasRef.current = src;
        // Quick RGB stats
        const rawData = sctx.getImageData(0, 0, w, h).data;
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        for (let i = 0; i < rawData.length; i += 16) {
            sr += rawData[i];
            sg += rawData[i + 1];
            sb += rawData[i + 2];
            cnt++;
        }
        setRgbStats({
            avgR: Math.round(sr / Math.max(1, cnt)),
            avgG: Math.round(sg / Math.max(1, cnt)),
            avgB: Math.round(sb / Math.max(1, cnt)),
            w: loadedImg.naturalWidth,
            h: loadedImg.naturalHeight,
        });
        const filterKey = viewMode === 'spy-lens' || viewMode === 'split-wipe'
            ? spyType
            : viewMode === 'naked'
                ? 'lens-a'
                : viewMode;
        const filt = document.createElement('canvas');
        filt.width = w;
        filt.height = h;
        const fctx = filt.getContext('2d');
        fctx.drawImage(src, 0, 0);
        const id = fctx.getImageData(0, 0, w, h);
        applyOpticalFilterToImageData(id, filterKey, pair, inkComp);
        // Optional Auto-Contrast Stretch (critical for subtle or photographed hidden messages!)
        if (autoContrast) {
            const d = id.data;
            // Compute 2nd and 98th percentile of max channel for clean stretch
            const hist = new Uint32Array(256);
            for (let i = 0; i < d.length; i += 4) {
                const v = Math.max(d[i], d[i + 1], d[i + 2]);
                hist[v]++;
            }
            const total = w * h;
            let acc = 0;
            let lo = 0;
            let hi = 255;
            for (let v = 0; v < 256; v++) {
                acc += hist[v];
                if (acc >= total * 0.02) {
                    lo = v;
                    break;
                }
            }
            acc = 0;
            for (let v = 255; v >= 0; v--) {
                acc += hist[v];
                if (acc >= total * 0.02) {
                    hi = v;
                    break;
                }
            }
            const span = Math.max(12, hi - lo);
            for (let i = 0; i < d.length; i += 4) {
                d[i] = Math.max(0, Math.min(255, Math.round(((d[i] - lo) / span) * 255)));
                d[i + 1] = Math.max(0, Math.min(255, Math.round(((d[i + 1] - lo) / span) * 255)));
                d[i + 2] = Math.max(0, Math.min(255, Math.round(((d[i + 2] - lo) / span) * 255)));
            }
        }
        fctx.putImageData(id, 0, 0);
        // Optional mild Gaussian blur denoiser (cleans high-frequency printed lines on Ex 4 & Ex 5!)
        if (blurRadius > 0.1) {
            const blurred = document.createElement('canvas');
            blurred.width = w;
            blurred.height = h;
            const bctx = blurred.getContext('2d');
            bctx.filter = `blur(${blurRadius}px)`;
            bctx.drawImage(filt, 0, 0);
            filteredCanvasRef.current = blurred;
        }
        else {
            filteredCanvasRef.current = filt;
        }
        paintDisplay();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loadedImg, viewMode, spyType, inkComp, autoContrast, blurRadius, pair, webcamActive]);
    const paintDisplay = () => {
        const out = displayCanvasRef.current;
        const src = sourceCanvasRef.current;
        const filt = filteredCanvasRef.current;
        if (!out || !src)
            return;
        if (out.width !== src.width || out.height !== src.height) {
            out.width = src.width;
            out.height = src.height;
        }
        const ctx = out.getContext('2d');
        const w = out.width;
        const h = out.height;
        if (viewMode === 'naked' || !filt) {
            ctx.drawImage(src, 0, 0);
            return;
        }
        if (viewMode === 'split-wipe') {
            const cutX = Math.round(splitX * w);
            ctx.drawImage(src, 0, 0);
            ctx.save();
            ctx.beginPath();
            ctx.rect(cutX, 0, w - cutX, h);
            ctx.clip();
            ctx.drawImage(filt, 0, 0);
            ctx.restore();
            ctx.strokeStyle =
                spyType === 'lens-b'
                    ? pair.lensBColor
                    : spyType === 'pass-pure'
                        ? '#ffffff'
                        : pair.lensAColor;
            ctx.lineWidth = Math.max(2, w / 340);
            ctx.beginPath();
            ctx.moveTo(cutX, 0);
            ctx.lineTo(cutX, h);
            ctx.stroke();
            return;
        }
        if (viewMode === 'spy-lens') {
            ctx.drawImage(src, 0, 0);
            const cx = lensPos.x * w;
            const cy = lensPos.y * h;
            const r = lensRadius * (w / 780);
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.55)';
            ctx.shadowBlur = 20;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fill();
            ctx.restore();
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(filt, 0, 0);
            ctx.restore();
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle =
                spyType === 'lens-b'
                    ? pair.lensBColor
                    : spyType === 'pass-pure'
                        ? 'rgba(255,255,255,0.9)'
                        : pair.lensAColor;
            ctx.lineWidth = Math.max(3, w / 220);
            ctx.stroke();
            ctx.restore();
            return;
        }
        ctx.drawImage(filt, 0, 0);
    };
    useEffect(() => {
        if (!webcamActive)
            paintDisplay();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lensPos, lensRadius, splitX, viewMode, spyType]);
    // Webcam Live Red Decoder Loop
    const stopWebcam = () => {
        if (rafRef.current)
            cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
        setWebcamActive(false);
    };
    const toggleWebcam = async () => {
        if (webcamActive) {
            stopWebcam();
            return;
        }
        setWebcamError(null);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment', width: { ideal: 960 }, height: { ideal: 720 } },
                audio: false,
            });
            streamRef.current = stream;
            const vid = document.createElement('video');
            vid.srcObject = stream;
            vid.muted = true;
            vid.playsInline = true;
            await vid.play();
            videoRef.current = vid;
            setWebcamActive(true);
        }
        catch {
            setWebcamError('Camera permission unavailable or no webcam detected.');
        }
    };
    useEffect(() => {
        if (!webcamActive)
            return;
        let active = true;
        const renderFrame = () => {
            if (!active)
                return;
            const vid = videoRef.current;
            const out = displayCanvasRef.current;
            if (vid && out && vid.readyState >= 2) {
                const w = vid.videoWidth || 640;
                const h = vid.videoHeight || 480;
                if (out.width !== w || out.height !== h) {
                    out.width = w;
                    out.height = h;
                }
                const ctx = out.getContext('2d');
                ctx.drawImage(vid, 0, 0, w, h);
                if (viewMode !== 'naked') {
                    const filterKey = viewMode === 'spy-lens' || viewMode === 'split-wipe' ? spyType : viewMode;
                    const id = ctx.getImageData(0, 0, w, h);
                    applyOpticalFilterToImageData(id, filterKey, pair, inkComp);
                    ctx.putImageData(id, 0, 0);
                }
            }
            rafRef.current = requestAnimationFrame(renderFrame);
        };
        rafRef.current = requestAnimationFrame(renderFrame);
        return () => {
            active = false;
            if (rafRef.current)
                cancelAnimationFrame(rafRef.current);
        };
    }, [webcamActive, viewMode, spyType, inkComp, pair]);
    useEffect(() => {
        return () => stopWebcam();
    }, []);
    const selectBuiltin = (ex) => {
        stopWebcam();
        if (pair.id !== 'red-cyan')
            onSelectPair('red-cyan');
        setDecoderState((prev) => ({
            ...prev,
            selectedExampleId: ex.id,
            sourceUrl: ex.file,
            sourceName: ex.title,
            pairId: 'red-cyan',
            inkComp: ex.recommendedComp,
            autoContrast: ex.recommendedContrast,
            blurRadius: ex.recommendedBlur,
        }), { merge: false });
    };
    const handleUpload = (file) => {
        stopWebcam();
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setDecoderState((prev) => ({
                    ...prev,
                    selectedExampleId: null,
                    sourceUrl: String(reader.result),
                    sourceName: file.name,
                    inkComp: 0.25,
                    autoContrast: false,
                    blurRadius: 0,
                }), { merge: false });
            }
        };
        reader.readAsDataURL(file);
    };
    const getCoords = (e) => {
        const c = displayCanvasRef.current;
        if (!c)
            return { nx: 0.5, ny: 0.5 };
        const r = c.getBoundingClientRect();
        return {
            nx: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
            ny: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
        };
    };
    return (h("div", { className: "flex-1 flex min-h-0 overflow-hidden" },
        h("aside", { className: "w-[348px] max-[980px]:w-[300px] shrink-0 bg-surface border-r border-white/[0.08] flex flex-col min-h-0" },
            h("div", { className: "studio-scroll flex-1 overflow-y-auto p-3" },
                h("div", { className: "flex flex-col gap-2.5" },
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(ImagePlus, { size: 14 }),
                                h("span", null, "Decode Any Image or Card"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("input", { ref: fileInputRef, type: "file", accept: "image/*", style: { display: 'none' }, onChange: (e) => {
                                    const f = e.target.files?.[0];
                                    if (f)
                                        handleUpload(f);
                                    e.target.value = '';
                                } }),
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: "btn-secondary w-full", onClick: () => fileInputRef.current?.click() },
                                    h(ImagePlus, { size: 14 }),
                                    " Upload Image"),
                                h("button", { type: "button", className: `btn-secondary w-full ${webcamActive ? 'btn-active-red' : ''}`, onClick: toggleWebcam },
                                    webcamActive ? h(CameraOff, { size: 14 }) : h(Camera, { size: 14 }),
                                    webcamActive ? 'Stop Cam' : 'Live Cam')),
                            webcamError && h("p", { className: "m-0 text-[11px] text-[#ff8080]" }, webcamError))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Sparkles, { size: 14 }),
                                h("span", null, "Built-in Example Gallery"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "flex flex-col gap-1.5" }, BUILTIN_EXAMPLES.map((ex) => (h("button", { key: ex.id, type: "button", className: `example-row ${selectedExample?.id === ex.id ? 'active' : ''}`, onClick: () => selectBuiltin(ex) },
                                h("img", { src: ex.file, alt: ex.title, className: "w-[46px] h-[46px] object-cover rounded-[6px] shrink-0 border border-white/[0.08]" }),
                                h("div", { className: "min-w-0 flex-1" },
                                    h("div", { className: "text-[11.5px] font-semibold text-ink mb-0.5" }, ex.title),
                                    h("div", { className: "text-[10.5px] text-ink-secondary line-clamp-2 leading-[1.3]" }, ex.revealedContent)))))))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Wand2, { size: 14 }),
                                h("span", null, "Physical Photo Ink Compensator"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "flex flex-col gap-[5px]" },
                                h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                    h("span", null,
                                        pair.passChannelChar,
                                        "-Ink Camera Compensation (k)"),
                                    h(SliderValueInput, { value: inkComp, min: 0, max: 0.85, step: 0.02, decimals: 2, ariaLabel: "Ink camera compensation factor", onChange: (v) => setDecoderState((prev) => ({ ...prev, inkComp: v })) })),
                                h("input", { type: "range", min: 0, max: 0.85, step: 0.02, value: inkComp, onChange: (e) => setDecoderState((prev) => ({ ...prev, inkComp: Number(e.target.value) })) }),
                                h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" },
                                    "Camera photos darken printed camouflage ink. Computing",
                                    ' ',
                                    h("code", null,
                                        pair.passChannelChar,
                                        " + k\u00B7(",
                                        pair.passChannelChar,
                                        " \u2212 (",
                                        pair.blockChannelLabel,
                                        ")/2)"),
                                    ' ',
                                    "cancels printed ink just like real ",
                                    pair.lensAName.toLowerCase(),
                                    " cellophane!")),
                            h("div", { className: "flex flex-col gap-[5px]" },
                                h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                    h("span", null, "Texture Soften Blur"),
                                    h(SliderValueInput, { value: blurRadius, min: 0, max: 4, step: 0.2, decimals: 1, unit: "px", ariaLabel: "Texture soften blur in pixels", onChange: (v) => setDecoderState((prev) => ({ ...prev, blurRadius: v })) })),
                                h("input", { type: "range", min: 0, max: 4, step: 0.2, value: blurRadius, onChange: (e) => setDecoderState((prev) => ({ ...prev, blurRadius: Number(e.target.value) })) })),
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: `chip-btn ${autoContrast ? 'active' : ''}`, onClick: () => setDecoderState((prev) => ({ ...prev, autoContrast: !prev.autoContrast }), {
                                        merge: false,
                                    }) }, "Auto-Stretch Contrast"),
                                h("button", { type: "button", className: "chip-btn", onClick: () => setDecoderState((prev) => ({
                                        ...prev,
                                        inkComp: 0,
                                        autoContrast: false,
                                        blurRadius: 0,
                                    }), { merge: false }) }, "Reset")))),
                    selectedExample && (h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden !border-red-500/30" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Scan, { size: 14 }),
                                h("span", null, "Optical Analysis"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("p", { className: "m-0 text-[11.5px] leading-[1.5] text-ink-secondary" }, selectedExample.analysis),
                            rgbStats && (h("div", { className: "flex flex-col gap-[5px] mt-1.5" },
                                h("div", { className: "grid grid-cols-[14px_1fr_28px] items-center gap-2 font-mono text-[10.5px]" },
                                    h("span", null, "R"),
                                    h("div", { className: "h-1.5 rounded-full bg-white/[0.08] overflow-hidden [&>div]:h-full [&>div]:rounded-full" },
                                        h("div", { style: { width: `${(rgbStats.avgR / 255) * 100}%`, background: '#ff3b3b' } })),
                                    h("span", { className: "font-mono text-[11px] text-ink" }, rgbStats.avgR)),
                                h("div", { className: "grid grid-cols-[14px_1fr_28px] items-center gap-2 font-mono text-[10.5px]" },
                                    h("span", null, "G"),
                                    h("div", { className: "h-1.5 rounded-full bg-white/[0.08] overflow-hidden [&>div]:h-full [&>div]:rounded-full" },
                                        h("div", { style: { width: `${(rgbStats.avgG / 255) * 100}%`, background: '#22c55e' } })),
                                    h("span", { className: "font-mono text-[11px] text-ink" }, rgbStats.avgG)),
                                h("div", { className: "grid grid-cols-[14px_1fr_28px] items-center gap-2 font-mono text-[10.5px]" },
                                    h("span", null, "B"),
                                    h("div", { className: "h-1.5 rounded-full bg-white/[0.08] overflow-hidden [&>div]:h-full [&>div]:rounded-full" },
                                        h("div", { style: { width: `${(rgbStats.avgB / 255) * 100}%`, background: '#3b82f6' } })),
                                    h("span", { className: "font-mono text-[11px] text-ink" }, rgbStats.avgB)))),
                            h("button", { type: "button", className: "btn-primary w-full", style: { marginTop: 10 }, onClick: () => onMimicPreset(selectedExample.presetId) },
                                h(Sparkles, { size: 14 }),
                                " Mimic This Technique in Studio"))))))),
        h("main", { className: "viewport-stage" },
            h("div", { className: "absolute top-3.5 right-4 flex items-center gap-2 z-[15]" },
                h("div", { className: "inline-flex items-center gap-[3px]" },
                    h("button", { type: "button", className: "btn-secondary history-icon-btn", disabled: !canUndoDecoder, onClick: undoDecoder, title: `Undo (${undoShortcutLabel()})`, "aria-label": "Undo" },
                        h(Undo2, { size: 13 })),
                    h("button", { type: "button", className: "btn-secondary history-icon-btn", disabled: !canRedoDecoder, onClick: redoDecoder, title: `Redo (${redoShortcutLabel()})`, "aria-label": "Redo" },
                        h(Redo2, { size: 13 }))),
                h("div", { className: "inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-full bg-[#0f1118]/85 backdrop-blur-md border border-white/[0.08] text-[11px]" },
                    h("span", { className: "text-ink-muted font-medium" }, "Inspecting"),
                    h("span", { className: "font-mono font-semibold text-ink" }, webcamActive ? 'Live Camera Feed' : sourceName)),
                rgbStats && !webcamActive && (h("div", { className: "inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-full bg-[#0f1118]/85 backdrop-blur-md border border-white/[0.08] text-[11px] max-[980px]:hidden" },
                    h("span", { className: "text-ink-muted font-medium" }, "Native"),
                    h("span", { className: "font-mono font-semibold text-ink" },
                        rgbStats.w,
                        "\u00D7",
                        rgbStats.h)))),
            h("div", { className: "max-w-full max-h-full flex items-center justify-center rounded-[10px] shadow-[0_24px_70px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.08)] overflow-hidden bg-white" },
                h("canvas", { ref: displayCanvasRef, className: `studio-canvas ${viewMode === 'spy-lens' ? 'cursor-lens' : viewMode === 'split-wipe' ? 'cursor-split' : ''}`, onPointerDown: (e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDragging(true);
                        const { nx, ny } = getCoords(e);
                        if (viewMode === 'spy-lens')
                            setLensPos({ x: nx, y: ny });
                        else if (viewMode === 'split-wipe')
                            setSplitX(nx);
                    }, onPointerMove: (e) => {
                        const { nx, ny } = getCoords(e);
                        if (viewMode === 'spy-lens' && (dragging || e.buttons === 0)) {
                            setLensPos({ x: nx, y: ny });
                        }
                        else if (viewMode === 'split-wipe' && dragging) {
                            setSplitX(nx);
                        }
                    }, onPointerUp: () => setDragging(false), onWheel: (e) => {
                        if (viewMode === 'spy-lens') {
                            e.preventDefault();
                            setLensRadius((r) => Math.max(60, Math.min(300, r - e.deltaY * 0.18)));
                        }
                    } })),
            h("div", { className: "absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-20 max-w-[calc(100%-28px)]" },
                h("div", { className: "flex items-center gap-[3px] p-[5px] rounded-full bg-[#10121a]/92 backdrop-blur-lg border border-white/[0.16] shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-x-auto" }, [
                    { id: 'naked', label: 'Original', icon: h(Eye, { size: 14 }) },
                    { id: 'spy-lens', label: 'Spy Lens', icon: h(Glasses, { size: 14 }) },
                    { id: 'split-wipe', label: 'Split Wipe', icon: h(SplitSquareHorizontal, { size: 14 }) },
                    { id: 'lens-a', label: pair.lensAName, icon: h(Layers, { size: 14 }) },
                    { id: 'pass-pure', label: `Pure ${pair.passChannelChar}`, icon: h(Scan, { size: 14 }) },
                    { id: 'lens-b', label: pair.lensBShort, icon: h(Layers, { size: 14 }) },
                ].map((m) => (h("button", { key: m.id, type: "button", className: `lens-btn ${viewMode === m.id ? 'active' : ''} ${m.id === 'lens-a' || m.id === 'spy-lens'
                        ? 'lens-a-accent'
                        : m.id === 'lens-b'
                            ? 'lens-b-accent'
                            : ''}`, onClick: () => setDecoderState((prev) => ({ ...prev, viewMode: m.id }), { merge: false }) },
                    m.icon,
                    h("span", null, m.label))))),
                (viewMode === 'spy-lens' || viewMode === 'split-wipe') && (h("div", { className: "flex items-center gap-3.5 px-3.5 py-[5px] rounded-full bg-[#0e1017]/90 backdrop-blur-md border border-white/[0.08] text-[11px]" },
                    h("div", { className: "inline-flex items-center gap-[5px]" },
                        h("span", { className: "text-ink-muted font-medium" }, "Lens:"),
                        h("button", { type: "button", className: `mini-pill ${spyType === 'lens-a' ? 'active-lens-a' : ''}`, onClick: () => setDecoderState((prev) => ({ ...prev, spyType: 'lens-a' }), { merge: false }) }, pair.lensAShort),
                        h("button", { type: "button", className: `mini-pill ${spyType === 'pass-pure' ? 'active' : ''}`, onClick: () => setDecoderState((prev) => ({ ...prev, spyType: 'pass-pure' }), {
                                merge: false,
                            }) },
                            "Pure ",
                            pair.passChannelChar,
                            " Gray"),
                        h("button", { type: "button", className: `mini-pill ${spyType === 'lens-b' ? 'active-lens-b' : ''}`, onClick: () => setDecoderState((prev) => ({ ...prev, spyType: 'lens-b' }), { merge: false }) }, pair.lensBShort)),
                    viewMode === 'spy-lens' && (h("div", { className: "inline-flex items-center gap-[5px]" },
                        h("span", { className: "text-ink-muted font-medium" }, "Size"),
                        h("input", { type: "range", min: 65, max: 300, value: lensRadius, onChange: (e) => setLensRadius(Number(e.target.value)), className: "dock-slider" }),
                        h(SliderValueInput, { value: lensRadius, min: 65, max: 300, step: 5, decimals: 0, unit: "px", compact: true, ariaLabel: "Spy lens size in pixels", onChange: (v) => setLensRadius(Math.round(v)) })))))))));
};
