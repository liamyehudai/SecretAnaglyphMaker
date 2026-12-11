import { h, Fragment, useCallback, useEffect, useRef, useState } from '../core/reactive.js';
import { EyeOff, Shapes, Sliders } from '../core/icons.js';
import { CHROMATIC_PAIRS } from '../engine/colorSystems.js';
import { composeArtwork } from '../engine/compositor.js';
import { exportArtworkPNG, exportPrintSheetPNG, exportRevealProofPNG, } from '../engine/exporter.js';
import { DEFAULT_PRINT_SETTINGS, exportStudioPrintPNG, getStudioArtworkSizeIn, } from '../engine/printExporter.js';
import { adaptProjectToPair, STUDIO_PRESETS } from '../engine/presets.js';
import { isRedoShortcut, isUndoShortcut, useUndoRedo } from '../engine/undoRedo.js';
import { HeaderBar } from './HeaderBar.js';
import { PresetStrip } from './PresetStrip.js';
import { SecretPanel } from './SecretPanel.js';
import { CamouflagePanel } from './CamouflagePanel.js';
import { OpticsPanel } from './OpticsPanel.js';
import { StudioViewport } from './StudioViewport.js';
import { DecoderLab } from './DecoderLab.js';
import { MultiZoneStudio } from './MultiZoneStudio.js';
import { PrintExportModal } from './PrintExportModal.js';
import { CalibrationPrintModal } from './CalibrationPrintModal.js';
import { createDefaultCalibrationOptions, renderCalibrationPageCanvas, } from '../engine/calibrationSheet.js';
function StandaloneCalibrationSheetView({ color, boost, word, greenPreset, layoutMode, pageIndex, }) {
    const hostRef = useRef(null);
    useEffect(() => {
        let cancelled = false;
        const draw = () => {
            if (cancelled || !hostRef.current)
                return;
            const pairId = color === 'red' ? 'red-cyan' : color === 'green' ? 'green-magenta' : 'blue-yellow';
            const opts = createDefaultCalibrationOptions();
            opts.layoutMode = layoutMode;
            opts.cmykPrintBoost = boost;
            opts.word = word || 'Test';
            opts.greenDepthPreset = greenPreset;
            const canvas = renderCalibrationPageCanvas(pairId, opts, 1, pageIndex);
            canvas.style.display = 'block';
            canvas.style.width = `${canvas.width}px`;
            canvas.style.height = `${canvas.height}px`;
            hostRef.current.innerHTML = '';
            hostRef.current.appendChild(canvas);
        };
        if (document.fonts?.ready) {
            document.fonts.ready.then(draw);
        }
        else {
            draw();
        }
        return () => {
            cancelled = true;
        };
    }, [color, boost, word, greenPreset, layoutMode, pageIndex]);
    return h("div", { ref: hostRef, style: { margin: 0, padding: 0, background: '#ffffff' } });
}
export default function App() {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const initialTab = tabParam === 'decoder' ? 'decoder' : tabParam === 'multizone' ? 'multizone' : 'studio';
    const initialPreset = STUDIO_PRESETS.find((p) => p.id === params.get('preset')) ?? STUDIO_PRESETS[0];
    const pairParam = params.get('pair');
    const initialPairId = pairParam && pairParam in CHROMATIC_PAIRS ? pairParam : 'red-cyan';
    const initialViewParam = params.get('view');
    const validViews = [
        'naked',
        'spy-lens',
        'split-wipe',
        'lens-a',
        'pass-pure',
        'lens-b',
        'luminance-audit',
    ];
    const initialView = initialViewParam && validViews.includes(initialViewParam) ? initialViewParam : 'spy-lens';
    const [activeWorkspace, setActiveWorkspace] = useState(initialTab);
    const activeWorkspaceRef = useRef(activeWorkspace);
    activeWorkspaceRef.current = activeWorkspace;
    const [sidebarTab, setSidebarTab] = useState('secret');
    // Interactive viewport state
    const [viewMode, setViewMode] = useState(initialView);
    const [artworkCanvas, setArtworkCanvas] = useState(null);
    const [telemetry, setTelemetry] = useState({
        stealthScore: 90,
        revealClarity: 88,
        passChannelDelta: 108,
        nakedLuminanceDelta: 12,
        printReadiness: 'Optimal',
    });
    // Freehand drawing state & persistent drawing canvas
    const [isDrawMode, setIsDrawMode] = useState(false);
    const [brushSize, setBrushSize] = useState(14);
    const [isEraser, setIsEraser] = useState(false);
    const [drawingVersion, setDrawingVersion] = useState(0);
    const drawingCanvasRef = useRef(null);
    const lastAppliedDrawingRef = useRef(null);
    const applyDrawingSnapshot = useCallback((drawingData) => {
        const c = drawingCanvasRef.current;
        if (!c)
            return;
        const ctx = c.getContext('2d');
        if (!ctx)
            return;
        ctx.clearRect(0, 0, c.width, c.height);
        if (drawingData) {
            ctx.putImageData(drawingData, 0, 0);
        }
        lastAppliedDrawingRef.current = drawingData;
        setDrawingVersion((v) => v + 1);
    }, []);
    const { present: studioState, set: setStudioState, undo: undoStudio, redo: redoStudio, canUndo: canUndoStudio, canRedo: canRedoStudio, } = useUndoRedo(() => {
        const base = adaptProjectToPair(structuredClone(initialPreset.project), initialPairId);
        const charsetParam = params.get('charset');
        if (charsetParam === 'binary' ||
            charsetParam === 'hex' ||
            charsetParam === 'symbols' ||
            charsetParam === 'suits' ||
            charsetParam === 'suits-plus' ||
            charsetParam === 'custom') {
            base.camouflage.matrixCharset = charsetParam;
        }
        return {
            project: base,
            activePresetId: initialPreset.id,
            drawingData: null,
        };
    }, {
        maxHistory: 80,
        mergeWindowMs: 650,
        autoRangeTransaction: activeWorkspace === 'studio',
        onRestore: (restored) => {
            if (restored.drawingData !== lastAppliedDrawingRef.current) {
                applyDrawingSnapshot(restored.drawingData);
            }
            if (!restored.project.secret.drawingEnabled) {
                setIsDrawMode(false);
            }
        },
    });
    const project = studioState.project;
    const activePresetId = studioState.activePresetId;
    // Loaded HTMLImageElement caches for uploaded Secret Image & Custom Cover Logo
    const [loadedSecretImage, setLoadedSecretImage] = useState(null);
    const [loadedCustomLogo, setLoadedCustomLogo] = useState(null);
    const [studioPrintOpen, setStudioPrintOpen] = useState(false);
    const [studioCalibOpen, setStudioCalibOpen] = useState(false);
    const [studioPrintSettings, setStudioPrintSettings] = useState({
        ...DEFAULT_PRINT_SETTINGS,
    });
    // Creator Studio Undo / Redo keyboard shortcuts (Cmd/Ctrl + Z, Cmd/Ctrl + Shift + Z, Ctrl + Y)
    useEffect(() => {
        if (activeWorkspace !== 'studio' || studioPrintOpen || studioCalibOpen)
            return;
        const onKeyDown = (e) => {
            if (isRedoShortcut(e)) {
                e.preventDefault();
                redoStudio();
            }
            else if (isUndoShortcut(e)) {
                e.preventDefault();
                undoStudio();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [activeWorkspace, studioPrintOpen, studioCalibOpen, undoStudio, redoStudio]);
    // Initialize freehand drawing canvas
    useEffect(() => {
        if (!drawingCanvasRef.current) {
            const c = document.createElement('canvas');
            c.width = 1000;
            c.height = 1000;
            drawingCanvasRef.current = c;
        }
    }, []);
    // Load uploaded secret image when dataUrl changes
    useEffect(() => {
        const url = project.secret.image.dataUrl;
        if (!url) {
            setLoadedSecretImage(null);
            return;
        }
        const img = new Image();
        img.onload = () => setLoadedSecretImage(img);
        img.src = url;
    }, [project.secret.image.dataUrl]);
    // Load custom cover logo when customLogoUrl changes
    useEffect(() => {
        const url = project.camouflage.customLogoUrl;
        if (!url) {
            setLoadedCustomLogo(null);
            return;
        }
        const img = new Image();
        img.onload = () => setLoadedCustomLogo(img);
        img.src = url;
    }, [project.camouflage.customLogoUrl]);
    // Re-compose artwork whenever project, images, or drawing changes (debounced via rAF for snappy sliders)
    useEffect(() => {
        let cancelled = false;
        const handle = requestAnimationFrame(() => {
            if (cancelled)
                return;
            const result = composeArtwork(project, loadedSecretImage, loadedCustomLogo, drawingCanvasRef.current, 1);
            setArtworkCanvas(result.canvas);
            setTelemetry(result.telemetry);
        });
        return () => {
            cancelled = true;
            cancelAnimationFrame(handle);
        };
    }, [project, loadedSecretImage, loadedCustomLogo, drawingVersion]);
    // Re-render once Google Fonts finish loading so custom typography renders cleanly on first paint!
    useEffect(() => {
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(() => {
                setDrawingVersion((v) => v + 1);
            });
        }
    }, []);
    const handleSelectPreset = useCallback((preset) => {
        setStudioState((prev) => {
            // Adapt preset to the currently active chromatic pair so all 8 recipes work in Red/Cyan, Green/Magenta & Blue/Yellow!
            const next = adaptProjectToPair(structuredClone(preset.project), prev.project.optics.pairId);
            // Preserve user's chosen canvas display unit across presets
            if (prev.project.optics.canvasUnit) {
                next.optics.canvasUnit = prev.project.optics.canvasUnit;
            }
            // Preserve any uploaded secret image so user can preview their own photo across all styles!
            if (prev.project.secret.image.dataUrl) {
                next.secret.image = { ...prev.project.secret.image };
            }
            return { ...prev, project: next, activePresetId: preset.id };
        }, { merge: false });
        setIsDrawMode(false);
    }, [setStudioState]);
    const handleMimicPresetFromDecoder = useCallback((presetId) => {
        const found = STUDIO_PRESETS.find((p) => p.id === presetId);
        if (found)
            handleSelectPreset(found);
        setActiveWorkspace('studio');
    }, [handleSelectPreset]);
    const handleSelectPair = useCallback((pairId) => {
        setStudioState((prev) => {
            const next = adaptProjectToPair(prev.project, pairId);
            if (next === prev.project)
                return prev;
            return { ...prev, project: next };
        }, { merge: false, record: activeWorkspaceRef.current === 'studio' });
    }, [setStudioState]);
    const handleDrawingStrokeEnd = useCallback(() => {
        const c = drawingCanvasRef.current;
        if (!c)
            return;
        const ctx = c.getContext('2d');
        if (!ctx)
            return;
        const snap = ctx.getImageData(0, 0, c.width, c.height);
        lastAppliedDrawingRef.current = snap;
        setStudioState((prev) => ({ ...prev, drawingData: snap }), { merge: false });
    }, [setStudioState]);
    const handleClearDrawing = useCallback(() => {
        const c = drawingCanvasRef.current;
        if (c) {
            c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
            setDrawingVersion((v) => v + 1);
        }
        lastAppliedDrawingRef.current = null;
        setStudioState((prev) => (prev.drawingData === null ? prev : { ...prev, drawingData: null }), {
            merge: false,
        });
    }, [setStudioState]);
    const handleSaveProjectJSON = () => {
        const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `chromaveil-project-${project.camouflage.engine}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };
    const handleLoadProjectJSON = (file) => {
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result));
                if (parsed && parsed.secret && parsed.camouflage && parsed.optics) {
                    setStudioState((prev) => ({ ...prev, project: parsed, activePresetId: null }), {
                        merge: false,
                    });
                }
            }
            catch {
                // Ignore malformed file
            }
        };
        reader.readAsText(file);
    };
    const activePair = CHROMATIC_PAIRS[project.optics.pairId];
    const isDarkGrid = project.camouflage.engine === 'dark-letter-grid';
    const calSheetParam = params.get('calibrationSheet');
    if (calSheetParam === 'red' || calSheetParam === 'green' || calSheetParam === 'blue') {
        const boostParam = params.get('boost');
        const wordParam = params.get('word') ?? 'Test';
        const greenPresetParam = params.get('greenPreset') === '10-15' ? '10-15' : '5-20';
        const rawLayout = params.get('layout');
        const layoutParam = rawLayout === '216-matrix'
            ? '216-matrix'
            : rawLayout === 'blue-100-colors'
                ? 'blue-100-colors'
                : rawLayout === 'green-100-colors'
                    ? 'green-100-colors'
                    : rawLayout === 'green-dark-100-colors'
                        ? 'green-dark-100-colors'
                        : rawLayout === 'green-classic-100-colors'
                            ? 'green-classic-100-colors'
                            : rawLayout === 'green-variants-100'
                                ? 'green-variants-100'
                                : rawLayout === 'green-variants-100-2x'
                                    ? 'green-variants-100-2x'
                                    : '225-sweep';
        const pageIndexParam = params.get('page') === '2' || params.get('pageIndex') === '1' ? 1 : 0;
        return (h(StandaloneCalibrationSheetView, { color: calSheetParam, boost: boostParam === '1' || boostParam === 'true', word: wordParam, greenPreset: greenPresetParam, layoutMode: layoutParam, pageIndex: pageIndexParam }));
    }
    return (h("div", { className: "app-shell flex flex-col w-full h-full overflow-hidden bg-void text-ink", "data-pair": project.optics.pairId },
        h(HeaderBar, { activeTab: activeWorkspace, onTabChange: setActiveWorkspace, activePairId: project.optics.pairId, onSelectPair: handleSelectPair, canUndo: canUndoStudio, canRedo: canRedoStudio, onUndo: undoStudio, onRedo: redoStudio, onExportPNG: (scale) => exportArtworkPNG(project, loadedSecretImage, loadedCustomLogo, drawingCanvasRef.current, scale), onExportProof: () => exportRevealProofPNG(project, loadedSecretImage, loadedCustomLogo, drawingCanvasRef.current), onExportPrintSheet: () => exportPrintSheetPNG(project, loadedSecretImage, loadedCustomLogo, drawingCanvasRef.current), onOpenPrintModal: () => setStudioPrintOpen(true), onOpenCalibrationModal: () => setStudioCalibOpen(true), onSaveProjectJSON: handleSaveProjectJSON, onLoadProjectJSON: handleLoadProjectJSON }),
        activeWorkspace === 'studio' ? (h(Fragment, null,
            h(PresetStrip, { activePresetId: activePresetId, pair: activePair, onSelectPreset: handleSelectPreset }),
            h("div", { className: "flex-1 flex min-h-0 overflow-hidden" },
                h("aside", { className: "w-[348px] max-[980px]:w-[300px] shrink-0 bg-surface border-r border-white/[0.08] flex flex-col min-h-0" },
                    h("div", { className: "grid grid-cols-3 px-2.5 pt-2 gap-1.5 border-b border-white/[0.08] shrink-0", role: "tablist" },
                        h("button", { type: "button", role: "tab", "aria-selected": sidebarTab === 'secret', className: `sidebar-tab ${sidebarTab === 'secret' ? 'active' : ''}`, onClick: () => setSidebarTab('secret') },
                            h(EyeOff, { size: 14 }),
                            h("span", null, "Secret")),
                        h("button", { type: "button", role: "tab", "aria-selected": sidebarTab === 'camouflage', className: `sidebar-tab ${sidebarTab === 'camouflage' ? 'active' : ''}`, onClick: () => setSidebarTab('camouflage') },
                            h(Shapes, { size: 14 }),
                            h("span", null, "Texture")),
                        h("button", { type: "button", role: "tab", "aria-selected": sidebarTab === 'optics', className: `sidebar-tab ${sidebarTab === 'optics' ? 'active' : ''}`, onClick: () => setSidebarTab('optics') },
                            h(Sliders, { size: 14 }),
                            h("span", null, "Optics"))),
                    h("div", { className: "studio-scroll flex-1 overflow-y-auto p-3" },
                        sidebarTab === 'secret' && (h(SecretPanel, { secret: project.secret, pair: activePair, onChange: (nextSecret) => setStudioState((p) => ({
                                ...p,
                                activePresetId: null,
                                project: { ...p.project, secret: nextSecret },
                            })), isDrawMode: isDrawMode, onToggleDrawMode: setIsDrawMode, brushSize: brushSize, onBrushSizeChange: setBrushSize, isEraser: isEraser, onToggleEraser: setIsEraser, onClearDrawing: handleClearDrawing, isDarkGrid: isDarkGrid })),
                        sidebarTab === 'camouflage' && (h(CamouflagePanel, { camo: project.camouflage, pair: activePair, onChange: (nextCamo) => setStudioState((p) => ({
                                ...p,
                                activePresetId: null,
                                project: { ...p.project, camouflage: nextCamo },
                            })) })),
                        sidebarTab === 'optics' && (h(OpticsPanel, { optics: project.optics, pair: activePair, onChange: (nextOptics) => setStudioState((p) => ({
                                ...p,
                                activePresetId: null,
                                project: { ...p.project, optics: nextOptics },
                            })), isDarkGrid: isDarkGrid, printPpi: studioPrintSettings.ppi })))),
                h("main", { className: "flex-1 min-w-0 flex relative" },
                    h(StudioViewport, { artworkCanvas: artworkCanvas, pair: activePair, telemetry: telemetry, viewMode: viewMode, onViewModeChange: setViewMode, isDrawMode: isDrawMode, brushSize: brushSize, isEraser: isEraser, drawingCanvasRef: drawingCanvasRef, onDrawingUpdated: () => setDrawingVersion((v) => v + 1), onDrawingStrokeEnd: handleDrawingStrokeEnd }))))) : activeWorkspace === 'multizone' ? (h(MultiZoneStudio, null)) : (h(DecoderLab, { pair: activePair, onSelectPair: handleSelectPair, onMimicPreset: handleMimicPresetFromDecoder })),
        h(PrintExportModal, { open: studioPrintOpen, onClose: () => setStudioPrintOpen(false), previewCanvas: artworkCanvas, artworkSizeIn: getStudioArtworkSizeIn(project.optics), projectLabel: `Creator Studio • ${activePair.shortLabel}`, settings: studioPrintSettings, onChangeSettings: setStudioPrintSettings, onExportPrintPNG: (cfg) => exportStudioPrintPNG(project, loadedSecretImage, loadedCustomLogo, drawingCanvasRef.current, cfg) }),
        h(CalibrationPrintModal, { open: studioCalibOpen, onClose: () => setStudioCalibOpen(false), initialTexture: {
                seed: project.camouflage.seed,
                density: project.camouflage.density,
                scale: project.camouflage.scale,
                chaos: project.camouflage.chaos,
                matrixCharset: project.camouflage.matrixCharset,
                matrixCustomChars: project.camouflage.matrixCustomChars,
            } })));
}
