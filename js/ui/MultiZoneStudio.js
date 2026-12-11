import { h, Fragment, useEffect, useMemo, useRef, useState } from '../core/reactive.js';
import { ArrowDown, ArrowLeftRight, ArrowUp, Binary, Check, Copy, Dices, Download, Eye, EyeOff, FileCode2, FileJson, FlipVertical2, FolderOpen, Glasses, Grid3X3, ImagePlus, Layers, Lock, Maximize2, MousePointer2, PenTool, Plus, Printer, Redo2, Repeat, RotateCcw, Save, Scan, Sparkles, SplitSquareHorizontal, Trash2, Type, Undo2, Unlock, Upload, X, } from '../core/icons.js';
import { CHROMATIC_PAIRS } from '../engine/colorSystems.js';
import { applyOpticalFilterToImageData } from '../engine/compositor.js';
import { buildAllBaseCamo, buildAllZoneTextures, compositeMultiZoneCard, createInitialMultiZoneState, createPathTextLayer, createSecretImageLayer, drawFlatSecretTextOverlay, drawSecretImageOverlay, drawSelectedObjectOutline, exportMultiZonePNG, exportTriLensProofPNG, getMultiZoneArtworkSizeIn, hitTestFlatSecretText, hitTestSecretImageLayers, resetMultiZoneCanvasSize, resizeMultiZoneCanvasInches, } from '../engine/multiZoneCompositor.js';
import { drawPathEditOverlay, hitTestPathTextLayers, renderPathTextLayer, sampleAnchorsFromSvgObject, } from '../engine/pathTextEngine.js';
import { canvasInchesToUnit, canvasUnitToInches, DEFAULT_PRINT_SETTINGS, exportMultiZonePrintPNG, formatCanvasUnitValue, } from '../engine/printExporter.js';
import { hitTestZoneObject, parseSvgAsLayerObject, parseSvgIntoZones, ungroupSvgZoneObject, } from '../engine/svgZoneParser.js';
import { isRedoShortcut, isUndoShortcut, redoShortcutLabel, undoShortcutLabel, useUndoRedo, } from '../engine/undoRedo.js';
import { PrintExportModal } from './PrintExportModal.js';
import { CalibrationPrintModal } from './CalibrationPrintModal.js';
import { SliderValueInput } from './SliderValueInput.js';
const ZONE_META = {
    red: { label: 'Red / Cyan', short: 'Red/Cyan', color: '#ff3b3b', pairId: 'red-cyan' },
    green: { label: 'Green / Magenta', short: 'Green/Mag', color: '#00e68a', pairId: 'green-magenta' },
    blue: { label: 'Blue / Yellow', short: 'Blue/Yel', color: '#3b7bff', pairId: 'blue-yellow' },
    black: { label: 'Black Zone', short: 'Black', color: '#6b7280' },
    all: { label: 'All 3 Zones', short: 'All Zones', color: '#00e5ff' },
};
function getActiveLensZone(lens) {
    if (lens === 'red' || lens === 'pure-r')
        return 'red';
    if (lens === 'green' || lens === 'pure-g')
        return 'green';
    if (lens === 'blue' || lens === 'pure-b')
        return 'blue';
    return null;
}
function getLensContrastAccent(targetZone, lens) {
    if (lens === 'red' && (targetZone === 'red' || targetZone === 'all' || targetZone === 'shared')) {
        return '#00f0ff';
    }
    if (lens === 'green' && (targetZone === 'green' || targetZone === 'all' || targetZone === 'shared')) {
        return '#ffffff';
    }
    if (lens === 'blue' && (targetZone === 'blue' || targetZone === 'all' || targetZone === 'shared')) {
        return '#ffe14d';
    }
    if (targetZone === 'shared')
        return '#00e5ff';
    return ZONE_META[targetZone].color;
}
const FONT_OPTIONS = [
    { label: 'Space Grotesk Bold', value: '"Space Grotesk", sans-serif' },
    { label: 'Playfair Serif', value: '"Playfair Display", Georgia, serif' },
    { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace' },
    { label: 'Inter Clean', value: '"Inter", sans-serif' },
    { label: 'Caveat Script', value: '"Caveat", cursive' },
];
const DRAFT_STORAGE_KEY = 'chromaveil-multizone-draft-v1';
const BLUE_DEFAULT_MIGRATION_KEY = 'chromaveil-mz-blue-f8l1-migrated-v1';
function validateAndHydrateMultiZoneState(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const candidate = 'format' in raw &&
        raw.format === 'chromaveil-multizone' &&
        'state' in raw
        ? raw.state
        : raw;
    if (!candidate ||
        typeof candidate !== 'object' ||
        !candidate.cardRect ||
        !Array.isArray(candidate.objects) ||
        !candidate.texture ||
        !candidate.zones) {
        return null;
    }
    const fallback = createInitialMultiZoneState();
    const migratedImages = Array.isArray(candidate.secretImages)
        ? candidate.secretImages
        : [];
    // Auto-migrate any legacy single-image zone settings into movable SecretImageLayers
    if (!Array.isArray(candidate.secretImages) && candidate.zones) {
        ['red', 'green', 'blue'].forEach((z) => {
            const zCfg = candidate.zones?.[z];
            if (zCfg?.secretImageEnabled && zCfg.secretImageUrl) {
                const layer = createSecretImageLayer(zCfg.secretImageUrl, zCfg.secretImageName || `${z} image`, z);
                layer.processMode = zCfg.secretImageMode ?? 'edge-art';
                layer.scale = zCfg.secretImageScale ?? 0.7;
                layer.offsetX = zCfg.offsetX ?? 0;
                layer.offsetY = zCfg.offsetY ?? 0;
                layer.rotation = zCfg.rotation ?? 0;
                layer.threshold = zCfg.secretImageThreshold ?? 135;
                layer.invert = Boolean(zCfg.secretImageInvert);
                migratedImages.push(layer);
            }
        });
    }
    const mergedTexture = { ...fallback.texture, ...candidate.texture };
    // Upgrade untouched legacy default custom charset to the new Suits+ glyph set
    if (!mergedTexture.matrixCustomChars ||
        mergedTexture.matrixCustomChars === '♥♣♠♦﹩𓃟' ||
        mergedTexture.matrixCustomChars === '01') {
        mergedTexture.matrixCustomChars = fallback.texture.matrixCustomChars;
    }
    const validUnit = (u) => u === 'in' || u === 'cm' || u === 'mm' || u === 'px' ? u : 'in';
    const fallbackAspect = candidate.cardRect.width / Math.max(1e-4, candidate.cardRect.height);
    const isDefaultPigRect = Math.abs(candidate.cardRect.width - 109.43895) < 0.2 &&
        Math.abs(candidate.cardRect.height - 159.64876) < 0.2;
    const fallbackArtIn = isDefaultPigRect
        ? fallback.artworkSizeIn
        : { width: Number((5 * fallbackAspect).toFixed(3)), height: 5 };
    const hydratedArtIn = candidate.artworkSizeIn &&
        candidate.artworkSizeIn.width > 0 &&
        candidate.artworkSizeIn.height > 0
        ? candidate.artworkSizeIn
        : fallbackArtIn;
    const hydratedOrigArtIn = candidate.originalArtworkSizeIn &&
        candidate.originalArtworkSizeIn.width > 0 &&
        candidate.originalArtworkSizeIn.height > 0
        ? candidate.originalArtworkSizeIn
        : hydratedArtIn;
    return {
        svgTitle: typeof candidate.svgTitle === 'string' ? candidate.svgTitle : fallback.svgTitle,
        cardRect: candidate.cardRect,
        originalCardRect: candidate.originalCardRect ?? candidate.cardRect,
        artworkSizeIn: hydratedArtIn,
        originalArtworkSizeIn: hydratedOrigArtIn,
        canvasUnit: validUnit(candidate.canvasUnit),
        objects: candidate.objects,
        pathTexts: Array.isArray(candidate.pathTexts) ? candidate.pathTexts : [],
        secretImages: migratedImages,
        texture: mergedTexture,
        useSharedSecret: Boolean(candidate.useSharedSecret),
        sharedSecret: { ...fallback.sharedSecret, ...(candidate.sharedSecret ?? {}) },
        zones: {
            red: { ...fallback.zones.red, ...(candidate.zones.red ?? {}), secretImageEnabled: false },
            green: { ...fallback.zones.green, ...(candidate.zones.green ?? {}), secretImageEnabled: false },
            blue: { ...fallback.zones.blue, ...(candidate.zones.blue ?? {}), secretImageEnabled: false },
        },
    };
}
export const MultiZoneStudio = () => {
    const [fileNotice, setFileNotice] = useState(null);
    const noticeTimerRef = useRef(null);
    const showNotice = (msg) => {
        setFileNotice(msg);
        if (noticeTimerRef.current)
            window.clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = window.setTimeout(() => setFileNotice(null), 3200);
    };
    const selectedObjIdRef = useRef(null);
    const selectedPathIdRef = useRef(null);
    const selectedImageIdRef = useRef(null);
    const { present: state, presentRef: stateRef, set: setState, replacePresent: replaceStateWithoutHistory, undo: undoState, redo: redoState, canUndo: canUndoState, canRedo: canRedoState, beginTransaction, commitTransaction, } = useUndoRedo(() => {
        try {
            const saved = localStorage.getItem(DRAFT_STORAGE_KEY);
            if (saved) {
                const hydrated = validateAndHydrateMultiZoneState(JSON.parse(saved));
                if (hydrated && hydrated.objects.length > 0) {
                    if (!localStorage.getItem(BLUE_DEFAULT_MIGRATION_KEY)) {
                        hydrated.zones.blue.paletteId = 'mint-sky-aqua';
                        localStorage.setItem(BLUE_DEFAULT_MIGRATION_KEY, '1');
                    }
                    return hydrated;
                }
            }
        }
        catch {
            // Ignore malformed/unavailable storage
        }
        try {
            localStorage.setItem(BLUE_DEFAULT_MIGRATION_KEY, '1');
        }
        catch {
            // Ignore storage unavailable
        }
        return createInitialMultiZoneState();
    }, {
        maxHistory: 80,
        mergeWindowMs: 650,
        getMeta: () => ({
            selectedObjId: selectedObjIdRef.current,
            selectedPathId: selectedPathIdRef.current,
            selectedImageId: selectedImageIdRef.current,
        }),
        onRestore: (restored, meta, direction) => {
            if (meta) {
                setSelectedObjId(meta.selectedObjId && restored.objects.some((o) => o.id === meta.selectedObjId)
                    ? meta.selectedObjId
                    : null);
                setSelectedPathId(meta.selectedPathId && restored.pathTexts.some((pt) => pt.id === meta.selectedPathId)
                    ? meta.selectedPathId
                    : null);
                setSelectedImageId(meta.selectedImageId &&
                    restored.secretImages.some((im) => im.id === meta.selectedImageId)
                    ? meta.selectedImageId
                    : null);
            }
            else {
                setSelectedObjId((id) => (id && restored.objects.some((o) => o.id === id) ? id : null));
                setSelectedPathId((id) => id && restored.pathTexts.some((pt) => pt.id === id) ? id : null);
                setSelectedImageId((id) => id && restored.secretImages.some((im) => im.id === id) ? id : null);
            }
            showNotice(direction === 'undo' ? 'Undone' : 'Redone');
        },
    });
    const initialPanelParam = new URLSearchParams(window.location.search).get('panel');
    const [sideTab, setSideTab] = useState(initialPanelParam === 'objects' || initialPanelParam === 'matrix' || initialPanelParam === 'secrets'
        ? initialPanelParam
        : 'objects');
    const [activeSecretZone, setActiveSecretZone] = useState('red');
    const [imgDragOver, setImgDragOver] = useState(false);
    // Unified selection: SVG shape object, Type-on-a-Path layer, Hidden Image layer, OR Flat Zone Secret Text
    const [selectedObjId, setSelectedObjId] = useState(null);
    const [selectedPathId, setSelectedPathId] = useState(() => state.pathTexts[0]?.id ?? null);
    const [selectedImageId, setSelectedImageId] = useState(null);
    const [selectedFlatZone, setSelectedFlatZone] = useState(null);
    selectedObjIdRef.current = selectedObjId;
    selectedPathIdRef.current = selectedPathId;
    selectedImageIdRef.current = selectedImageId;
    const [showSelectionOutline, setShowSelectionOutline] = useState(true);
    const [svgError, setSvgError] = useState(null);
    const [svgDragOver, setSvgDragOver] = useState(false);
    // Keep flat-text selection mutually exclusive with object/path/image selections
    useEffect(() => {
        if (selectedObjId || selectedPathId || selectedImageId) {
            setSelectedFlatZone(null);
        }
    }, [selectedObjId, selectedPathId, selectedImageId]);
    // Clear flat-text selection if that flat text is disabled or mode changes
    useEffect(() => {
        if (!selectedFlatZone)
            return;
        if (selectedFlatZone === 'shared') {
            if (!state.useSharedSecret || !state.sharedSecret.secretTextEnabled) {
                setSelectedFlatZone(null);
            }
        }
        else if (state.useSharedSecret ||
            !state.zones[selectedFlatZone].secretTextEnabled) {
            setSelectedFlatZone(null);
        }
    }, [selectedFlatZone, state.useSharedSecret, state.sharedSecret.secretTextEnabled, state.zones]);
    // Pen Tool drawing draft state (with per-point undo & redo stack)
    const [penAnchors, setPenAnchors] = useState([]);
    const [penRedoAnchors, setPenRedoAnchors] = useState([]);
    const [penTargetZone, setPenTargetZone] = useState('red');
    const [penCursor, setPenCursor] = useState(null);
    const penDraggingHandleRef = useRef(false);
    // Viewport interaction mode + independent live color lens for Select/Move & Pen Tool
    const initialLensParam = new URLSearchParams(window.location.search).get('lens');
    const validLensModes = [
        'move',
        'pen',
        'naked',
        'spy-lens',
        'split-wipe',
        'red-filter',
        'green-filter',
        'blue-filter',
    ];
    const [inspectMode, setInspectMode] = useState(() => {
        if (initialLensParam === 'red-filter' ||
            initialLensParam === 'green-filter' ||
            initialLensParam === 'blue-filter') {
            return 'move';
        }
        return initialLensParam && validLensModes.includes(initialLensParam) ? initialLensParam : 'move';
    });
    const [editLens, setEditLens] = useState(() => {
        if (initialLensParam === 'red-filter')
            return 'red';
        if (initialLensParam === 'green-filter')
            return 'green';
        if (initialLensParam === 'blue-filter')
            return 'blue';
        return 'naked';
    });
    const [spyChannel, setSpyChannel] = useState('red');
    const [lensPos, setLensPos] = useState({ x: 0.5, y: 0.5 });
    const [lensRadius, setLensRadius] = useState(140);
    const [splitX, setSplitX] = useState(0.5);
    const [exportOpen, setExportOpen] = useState(false);
    const [printOpen, setPrintOpen] = useState(false);
    const [calibrationOpen, setCalibrationOpen] = useState(false);
    const [printSettings, setPrintSettings] = useState({
        ...DEFAULT_PRINT_SETTINGS,
    });
    const [canvasResizeMode, setCanvasResizeMode] = useState('fit');
    const [canvasAspectLocked, setCanvasAspectLocked] = useState(false);
    const canvasSizeSectionRef = useRef(null);
    // Drag trackers
    const dragObjRef = useRef(null);
    const dragPathRef = useRef(null);
    const dragImageRef = useRef(null);
    const dragFlatTextRef = useRef(null);
    const draggingLensRef = useRef(false);
    const draggingSplitRef = useRef(false);
    // Loaded HTMLImageElement caches for legacy zone images + unlimited multi-image SecretImageLayers!
    const [loadedImgs, setLoadedImgs] = useState({ shared: null, red: null, green: null, blue: null });
    const [secretImageEls, setSecretImageEls] = useState({});
    const displayCanvasRef = useRef(null);
    const viewportStageRef = useRef(null);
    const canvasFrameWrapRef = useRef(null);
    const penBarRef = useRef(null);
    const svgUploadRef = useRef(null);
    const svgLayerAddRef = useRef(null);
    const projectLoadRef = useRef(null);
    const secretImgInputRef = useRef(null);
    const exportMenuRef = useRef(null);
    const inlineTextInputRef = useRef(null);
    const inlineFlatTextInputRef = useRef(null);
    // Synced refs for reliable Pen Tool commit on off-canvas click, mode switch, or unmount
    const penAnchorsRef = useRef(penAnchors);
    penAnchorsRef.current = penAnchors;
    const penRedoAnchorsRef = useRef(penRedoAnchors);
    penRedoAnchorsRef.current = penRedoAnchors;
    const penTargetZoneRef = useRef(penTargetZone);
    penTargetZoneRef.current = penTargetZone;
    const inspectModeRef = useRef(inspectMode);
    inspectModeRef.current = inspectMode;
    const pointerDownOffCanvasRef = useRef(false);
    const pointerDownInteractiveRef = useRef(false);
    const cancelPenPath = () => {
        penAnchorsRef.current = [];
        penRedoAnchorsRef.current = [];
        inspectModeRef.current = 'move';
        penDraggingHandleRef.current = false;
        setPenAnchors([]);
        setPenRedoAnchors([]);
        setPenCursor(null);
        setInspectMode('move');
    };
    const undoPenAnchor = () => {
        const cur = penAnchorsRef.current;
        if (cur.length === 0)
            return;
        const removed = cur[cur.length - 1];
        const next = cur.slice(0, -1);
        const nextRedo = [...penRedoAnchorsRef.current, removed];
        penAnchorsRef.current = next;
        penRedoAnchorsRef.current = nextRedo;
        setPenAnchors(next);
        setPenRedoAnchors(nextRedo);
    };
    const redoPenAnchor = () => {
        const redoStack = penRedoAnchorsRef.current;
        if (redoStack.length === 0)
            return;
        const restored = redoStack[redoStack.length - 1];
        const nextRedo = redoStack.slice(0, -1);
        const next = [...penAnchorsRef.current, restored];
        penAnchorsRef.current = next;
        penRedoAnchorsRef.current = nextRedo;
        setPenAnchors(next);
        setPenRedoAnchors(nextRedo);
    };
    const handleUndo = () => {
        if (inspectModeRef.current === 'pen' && penAnchorsRef.current.length > 0) {
            undoPenAnchor();
            return;
        }
        if (penRedoAnchorsRef.current.length > 0) {
            penRedoAnchorsRef.current = [];
            setPenRedoAnchors([]);
        }
        undoState();
    };
    const handleRedo = () => {
        if (inspectModeRef.current === 'pen' && penRedoAnchorsRef.current.length > 0) {
            redoPenAnchor();
            return;
        }
        redoState();
    };
    const canUndo = (inspectMode === 'pen' && penAnchors.length > 0) || canUndoState;
    const canRedo = (inspectMode === 'pen' && penRedoAnchors.length > 0) || canRedoState;
    const finishPenPath = (anchorsToSave, options = {}) => {
        const { nextMode = 'move', selectNewLayer = true, focusInlineInput = nextMode === 'move' && selectNewLayer, } = options;
        penAnchorsRef.current = [];
        penRedoAnchorsRef.current = [];
        inspectModeRef.current = nextMode;
        penDraggingHandleRef.current = false;
        setPenAnchors([]);
        setPenRedoAnchors([]);
        setPenCursor(null);
        setInspectMode(nextMode);
        if (anchorsToSave.length < 2) {
            return null;
        }
        const newLayer = createPathTextLayer(anchorsToSave, penTargetZoneRef.current, `Path Text #${stateRef.current.pathTexts.length + 1}`, 'TYPE YOUR SECRET MESSAGE');
        setState((prev) => ({
            ...prev,
            pathTexts: [...prev.pathTexts, newLayer],
        }), { merge: false });
        if (selectNewLayer) {
            setSelectedObjId(null);
            setSelectedImageId(null);
            setSelectedPathId(newLayer.id);
            if (focusInlineInput) {
                setTimeout(() => {
                    inlineTextInputRef.current?.focus();
                    inlineTextInputRef.current?.select();
                }, 30);
            }
        }
        return newLayer;
    };
    const switchInspectMode = (nextMode, options) => {
        if (inspectModeRef.current === 'pen' && nextMode !== 'pen') {
            finishPenPath(penAnchorsRef.current, {
                nextMode,
                selectNewLayer: options?.selectNewLayer ?? true,
                focusInlineInput: options?.focusInlineInput ?? (nextMode === 'move' && (options?.selectNewLayer ?? true)),
            });
            return;
        }
        inspectModeRef.current = nextMode;
        setInspectMode(nextMode);
    };
    // Save full Multi-Zone workspace (SVG shapes, transforms, Pen Tool Type-on-a-Path layers, matrix & secrets)
    const handleSaveProjectFile = () => {
        if (inspectModeRef.current === 'pen' && penAnchorsRef.current.length >= 2) {
            finishPenPath(penAnchorsRef.current, {
                nextMode: 'move',
                selectNewLayer: true,
                focusInlineInput: false,
            });
        }
        const stateToSave = stateRef.current;
        const payload = {
            format: 'chromaveil-multizone',
            version: 1,
            savedAt: new Date().toISOString(),
            state: stateToSave,
        };
        const slug = (stateToSave.svgTitle || 'multizone')
            .toLowerCase()
            .replace(/[^a-z0-9-_]+/g, '-')
            .replace(/^-|-$/g, '');
        const dateTag = new Date().toISOString().slice(0, 10);
        const filename = `${slug || 'chromaveil'}-${dateTag}.chromaveil.json`;
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showNotice(`Saved ${filename}`);
    };
    // Load previously saved Multi-Zone project file (.chromaveil.json / .json)
    const handleLoadProjectFile = (file) => {
        setSvgError(null);
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result));
                const hydrated = validateAndHydrateMultiZoneState(parsed);
                if (!hydrated) {
                    setSvgError('Not a valid ChromaVeil Multi-Zone project file (.chromaveil.json).');
                    return;
                }
                setState(hydrated, { merge: false });
                setSelectedObjId(null);
                setSelectedImageId(null);
                setSelectedPathId(hydrated.pathTexts[0]?.id ?? null);
                cancelPenPath();
                showNotice(`Loaded ${file.name}`);
            }
            catch {
                setSvgError('Could not read project JSON file.');
            }
        };
        reader.readAsText(file);
    };
    // Auto-save working draft to browser localStorage so refreshes never lose progress
    useEffect(() => {
        if (state.objects.length === 0)
            return;
        const t = window.setTimeout(() => {
            try {
                const payload = {
                    format: 'chromaveil-multizone',
                    version: 1,
                    savedAt: new Date().toISOString(),
                    state,
                };
                localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
            }
            catch {
                // Ignore storage quota exceeded (e.g. very large embedded images)
            }
        }, 350);
        return () => window.clearTimeout(t);
    }, [state]);
    // Global Multi-Zone keyboard shortcuts: Cmd/Ctrl + S (Save), Cmd/Ctrl + Z (Undo), Cmd/Ctrl + Shift + Z / Ctrl + Y (Redo)
    useEffect(() => {
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                handleSaveProjectFile();
                return;
            }
            if (printOpen || calibrationOpen)
                return;
            if (isRedoShortcut(e)) {
                e.preventDefault();
                handleRedo();
            }
            else if (isUndoShortcut(e)) {
                e.preventDefault();
                handleUndo();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [printOpen, calibrationOpen]);
    // Load built-in sample-multizone.svg (used on first launch when no draft exists, or when clicking Reset)
    const loadBuiltinPigSvg = async (resetAll = false) => {
        setSvgError(null);
        try {
            const res = await fetch('./assets/sample-multizone.svg');
            if (!res.ok)
                throw new Error('Could not load sample-multizone.svg');
            const text = await res.text();
            const parsed = parseSvgIntoZones(text, 'sample-multizone.svg');
            if (resetAll) {
                const fresh = createInitialMultiZoneState();
                setState({
                    ...fresh,
                    svgTitle: parsed.title,
                    cardRect: parsed.cardRect,
                    originalCardRect: { ...parsed.cardRect },
                    artworkSizeIn: { ...parsed.physicalSizeIn },
                    originalArtworkSizeIn: { ...parsed.physicalSizeIn },
                    objects: parsed.objects,
                }, { merge: false });
                setSelectedObjId(null);
                setSelectedImageId(null);
                setSelectedPathId(fresh.pathTexts[0]?.id ?? null);
                cancelPenPath();
                showNotice('Reset to sample-multizone.svg');
            }
            else {
                replaceStateWithoutHistory((prev) => ({
                    ...prev,
                    svgTitle: parsed.title,
                    cardRect: parsed.cardRect,
                    originalCardRect: { ...parsed.cardRect },
                    artworkSizeIn: { ...parsed.physicalSizeIn },
                    originalArtworkSizeIn: { ...parsed.physicalSizeIn },
                    objects: parsed.objects,
                }));
            }
        }
        catch (err) {
            setSvgError(err instanceof Error ? err.message : 'Failed to parse SVG');
        }
    };
    useEffect(() => {
        // Only auto-fetch PigAndSuch.svg if no saved draft objects were restored from localStorage
        if (state.objects.length === 0) {
            loadBuiltinPigSvg(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Keyboard shortcuts for Pen Tool (Enter = Finish Path, Esc = Cancel, Backspace / Z = Undo Point)
    useEffect(() => {
        if (inspectMode !== 'pen')
            return;
        const onKeyDown = (e) => {
            if (e.metaKey || e.ctrlKey || e.altKey)
                return;
            if (e.target instanceof HTMLInputElement ||
                e.target instanceof HTMLTextAreaElement ||
                e.target instanceof HTMLSelectElement ||
                e.target instanceof HTMLButtonElement) {
                return;
            }
            if (e.key === 'Enter' && penAnchorsRef.current.length >= 2) {
                e.preventDefault();
                finishPenPath(penAnchorsRef.current);
            }
            else if (e.key === 'Escape') {
                e.preventDefault();
                cancelPenPath();
            }
            else if ((e.key === 'Backspace' || e.key.toLowerCase() === 'z') && penAnchorsRef.current.length > 0) {
                e.preventDefault();
                undoPenAnchor();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inspectMode]);
    // Finish in-progress Pen Tool path when clicking off the canvas (excluding the Pen Tool action bar & Undo/Redo buttons)
    useEffect(() => {
        if (inspectMode !== 'pen')
            return;
        const isCanvasOrPenControl = (target) => {
            if (!(target instanceof Node))
                return false;
            if (displayCanvasRef.current?.contains(target))
                return true;
            if (penBarRef.current?.contains(target))
                return true;
            if (target instanceof Element && target.closest('[data-pen-keep-open]'))
                return true;
            return false;
        };
        const isInteractiveElement = (target) => target instanceof Element &&
            Boolean(target.closest('button, input, select, textarea, a, label, [role="tab"]'));
        const onWindowPointerDown = (e) => {
            pointerDownOffCanvasRef.current = e.button === 0 && !isCanvasOrPenControl(e.target);
            pointerDownInteractiveRef.current = isInteractiveElement(e.target);
        };
        const onWindowClick = (e) => {
            const startedOffCanvas = pointerDownOffCanvasRef.current;
            const startedInteractive = pointerDownInteractiveRef.current;
            pointerDownOffCanvasRef.current = false;
            pointerDownInteractiveRef.current = false;
            if (!startedOffCanvas)
                return;
            if (inspectModeRef.current !== 'pen')
                return;
            if (penAnchorsRef.current.length < 2)
                return;
            if (isCanvasOrPenControl(e.target))
                return;
            const clickedInteractive = startedInteractive || isInteractiveElement(e.target);
            finishPenPath(penAnchorsRef.current, {
                nextMode: 'move',
                selectNewLayer: true,
                focusInlineInput: !clickedInteractive,
            });
        };
        window.addEventListener('pointerdown', onWindowPointerDown, true);
        window.addEventListener('click', onWindowClick);
        return () => {
            pointerDownOffCanvasRef.current = false;
            pointerDownInteractiveRef.current = false;
            window.removeEventListener('pointerdown', onWindowPointerDown, true);
            window.removeEventListener('click', onWindowClick);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inspectMode]);
    // If the user leaves the SVG Multi-Zone workspace while mid-path (or right after finishing), commit & persist draft!
    useEffect(() => {
        return () => {
            if (stateRef.current.objects.length === 0)
                return;
            let nextState = stateRef.current;
            if (inspectModeRef.current === 'pen' && penAnchorsRef.current.length >= 2) {
                const committed = createPathTextLayer(penAnchorsRef.current, penTargetZoneRef.current, `Path Text #${stateRef.current.pathTexts.length + 1}`, 'TYPE YOUR SECRET MESSAGE');
                nextState = {
                    ...stateRef.current,
                    pathTexts: [...stateRef.current.pathTexts, committed],
                };
                penAnchorsRef.current = [];
            }
            try {
                const payload = {
                    format: 'chromaveil-multizone',
                    version: 1,
                    savedAt: new Date().toISOString(),
                    state: nextState,
                };
                localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
            }
            catch {
                // Ignore storage quota exceeded
            }
        };
    }, []);
    // Close export menu on outside click
    useEffect(() => {
        const onDown = (e) => {
            if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
                setExportOpen(false);
            }
        };
        window.addEventListener('mousedown', onDown);
        return () => window.removeEventListener('mousedown', onDown);
    }, []);
    // Sync uploaded secret image dataUrls into HTMLImageElements
    useEffect(() => {
        const entries = [
            ['shared', state.sharedSecret.secretImageUrl],
            ['red', state.zones.red.secretImageUrl],
            ['green', state.zones.green.secretImageUrl],
            ['blue', state.zones.blue.secretImageUrl],
        ];
        entries.forEach(([key, url]) => {
            if (!url) {
                setLoadedImgs((prev) => (prev[key] ? { ...prev, [key]: null } : prev));
                return;
            }
            const img = new Image();
            img.onload = () => setLoadedImgs((prev) => ({ ...prev, [key]: img }));
            img.src = url;
        });
    }, [
        state.sharedSecret.secretImageUrl,
        state.zones.red.secretImageUrl,
        state.zones.green.secretImageUrl,
        state.zones.blue.secretImageUrl,
    ]);
    // Sync all multi-image SecretImageLayers into HTMLImageElement cache!
    useEffect(() => {
        const activeIds = new Set(state.secretImages.map((im) => im.id));
        setSecretImageEls((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const k of Object.keys(next)) {
                if (!activeIds.has(k)) {
                    delete next[k];
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
        for (const layer of state.secretImages) {
            if (secretImageEls[layer.id]?.src === layer.dataUrl)
                continue;
            const img = new Image();
            img.onload = () => {
                setSecretImageEls((prev) => ({ ...prev, [layer.id]: img }));
            };
            img.src = layer.dataUrl;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.secretImages]);
    const [fontTick, setFontTick] = useState(0);
    useEffect(() => {
        if (document.fonts?.ready) {
            document.fonts.ready.then(() => setFontTick((v) => v + 1));
        }
    }, []);
    // TIER 1 CACHE: Pure Uniform Base Camouflage (rebuilds ONLY when matrix texture or zone palettes change!)
    const cachedBaseCamo = useMemo(() => {
        if (state.objects.length === 0)
            return null;
        return buildAllBaseCamo(state, 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        state.cardRect,
        state.texture,
        state.zones.red.paletteId,
        state.zones.green.paletteId,
        state.zones.blue.paletteId,
        fontTick,
    ]);
    // TIER 2 CACHE: Embed Secrets + Type-on-a-Path + Multi-Image Secret Layers onto cached base camo (fast!)
    const cachedTextures = useMemo(() => {
        if (!cachedBaseCamo || state.objects.length === 0)
            return null;
        return buildAllZoneTextures(state, loadedImgs, secretImageEls, 1, cachedBaseCamo);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        cachedBaseCamo,
        state.useSharedSecret,
        state.sharedSecret,
        state.zones,
        state.pathTexts,
        state.secretImages,
        loadedImgs,
        secretImageEls,
    ]);
    // TIER 3: Fast (~3ms) vector zone-map composite whenever SVG objects move!
    const composedCanvas = useMemo(() => {
        if (!cachedTextures || state.objects.length === 0)
            return null;
        return compositeMultiZoneCard(state.objects, state.cardRect, cachedTextures);
    }, [cachedTextures, state.objects, state.cardRect]);
    const enabledFlatTargets = useMemo(() => {
        if (state.useSharedSecret) {
            if (state.sharedSecret.secretTextEnabled) {
                return [{ zoneKey: 'shared', label: 'Shared Text', settings: state.sharedSecret }];
            }
            return [];
        }
        const list = [];
        for (const z of ['red', 'green', 'blue']) {
            const cfg = state.zones[z];
            if (cfg.secretTextEnabled) {
                const shortName = z === 'red' ? 'Red Text' : z === 'green' ? 'Green Text' : 'Blue Text';
                list.push({ zoneKey: z, label: shortName, settings: cfg });
            }
        }
        return list;
    }, [state.useSharedSecret, state.sharedSecret, state.zones]);
    const isInteractiveEditMode = inspectMode === 'move' || inspectMode === 'pen';
    const activeLensZone = isInteractiveEditMode ? getActiveLensZone(editLens) : null;
    // Build filtered canvas for the active inspection lens (including live Red/Green/Blue editing in Select/Move & Pen!)
    const filteredCanvas = useMemo(() => {
        if (!composedCanvas)
            return null;
        let activeChannel = null;
        if (inspectMode === 'move' || inspectMode === 'pen') {
            activeChannel = editLens === 'naked' ? null : editLens;
        }
        else if (inspectMode === 'red-filter') {
            activeChannel = 'red';
        }
        else if (inspectMode === 'green-filter') {
            activeChannel = 'green';
        }
        else if (inspectMode === 'blue-filter') {
            activeChannel = 'blue';
        }
        else if (inspectMode === 'spy-lens' || inspectMode === 'split-wipe') {
            activeChannel = spyChannel;
        }
        if (!activeChannel)
            return null;
        let pairId = 'red-cyan';
        let filterMode = 'lens-a';
        if (activeChannel === 'red') {
            pairId = 'red-cyan';
            filterMode = 'lens-a';
        }
        else if (activeChannel === 'green') {
            pairId = 'green-magenta';
            filterMode = 'lens-a';
        }
        else if (activeChannel === 'blue') {
            pairId = 'blue-yellow';
            filterMode = 'lens-a';
        }
        else if (activeChannel === 'pure-r') {
            pairId = 'red-cyan';
            filterMode = 'pass-pure';
        }
        else if (activeChannel === 'pure-g') {
            pairId = 'green-magenta';
            filterMode = 'pass-pure';
        }
        else {
            pairId = 'blue-yellow';
            filterMode = 'pass-pure';
        }
        const c = document.createElement('canvas');
        c.width = composedCanvas.width;
        c.height = composedCanvas.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(composedCanvas, 0, 0);
        const id = ctx.getImageData(0, 0, c.width, c.height);
        applyOpticalFilterToImageData(id, filterMode, CHROMATIC_PAIRS[pairId], 0);
        ctx.putImageData(id, 0, 0);
        return c;
    }, [composedCanvas, inspectMode, editLens, spyChannel]);
    // Paint final display canvas + interactive overlays (Selection outlines, Path Guides, Flat Text, Live Pen Preview!)
    useEffect(() => {
        const out = displayCanvasRef.current;
        if (!out || !composedCanvas)
            return;
        if (out.width !== composedCanvas.width || out.height !== composedCanvas.height) {
            out.width = composedCanvas.width;
            out.height = composedCanvas.height;
        }
        const ctx = out.getContext('2d');
        const w = out.width;
        const h = out.height;
        ctx.clearRect(0, 0, w, h);
        const lensRimColor = spyChannel === 'red'
            ? '#ff3b3b'
            : spyChannel === 'green'
                ? '#00e68a'
                : spyChannel === 'blue'
                    ? '#3b7bff'
                    : '#ffffff';
        if (inspectMode === 'move' || inspectMode === 'pen' || inspectMode === 'naked' || !filteredCanvas) {
            const baseImg = (inspectMode === 'move' || inspectMode === 'pen') && editLens !== 'naked' && filteredCanvas
                ? filteredCanvas
                : composedCanvas;
            ctx.drawImage(baseImg, 0, 0);
            // In Select/Move or Pen mode, show crisp guide curves, flat text frames & anchor handles
            // right on top of BOTH Naked Eye and Red / Green / Blue lenses!
            if ((inspectMode === 'move' || inspectMode === 'pen') && showSelectionOutline) {
                if (inspectMode === 'move' && selectedObjId) {
                    const sel = state.objects.find((o) => o.id === selectedObjId);
                    if (sel && sel.visible && !sel.isBackground) {
                        drawSelectedObjectOutline(ctx, sel, state.cardRect, w, h);
                    }
                }
                // Draw guides & 4-corner scale handles for all visible Hidden Image Layers
                for (const imLayer of state.secretImages) {
                    if (!imLayer.visible)
                        continue;
                    const imgEl = secretImageEls[imLayer.id];
                    if (!imgEl)
                        continue;
                    const isSel = inspectMode === 'move' && imLayer.id === selectedImageId;
                    const matchesLens = !activeLensZone || imLayer.targetZone === activeLensZone || imLayer.targetZone === 'all';
                    const accent = getLensContrastAccent(imLayer.targetZone, editLens);
                    const alpha = isSel || matchesLens ? 1 : 0.24;
                    drawSecretImageOverlay(ctx, imLayer, imgEl, w, h, accent, isSel, alpha);
                }
                // Draw interactive guides & 4-corner resize handles for Flat Zone Secret Text blocks
                for (const ft of enabledFlatTargets) {
                    const isSel = inspectMode === 'move' && ft.zoneKey === selectedFlatZone;
                    const matchesLens = !activeLensZone || ft.zoneKey === activeLensZone || ft.zoneKey === 'shared';
                    const accent = getLensContrastAccent(ft.zoneKey, editLens);
                    const alpha = isSel ? 1 : activeLensZone ? (matchesLens ? 0.92 : 0.16) : 0.55;
                    drawFlatSecretTextOverlay(ctx, ft, w, h, accent, isSel, alpha);
                }
                // Draw subtle guides for all visible Type-on-a-Path layers; bold + draggable anchors for selected one!
                for (const ptLayer of state.pathTexts) {
                    if (!ptLayer.visible)
                        continue;
                    const isSel = inspectMode === 'move' && ptLayer.id === selectedPathId;
                    const matchesLens = !activeLensZone || ptLayer.targetZone === activeLensZone || ptLayer.targetZone === 'all';
                    const accent = getLensContrastAccent(ptLayer.targetZone, editLens);
                    const alpha = isSel || matchesLens ? 1 : 0.24;
                    drawPathEditOverlay(ctx, ptLayer.anchors, ptLayer.smooth, ptLayer.offsetX, ptLayer.offsetY, w, h, accent, isSel, null, alpha);
                }
            }
            // Live Pen Tool draft stroke + live Type-on-a-Path preview while drawing!
            if (inspectMode === 'pen' && penAnchors.length > 0) {
                const accent = getLensContrastAccent(penTargetZone, editLens);
                drawPathEditOverlay(ctx, penAnchors, true, 0, 0, w, h, accent, true, penCursor);
                if (penAnchors.length >= 2) {
                    const previewLayer = createPathTextLayer(penAnchors, penTargetZone, 'Preview', 'TYPE ON YOUR PATH...');
                    ctx.save();
                    ctx.globalAlpha = 0.88;
                    renderPathTextLayer(ctx, previewLayer, w, h, '#090a0e');
                    ctx.restore();
                }
            }
            return;
        }
        if (inspectMode === 'split-wipe') {
            const cutX = Math.round(splitX * w);
            ctx.drawImage(composedCanvas, 0, 0);
            ctx.save();
            ctx.beginPath();
            ctx.rect(cutX, 0, w - cutX, h);
            ctx.clip();
            ctx.drawImage(filteredCanvas, 0, 0);
            ctx.restore();
            ctx.save();
            ctx.strokeStyle = lensRimColor;
            ctx.lineWidth = Math.max(2, w / 280);
            ctx.beginPath();
            ctx.moveTo(cutX, 0);
            ctx.lineTo(cutX, h);
            ctx.stroke();
            ctx.fillStyle = '#0e1017';
            ctx.strokeStyle = lensRimColor;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cutX, h / 2, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = '700 13px "Inter", sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('⇄', cutX, h / 2);
            ctx.restore();
            return;
        }
        if (inspectMode === 'spy-lens') {
            ctx.drawImage(composedCanvas, 0, 0);
            const cx = lensPos.x * w;
            const cy = lensPos.y * h;
            const r = lensRadius * (w / 680);
            ctx.save();
            ctx.shadowColor = 'rgba(0,0,0,0.55)';
            ctx.shadowBlur = 22;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fill();
            ctx.restore();
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(filteredCanvas, 0, 0);
            const sheen = ctx.createLinearGradient(cx - r, cy - r, cx + r * 0.6, cy + r * 0.6);
            sheen.addColorStop(0, 'rgba(255,255,255,0.24)');
            sheen.addColorStop(0.3, 'rgba(255,255,255,0.03)');
            sheen.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = sheen;
            ctx.fillRect(cx - r * 1.5, cy - r * 1.5, r * 3, r * 3);
            ctx.restore();
            ctx.save();
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle = lensRimColor;
            ctx.lineWidth = 3.5;
            ctx.stroke();
            ctx.restore();
            return;
        }
        // Full-canvas Red / Green / Blue Filter
        ctx.drawImage(filteredCanvas, 0, 0);
    }, [
        composedCanvas,
        filteredCanvas,
        inspectMode,
        editLens,
        activeLensZone,
        spyChannel,
        lensPos,
        lensRadius,
        splitX,
        selectedObjId,
        selectedPathId,
        selectedImageId,
        selectedFlatZone,
        showSelectionOutline,
        state.objects,
        state.pathTexts,
        enabledFlatTargets,
        state.secretImages,
        secretImageEls,
        state.cardRect,
        penAnchors,
        penTargetZone,
        penCursor,
    ]);
    const attachTypeToSvgObject = (obj) => {
        const anchors = sampleAnchorsFromSvgObject(obj, state.cardRect, obj.hasStroke ? 36 : 24);
        if (anchors.length < 2)
            return;
        switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
        const targetZone = obj.zone === 'black' ? 'all' : obj.zone;
        const newLayer = createPathTextLayer(anchors, targetZone, `${obj.name} Type`, 'SECRET MESSAGE ALONG THE STROKE');
        newLayer.repeatToFill = obj.hasStroke;
        newLayer.fontSize = obj.hasStroke ? 26 : 30;
        newLayer.baselineOffset = obj.hasStroke ? -7 : 5;
        setState((prev) => ({
            ...prev,
            pathTexts: [...prev.pathTexts, newLayer],
        }), { merge: false });
        setSelectedObjId(null);
        setSelectedImageId(null);
        setSelectedPathId(newLayer.id);
        setTimeout(() => {
            inlineTextInputRef.current?.focus();
            inlineTextInputRef.current?.select();
        }, 30);
    };
    const handleSvgFileUpload = (file) => {
        setSvgError(null);
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = parseSvgIntoZones(String(reader.result), file.name);
                const aspect = parsed.physicalSizeIn.width / Math.max(0.05, parsed.physicalSizeIn.height);
                const liveBaseHeight = Math.max(260, Math.min(1100, aspect >= 1 ? Math.round(920 / aspect) : 920));
                setState((prev) => ({
                    ...prev,
                    svgTitle: parsed.title,
                    cardRect: parsed.cardRect,
                    originalCardRect: { ...parsed.cardRect },
                    artworkSizeIn: { ...parsed.physicalSizeIn },
                    originalArtworkSizeIn: { ...parsed.physicalSizeIn },
                    texture: { ...prev.texture, baseHeight: liveBaseHeight },
                    objects: parsed.objects,
                }), { merge: false });
                const topMovable = [...parsed.objects].reverse().find((o) => !o.isBackground);
                setSelectedObjId(topMovable?.id ?? null);
                setSelectedPathId(null);
                setSelectedImageId(null);
            }
            catch (err) {
                setSvgError(err instanceof Error ? err.message : 'Could not parse uploaded SVG.');
            }
        };
        reader.readAsText(file);
    };
    const handleAddSvgLayers = async (files) => {
        setSvgError(null);
        const list = Array.from(files).filter((f) => f.type === 'image/svg+xml' || f.name.toLowerCase().endsWith('.svg'));
        if (list.length === 0) {
            setSvgError('Please select one or more .svg vector files.');
            return;
        }
        const cardRect = stateRef.current.cardRect;
        const added = [];
        const errors = [];
        for (let idx = 0; idx < list.length; idx++) {
            const file = list[idx];
            try {
                const text = await file.text();
                const staggerX = idx === 0 ? 0 : ((idx % 3) - 1) * cardRect.width * 0.06;
                const staggerY = idx === 0 ? 0 : Math.floor(idx / 3) * cardRect.height * 0.06;
                const layer = parseSvgAsLayerObject(text, file.name, cardRect, {
                    fitFraction: 0.55,
                    offsetX: staggerX,
                    offsetY: staggerY,
                });
                added.push(layer);
            }
            catch (err) {
                errors.push(err instanceof Error ? err.message : `Could not parse ${file.name}`);
            }
        }
        if (added.length > 0) {
            setState((prev) => ({
                ...prev,
                objects: [...prev.objects, ...added],
            }), { merge: false });
            const topmost = added[added.length - 1];
            switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
            setSelectedPathId(null);
            setSelectedImageId(null);
            setSelectedObjId(topmost.id);
            showNotice(added.length === 1
                ? `Added SVG layer: ${topmost.name}`
                : `Added ${added.length} SVG layers`);
        }
        if (errors.length > 0) {
            setSvgError(errors[0]);
        }
    };
    const duplicateSvgObject = (obj) => {
        if (obj.isBackground)
            return;
        switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
        const rect = stateRef.current.cardRect;
        const copy = {
            ...structuredClone(obj),
            id: `svg-layer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: `${obj.name} Copy`,
            isBackground: false,
            offsetX: obj.offsetX + rect.width * 0.04,
            offsetY: obj.offsetY + rect.height * 0.04,
        };
        setState((prev) => {
            const idx = prev.objects.findIndex((o) => o.id === obj.id);
            const next = [...prev.objects];
            if (idx >= 0)
                next.splice(idx + 1, 0, copy);
            else
                next.push(copy);
            return { ...prev, objects: next };
        }, { merge: false });
        setSelectedPathId(null);
        setSelectedImageId(null);
        setSelectedObjId(copy.id);
    };
    const deleteSvgObject = (id) => {
        setState((prev) => {
            const target = prev.objects.find((o) => o.id === id);
            if (!target || target.isBackground)
                return prev;
            return {
                ...prev,
                objects: prev.objects.filter((o) => o.id !== id),
            };
        }, { merge: false });
        if (selectedObjId === id)
            setSelectedObjId(null);
    };
    const ungroupSvgObject = (id) => {
        const target = stateRef.current.objects.find((o) => o.id === id);
        if (!target || !target.subPaths || target.subPaths.length <= 1)
            return;
        const children = ungroupSvgZoneObject(target, stateRef.current.cardRect);
        setState((prev) => {
            const idx = prev.objects.findIndex((o) => o.id === id);
            if (idx < 0)
                return prev;
            const next = [...prev.objects];
            next.splice(idx, 1, ...children);
            return { ...prev, objects: next };
        }, { merge: false });
        setSelectedObjId(children[children.length - 1]?.id ?? null);
        showNotice(`Split "${target.name}" into ${children.length} shape layers`);
    };
    const updateObject = (id, patch) => {
        setState((prev) => ({
            ...prev,
            objects: prev.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
        }));
    };
    const updatePathText = (id, patch) => {
        setState((prev) => ({
            ...prev,
            pathTexts: prev.pathTexts.map((pt) => (pt.id === id ? { ...pt, ...patch } : pt)),
        }));
    };
    const deletePathText = (id) => {
        setState((prev) => ({
            ...prev,
            pathTexts: prev.pathTexts.filter((pt) => pt.id !== id),
        }), { merge: false });
        if (selectedPathId === id)
            setSelectedPathId(null);
    };
    const duplicatePathText = (layer) => {
        switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
        const copy = {
            ...structuredClone(layer),
            id: `pathtext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: `${layer.name} Copy`,
            offsetX: layer.offsetX + 0.03,
            offsetY: layer.offsetY + 0.03,
        };
        setState((prev) => ({ ...prev, pathTexts: [...prev.pathTexts, copy] }), { merge: false });
        setSelectedObjId(null);
        setSelectedImageId(null);
        setSelectedPathId(copy.id);
    };
    const updateSecretImage = (id, patch) => {
        setState((prev) => ({
            ...prev,
            secretImages: prev.secretImages.map((im) => (im.id === id ? { ...im, ...patch } : im)),
        }));
    };
    const deleteSecretImage = (id) => {
        setState((prev) => ({
            ...prev,
            secretImages: prev.secretImages.filter((im) => im.id !== id),
        }), { merge: false });
        if (selectedImageId === id)
            setSelectedImageId(null);
    };
    const duplicateSecretImage = (layer) => {
        switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
        const copy = {
            ...structuredClone(layer),
            id: `secimg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: `${layer.name} Copy`,
            offsetX: Math.min(0.45, layer.offsetX + 0.05),
            offsetY: Math.min(0.45, layer.offsetY + 0.05),
        };
        setState((prev) => ({ ...prev, secretImages: [...prev.secretImages, copy] }), { merge: false });
        setSelectedObjId(null);
        setSelectedPathId(null);
        setSelectedImageId(copy.id);
    };
    const handleAddSecretImages = (files) => {
        const targetZone = state.useSharedSecret
            ? 'all'
            : activeSecretZone;
        const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
        if (list.length === 0)
            return;
        list.forEach((file, idx) => {
            const reader = new FileReader();
            reader.onload = () => {
                if (typeof reader.result !== 'string')
                    return;
                const layer = createSecretImageLayer(reader.result, file.name, targetZone);
                // Slightly stagger multiple dropped images so they don't stack invisibly on top of each other
                layer.offsetX = idx === 0 ? 0 : ((idx % 3) - 1) * 0.08;
                layer.offsetY = idx === 0 ? 0 : Math.floor(idx / 3) * 0.08;
                setState((prev) => ({
                    ...prev,
                    secretImages: [...prev.secretImages, layer],
                }), { merge: false });
                if (idx === list.length - 1) {
                    switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
                    setSelectedObjId(null);
                    setSelectedPathId(null);
                    setSelectedImageId(layer.id);
                    showNotice(list.length === 1
                        ? `Added hidden image: ${file.name}`
                        : `Added ${list.length} hidden images`);
                }
            };
            reader.readAsDataURL(file);
        });
    };
    const moveObjectLayer = (id, dir) => {
        setState((prev) => {
            const idx = prev.objects.findIndex((o) => o.id === id);
            if (idx < 0)
                return prev;
            const target = idx + dir;
            if (target < 0 || target >= prev.objects.length)
                return prev;
            if (prev.objects[target].isBackground || prev.objects[idx].isBackground)
                return prev;
            const copy = [...prev.objects];
            [copy[idx], copy[target]] = [copy[target], copy[idx]];
            return { ...prev, objects: copy };
        }, { merge: false });
    };
    const resetAllTransforms = () => {
        setState((prev) => ({
            ...prev,
            objects: prev.objects.map((o) => ({
                ...o,
                offsetX: 0,
                offsetY: 0,
                scale: 1,
                rotation: 0,
                strokeWidthScale: 1,
                visible: true,
            })),
        }), { merge: false });
    };
    const getCanvasPointer = (e) => {
        const c = displayCanvasRef.current;
        if (!c)
            return { nx: 0.5, ny: 0.5, px: 0, py: 0, rect: new DOMRect() };
        const rect = c.getBoundingClientRect();
        const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        return { nx, ny, px: nx * c.width, py: ny * c.height, rect };
    };
    const handlePointerDown = (e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const { nx, ny, px, py } = getCanvasPointer(e);
        // 1. PEN TOOL: Click to place anchor point, Click + Drag to pull smooth Bezier handles!
        if (inspectMode === 'pen') {
            penDraggingHandleRef.current = true;
            const next = [...penAnchorsRef.current, { x: nx, y: ny, handleIn: null, handleOut: null }];
            penAnchorsRef.current = next;
            penRedoAnchorsRef.current = [];
            setPenAnchors(next);
            setPenRedoAnchors([]);
            setPenCursor({ x: nx, y: ny });
            return;
        }
        // 2. MOVE / SELECT MODE (works identically on Naked Eye AND live Red / Green / Blue lenses!):
        // Priority:
        //  a) Interactive handles on currently selected layer (Image corner, Flat Text corner, Path anchor/handle)
        //  b) Active color lens's matching zone text/images (so clicking visible text under Red/Green/Blue lens never grabs hidden layers!)
        //  c) Fallback: PathText -> Flat Zone Secret Text -> SecretImage -> SVG Shape
        if (inspectMode === 'move') {
            const c = displayCanvasRef.current;
            if (!c)
                return;
            const ctx = c.getContext('2d');
            const imgHit = hitTestSecretImageLayers(state.secretImages, secretImageEls, selectedImageId, px, py, c.width, c.height, activeLensZone);
            const flatHit = ctx && enabledFlatTargets.length > 0
                ? hitTestFlatSecretText(ctx, enabledFlatTargets, selectedFlatZone, px, py, c.width, c.height, activeLensZone)
                : null;
            const pathHit = hitTestPathTextLayers(state.pathTexts, selectedPathId, px, py, c.width, c.height, activeLensZone);
            const startPathDrag = (hitRes) => {
                const layer = state.pathTexts.find((l) => l.id === hitRes.layerId);
                selectedObjIdRef.current = null;
                selectedImageIdRef.current = null;
                selectedPathIdRef.current = layer.id;
                setSelectedObjId(null);
                setSelectedImageId(null);
                setSelectedFlatZone(null);
                setSelectedPathId(layer.id);
                beginTransaction();
                dragPathRef.current = {
                    type: hitRes.type,
                    layerId: layer.id,
                    anchorIdx: 'anchorIdx' in hitRes ? hitRes.anchorIdx : undefined,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origOffsetX: layer.offsetX,
                    origOffsetY: layer.offsetY,
                };
            };
            const startFlatTextDrag = (hitRes) => {
                const target = enabledFlatTargets.find((t) => t.zoneKey === hitRes.zoneKey);
                selectedObjIdRef.current = null;
                selectedImageIdRef.current = null;
                selectedPathIdRef.current = null;
                setSelectedObjId(null);
                setSelectedImageId(null);
                setSelectedPathId(null);
                setSelectedFlatZone(target.zoneKey);
                if (target.zoneKey !== 'shared') {
                    setActiveSecretZone(target.zoneKey);
                }
                const cx = (0.5 + target.settings.offsetX) * c.width;
                const cy = (0.5 + target.settings.offsetY) * c.height;
                beginTransaction();
                dragFlatTextRef.current = {
                    type: hitRes.type,
                    zoneKey: target.zoneKey,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origOffsetX: target.settings.offsetX,
                    origOffsetY: target.settings.offsetY,
                    origFontSize: target.settings.fontSize,
                    origDistFromCenter: Math.max(12, Math.hypot(px - cx, py - cy)),
                };
            };
            const startImageDrag = (hitRes) => {
                const layer = state.secretImages.find((l) => l.id === hitRes.layerId);
                selectedObjIdRef.current = null;
                selectedPathIdRef.current = null;
                selectedImageIdRef.current = layer.id;
                setSelectedObjId(null);
                setSelectedPathId(null);
                setSelectedFlatZone(null);
                setSelectedImageId(layer.id);
                const cx = (0.5 + layer.offsetX) * c.width;
                const cy = (0.5 + layer.offsetY) * c.height;
                beginTransaction();
                dragImageRef.current = {
                    type: hitRes.type,
                    layerId: layer.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origOffsetX: layer.offsetX,
                    origOffsetY: layer.offsetY,
                    origScale: layer.scale,
                    origDistFromCenter: Math.max(10, Math.hypot(px - cx, py - cy)),
                };
            };
            // (a) Active resize/curve handles on the currently selected layer always win
            if (imgHit && imgHit.type === 'corner') {
                startImageDrag(imgHit);
                return;
            }
            if (flatHit && flatHit.type === 'corner') {
                startFlatTextDrag(flatHit);
                return;
            }
            if (pathHit && pathHit.type !== 'body') {
                startPathDrag(pathHit);
                return;
            }
            // (b) When looking through Red / Green / Blue lens, prioritize text & images visible in THAT lens first!
            if (activeLensZone) {
                if (pathHit) {
                    const layer = state.pathTexts.find((l) => l.id === pathHit.layerId);
                    if (layer && (layer.targetZone === activeLensZone || layer.targetZone === 'all')) {
                        startPathDrag(pathHit);
                        return;
                    }
                }
                if (flatHit && (flatHit.zoneKey === activeLensZone || flatHit.zoneKey === 'shared')) {
                    startFlatTextDrag(flatHit);
                    return;
                }
                if (imgHit) {
                    const layer = state.secretImages.find((l) => l.id === imgHit.layerId);
                    if (layer && (layer.targetZone === activeLensZone || layer.targetZone === 'all')) {
                        startImageDrag(imgHit);
                        return;
                    }
                }
            }
            // (c) Standard priority fallback
            if (pathHit) {
                startPathDrag(pathHit);
                return;
            }
            if (flatHit) {
                startFlatTextDrag(flatHit);
                return;
            }
            if (imgHit) {
                startImageDrag(imgHit);
                return;
            }
            const hit = hitTestZoneObject(state.objects, state.cardRect, c.width, c.height, px, py);
            if (hit) {
                selectedPathIdRef.current = null;
                selectedImageIdRef.current = null;
                selectedObjIdRef.current = hit.id;
                setSelectedPathId(null);
                setSelectedImageId(null);
                setSelectedFlatZone(null);
                setSelectedObjId(hit.id);
                beginTransaction();
                dragObjRef.current = {
                    id: hit.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origOffsetX: hit.offsetX,
                    origOffsetY: hit.offsetY,
                };
            }
            else {
                setSelectedObjId(null);
                setSelectedPathId(null);
                setSelectedImageId(null);
                setSelectedFlatZone(null);
            }
            return;
        }
        if (inspectMode === 'spy-lens') {
            draggingLensRef.current = true;
            setLensPos({ x: nx, y: ny });
        }
        else if (inspectMode === 'split-wipe') {
            draggingSplitRef.current = true;
            setSplitX(nx);
        }
    };
    const handlePointerMove = (e) => {
        const { nx, ny, rect } = getCanvasPointer(e);
        // Pen Tool live preview + symmetric Bezier handle pulling while dragging!
        if (inspectMode === 'pen') {
            setPenCursor({ x: nx, y: ny });
            if (penDraggingHandleRef.current) {
                const prev = penAnchorsRef.current;
                if (prev.length > 0) {
                    const copy = [...prev];
                    const last = copy[copy.length - 1];
                    const dist = Math.hypot(nx - last.x, ny - last.y);
                    if (dist > 0.012) {
                        copy[copy.length - 1] = {
                            ...last,
                            handleOut: { x: nx, y: ny },
                            handleIn: { x: last.x * 2 - nx, y: last.y * 2 - ny },
                        };
                        penAnchorsRef.current = copy;
                        setPenAnchors(copy);
                    }
                }
            }
            return;
        }
        // Dragging a PathTextLayer anchor, Bezier handle, or whole path body!
        if (inspectMode === 'move' && dragPathRef.current) {
            const dp = dragPathRef.current;
            const layer = state.pathTexts.find((l) => l.id === dp.layerId);
            if (!layer)
                return;
            if (dp.type === 'body') {
                const dx = (e.clientX - dp.startClientX) / Math.max(1, rect.width);
                const dy = (e.clientY - dp.startClientY) / Math.max(1, rect.height);
                updatePathText(layer.id, {
                    offsetX: dp.origOffsetX + dx,
                    offsetY: dp.origOffsetY + dy,
                });
            }
            else if (dp.anchorIdx !== undefined) {
                const localX = nx - layer.offsetX;
                const localY = ny - layer.offsetY;
                const nextAnchors = layer.anchors.map((a, idx) => {
                    if (idx !== dp.anchorIdx)
                        return a;
                    if (dp.type === 'anchor') {
                        const dx = localX - a.x;
                        const dy = localY - a.y;
                        return {
                            x: localX,
                            y: localY,
                            handleIn: a.handleIn ? { x: a.handleIn.x + dx, y: a.handleIn.y + dy } : null,
                            handleOut: a.handleOut ? { x: a.handleOut.x + dx, y: a.handleOut.y + dy } : null,
                        };
                    }
                    if (dp.type === 'handleIn') {
                        return { ...a, handleIn: { x: localX, y: localY } };
                    }
                    return { ...a, handleOut: { x: localX, y: localY } };
                });
                updatePathText(layer.id, { anchors: nextAnchors });
            }
            return;
        }
        // Dragging or corner-resizing a Flat Zone Secret Text block directly on canvas!
        if (inspectMode === 'move' && dragFlatTextRef.current) {
            const df = dragFlatTextRef.current;
            const c = displayCanvasRef.current;
            if (df.type === 'body') {
                const dx = (e.clientX - df.startClientX) / Math.max(1, rect.width);
                const dy = (e.clientY - df.startClientY) / Math.max(1, rect.height);
                updateFlatZoneSecret(df.zoneKey, {
                    offsetX: Math.round(Math.max(-0.45, Math.min(0.45, df.origOffsetX + dx)) * 1000) / 1000,
                    offsetY: Math.round(Math.max(-0.45, Math.min(0.45, df.origOffsetY + dy)) * 1000) / 1000,
                });
            }
            else if (c) {
                const curPx = nx * c.width;
                const curPy = ny * c.height;
                const cx = (0.5 + df.origOffsetX) * c.width;
                const cy = (0.5 + df.origOffsetY) * c.height;
                const curDist = Math.max(12, Math.hypot(curPx - cx, curPy - cy));
                const ratio = curDist / Math.max(12, df.origDistFromCenter);
                updateFlatZoneSecret(df.zoneKey, {
                    fontSize: Math.round(Math.max(16, Math.min(160, df.origFontSize * ratio))),
                });
            }
            return;
        }
        // Dragging or resizing a Hidden Image Layer directly on the canvas!
        if (inspectMode === 'move' && dragImageRef.current) {
            const di = dragImageRef.current;
            const c = displayCanvasRef.current;
            if (di.type === 'body') {
                const dx = (e.clientX - di.startClientX) / Math.max(1, rect.width);
                const dy = (e.clientY - di.startClientY) / Math.max(1, rect.height);
                updateSecretImage(di.layerId, {
                    offsetX: Math.max(-0.55, Math.min(0.55, di.origOffsetX + dx)),
                    offsetY: Math.max(-0.55, Math.min(0.55, di.origOffsetY + dy)),
                });
            }
            else if (c) {
                const curPx = nx * c.width;
                const curPy = ny * c.height;
                const cx = (0.5 + di.origOffsetX) * c.width;
                const cy = (0.5 + di.origOffsetY) * c.height;
                const curDist = Math.max(10, Math.hypot(curPx - cx, curPy - cy));
                const ratio = curDist / Math.max(10, di.origDistFromCenter);
                updateSecretImage(di.layerId, {
                    scale: Number(Math.max(0.1, Math.min(2.4, di.origScale * ratio)).toFixed(2)),
                });
            }
            return;
        }
        // Dragging an SVG shape object!
        if (inspectMode === 'move' && dragObjRef.current) {
            const d = dragObjRef.current;
            const dxCard = ((e.clientX - d.startClientX) / Math.max(1, rect.width)) * state.cardRect.width;
            const dyCard = ((e.clientY - d.startClientY) / Math.max(1, rect.height)) * state.cardRect.height;
            updateObject(d.id, {
                offsetX: d.origOffsetX + dxCard,
                offsetY: d.origOffsetY + dyCard,
            });
            return;
        }
        if (inspectMode === 'spy-lens' && (draggingLensRef.current || e.buttons === 0)) {
            setLensPos({ x: nx, y: ny });
        }
        else if (inspectMode === 'split-wipe' && draggingSplitRef.current) {
            setSplitX(nx);
        }
    };
    const handlePointerUp = () => {
        const hadCanvasDrag = Boolean(dragObjRef.current ||
            dragPathRef.current ||
            dragImageRef.current ||
            dragFlatTextRef.current);
        penDraggingHandleRef.current = false;
        dragObjRef.current = null;
        dragPathRef.current = null;
        dragImageRef.current = null;
        dragFlatTextRef.current = null;
        draggingLensRef.current = false;
        draggingSplitRef.current = false;
        if (hadCanvasDrag) {
            commitTransaction();
        }
    };
    const handleDoubleClick = () => {
        if (inspectModeRef.current === 'pen' && penAnchorsRef.current.length >= 2) {
            // Remove duplicate final anchor from the second click of double-click if nearly identical
            let cleaned = penAnchorsRef.current;
            if (cleaned.length >= 3) {
                const a = cleaned[cleaned.length - 1];
                const b = cleaned[cleaned.length - 2];
                if (Math.hypot(a.x - b.x, a.y - b.y) < 0.015) {
                    cleaned = cleaned.slice(0, -1);
                }
            }
            finishPenPath(cleaned);
        }
        else if (inspectMode === 'move' && selectedPathId) {
            inlineTextInputRef.current?.focus();
            inlineTextInputRef.current?.select();
        }
        else if (inspectMode === 'move' && selectedFlatZone) {
            inlineFlatTextInputRef.current?.focus();
            inlineFlatTextInputRef.current?.select();
        }
    };
    const selectedObj = state.objects.find((o) => o.id === selectedObjId) ?? null;
    const selectedPath = state.pathTexts.find((pt) => pt.id === selectedPathId) ?? null;
    const selectedImage = state.secretImages.find((im) => im.id === selectedImageId) ?? null;
    const selectedFlatTarget = selectedFlatZone
        ? enabledFlatTargets.find((t) => t.zoneKey === selectedFlatZone) ?? null
        : null;
    const activeZoneCfg = state.useSharedSecret
        ? state.sharedSecret
        : state.zones[activeSecretZone];
    const updateFlatZoneSecret = (zoneKey, patch) => {
        setState((prev) => {
            if (zoneKey === 'shared') {
                return { ...prev, sharedSecret: { ...prev.sharedSecret, ...patch } };
            }
            return {
                ...prev,
                zones: {
                    ...prev.zones,
                    [zoneKey]: { ...prev.zones[zoneKey], ...patch },
                },
            };
        });
    };
    const activateColorLens = (zone) => {
        const keepPure = editLens === 'pure-r' || editLens === 'pure-g' || editLens === 'pure-b';
        const nextEditLens = keepPure
            ? zone === 'red'
                ? 'pure-r'
                : zone === 'green'
                    ? 'pure-g'
                    : 'pure-b'
            : zone;
        setEditLens(nextEditLens);
        setSpyChannel(nextEditLens);
        setActiveSecretZone(zone);
        setSelectedFlatZone((prev) => (prev && prev !== 'shared' && prev !== zone ? null : prev));
        if (inspectModeRef.current === 'pen') {
            setPenTargetZone(zone);
        }
        else if (inspectModeRef.current !== 'move') {
            switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
        }
    };
    const updateActiveSecret = (patch) => {
        setState((prev) => {
            if (prev.useSharedSecret) {
                return { ...prev, sharedSecret: { ...prev.sharedSecret, ...patch } };
            }
            return {
                ...prev,
                zones: {
                    ...prev.zones,
                    [activeSecretZone]: { ...prev.zones[activeSecretZone], ...patch },
                },
            };
        });
    };
    const updateZoneOptics = (zone, patch) => {
        setState((prev) => ({
            ...prev,
            zones: {
                ...prev.zones,
                [zone]: { ...prev.zones[zone], ...patch },
            },
        }));
    };
    const artworkSizeIn = getMultiZoneArtworkSizeIn(state);
    const canvasUnit = state.canvasUnit ?? 'in';
    const canvasPpi = printSettings.ppi;
    const formattedCanvasW = formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, canvasPpi);
    const formattedCanvasH = formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, canvasPpi);
    const formattedCanvasSize = `${formattedCanvasW}×${formattedCanvasH} ${canvasUnit}`;
    const [canvasWDraft, setCanvasWDraft] = useState(() => formattedCanvasW);
    const [canvasHDraft, setCanvasHDraft] = useState(() => formattedCanvasH);
    const editingCanvasAxisRef = useRef(null);
    useEffect(() => {
        if (editingCanvasAxisRef.current !== 'width') {
            setCanvasWDraft(formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, canvasPpi));
        }
        if (editingCanvasAxisRef.current !== 'height') {
            setCanvasHDraft(formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, canvasPpi));
        }
    }, [artworkSizeIn.width, artworkSizeIn.height, canvasUnit, canvasPpi]);
    const applyCanvasResizeInches = (nextWIn, nextHIn, mode = canvasResizeMode, merge) => {
        setState((prev) => resizeMultiZoneCanvasInches(prev, nextWIn, nextHIn, mode), merge === undefined ? undefined : { merge });
    };
    const handleSetCanvasUnit = (nextUnit) => {
        editingCanvasAxisRef.current = null;
        replaceStateWithoutHistory((prev) => ({ ...prev, canvasUnit: nextUnit }));
    };
    const handleCanvasDimInputChange = (axis, raw) => {
        if (axis === 'width')
            setCanvasWDraft(raw);
        else
            setCanvasHDraft(raw);
        const parsed = parseFloat(raw);
        if (!Number.isFinite(parsed) || parsed <= 0)
            return;
        const inches = canvasUnitToInches(parsed, canvasUnit, canvasPpi);
        if (inches < 0.5 || inches > 36)
            return;
        const aspect = artworkSizeIn.width / Math.max(0.05, artworkSizeIn.height);
        if (axis === 'width') {
            const nextHIn = canvasAspectLocked
                ? Math.max(0.5, Math.min(36, inches / aspect))
                : artworkSizeIn.height;
            applyCanvasResizeInches(inches, nextHIn, canvasResizeMode);
        }
        else {
            const nextWIn = canvasAspectLocked
                ? Math.max(0.5, Math.min(36, inches * aspect))
                : artworkSizeIn.width;
            applyCanvasResizeInches(nextWIn, inches, canvasResizeMode);
        }
    };
    const handleCommitCanvasDim = (axis, raw) => {
        editingCanvasAxisRef.current = null;
        const parsed = parseFloat(raw);
        if (!Number.isFinite(parsed) || parsed <= 0) {
            setCanvasWDraft(formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, canvasPpi));
            setCanvasHDraft(formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, canvasPpi));
            return;
        }
        const clampedIn = Math.max(0.5, Math.min(36, canvasUnitToInches(parsed, canvasUnit, canvasPpi)));
        const aspect = artworkSizeIn.width / Math.max(0.05, artworkSizeIn.height);
        const nextWIn = axis === 'width'
            ? clampedIn
            : canvasAspectLocked
                ? Math.max(0.5, Math.min(36, clampedIn * aspect))
                : artworkSizeIn.width;
        const nextHIn = axis === 'height'
            ? clampedIn
            : canvasAspectLocked
                ? Math.max(0.5, Math.min(36, clampedIn / aspect))
                : artworkSizeIn.height;
        applyCanvasResizeInches(nextWIn, nextHIn, canvasResizeMode, false);
        setCanvasWDraft(formatCanvasUnitValue(nextWIn, canvasUnit, canvasPpi));
        setCanvasHDraft(formatCanvasUnitValue(nextHIn, canvasUnit, canvasPpi));
    };
    const canvasUnitMin = Number(canvasInchesToUnit(0.5, canvasUnit, canvasPpi).toFixed(canvasUnit === 'px' ? 0 : 2));
    const canvasUnitMax = Number(canvasInchesToUnit(36, canvasUnit, canvasPpi).toFixed(canvasUnit === 'px' ? 0 : 1));
    const canvasUnitStep = canvasUnit === 'px' ? 10 : canvasUnit === 'mm' ? 1 : 0.1;
    const bgCanvasObj = state.objects.find((o) => o.isBackground) ?? null;
    const MULTI_ZONE_CANVAS_PRESETS = [
        { label: 'Poker 2.5×3.5"', wIn: 2.5, hIn: 3.5 },
        { label: '4×6"', wIn: 4, hIn: 6 },
        { label: '5×7"', wIn: 5, hIn: 7 },
        { label: 'Square 5×5"', wIn: 5, hIn: 5 },
        { label: '8×10"', wIn: 8, hIn: 10 },
        { label: 'Letter 8.5×11"', wIn: 8.5, hIn: 11 },
    ];
    const renderSelectedImageInspector = () => {
        if (!selectedImage)
            return null;
        const meta = ZONE_META[selectedImage.targetZone];
        return (h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden", style: { borderColor: `${meta.color}88` } },
            h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                    h("img", { src: selectedImage.dataUrl, alt: selectedImage.name, className: "w-5 h-5 rounded object-cover shrink-0 border border-white/[0.16] bg-white" }),
                    h("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                        "Image: ",
                        selectedImage.name)),
                h("button", { type: "button", className: "chip-btn", onClick: () => updateSecretImage(selectedImage.id, {
                        offsetX: 0,
                        offsetY: 0,
                        scale: 0.48,
                        rotation: 0,
                    }), title: "Reset image position, scale & rotation to center" },
                    h(RotateCcw, { size: 11 }),
                    " Reset")),
            h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                h("div", { className: "grid grid-cols-4 gap-[5px]" }, ['edge-art', 'grayscale', 'threshold', 'dither'].map((m) => (h("button", { key: m, type: "button", className: `mini-mode-btn ${selectedImage.processMode === m ? 'active' : ''}`, onClick: () => updateSecretImage(selectedImage.id, { processMode: m }) }, m === 'edge-art'
                    ? 'Edge'
                    : m === 'grayscale'
                        ? 'Photo'
                        : m === 'threshold'
                            ? 'Bold'
                            : 'Stipple')))),
                h("div", { className: "grid grid-cols-2 gap-2.5" },
                    h("div", { className: "flex flex-col gap-[5px]" },
                        h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                            h("span", null, "Scale"),
                            h(SliderValueInput, { value: selectedImage.scale, min: 0.1, max: 2.4, step: 0.02, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Secret image scale percentage", onChange: (v) => updateSecretImage(selectedImage.id, { scale: v }) })),
                        h("input", { type: "range", min: 0.1, max: 2.4, step: 0.02, value: selectedImage.scale, onChange: (e) => updateSecretImage(selectedImage.id, { scale: Number(e.target.value) }) })),
                    h("div", { className: "flex flex-col gap-[5px]" },
                        h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                            h("span", null, "Rotation"),
                            h(SliderValueInput, { value: selectedImage.rotation, min: -180, max: 180, step: 1, decimals: 0, unit: "\u00B0", ariaLabel: "Secret image rotation in degrees", onChange: (v) => updateSecretImage(selectedImage.id, { rotation: Math.round(v) }) })),
                        h("input", { type: "range", min: -180, max: 180, step: 1, value: selectedImage.rotation, onChange: (e) => updateSecretImage(selectedImage.id, { rotation: Number(e.target.value) }) }))),
                h("div", { className: "grid grid-cols-2 gap-2.5" },
                    h("div", { className: "flex flex-col gap-[5px]" },
                        h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                            h("span", null, "Pos X"),
                            h(SliderValueInput, { value: selectedImage.offsetX, min: -0.55, max: 0.55, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Secret image X position percentage", onChange: (v) => updateSecretImage(selectedImage.id, { offsetX: v }) })),
                        h("input", { type: "range", min: -0.55, max: 0.55, step: 0.01, value: selectedImage.offsetX, onChange: (e) => updateSecretImage(selectedImage.id, { offsetX: Number(e.target.value) }) })),
                    h("div", { className: "flex flex-col gap-[5px]" },
                        h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                            h("span", null, "Pos Y"),
                            h(SliderValueInput, { value: selectedImage.offsetY, min: -0.55, max: 0.55, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Secret image Y position percentage", onChange: (v) => updateSecretImage(selectedImage.id, { offsetY: v }) })),
                        h("input", { type: "range", min: -0.55, max: 0.55, step: 0.01, value: selectedImage.offsetY, onChange: (e) => updateSecretImage(selectedImage.id, { offsetY: Number(e.target.value) }) }))),
                h("div", { className: "grid grid-cols-2 gap-2.5" },
                    h("div", { className: "flex flex-col gap-[5px]" },
                        h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                            h("span", null, "Threshold"),
                            h(SliderValueInput, { value: selectedImage.threshold, min: 20, max: 235, step: 1, decimals: 0, ariaLabel: "Secret image threshold", onChange: (v) => updateSecretImage(selectedImage.id, { threshold: Math.round(v) }) })),
                        h("input", { type: "range", min: 20, max: 235, value: selectedImage.threshold, onChange: (e) => updateSecretImage(selectedImage.id, { threshold: Number(e.target.value) }) })),
                    h("div", { className: "flex flex-col gap-[5px]" },
                        h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                            h("span", null, "Contrast"),
                            h(SliderValueInput, { value: selectedImage.contrast, min: 0.5, max: 2.6, step: 0.05, decimals: 2, unit: "x", ariaLabel: "Secret image contrast multiplier", onChange: (v) => updateSecretImage(selectedImage.id, { contrast: v }) })),
                        h("input", { type: "range", min: 0.5, max: 2.6, step: 0.05, value: selectedImage.contrast, onChange: (e) => updateSecretImage(selectedImage.id, { contrast: Number(e.target.value) }) }))),
                h("div", { className: "flex flex-col gap-[5px]" },
                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                        h("span", null, "Brightness"),
                        h(SliderValueInput, { value: selectedImage.brightness, min: -100, max: 100, step: 2, decimals: 0, ariaLabel: "Secret image brightness", onChange: (v) => updateSecretImage(selectedImage.id, { brightness: Math.round(v) }) })),
                    h("input", { type: "range", min: -100, max: 100, step: 2, value: selectedImage.brightness, onChange: (e) => updateSecretImage(selectedImage.id, { brightness: Number(e.target.value) }) })),
                h("div", { className: "flex items-center flex-wrap gap-1.5" },
                    h("button", { type: "button", className: `chip-btn ${selectedImage.invert ? 'active' : ''}`, onClick: () => updateSecretImage(selectedImage.id, { invert: !selectedImage.invert }) }, "Invert Light / Dark"),
                    h("button", { type: "button", className: `chip-btn ${showSelectionOutline ? 'active' : ''}`, onClick: () => setShowSelectionOutline((v) => !v) }, "Guides")),
                h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" }, "Drag inside the dashed box on the canvas to move this image, or drag any of its 4 corner handles to resize directly."))));
    };
    return (h("div", { className: "flex-1 flex min-h-0 overflow-hidden" },
        h("aside", { className: "w-[348px] max-[980px]:w-[300px] shrink-0 bg-surface border-r border-white/[0.08] flex flex-col min-h-0" },
            h("input", { ref: secretImgInputRef, type: "file", accept: "image/*", multiple: true, style: { display: 'none' }, onChange: (e) => {
                    if (e.target.files && e.target.files.length > 0) {
                        handleAddSecretImages(e.target.files);
                    }
                    e.target.value = '';
                } }),
            h("div", { className: "grid grid-cols-3 px-2.5 pt-2 gap-1.5 border-b border-white/[0.08] shrink-0", role: "tablist" },
                h("button", { type: "button", className: `sidebar-tab ${sideTab === 'objects' ? 'active' : ''}`, onClick: () => setSideTab('objects') },
                    h(Layers, { size: 14 }),
                    h("span", null, "Layers & Pen")),
                h("button", { type: "button", className: `sidebar-tab ${sideTab === 'matrix' ? 'active' : ''}`, onClick: () => setSideTab('matrix') },
                    h(Binary, { size: 14 }),
                    h("span", null, "Matrix")),
                h("button", { type: "button", className: `sidebar-tab ${sideTab === 'secrets' ? 'active' : ''}`, onClick: () => setSideTab('secrets') },
                    h(EyeOff, { size: 14 }),
                    h("span", null, "Zone Secrets"))),
            h("div", { className: "studio-scroll flex-1 overflow-y-auto p-3" },
                sideTab === 'objects' && (h("div", { className: "flex flex-col gap-2.5" },
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden !border-cyan-400/25" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(PenTool, { size: 14, style: { color: '#00e5ff' } }),
                                h("span", null,
                                    "Type on a Path Layers (",
                                    state.pathTexts.length,
                                    ")")),
                            h("button", { type: "button", className: `chip-btn ${inspectMode === 'pen' ? 'active' : ''}`, onClick: () => {
                                    if (inspectModeRef.current === 'pen' && penAnchorsRef.current.length >= 2) {
                                        finishPenPath(penAnchorsRef.current, {
                                            nextMode: 'pen',
                                            selectNewLayer: false,
                                            focusInlineInput: false,
                                        });
                                    }
                                    else {
                                        penAnchorsRef.current = [];
                                        penRedoAnchorsRef.current = [];
                                        inspectModeRef.current = 'pen';
                                        setPenAnchors([]);
                                        setPenRedoAnchors([]);
                                        setPenCursor(null);
                                        setSelectedObjId(null);
                                        setSelectedImageId(null);
                                        setInspectMode('pen');
                                    }
                                }, title: "Draw a custom stroke path with the Pen Tool and place curved text on it" },
                                h(Plus, { size: 12 }),
                                " Pen Path")),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" }, state.pathTexts.length === 0 ? (h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" },
                            "Click ",
                            h("strong", null, "+ Pen Path"),
                            " to draw a stroke line on the canvas and curve secret text along it, or select any SVG path below and click",
                            ' ',
                            h("strong", null, "Type Along Path"),
                            ".")) : (h("div", { className: "flex flex-col gap-[5px]" }, [...state.pathTexts].reverse().map((pt) => {
                            const isSel = pt.id === selectedPathId;
                            const meta = ZONE_META[pt.targetZone];
                            return (h("div", { key: pt.id, className: `svg-layer-row ${isSel ? 'active' : ''} ${!pt.visible ? 'muted-layer' : ''}`, onClick: () => {
                                    switchInspectMode('move', {
                                        selectNewLayer: false,
                                        focusInlineInput: false,
                                    });
                                    setSelectedObjId(null);
                                    setSelectedImageId(null);
                                    setSelectedPathId(pt.id);
                                } },
                                h(Type, { size: 12, style: { color: meta.color, flexShrink: 0 } }),
                                h("span", { className: "flex-1 min-w-0 text-[11.5px] font-semibold text-ink truncate", title: pt.text }, pt.text.trim() || pt.name),
                                h("select", { className: "bg-card border border-white/[0.08] rounded px-1 py-0.5 text-[10px] text-ink-secondary cursor-pointer", value: pt.targetZone, onClick: (e) => e.stopPropagation(), onChange: (e) => updatePathText(pt.id, {
                                        targetZone: e.target.value,
                                    }), title: "Which color-reveal lens reveals this curved text" },
                                    h("option", { value: "red" }, "Red/Cyan"),
                                    h("option", { value: "green" }, "Green/Mag"),
                                    h("option", { value: "blue" }, "Blue/Yel"),
                                    h("option", { value: "all" }, "All Zones")),
                                h("div", { className: "inline-flex items-center gap-0.5", onClick: (e) => e.stopPropagation() },
                                    h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: pt.visible ? 'Hide' : 'Show', onClick: () => updatePathText(pt.id, { visible: !pt.visible }) }, pt.visible ? h(Eye, { size: 11 }) : h(EyeOff, { size: 11 })),
                                    h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Duplicate path text", onClick: () => duplicatePathText(pt) },
                                        h(Copy, { size: 11 })),
                                    h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Delete path text", onClick: () => deletePathText(pt.id) },
                                        h(Trash2, { size: 11 })))));
                        }))))),
                    selectedPath && (h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden", style: { borderColor: `${ZONE_META[selectedPath.targetZone].color}88` } },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Type, { size: 14, style: { color: ZONE_META[selectedPath.targetZone].color } }),
                                h("span", null, "Path Type Inspector")),
                            h("button", { type: "button", className: "chip-btn", onClick: () => updatePathText(selectedPath.id, { offsetX: 0, offsetY: 0 }) },
                                h(RotateCcw, { size: 11 }),
                                " Center")),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("input", { type: "text", className: "studio-input", value: selectedPath.text, onChange: (e) => updatePathText(selectedPath.id, { text: e.target.value }), placeholder: "Type message along the stroke..." }),
                            h("select", { className: "studio-select", value: selectedPath.fontFamily, onChange: (e) => updatePathText(selectedPath.id, { fontFamily: e.target.value }) }, FONT_OPTIONS.map((f) => (h("option", { key: f.value, value: f.value }, f.label)))),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Font Size"),
                                        h(SliderValueInput, { value: selectedPath.fontSize, min: 12, max: 96, step: 1, decimals: 0, unit: "px", ariaLabel: "Path text font size in pixels", onChange: (v) => updatePathText(selectedPath.id, { fontSize: Math.round(v) }) })),
                                    h("input", { type: "range", min: 12, max: 96, value: selectedPath.fontSize, onChange: (e) => updatePathText(selectedPath.id, { fontSize: Number(e.target.value) }) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Tracking"),
                                        h(SliderValueInput, { value: selectedPath.letterSpacing, min: -2, max: 24, step: 0.5, decimals: 1, trimTrailingZeros: true, unit: "px", ariaLabel: "Path text tracking in pixels", onChange: (v) => updatePathText(selectedPath.id, { letterSpacing: v }) })),
                                    h("input", { type: "range", min: -2, max: 24, step: 0.5, value: selectedPath.letterSpacing, onChange: (e) => updatePathText(selectedPath.id, {
                                            letterSpacing: Number(e.target.value),
                                        }) }))),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Slide Along Path"),
                                        h(SliderValueInput, { value: selectedPath.startOffset, min: 0, max: 1, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Slide along path percentage", onChange: (v) => updatePathText(selectedPath.id, { startOffset: v }) })),
                                    h("input", { type: "range", min: 0, max: 1, step: 0.01, value: selectedPath.startOffset, onChange: (e) => updatePathText(selectedPath.id, { startOffset: Number(e.target.value) }) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Lift Off Line"),
                                        h(SliderValueInput, { value: selectedPath.baselineOffset, min: -48, max: 48, step: 1, decimals: 0, unit: "px", ariaLabel: "Lift off line offset in pixels", onChange: (v) => updatePathText(selectedPath.id, { baselineOffset: Math.round(v) }) })),
                                    h("input", { type: "range", min: -48, max: 48, step: 1, value: selectedPath.baselineOffset, onChange: (e) => updatePathText(selectedPath.id, {
                                            baselineOffset: Number(e.target.value),
                                        }) }))),
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: `chip-btn ${selectedPath.smooth ? 'active' : ''}`, onClick: () => updatePathText(selectedPath.id, { smooth: !selectedPath.smooth }) }, "Smooth Curve"),
                                h("button", { type: "button", className: `chip-btn ${selectedPath.flipSide ? 'active' : ''}`, onClick: () => updatePathText(selectedPath.id, { flipSide: !selectedPath.flipSide }), title: "Flip text to the opposite side of the stroke" },
                                    h(FlipVertical2, { size: 11 }),
                                    " Flip"),
                                h("button", { type: "button", className: `chip-btn ${selectedPath.reversePath ? 'active' : ''}`, onClick: () => updatePathText(selectedPath.id, {
                                        reversePath: !selectedPath.reversePath,
                                    }) }, "Reverse"),
                                h("button", { type: "button", className: `chip-btn ${selectedPath.repeatToFill ? 'active' : ''}`, onClick: () => updatePathText(selectedPath.id, {
                                        repeatToFill: !selectedPath.repeatToFill,
                                    }) },
                                    h(Repeat, { size: 11 }),
                                    " Repeat"),
                                h("button", { type: "button", className: `chip-btn ${selectedPath.includeStrokeInSecret ? 'active' : ''}`, onClick: () => updatePathText(selectedPath.id, {
                                        includeStrokeInSecret: !selectedPath.includeStrokeInSecret,
                                    }), title: "Also embed the drawn stroke line itself underneath the hidden text" }, "Show Secret Line")),
                            h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" }, "Drag white anchor dots on the canvas to reshape the curve, or drag the curve body to reposition.")))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(ImagePlus, { size: 14, style: { color: '#00e68a' } }),
                                h("span", null,
                                    "Hidden Images (",
                                    state.secretImages.length,
                                    ")")),
                            h("button", { type: "button", className: "chip-btn", onClick: () => secretImgInputRef.current?.click(), title: "Add one or more hidden images to move around the canvas" },
                                h(Plus, { size: 12 }),
                                " Add Image")),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" }, state.secretImages.length === 0 ? (h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" },
                            "Click ",
                            h("strong", null, "+ Add Image"),
                            " to hide multiple pictures across Red, Green, Blue, or All zones and drag/resize them directly on the canvas.")) : (h("div", { className: "flex flex-col gap-[5px]" }, [...state.secretImages].reverse().map((im) => {
                            const isSel = im.id === selectedImageId;
                            return (h("div", { key: im.id, className: `svg-layer-row ${isSel ? 'active' : ''} ${!im.visible ? 'muted-layer' : ''}`, onClick: () => {
                                    switchInspectMode('move', {
                                        selectNewLayer: false,
                                        focusInlineInput: false,
                                    });
                                    setSelectedObjId(null);
                                    setSelectedPathId(null);
                                    setSelectedImageId(im.id);
                                } },
                                h("img", { src: im.dataUrl, alt: im.name, className: "w-5 h-5 rounded object-cover shrink-0 border border-white/[0.16] bg-white" }),
                                h("span", { className: "flex-1 min-w-0 text-[11.5px] font-semibold text-ink truncate", title: im.name }, im.name),
                                h("select", { className: "bg-card border border-white/[0.08] rounded px-1 py-0.5 text-[10px] text-ink-secondary cursor-pointer", value: im.targetZone, onClick: (e) => e.stopPropagation(), onChange: (e) => updateSecretImage(im.id, {
                                        targetZone: e.target.value,
                                    }), title: "Which color-reveal zone hides this picture" },
                                    h("option", { value: "red" }, "Red/Cyan"),
                                    h("option", { value: "green" }, "Green/Mag"),
                                    h("option", { value: "blue" }, "Blue/Yel"),
                                    h("option", { value: "all" }, "All Zones")),
                                h("div", { className: "inline-flex items-center gap-0.5", onClick: (e) => e.stopPropagation() },
                                    h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: im.visible ? 'Hide' : 'Show', onClick: () => updateSecretImage(im.id, { visible: !im.visible }) }, im.visible ? h(Eye, { size: 11 }) : h(EyeOff, { size: 11 })),
                                    h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Duplicate image", onClick: () => duplicateSecretImage(im) },
                                        h(Copy, { size: 11 })),
                                    h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Delete image", onClick: () => deleteSecretImage(im.id) },
                                        h(Trash2, { size: 11 })))));
                        }))))),
                    renderSelectedImageInspector(),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(FileCode2, { size: 14 }),
                                h("span", null,
                                    "SVG Source (",
                                    state.svgTitle,
                                    ")")),
                            h("span", { className: "font-mono text-[10px] text-ink-muted" }, formattedCanvasSize)),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("input", { ref: svgUploadRef, type: "file", accept: ".svg,image/svg+xml", style: { display: 'none' }, onChange: (e) => {
                                    const f = e.target.files?.[0];
                                    if (f)
                                        handleSvgFileUpload(f);
                                    e.target.value = '';
                                } }),
                            h("input", { ref: svgLayerAddRef, type: "file", accept: ".svg,image/svg+xml", multiple: true, style: { display: 'none' }, onChange: (e) => {
                                    if (e.target.files && e.target.files.length > 0) {
                                        void handleAddSvgLayers(e.target.files);
                                    }
                                    e.target.value = '';
                                } }),
                            h("button", { type: "button", className: "btn-secondary w-full", onClick: () => svgLayerAddRef.current?.click(), title: "Import one or more .svg files as their own movable layers without replacing your current canvas" },
                                h(Plus, { size: 13 }),
                                " Add SVG as New Layer"),
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: "btn-secondary w-full", onClick: () => svgUploadRef.current?.click(), title: "Replace the entire base canvas and SVG layers with a new .svg file" },
                                    h(Upload, { size: 13 }),
                                    " Replace Base SVG"),
                                h("button", { type: "button", className: "btn-secondary w-full", onClick: () => loadBuiltinPigSvg(true), title: "Reset to built-in sample-multizone.svg" },
                                    h(Sparkles, { size: 13 }),
                                    " Reset Sample SVG")),
                            svgError && h("p", { className: "m-0 text-[11px] text-[#ff8080]" }, svgError))),
                    h("section", { ref: canvasSizeSectionRef, className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden", style: selectedObj?.isBackground
                            ? { borderColor: `${ZONE_META[selectedObj.zone].color}99` }
                            : undefined },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Maximize2, { size: 14, style: { color: '#3b7bff' } }),
                                h("span", null, "Canvas & Blue Card Size")),
                            h("button", { type: "button", className: "link-btn", onClick: () => {
                                    editingCanvasAxisRef.current = null;
                                    setState((prev) => resetMultiZoneCanvasSize(prev), { merge: false });
                                }, title: "Reset canvas & Blue Card Canvas back to the original SVG physical size" }, "Reset SVG")),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "grid grid-cols-4 gap-[5px]" }, ['in', 'cm', 'mm', 'px'].map((u) => (h("button", { key: u, type: "button", className: `mini-mode-btn ${canvasUnit === u ? 'active' : ''}`, onClick: () => handleSetCanvasUnit(u), title: u === 'in'
                                    ? 'Inches (default artwork print size)'
                                    : u === 'cm'
                                        ? 'Centimeters'
                                        : u === 'mm'
                                            ? 'Millimeters'
                                            : `Pixels @ ${canvasPpi} PPI` }, u)))),
                            h("div", { style: {
                                    display: 'grid',
                                    gridTemplateColumns: '1fr auto 1fr auto',
                                    gap: 6,
                                    alignItems: 'end',
                                } },
                                h("div", { className: "flex flex-col gap-[5px]", style: { gap: 3 } },
                                    h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "mz-canvas-w" },
                                        "Width (",
                                        canvasUnit,
                                        ")"),
                                    h("input", { id: "mz-canvas-w", type: "number", min: canvasUnitMin, max: canvasUnitMax, step: canvasUnitStep, className: "studio-input font-mono text-[12px]", value: canvasWDraft, onFocus: () => {
                                            editingCanvasAxisRef.current = 'width';
                                        }, onChange: (e) => handleCanvasDimInputChange('width', e.target.value), onBlur: () => handleCommitCanvasDim('width', canvasWDraft), onKeyDown: (e) => {
                                            if (e.key === 'Enter') {
                                                e.currentTarget.blur();
                                            }
                                        } })),
                                h("button", { type: "button", className: `chip-btn ${canvasAspectLocked ? 'active' : ''}`, style: { padding: '6px 7px', marginBottom: 1 }, onClick: () => setCanvasAspectLocked((v) => !v), title: canvasAspectLocked
                                        ? 'Aspect ratio locked (click to unlock)'
                                        : 'Aspect ratio unlocked (click to lock)' }, canvasAspectLocked ? h(Lock, { size: 12 }) : h(Unlock, { size: 12 })),
                                h("div", { className: "flex flex-col gap-[5px]", style: { gap: 3 } },
                                    h("label", { className: "text-[11px] font-medium text-ink-secondary", htmlFor: "mz-canvas-h" },
                                        "Height (",
                                        canvasUnit,
                                        ")"),
                                    h("input", { id: "mz-canvas-h", type: "number", min: canvasUnitMin, max: canvasUnitMax, step: canvasUnitStep, className: "studio-input font-mono text-[12px]", value: canvasHDraft, onFocus: () => {
                                            editingCanvasAxisRef.current = 'height';
                                        }, onChange: (e) => handleCanvasDimInputChange('height', e.target.value), onBlur: () => handleCommitCanvasDim('height', canvasHDraft), onKeyDown: (e) => {
                                            if (e.key === 'Enter') {
                                                e.currentTarget.blur();
                                            }
                                        } })),
                                h("button", { type: "button", className: "chip-btn", style: { padding: '6px 7px', marginBottom: 1 }, onClick: () => {
                                        editingCanvasAxisRef.current = null;
                                        applyCanvasResizeInches(artworkSizeIn.height, artworkSizeIn.width, canvasResizeMode, false);
                                    }, title: "Swap Width & Height (Portrait \u2194 Landscape)" },
                                    h(ArrowLeftRight, { size: 12 }))),
                            h("div", { className: "flex flex-wrap gap-[5px]" }, MULTI_ZONE_CANVAS_PRESETS.map((sz) => (h("button", { key: sz.label, type: "button", className: `chip-btn ${Math.abs(artworkSizeIn.width - sz.wIn) < 0.02 &&
                                    Math.abs(artworkSizeIn.height - sz.hIn) < 0.02
                                    ? 'active'
                                    : ''}`, onClick: () => {
                                    editingCanvasAxisRef.current = null;
                                    applyCanvasResizeInches(sz.wIn, sz.hIn, canvasResizeMode, false);
                                } }, sz.label)))),
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: `chip-btn ${canvasResizeMode === 'fit' ? 'active' : ''}`, onClick: () => setCanvasResizeMode('fit'), title: "Scale foreground SVG shapes proportionally to fit while the Blue Card Canvas fills the new size" }, "Fit Shapes"),
                                h("button", { type: "button", className: `chip-btn ${canvasResizeMode === 'canvas-only' ? 'active' : ''}`, onClick: () => setCanvasResizeMode('canvas-only'), title: "Keep foreground SVG shapes at exact current size while expanding or cropping the Blue Card Canvas around them" }, "Expand / Crop Card")),
                            bgCanvasObj && (h("div", { className: "flex flex-col gap-[5px]", style: {
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    marginTop: 2,
                                } },
                                h("span", { className: "text-[11px] font-medium text-ink-secondary", style: { margin: 0 } }, "Card Background Zone"),
                                h("select", { className: "bg-card border border-white/[0.08] rounded px-1 py-0.5 text-[10px] text-ink-secondary cursor-pointer", value: bgCanvasObj.zone, onChange: (e) => updateObject(bgCanvasObj.id, { zone: e.target.value }) },
                                    h("option", { value: "blue" }, "Blue/Yel"),
                                    h("option", { value: "red" }, "Red/Cyan"),
                                    h("option", { value: "green" }, "Green/Mag"),
                                    h("option", { value: "black" }, "Black")))),
                            h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" },
                                "Sets physical ",
                                h("strong", null, "artwork print size"),
                                " (not paper size) and resizes the ",
                                h("strong", null, "Blue Card Canvas"),
                                " together while keeping foreground SVG shapes undistorted",
                                ' ',
                                canvasUnit === 'px'
                                    ? `• ${canvasPpi} PPI (${formatCanvasUnitValue(artworkSizeIn.width, 'in')}×${formatCanvasUnitValue(artworkSizeIn.height, 'in')} in)`
                                    : `• ${Math.round(artworkSizeIn.width * canvasPpi)}×${Math.round(artworkSizeIn.height * canvasPpi)} px @ ${canvasPpi} PPI`,
                                "."))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden", style: svgDragOver ? { borderColor: '#00e5ff' } : undefined, onDragOver: (e) => {
                            e.preventDefault();
                            setSvgDragOver(true);
                        }, onDragLeave: () => setSvgDragOver(false), onDrop: (e) => {
                            e.preventDefault();
                            setSvgDragOver(false);
                            if (e.dataTransfer.files?.length) {
                                void handleAddSvgLayers(e.dataTransfer.files);
                            }
                        } },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Layers, { size: 14 }),
                                h("span", null,
                                    "SVG Layers (",
                                    state.objects.length,
                                    ")")),
                            h("div", { style: { display: 'inline-flex', alignItems: 'center', gap: 6 } },
                                h("button", { type: "button", className: "chip-btn", onClick: () => svgLayerAddRef.current?.click(), title: "Add one or more .svg files as their own layers (or drag & drop .svg files here)" },
                                    h(Plus, { size: 12 }),
                                    " Add SVG"),
                                h("button", { type: "button", className: "link-btn", onClick: resetAllTransforms, title: "Reset all SVG object positions, scales & rotations" }, "Reset"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "flex flex-col gap-[5px]" }, [...state.objects].reverse().map((obj) => {
                                const isSel = obj.id === selectedObjId;
                                const meta = ZONE_META[obj.zone];
                                const subCount = obj.subPaths?.length ?? 0;
                                const hasMultiZoneSubPaths = subCount > 1 && new Set(obj.subPaths.map((s) => s.zone)).size > 1;
                                const isUsingOriginalZones = Boolean(obj.useSubPathZones) && hasMultiZoneSubPaths;
                                return (h("div", { key: obj.id, className: `svg-layer-row ${isSel ? 'active' : ''} ${!obj.visible ? 'muted-layer' : ''}`, onClick: () => {
                                        switchInspectMode('move', {
                                            selectNewLayer: false,
                                            focusInlineInput: false,
                                        });
                                        setSelectedPathId(null);
                                        setSelectedImageId(null);
                                        setSelectedObjId(obj.id);
                                        if (obj.isBackground) {
                                            canvasSizeSectionRef.current?.scrollIntoView({
                                                behavior: 'smooth',
                                                block: 'nearest',
                                            });
                                        }
                                    } },
                                    h("span", { className: "w-[9px] h-[9px] rounded-full shrink-0 shadow-[0_0_6px_rgba(0,0,0,0.4)]", style: isUsingOriginalZones
                                            ? {
                                                background: 'conic-gradient(#ff3b3b 0 120deg, #00e68a 120deg 240deg, #3b7bff 240deg 360deg)',
                                            }
                                            : { backgroundColor: meta.color }, title: isUsingOriginalZones ? 'Original SVG Zone Colors' : meta.label }),
                                    h("span", { className: "flex-1 min-w-0 text-[11.5px] font-semibold text-ink truncate", title: subCount > 1
                                            ? `${obj.name} (SVG layer with ${subCount} vector shapes)`
                                            : obj.name },
                                        obj.name,
                                        obj.isBackground
                                            ? ` (${formattedCanvasSize})`
                                            : subCount > 1
                                                ? ` (${subCount})`
                                                : ''),
                                    h("select", { className: "bg-card border border-white/[0.08] rounded px-1 py-0.5 text-[10px] text-ink-secondary cursor-pointer", value: isUsingOriginalZones ? 'original' : obj.zone, onClick: (e) => e.stopPropagation(), onChange: (e) => {
                                            const val = e.target.value;
                                            if (val === 'original') {
                                                updateObject(obj.id, { useSubPathZones: true });
                                            }
                                            else {
                                                updateObject(obj.id, {
                                                    zone: val,
                                                    useSubPathZones: false,
                                                });
                                            }
                                        } },
                                        hasMultiZoneSubPaths && (h("option", { value: "original" }, "SVG Colors")),
                                        h("option", { value: "red" }, "Red/Cyan"),
                                        h("option", { value: "green" }, "Green/Mag"),
                                        h("option", { value: "blue" }, "Blue/Yel"),
                                        h("option", { value: "black" }, "Black")),
                                    !obj.isBackground && (h("div", { className: "inline-flex items-center gap-0.5", onClick: (e) => e.stopPropagation() },
                                        h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Bring Forward", onClick: () => moveObjectLayer(obj.id, 1) },
                                            h(ArrowUp, { size: 11 })),
                                        h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Send Backward", onClick: () => moveObjectLayer(obj.id, -1) },
                                            h(ArrowDown, { size: 11 })),
                                        h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: obj.visible ? 'Hide' : 'Show', onClick: () => updateObject(obj.id, { visible: !obj.visible }) }, obj.visible ? h(Eye, { size: 11 }) : h(EyeOff, { size: 11 })),
                                        h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Delete SVG layer", onClick: () => deleteSvgObject(obj.id) },
                                            h(Trash2, { size: 11 }))))));
                            })),
                            h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]", style: { marginTop: 2 } },
                                "Click ",
                                h("strong", null, "+ Add SVG"),
                                " or drop ",
                                h("code", null, ".svg"),
                                " files here to add each SVG as its own movable, scalable layer."))),
                    selectedObj && !selectedObj.isBackground && (h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden", style: { borderColor: `${ZONE_META[selectedObj.zone].color}66` } },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(MousePointer2, { size: 14 }),
                                h("span", { style: {
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                    } },
                                    "Transform: ",
                                    selectedObj.name)),
                            h("button", { type: "button", className: "chip-btn", onClick: () => updateObject(selectedObj.id, {
                                    offsetX: 0,
                                    offsetY: 0,
                                    scale: 1,
                                    rotation: 0,
                                    strokeWidthScale: 1,
                                }) },
                                h(RotateCcw, { size: 11 }),
                                " Reset")),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("input", { type: "text", className: "studio-input", value: selectedObj.name, onChange: (e) => updateObject(selectedObj.id, { name: e.target.value }), placeholder: "Layer name...", "aria-label": "SVG Layer Name" }),
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: "chip-btn", onClick: () => duplicateSvgObject(selectedObj), title: "Duplicate this SVG layer" },
                                    h(Copy, { size: 11 }),
                                    " Duplicate"),
                                selectedObj.subPaths && selectedObj.subPaths.length > 1 && (h("button", { type: "button", className: "chip-btn", onClick: () => ungroupSvgObject(selectedObj.id), title: "Split this multi-shape SVG layer into separate editable shape layers" },
                                    h(Layers, { size: 11 }),
                                    " Split (",
                                    selectedObj.subPaths.length,
                                    ")")),
                                h("button", { type: "button", className: "chip-btn", onClick: () => deleteSvgObject(selectedObj.id), title: "Delete this SVG layer" },
                                    h(Trash2, { size: 11 }),
                                    " Delete")),
                            h("button", { type: "button", className: "btn-secondary w-full", onClick: () => attachTypeToSvgObject(selectedObj), title: "Create a Type-on-a-Path layer that curves directly along this SVG object's path!" },
                                h(Type, { size: 13 }),
                                " Type Along This SVG Path"),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Move X"),
                                        h(SliderValueInput, { value: selectedObj.offsetX, min: -state.cardRect.width, max: state.cardRect.width, step: 0.5, decimals: 1, ariaLabel: "Selected object X offset", onChange: (v) => updateObject(selectedObj.id, { offsetX: v }) })),
                                    h("input", { type: "range", min: -state.cardRect.width, max: state.cardRect.width, step: 0.5, value: selectedObj.offsetX, onChange: (e) => updateObject(selectedObj.id, { offsetX: Number(e.target.value) }) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Move Y"),
                                        h(SliderValueInput, { value: selectedObj.offsetY, min: -state.cardRect.height, max: state.cardRect.height, step: 0.5, decimals: 1, ariaLabel: "Selected object Y offset", onChange: (v) => updateObject(selectedObj.id, { offsetY: v }) })),
                                    h("input", { type: "range", min: -state.cardRect.height, max: state.cardRect.height, step: 0.5, value: selectedObj.offsetY, onChange: (e) => updateObject(selectedObj.id, { offsetY: Number(e.target.value) }) }))),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Scale"),
                                        h(SliderValueInput, { value: selectedObj.scale, min: 0.15, max: 3.5, step: 0.02, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Selected object scale percentage", onChange: (v) => updateObject(selectedObj.id, { scale: v }) })),
                                    h("input", { type: "range", min: 0.15, max: 3.5, step: 0.02, value: selectedObj.scale, onChange: (e) => updateObject(selectedObj.id, { scale: Number(e.target.value) }) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Rotation"),
                                        h(SliderValueInput, { value: selectedObj.rotation, min: -180, max: 180, step: 1, decimals: 0, unit: "\u00B0", ariaLabel: "Selected object rotation in degrees", onChange: (v) => updateObject(selectedObj.id, { rotation: Math.round(v) }) })),
                                    h("input", { type: "range", min: -180, max: 180, step: 1, value: selectedObj.rotation, onChange: (e) => updateObject(selectedObj.id, { rotation: Number(e.target.value) }) }))),
                            selectedObj.hasStroke && (h("div", { className: "flex flex-col gap-[5px]" },
                                h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                    h("span", null, "Stroke Thickness"),
                                    h(SliderValueInput, { value: selectedObj.strokeWidthScale, min: 0.25, max: 2.4, step: 0.05, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Selected object stroke thickness percentage", onChange: (v) => updateObject(selectedObj.id, { strokeWidthScale: v }) })),
                                h("input", { type: "range", min: 0.25, max: 2.4, step: 0.05, value: selectedObj.strokeWidthScale, onChange: (e) => updateObject(selectedObj.id, {
                                        strokeWidthScale: Number(e.target.value),
                                    }) }))),
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: `chip-btn ${showSelectionOutline ? 'active' : ''}`, onClick: () => setShowSelectionOutline((v) => !v) }, "Show Guides & Outlines"))))))),
                sideTab === 'matrix' && (h("div", { className: "flex flex-col gap-2.5" },
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Binary, { size: 14 }),
                                h("span", null, "Uniform Canvas Matrix")),
                            h("button", { type: "button", className: "chip-btn", onClick: () => setState((p) => ({
                                    ...p,
                                    texture: { ...p.texture, seed: Math.floor(Math.random() * 99999) + 1 },
                                })) },
                                h(Dices, { size: 12 }),
                                " Shuffle")),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "grid grid-cols-3 gap-[5px]" }, ['binary', 'hex', 'symbols', 'suits', 'suits-plus', 'custom'].map((cs) => (h("button", { key: cs, type: "button", className: `mini-mode-btn ${state.texture.matrixCharset === cs ? 'active' : ''}`, onClick: () => setState((p) => ({
                                    ...p,
                                    texture: { ...p.texture, matrixCharset: cs },
                                })), title: cs === 'suits'
                                    ? '♥ ♣ ♠ ♦ ﹩ 𓃟'
                                    : cs === 'suits-plus'
                                        ? '♥ ♣ ♠ ♦ ﹩ 𓃟 ꩜ ∞ ֍ ✺ a G'
                                        : undefined }, cs === 'binary'
                                ? '0 / 1'
                                : cs === 'hex'
                                    ? 'Hex'
                                    : cs === 'symbols'
                                        ? 'Cipher'
                                        : cs === 'suits'
                                            ? 'Suits'
                                            : cs === 'suits-plus'
                                                ? 'Suits+'
                                                : 'Custom')))),
                            state.texture.matrixCharset === 'custom' && (h("input", { type: "text", className: "studio-input", style: {
                                    fontFamily: '"Apple Symbols", "Noto Sans Symbols 2", "Noto Sans Cham", "Noto Sans Armenian", "Noto Sans Egyptian Hieroglyphs", "Segoe UI Symbol", "JetBrains Mono", sans-serif',
                                }, value: state.texture.matrixCustomChars, onChange: (e) => setState((p) => ({
                                    ...p,
                                    texture: { ...p.texture, matrixCustomChars: e.target.value },
                                })), placeholder: "\u2665\u2663\u2660\u2666\uFE69\uD80C\uDCDF\uAA5C\u221E\u058D\u273AaG" })),
                            h("p", { className: "m-0 text-[11px] leading-[1.42] text-ink-muted [&_code]:font-mono [&_code]:text-[10px] [&_code]:text-[var(--accent-cyan)]" }, "All 4 color zones share one locked grid & PRNG seed \u2014 characters straddling zone borders switch color cleanly right along every SVG line!"),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Mosaic Density"),
                                        h(SliderValueInput, { value: state.texture.density, min: 0.18, max: 1.0, step: 0.02, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Mosaic density percentage", onChange: (v) => setState((p) => ({
                                                ...p,
                                                texture: { ...p.texture, density: v },
                                            })) })),
                                    h("input", { type: "range", min: 0.18, max: 1.0, step: 0.02, value: state.texture.density, onChange: (e) => setState((p) => ({
                                            ...p,
                                            texture: { ...p.texture, density: Number(e.target.value) },
                                        })) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Matrix Scale"),
                                        h(SliderValueInput, { value: state.texture.scale, min: 0.45, max: 1.8, step: 0.05, decimals: 2, unit: "x", ariaLabel: "Matrix scale multiplier", onChange: (v) => setState((p) => ({
                                                ...p,
                                                texture: { ...p.texture, scale: v },
                                            })) })),
                                    h("input", { type: "range", min: 0.45, max: 1.8, step: 0.05, value: state.texture.scale, onChange: (e) => setState((p) => ({
                                            ...p,
                                            texture: { ...p.texture, scale: Number(e.target.value) },
                                        })) }))),
                            h("div", { className: "flex flex-col gap-[5px]" },
                                h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                    h("span", null, "Glyph Jitter / Chaos"),
                                    h(SliderValueInput, { value: state.texture.chaos, min: 0, max: 1, step: 0.05, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Glyph jitter chaos percentage", onChange: (v) => setState((p) => ({
                                            ...p,
                                            texture: { ...p.texture, chaos: v },
                                        })) })),
                                h("input", { type: "range", min: 0, max: 1, step: 0.05, value: state.texture.chaos, onChange: (e) => setState((p) => ({
                                        ...p,
                                        texture: { ...p.texture, chaos: Number(e.target.value) },
                                    })) })))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h("span", null, "Black SVG Region Style"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "grid grid-cols-3 gap-[5px]" }, [
                                { id: 'dark-matrix', label: 'Dark Matrix' },
                                { id: 'inverted-matrix', label: 'Noir Glyphs' },
                                { id: 'solid-black', label: 'Solid Black' },
                            ].map((st) => (h("button", { key: st.id, type: "button", className: `mini-mode-btn ${state.texture.blackStyle === st.id ? 'active' : ''}`, onClick: () => setState((p) => ({
                                    ...p,
                                    texture: { ...p.texture, blackStyle: st.id },
                                })) }, st.label)))))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(Sparkles, { size: 14 }),
                                h("span", null, "Zone Color Palettes"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" }, [
                            { key: 'red', pairId: 'red-cyan', label: 'Red / Cyan Zone' },
                            { key: 'green', pairId: 'green-magenta', label: 'Green / Magenta Zone' },
                            { key: 'blue', pairId: 'blue-yellow', label: 'Blue / Yellow Zone' },
                        ].map(({ key, pairId, label }) => {
                            const pair = CHROMATIC_PAIRS[pairId];
                            return (h("div", { className: "flex flex-col gap-[5px]", key: key },
                                h("label", { className: "text-[11px] font-medium text-ink-secondary", style: { display: 'flex', alignItems: 'center', gap: 6 } },
                                    h("span", { className: "w-[9px] h-[9px] rounded-full shrink-0 shadow-[0_0_6px_rgba(0,0,0,0.4)]", style: { backgroundColor: ZONE_META[key].color } }),
                                    label),
                                h("select", { className: "studio-select", value: state.zones[key].paletteId, onChange: (e) => updateZoneOptics(key, { paletteId: e.target.value }) }, pair.palettes.map((pal) => (h("option", { key: pal.id, value: pal.id }, pal.name))))));
                        }))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h("span", null, "Output Calibration"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: `chip-btn ${state.texture.targetMedium === 'screen' ? 'active' : ''}`, onClick: () => setState((p) => ({
                                        ...p,
                                        texture: { ...p.texture, targetMedium: 'screen' },
                                    })) }, "Digital Screen"),
                                h("button", { type: "button", className: `chip-btn ${state.texture.targetMedium === 'print' ? 'active' : ''}`, onClick: () => setState((p) => ({
                                        ...p,
                                        texture: { ...p.texture, targetMedium: 'print' },
                                    })) }, "Physical Print (CMYK)")))))),
                sideTab === 'secrets' && (h("div", { className: "flex flex-col gap-2.5" },
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(EyeOff, { size: 14 }),
                                h("span", null, "Secret Routing Mode"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: "flex items-center flex-wrap gap-1.5" },
                                h("button", { type: "button", className: `chip-btn ${!state.useSharedSecret ? 'active' : ''}`, onClick: () => setState((p) => ({ ...p, useSharedSecret: false })) }, "3 Separate Zone Secrets"),
                                h("button", { type: "button", className: `chip-btn ${state.useSharedSecret ? 'active' : ''}`, onClick: () => setState((p) => ({ ...p, useSharedSecret: true })) }, "1 Shared Canvas Secret")),
                            !state.useSharedSecret && (h("div", { className: "grid grid-cols-3 gap-[5px]", style: { marginTop: 4 } }, ['red', 'green', 'blue'].map((z) => (h("button", { key: z, type: "button", className: `mini-mode-btn ${activeSecretZone === z ? 'active' : ''}`, style: activeSecretZone === z
                                    ? {
                                        borderColor: ZONE_META[z].color,
                                        backgroundColor: `${ZONE_META[z].color}26`,
                                    }
                                    : undefined, onClick: () => setActiveSecretZone(z) }, ZONE_META[z].short))))))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h("span", null, state.useSharedSecret
                                    ? 'Shared Secret Message'
                                    : `${ZONE_META[activeSecretZone].label} Flat Text`)),
                            h("label", { className: "toggle-switch" },
                                h("input", { type: "checkbox", checked: activeZoneCfg.secretTextEnabled, onChange: (e) => updateActiveSecret({ secretTextEnabled: e.target.checked }) }),
                                h("span", { className: "toggle-slider" }))),
                        activeZoneCfg.secretTextEnabled && (h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("textarea", { className: "studio-textarea", rows: 3, value: activeZoneCfg.secretText, onChange: (e) => updateActiveSecret({ secretText: e.target.value }), placeholder: "Hidden text revealed under this zone's color filter..." }),
                            h("select", { className: "studio-select", value: activeZoneCfg.fontFamily, onChange: (e) => updateActiveSecret({ fontFamily: e.target.value }) }, FONT_OPTIONS.map((f) => (h("option", { key: f.value, value: f.value }, f.label)))),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Size"),
                                        h(SliderValueInput, { value: activeZoneCfg.fontSize, min: 16, max: 160, step: 1, decimals: 0, unit: "px", ariaLabel: "Zone secret text size in pixels", onChange: (v) => updateActiveSecret({ fontSize: Math.round(v) }) })),
                                    h("input", { type: "range", min: 16, max: 160, value: activeZoneCfg.fontSize, onChange: (e) => updateActiveSecret({ fontSize: Number(e.target.value) }) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Rotation"),
                                        h(SliderValueInput, { value: activeZoneCfg.rotation, min: -90, max: 90, step: 1, decimals: 0, unit: "\u00B0", ariaLabel: "Zone secret text rotation in degrees", onChange: (v) => updateActiveSecret({ rotation: Math.round(v) }) })),
                                    h("input", { type: "range", min: -90, max: 90, value: activeZoneCfg.rotation, onChange: (e) => updateActiveSecret({ rotation: Number(e.target.value) }) }))),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Pos X"),
                                        h(SliderValueInput, { value: activeZoneCfg.offsetX, min: -0.45, max: 0.45, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Zone secret text X position percentage", onChange: (v) => updateActiveSecret({ offsetX: v }) })),
                                    h("input", { type: "range", min: -0.45, max: 0.45, step: 0.01, value: activeZoneCfg.offsetX, onChange: (e) => updateActiveSecret({ offsetX: Number(e.target.value) }) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Pos Y"),
                                        h(SliderValueInput, { value: activeZoneCfg.offsetY, min: -0.45, max: 0.45, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Zone secret text Y position percentage", onChange: (v) => updateActiveSecret({ offsetY: v }) })),
                                    h("input", { type: "range", min: -0.45, max: 0.45, step: 0.01, value: activeZoneCfg.offsetY, onChange: (e) => updateActiveSecret({ offsetY: Number(e.target.value) }) })))))),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden !border-cyan-400/25" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h(ImagePlus, { size: 14, style: { color: '#00e68a' } }),
                                h("span", null,
                                    "Hidden Pictures (",
                                    state.secretImages.length,
                                    ")")),
                            h("button", { type: "button", className: "chip-btn", onClick: () => secretImgInputRef.current?.click() },
                                h(Plus, { size: 12 }),
                                " Add Images")),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            h("div", { className: `upload-dropzone ${imgDragOver ? 'drag-over' : ''}`, onClick: () => secretImgInputRef.current?.click(), onDragOver: (e) => {
                                    e.preventDefault();
                                    setImgDragOver(true);
                                }, onDragLeave: () => setImgDragOver(false), onDrop: (e) => {
                                    e.preventDefault();
                                    setImgDragOver(false);
                                    if (e.dataTransfer.files?.length) {
                                        handleAddSecretImages(e.dataTransfer.files);
                                    }
                                } },
                                h("div", { className: "flex flex-col items-center text-center gap-1 text-ink-secondary text-[11.5px] [&_small]:text-[10px] [&_small]:text-ink-muted" },
                                    h(ImagePlus, { size: 16 }),
                                    h("span", null,
                                        "Upload or drop multiple images for",
                                        ' ',
                                        h("strong", null, state.useSharedSecret
                                            ? 'All Zones'
                                            : ZONE_META[activeSecretZone].label)),
                                    h("small", null, "Each image can be dragged & corner-resized freely on the canvas"))),
                            state.secretImages.length > 0 && (h("div", { className: "flex flex-col gap-[5px]" }, [...state.secretImages].reverse().map((im) => {
                                const isSel = im.id === selectedImageId;
                                return (h("div", { key: im.id, className: `svg-layer-row ${isSel ? 'active' : ''} ${!im.visible ? 'muted-layer' : ''}`, onClick: () => {
                                        switchInspectMode('move', {
                                            selectNewLayer: false,
                                            focusInlineInput: false,
                                        });
                                        setSelectedObjId(null);
                                        setSelectedPathId(null);
                                        setSelectedImageId(im.id);
                                    } },
                                    h("img", { src: im.dataUrl, alt: im.name, className: "w-5 h-5 rounded object-cover shrink-0 border border-white/[0.16] bg-white" }),
                                    h("span", { className: "flex-1 min-w-0 text-[11.5px] font-semibold text-ink truncate", title: im.name }, im.name),
                                    h("select", { className: "bg-card border border-white/[0.08] rounded px-1 py-0.5 text-[10px] text-ink-secondary cursor-pointer", value: im.targetZone, onClick: (e) => e.stopPropagation(), onChange: (e) => updateSecretImage(im.id, {
                                            targetZone: e.target.value,
                                        }), title: "Which color-reveal zone hides this picture" },
                                        h("option", { value: "red" }, "Red/Cyan"),
                                        h("option", { value: "green" }, "Green/Mag"),
                                        h("option", { value: "blue" }, "Blue/Yel"),
                                        h("option", { value: "all" }, "All Zones")),
                                    h("div", { className: "inline-flex items-center gap-0.5", onClick: (e) => e.stopPropagation() },
                                        h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: im.visible ? 'Hide' : 'Show', onClick: () => updateSecretImage(im.id, { visible: !im.visible }) }, im.visible ? h(Eye, { size: 11 }) : h(EyeOff, { size: 11 })),
                                        h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Duplicate image", onClick: () => duplicateSecretImage(im) },
                                            h(Copy, { size: 11 })),
                                        h("button", { type: "button", className: "border-0 bg-transparent text-ink-secondary p-[3px] rounded cursor-pointer inline-flex items-center hover:text-ink hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed transition-colors", title: "Delete image", onClick: () => deleteSecretImage(im.id) },
                                            h(Trash2, { size: 11 })))));
                            }))))),
                    renderSelectedImageInspector(),
                    h("section", { className: "bg-card border border-white/[0.08] rounded-[10px] overflow-hidden" },
                        h("div", { className: "flex items-center justify-between px-3 py-[9px] border-b border-white/[0.05]" },
                            h("div", { className: "inline-flex items-center gap-[7px] text-[12px] font-semibold text-ink" },
                                h("span", null,
                                    ZONE_META[activeSecretZone].label,
                                    " Optical Tuning"))),
                        h("div", { className: "px-3 py-[11px] flex flex-col gap-[9px]" },
                            state.useSharedSecret && (h("div", { className: "grid grid-cols-3 gap-[5px]", style: { marginBottom: 4 } }, ['red', 'green', 'blue'].map((z) => (h("button", { key: z, type: "button", className: `mini-mode-btn ${activeSecretZone === z ? 'active' : ''}`, onClick: () => setActiveSecretZone(z) }, ZONE_META[z].short))))),
                            h("div", { className: "flex flex-col gap-[5px]" },
                                h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                    h("span", null, "Secret Depth (1%\u2013100%)"),
                                    h(SliderValueInput, { value: state.zones[activeSecretZone].strength, min: 0.01, max: 1.0, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Zone secret depth percentage", onChange: (v) => updateZoneOptics(activeSecretZone, { strength: v }) })),
                                h("input", { type: "range", min: 0.01, max: 1.0, step: 0.01, value: state.zones[activeSecretZone].strength, onChange: (e) => updateZoneOptics(activeSecretZone, { strength: Number(e.target.value) }) })),
                            h("div", { className: "grid grid-cols-2 gap-2.5" },
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Iso-Lum Comp"),
                                        h(SliderValueInput, { value: state.zones[activeSecretZone].isoLuminanceComp, min: 0, max: 1, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Zone iso-luminance compensation percentage", onChange: (v) => updateZoneOptics(activeSecretZone, { isoLuminanceComp: v }) })),
                                    h("input", { type: "range", min: 0, max: 1, step: 0.01, value: state.zones[activeSecretZone].isoLuminanceComp, onChange: (e) => updateZoneOptics(activeSecretZone, {
                                            isoLuminanceComp: Number(e.target.value),
                                        }) })),
                                h("div", { className: "flex flex-col gap-[5px]" },
                                    h("div", { className: "flex items-center justify-between gap-1.5 text-[11.5px] text-ink-secondary" },
                                        h("span", null, "Hue Stealth"),
                                        h(SliderValueInput, { value: state.zones[activeSecretZone].hueStealth, min: 0, max: 1, step: 0.01, displayScale: 100, decimals: 0, unit: "%", ariaLabel: "Zone hue stealth percentage", onChange: (v) => updateZoneOptics(activeSecretZone, { hueStealth: v }) })),
                                    h("input", { type: "range", min: 0, max: 1, step: 0.01, value: state.zones[activeSecretZone].hueStealth, onChange: (e) => updateZoneOptics(activeSecretZone, { hueStealth: Number(e.target.value) }) }))))))))),
        h("main", { className: "flex-1 min-w-0 flex relative" },
            h("div", { className: "viewport-stage", ref: viewportStageRef, onPointerDown: (e) => {
                    if (e.button === 0 &&
                        inspectModeRef.current === 'pen' &&
                        penAnchorsRef.current.length >= 2 &&
                        (e.target === viewportStageRef.current || e.target === canvasFrameWrapRef.current)) {
                        e.preventDefault();
                        finishPenPath(penAnchorsRef.current, {
                            nextMode: 'move',
                            selectNewLayer: true,
                            focusInlineInput: true,
                        });
                    }
                } },
                inspectMode === 'pen' ? (h("div", { className: "absolute top-3 left-4 flex items-center gap-[5px] px-[9px] py-[5px] rounded-full bg-[#0e1018]/95 backdrop-blur-lg border border-cyan-400/45 shadow-[0_10px_30px_rgba(0,0,0,0.55)] z-[25] max-w-[calc(100%-430px)] pen-bar", ref: penBarRef },
                    h(PenTool, { size: 14, style: { color: '#00e5ff', flexShrink: 0 } }),
                    h("span", { className: "text-[11.5px] text-ink-secondary whitespace-nowrap [&_strong]:text-ink" },
                        h("strong", null, "Pen Tool:"),
                        " Click points (or click+drag for Bezier handles) \u2022",
                        ' ',
                        penAnchors.length,
                        " pts"),
                    h("select", { className: "bg-void border border-white/[0.08] rounded-full px-2 py-[3px] text-[11px] font-semibold text-ink cursor-pointer", value: penTargetZone, onChange: (e) => setPenTargetZone(e.target.value), title: "Target color-reveal zone for new path text" },
                        h("option", { value: "red" }, "Red / Cyan"),
                        h("option", { value: "green" }, "Green / Mag"),
                        h("option", { value: "blue" }, "Blue / Yel"),
                        h("option", { value: "all" }, "All Zones")),
                    h("button", { type: "button", className: "mini-pill", disabled: penAnchors.length === 0, onClick: undoPenAnchor, title: `Undo last point (${undoShortcutLabel()})` },
                        h(Undo2, { size: 11 }),
                        " Undo"),
                    h("button", { type: "button", className: "mini-pill", disabled: penRedoAnchors.length === 0, onClick: redoPenAnchor, title: `Redo point (${redoShortcutLabel()})`, "aria-label": "Redo point" },
                        h(Redo2, { size: 11 })),
                    h("button", { type: "button", className: "mini-pill active-finish", disabled: penAnchors.length < 2, onClick: () => finishPenPath(penAnchorsRef.current), title: "Finish path (Enter, double-click, click off canvas, or switch mode)" },
                        h(Check, { size: 12 }),
                        " Finish Path"),
                    h("button", { type: "button", className: "mini-pill", onClick: cancelPenPath, title: "Cancel path (Esc)" },
                        h(X, { size: 11 })))) : inspectMode === 'move' && selectedPath ? (h("div", { className: "absolute top-3 left-4 flex items-center gap-[5px] px-[9px] py-[5px] rounded-full bg-[#0e1018]/95 backdrop-blur-lg border border-cyan-400/45 shadow-[0_10px_30px_rgba(0,0,0,0.55)] z-[25] max-w-[calc(100%-430px)] type-bar", style: { borderColor: `${ZONE_META[selectedPath.targetZone].color}99` } },
                    h(Type, { size: 14, style: { color: ZONE_META[selectedPath.targetZone].color, flexShrink: 0 } }),
                    h("input", { ref: inlineTextInputRef, type: "text", className: "inline-type-input", value: selectedPath.text, onChange: (e) => updatePathText(selectedPath.id, { text: e.target.value }), placeholder: "Type text on this path..." }),
                    h("select", { className: "bg-void border border-white/[0.08] rounded-full px-2 py-[3px] text-[11px] font-semibold text-ink cursor-pointer", value: selectedPath.targetZone, onChange: (e) => updatePathText(selectedPath.id, {
                            targetZone: e.target.value,
                        }), title: "Color reveal zone" },
                        h("option", { value: "red" }, "Red/Cyan"),
                        h("option", { value: "green" }, "Green/Mag"),
                        h("option", { value: "blue" }, "Blue/Yel"),
                        h("option", { value: "all" }, "All")),
                    h(SliderValueInput, { value: selectedPath.fontSize, min: 12, max: 96, step: 1, decimals: 0, unit: "px", compact: true, ariaLabel: "Inline path text font size in pixels", onChange: (v) => updatePathText(selectedPath.id, { fontSize: Math.round(v) }) }),
                    selectedPath.targetZone !== 'all' && (h(Fragment, null,
                        h("span", { className: "text-[10px] font-semibold text-ink-muted whitespace-nowrap" }, "Depth"),
                        h(SliderValueInput, { value: state.zones[selectedPath.targetZone].strength, min: 0.01, max: 1.0, step: 0.01, displayScale: 100, decimals: 0, unit: "%", compact: true, ariaLabel: "Selected path zone secret depth percentage", onChange: (v) => updateZoneOptics(selectedPath.targetZone, {
                                strength: v,
                            }) }))),
                    h("button", { type: "button", className: `mini-pill ${selectedPath.flipSide ? 'active' : ''}`, onClick: () => updatePathText(selectedPath.id, { flipSide: !selectedPath.flipSide }), title: "Flip side of stroke" },
                        h(FlipVertical2, { size: 11 })),
                    h("button", { type: "button", className: "mini-pill", onClick: () => setSelectedPathId(null), title: "Deselect" },
                        h(X, { size: 11 })))) : inspectMode === 'move' && selectedFlatTarget ? (h("div", { className: "absolute top-3 left-4 flex items-center gap-[5px] px-[9px] py-[5px] rounded-full bg-[#0e1018]/95 backdrop-blur-lg border border-cyan-400/45 shadow-[0_10px_30px_rgba(0,0,0,0.55)] z-[25] max-w-[calc(100%-430px)] type-bar", style: {
                        borderColor: `${selectedFlatTarget.zoneKey === 'shared'
                            ? '#00e5ff'
                            : ZONE_META[selectedFlatTarget.zoneKey].color}99`,
                    } },
                    h("span", { className: "inline-flex items-center gap-[5px] text-[11px] font-bold text-ink whitespace-nowrap" },
                        h(Type, { size: 13, style: {
                                color: selectedFlatTarget.zoneKey === 'shared'
                                    ? '#00e5ff'
                                    : ZONE_META[selectedFlatTarget.zoneKey].color,
                                flexShrink: 0,
                            } }),
                        selectedFlatTarget.label),
                    h("textarea", { ref: inlineFlatTextInputRef, rows: selectedFlatTarget.settings.secretText.includes('\n') ? 2 : 1, className: "inline-type-textarea", value: selectedFlatTarget.settings.secretText, onChange: (e) => updateFlatZoneSecret(selectedFlatTarget.zoneKey, {
                            secretText: e.target.value,
                        }), onKeyDown: (e) => {
                            if (e.key === 'Escape') {
                                e.currentTarget.blur();
                            }
                        }, placeholder: "Type secret text (Enter for new line)..." }),
                    h(SliderValueInput, { value: selectedFlatTarget.settings.fontSize, min: 16, max: 160, step: 1, decimals: 0, unit: "px", compact: true, ariaLabel: "Inline flat secret text font size in pixels", onChange: (v) => updateFlatZoneSecret(selectedFlatTarget.zoneKey, { fontSize: Math.round(v) }) }),
                    h(SliderValueInput, { value: selectedFlatTarget.settings.rotation, min: -90, max: 90, step: 1, decimals: 0, unit: "\u00B0", compact: true, ariaLabel: "Inline flat secret text rotation in degrees", onChange: (v) => updateFlatZoneSecret(selectedFlatTarget.zoneKey, { rotation: Math.round(v) }) }),
                    selectedFlatTarget.zoneKey !== 'shared' && (h(Fragment, null,
                        h("span", { className: "text-[10px] font-semibold text-ink-muted whitespace-nowrap" }, "Depth"),
                        h(SliderValueInput, { value: state.zones[selectedFlatTarget.zoneKey].strength, min: 0.01, max: 1.0, step: 0.01, displayScale: 100, decimals: 0, unit: "%", compact: true, ariaLabel: "Selected zone secret depth percentage", onChange: (v) => updateZoneOptics(selectedFlatTarget.zoneKey, {
                                strength: v,
                            }) }))),
                    h("button", { type: "button", className: "mini-pill", onClick: () => setSelectedFlatZone(null), title: "Deselect" },
                        h(X, { size: 11 })))) : inspectMode === 'move' && selectedImage ? (h("div", { className: "absolute top-3 left-4 flex items-center gap-[5px] px-[9px] py-[5px] rounded-full bg-[#0e1018]/95 backdrop-blur-lg border border-cyan-400/45 shadow-[0_10px_30px_rgba(0,0,0,0.55)] z-[25] max-w-[calc(100%-430px)] img-bar", style: { borderColor: `${ZONE_META[selectedImage.targetZone].color}88` } },
                    h("img", { src: selectedImage.dataUrl, alt: selectedImage.name, className: "w-5 h-5 rounded object-cover shrink-0 border border-white/[0.16] bg-white" }),
                    h("span", { className: "text-[11.5px] text-ink-secondary whitespace-nowrap [&_strong]:text-ink", style: { maxWidth: 115, overflow: 'hidden', textOverflow: 'ellipsis' }, title: selectedImage.name },
                        h("strong", null, selectedImage.name)),
                    h("select", { className: "bg-void border border-white/[0.08] rounded-full px-2 py-[3px] text-[11px] font-semibold text-ink cursor-pointer", value: selectedImage.targetZone, onChange: (e) => updateSecretImage(selectedImage.id, {
                            targetZone: e.target.value,
                        }), title: "Color reveal zone" },
                        h("option", { value: "red" }, "Red/Cyan"),
                        h("option", { value: "green" }, "Green/Mag"),
                        h("option", { value: "blue" }, "Blue/Yel"),
                        h("option", { value: "all" }, "All")),
                    h("select", { className: "bg-void border border-white/[0.08] rounded-full px-2 py-[3px] text-[11px] font-semibold text-ink cursor-pointer", value: selectedImage.processMode, onChange: (e) => updateSecretImage(selectedImage.id, {
                            processMode: e.target.value,
                        }), title: "Image processing style" },
                        h("option", { value: "edge-art" }, "Edge"),
                        h("option", { value: "grayscale" }, "Photo"),
                        h("option", { value: "threshold" }, "Bold"),
                        h("option", { value: "dither" }, "Stipple")),
                    h(SliderValueInput, { value: selectedImage.scale, min: 0.1, max: 2.4, step: 0.02, displayScale: 100, decimals: 0, unit: "%", compact: true, ariaLabel: "Inline hidden image scale percentage", onChange: (v) => updateSecretImage(selectedImage.id, { scale: v }) }),
                    h("button", { type: "button", className: `mini-pill ${selectedImage.invert ? 'active' : ''}`, onClick: () => updateSecretImage(selectedImage.id, { invert: !selectedImage.invert }), title: "Invert light/dark" }, "Inv"),
                    h("button", { type: "button", className: "mini-pill", onClick: () => deleteSecretImage(selectedImage.id), title: "Delete hidden image" },
                        h(Trash2, { size: 11 })),
                    h("button", { type: "button", className: "mini-pill", onClick: () => setSelectedImageId(null), title: "Deselect" },
                        h(X, { size: 11 })))) : (h("div", { className: `stage-hint-pill ${inspectMode === 'move' ? 'draw-active' : ''}` }, inspectMode === 'move'
                    ? activeLensZone
                        ? `Editing live through ${ZONE_META[activeLensZone].label} lens • Click or double-click text, curves, images, or shapes`
                        : 'Click any Text, Curve, Hidden Image, or SVG shape to select, drag, resize, or edit inline'
                    : inspectMode === 'spy-lens'
                        ? 'Glide the Tri-Lens Spy Glass across the card • Switch Red / Green / Blue lens below'
                        : inspectMode === 'split-wipe'
                            ? 'Drag horizontally to wipe between Naked Eye (Left) and active color filter (Right)'
                            : 'Full-card optical filter simulation')),
                h("div", { className: "absolute top-3.5 right-4 flex items-center gap-2 z-[15]" },
                    h("input", { ref: projectLoadRef, type: "file", accept: ".json,.chromaveil.json,application/json", style: { display: 'none' }, onChange: (e) => {
                            const f = e.target.files?.[0];
                            if (f)
                                handleLoadProjectFile(f);
                            e.target.value = '';
                        } }),
                    fileNotice && h("div", { className: "telemetry-badge badge-good" }, fileNotice),
                    h("button", { type: "button", className: "inline-flex items-center gap-1.5 px-2.5 py-[5px] rounded-full bg-[#0f1118]/85 backdrop-blur-md border border-white/[0.08] text-[11px] max-[980px]:hidden", style: { cursor: 'pointer' }, onClick: () => {
                            setSideTab('objects');
                            if (bgCanvasObj) {
                                setSelectedPathId(null);
                                setSelectedImageId(null);
                                setSelectedObjId(bgCanvasObj.id);
                            }
                            setTimeout(() => {
                                canvasSizeSectionRef.current?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'nearest',
                                });
                            }, 30);
                        }, title: "Click to edit Canvas & Blue Card Canvas size" },
                        h("span", { className: "text-ink-muted font-medium" }, "Canvas"),
                        h("span", { className: "font-mono font-semibold text-ink" }, formattedCanvasSize)),
                    h("div", { className: "inline-flex items-center gap-[3px]", "data-pen-keep-open": "true" },
                        h("button", { type: "button", className: "btn-secondary history-icon-btn", disabled: !canUndo, onClick: handleUndo, title: `Undo (${undoShortcutLabel()})`, "aria-label": "Undo" },
                            h(Undo2, { size: 13 })),
                        h("button", { type: "button", className: "btn-secondary history-icon-btn", disabled: !canRedo, onClick: handleRedo, title: `Redo (${redoShortcutLabel()})`, "aria-label": "Redo" },
                            h(Redo2, { size: 13 }))),
                    h("button", { type: "button", className: "btn-secondary", style: { padding: '5px 10px', fontSize: 11.5 }, onClick: handleSaveProjectFile, title: "Save full Multi-Zone project file (Cmd/Ctrl + S)" },
                        h(Save, { size: 13 }),
                        " Save"),
                    h("button", { type: "button", className: "btn-secondary", style: { padding: '5px 10px', fontSize: 11.5 }, onClick: () => projectLoadRef.current?.click(), title: "Load a saved .chromaveil.json project file" },
                        h(FolderOpen, { size: 13 }),
                        " Load"),
                    h("button", { type: "button", className: "btn-secondary", style: { padding: '5px 10px', fontSize: 11.5 }, onClick: () => setPrintOpen(true), title: "Configure physical print size & PPI (default: US Letter @ 300 PPI) and export PNG" },
                        h(Printer, { size: 13 }),
                        " Print"),
                    h("div", { className: "relative", ref: exportMenuRef },
                        h("button", { type: "button", className: "btn-primary", style: { padding: '5px 12px', fontSize: 11.5 }, onClick: () => setExportOpen((v) => !v) },
                            h(Download, { size: 13 }),
                            " Export"),
                        exportOpen && (h("div", { className: "absolute right-0 top-[calc(100%+8px)] w-[248px] bg-card border border-white/[0.16] rounded-[10px] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.65)] z-[60]" },
                            h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Print Ready PNG"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    setExportOpen(false);
                                    setPrintOpen(true);
                                } },
                                h(Printer, { size: 13 }),
                                " Print Setup (US Letter / Size & PPI PNG)\u2026"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    setExportOpen(false);
                                    setCalibrationOpen(true);
                                } },
                                h(Grid3X3, { size: 13 }),
                                " Calibration Print Sheets (R / G / B)\u2026"),
                            h("div", { className: "h-px bg-white/[0.08] my-[5px] mx-1" }),
                            h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Multi-Zone Card PNG"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    exportMultiZonePNG(state, loadedImgs, secretImageEls, 1);
                                    setExportOpen(false);
                                } },
                                h(Download, { size: 13 }),
                                " Standard PNG (1x)"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    exportMultiZonePNG(state, loadedImgs, secretImageEls, 2);
                                    setExportOpen(false);
                                } },
                                h(Download, { size: 13 }),
                                " Retina HD PNG (2x)"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    exportMultiZonePNG(state, loadedImgs, secretImageEls, 3);
                                    setExportOpen(false);
                                } },
                                h(Download, { size: 13 }),
                                " Print 300 DPI PNG (3x)"),
                            h("div", { className: "h-px bg-white/[0.08] my-[5px] mx-1" }),
                            h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Verification Proof"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    exportTriLensProofPNG(state, loadedImgs, secretImageEls);
                                    setExportOpen(false);
                                } },
                                h(SplitSquareHorizontal, { size: 13 }),
                                " 4-Panel Tri-Lens Proof (Naked | R | G | B)"),
                            h("div", { className: "h-px bg-white/[0.08] my-[5px] mx-1" }),
                            h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Project File"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    handleSaveProjectFile();
                                    setExportOpen(false);
                                } },
                                h(FileJson, { size: 13 }),
                                " Save Project (.chromaveil.json)"),
                            h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                    projectLoadRef.current?.click();
                                    setExportOpen(false);
                                } },
                                h(FolderOpen, { size: 13 }),
                                " Load Project (.chromaveil.json)"))))),
                h("div", { className: "max-w-full max-h-full flex items-center justify-center rounded-[10px] shadow-[0_24px_70px_rgba(0,0,0,0.72),0_0_0_1px_rgba(255,255,255,0.08)] overflow-hidden bg-white", ref: canvasFrameWrapRef },
                    h("canvas", { ref: displayCanvasRef, className: `studio-canvas ${inspectMode === 'pen'
                            ? 'cursor-draw'
                            : inspectMode === 'move'
                                ? 'cursor-move-obj'
                                : inspectMode === 'spy-lens'
                                    ? 'cursor-lens'
                                    : inspectMode === 'split-wipe'
                                        ? 'cursor-split'
                                        : ''}`, onPointerDown: handlePointerDown, onPointerMove: handlePointerMove, onPointerUp: handlePointerUp, onPointerCancel: handlePointerUp, onPointerLeave: () => {
                            if (inspectModeRef.current === 'pen' && !penDraggingHandleRef.current) {
                                setPenCursor(null);
                            }
                        }, onDoubleClick: handleDoubleClick, onWheel: (e) => {
                            if (inspectMode === 'spy-lens') {
                                e.preventDefault();
                                setLensRadius((r) => Math.max(60, Math.min(280, r - e.deltaY * 0.18)));
                            }
                        } })),
                h("div", { className: "absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 z-20 max-w-[calc(100%-28px)]" },
                    h("div", { className: "flex items-center gap-[3px] p-[5px] rounded-full bg-[#10121a]/92 backdrop-blur-lg border border-white/[0.16] shadow-[0_12px_36px_rgba(0,0,0,0.65)] overflow-x-auto" },
                        h("button", { type: "button", className: `lens-btn ${inspectMode === 'move' ? 'active' : ''}`, onClick: () => switchInspectMode('move'), title: "Select, drag, resize & inline-edit text, curves, images, or SVG shapes (works live through Red / Green / Blue lenses!)" },
                            h(MousePointer2, { size: 14 }),
                            h("span", null, "Select / Move")),
                        h("button", { type: "button", className: `lens-btn ${inspectMode === 'pen' ? 'active' : ''}`, style: inspectMode === 'pen'
                                ? { background: 'rgba(0,229,255,0.22)', boxShadow: 'inset 0 0 0 1px #00e5ff' }
                                : undefined, onClick: () => {
                                if (inspectModeRef.current === 'pen') {
                                    finishPenPath(penAnchorsRef.current, {
                                        nextMode: 'move',
                                        selectNewLayer: true,
                                        focusInlineInput: true,
                                    });
                                }
                                else {
                                    penAnchorsRef.current = [];
                                    penRedoAnchorsRef.current = [];
                                    inspectModeRef.current = 'pen';
                                    setPenAnchors([]);
                                    setPenRedoAnchors([]);
                                    setPenCursor(null);
                                    setSelectedObjId(null);
                                    setSelectedImageId(null);
                                    setSelectedFlatZone(null);
                                    if (activeLensZone) {
                                        setPenTargetZone(activeLensZone);
                                    }
                                    setInspectMode('pen');
                                }
                            }, title: "Pen Tool: draw a smooth curved stroke line and place Type-on-a-Path on top of it (works live through Red / Green / Blue lenses!)" },
                            h(PenTool, { size: 14, style: { color: '#00e5ff' } }),
                            h("span", null, "Pen Tool")),
                        h("button", { type: "button", className: `lens-btn ${inspectMode === 'spy-lens' ? 'active' : ''}`, onClick: () => switchInspectMode('spy-lens') },
                            h(Glasses, { size: 14 }),
                            h("span", null, "Spy Lens")),
                        h("button", { type: "button", className: `lens-btn ${inspectMode === 'split-wipe' ? 'active' : ''}`, onClick: () => switchInspectMode('split-wipe') },
                            h(SplitSquareHorizontal, { size: 14 }),
                            h("span", null, "Split")),
                        h("span", { className: "w-px h-[18px] bg-white/[0.14] mx-[3px] shrink-0", "aria-hidden": "true" }),
                        h("button", { type: "button", className: `lens-btn ${((inspectMode === 'move' || inspectMode === 'pen') && editLens === 'naked') ||
                                inspectMode === 'naked'
                                ? 'active'
                                : ''}`, onClick: () => {
                                setEditLens('naked');
                                if (inspectModeRef.current !== 'move' && inspectModeRef.current !== 'pen') {
                                    switchInspectMode('move', { selectNewLayer: false, focusInlineInput: false });
                                }
                            }, title: "Full-color unfiltered view while staying in Select / Move or Pen Tool" },
                            h(Eye, { size: 14 }),
                            h("span", null, "Naked Eye")),
                        h("button", { type: "button", className: `lens-btn ${((inspectMode === 'move' || inspectMode === 'pen') &&
                                (editLens === 'red' || editLens === 'pure-r')) ||
                                inspectMode === 'red-filter'
                                ? 'active'
                                : ''}`, style: ((inspectMode === 'move' || inspectMode === 'pen') &&
                                (editLens === 'red' || editLens === 'pure-r')) ||
                                inspectMode === 'red-filter'
                                ? { background: 'rgba(255,59,59,0.28)', boxShadow: 'inset 0 0 0 1px #ff3b3b' }
                                : undefined, onClick: () => activateColorLens('red'), title: "View & edit live through the Red Lens" },
                            h(Scan, { size: 13, style: { color: '#ff3b3b' } }),
                            h("span", null, "Red")),
                        h("button", { type: "button", className: `lens-btn ${((inspectMode === 'move' || inspectMode === 'pen') &&
                                (editLens === 'green' || editLens === 'pure-g')) ||
                                inspectMode === 'green-filter'
                                ? 'active'
                                : ''}`, style: ((inspectMode === 'move' || inspectMode === 'pen') &&
                                (editLens === 'green' || editLens === 'pure-g')) ||
                                inspectMode === 'green-filter'
                                ? { background: 'rgba(0,230,138,0.25)', boxShadow: 'inset 0 0 0 1px #00e68a' }
                                : undefined, onClick: () => activateColorLens('green'), title: "View & edit live through the Green Lens" },
                            h(Scan, { size: 13, style: { color: '#00e68a' } }),
                            h("span", null, "Green")),
                        h("button", { type: "button", className: `lens-btn ${((inspectMode === 'move' || inspectMode === 'pen') &&
                                (editLens === 'blue' || editLens === 'pure-b')) ||
                                inspectMode === 'blue-filter'
                                ? 'active'
                                : ''}`, style: ((inspectMode === 'move' || inspectMode === 'pen') &&
                                (editLens === 'blue' || editLens === 'pure-b')) ||
                                inspectMode === 'blue-filter'
                                ? { background: 'rgba(59,123,255,0.28)', boxShadow: 'inset 0 0 0 1px #3b7bff' }
                                : undefined, onClick: () => activateColorLens('blue'), title: "View & edit live through the Blue Lens" },
                            h(Scan, { size: 13, style: { color: '#3b7bff' } }),
                            h("span", null, "Blue"))),
                    (inspectMode === 'move' || inspectMode === 'pen') && activeLensZone && (h("div", { className: "flex items-center gap-3.5 px-3.5 py-[5px] rounded-full bg-[#0e1017]/90 backdrop-blur-md border border-white/[0.08] text-[11px]" },
                        h("div", { className: "inline-flex items-center gap-[5px]" },
                            h("span", { className: "text-ink-muted font-medium" },
                                ZONE_META[activeLensZone].short.split('/')[0],
                                " Filter:"),
                            h("button", { type: "button", className: `mini-pill ${editLens === 'red' || editLens === 'green' || editLens === 'blue'
                                    ? 'active'
                                    : ''}`, style: editLens === 'red' || editLens === 'green' || editLens === 'blue'
                                    ? {
                                        borderColor: ZONE_META[activeLensZone].color,
                                        backgroundColor: `${ZONE_META[activeLensZone].color}28`,
                                        color: '#ffffff',
                                    }
                                    : undefined, onClick: () => {
                                    setEditLens(activeLensZone);
                                    setSpyChannel(activeLensZone);
                                } }, "Acrylic Lens"),
                            h("button", { type: "button", className: `mini-pill ${editLens === 'pure-r' || editLens === 'pure-g' || editLens === 'pure-b'
                                    ? 'active'
                                    : ''}`, style: editLens === 'pure-r' || editLens === 'pure-g' || editLens === 'pure-b'
                                    ? {
                                        borderColor: '#ffffff',
                                        backgroundColor: 'rgba(255,255,255,0.18)',
                                        color: '#ffffff',
                                    }
                                    : undefined, onClick: () => {
                                    const pure = activeLensZone === 'red'
                                        ? 'pure-r'
                                        : activeLensZone === 'green'
                                            ? 'pure-g'
                                            : 'pure-b';
                                    setEditLens(pure);
                                    setSpyChannel(pure);
                                }, title: "High-clarity monochrome pass channel (easier on the eyes when fine-tuning text)" },
                                "Pure ",
                                activeLensZone === 'red' ? 'R' : activeLensZone === 'green' ? 'G' : 'B',
                                ' ',
                                "(B&W)")),
                        h("div", { className: "inline-flex items-center gap-[5px]" },
                            h("button", { type: "button", className: `mini-pill ${showSelectionOutline ? 'active' : ''}`, onClick: () => setShowSelectionOutline((v) => !v), title: "Show or hide selection guides and anchor points on top of the lens" },
                                showSelectionOutline ? h(Eye, { size: 11 }) : h(EyeOff, { size: 11 }),
                                showSelectionOutline ? 'Guides On' : 'Guides Off')))),
                    (inspectMode === 'spy-lens' || inspectMode === 'split-wipe') && (h("div", { className: "flex items-center gap-3.5 px-3.5 py-[5px] rounded-full bg-[#0e1017]/90 backdrop-blur-md border border-white/[0.08] text-[11px]" },
                        h("div", { className: "inline-flex items-center gap-[5px]" },
                            h("span", { className: "text-ink-muted font-medium" }, "Filter:"),
                            [
                                { id: 'red', label: 'Red', color: '#ff3b3b' },
                                { id: 'green', label: 'Green', color: '#00e68a' },
                                { id: 'blue', label: 'Blue', color: '#3b7bff' },
                                { id: 'pure-r', label: 'Pure R', color: '#ffffff' },
                                { id: 'pure-g', label: 'Pure G', color: '#ffffff' },
                                { id: 'pure-b', label: 'Pure B', color: '#ffffff' },
                            ].map((ch) => (h("button", { key: ch.id, type: "button", className: `mini-pill ${spyChannel === ch.id ? 'active' : ''}`, style: spyChannel === ch.id
                                    ? {
                                        borderColor: ch.color,
                                        backgroundColor: `${ch.color}28`,
                                        color: '#ffffff',
                                    }
                                    : undefined, onClick: () => setSpyChannel(ch.id) }, ch.label)))),
                        inspectMode === 'spy-lens' && (h("div", { className: "inline-flex items-center gap-[5px]" },
                            h("span", { className: "text-ink-muted font-medium" }, "Size"),
                            h("input", { type: "range", min: 65, max: 280, value: lensRadius, onChange: (e) => setLensRadius(Number(e.target.value)), className: "dock-slider" }),
                            h(SliderValueInput, { value: lensRadius, min: 65, max: 280, step: 5, decimals: 0, unit: "px", compact: true, ariaLabel: "Spy lens size in pixels", onChange: (v) => setLensRadius(Math.round(v)) })))))))),
        h(PrintExportModal, { open: printOpen, onClose: () => setPrintOpen(false), previewCanvas: composedCanvas, artworkSizeIn: artworkSizeIn, projectLabel: `SVG Multi-Zone • ${state.svgTitle}`, settings: printSettings, onChangeSettings: setPrintSettings, onExportPrintPNG: async (cfg) => {
                const res = await exportMultiZonePrintPNG(state, loadedImgs, secretImageEls, cfg);
                showNotice(`Exported ${res.widthPx}×${res.heightPx} PNG (${cfg.ppi} PPI)`);
                return res;
            } }),
        h(CalibrationPrintModal, { open: calibrationOpen, onClose: () => setCalibrationOpen(false), initialTexture: state.texture, initialPalettes: {
                red: state.zones.red.paletteId,
                green: state.zones.green.paletteId,
                blue: state.zones.blue.paletteId,
            } })));
};
