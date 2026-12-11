import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EyeOff, Shapes, Sliders } from 'lucide-react';
import {
  ChromaticPairId,
  FilterViewMode,
  OpticalTelemetry,
  StudioPreset,
  StudioProject,
} from './types';
import { CHROMATIC_PAIRS } from './engine/colorSystems';
import { composeArtwork } from './engine/compositor';
import {
  exportArtworkPNG,
  exportPrintSheetPNG,
  exportRevealProofPNG,
} from './engine/exporter';
import {
  DEFAULT_PRINT_SETTINGS,
  exportStudioPrintPNG,
  getStudioArtworkSizeIn,
  PrintExportSettings,
} from './engine/printExporter';
import { adaptProjectToPair, STUDIO_PRESETS } from './engine/presets';
import { isRedoShortcut, isUndoShortcut, useUndoRedo } from './engine/useUndoRedo';
import { HeaderBar, WorkspaceTab } from './components/HeaderBar';
import { PresetStrip } from './components/PresetStrip';
import { SecretPanel } from './components/SecretPanel';
import { CamouflagePanel } from './components/CamouflagePanel';
import { OpticsPanel } from './components/OpticsPanel';
import { StudioViewport } from './components/StudioViewport';
import { DecoderLab } from './components/DecoderLab';
import { MultiZoneStudio } from './components/MultiZoneStudio';
import { PrintExportModal } from './components/PrintExportModal';
import { CalibrationPrintModal } from './components/CalibrationPrintModal';
import {
  CalibrationLayoutMode,
  createDefaultCalibrationOptions,
  renderCalibrationPageCanvas,
} from './engine/calibrationSheet';

function StandaloneCalibrationSheetView({
  color,
  boost,
  word,
  greenPreset,
  layoutMode,
  pageIndex,
}: {
  color: 'red' | 'green' | 'blue';
  boost: boolean;
  word: string;
  greenPreset: '5-20' | '10-15';
  layoutMode: CalibrationLayoutMode;
  pageIndex: 0 | 1;
}) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const draw = () => {
      if (cancelled || !hostRef.current) return;
      const pairId: ChromaticPairId =
        color === 'red' ? 'red-cyan' : color === 'green' ? 'green-magenta' : 'blue-yellow';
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
    } else {
      draw();
    }
    return () => {
      cancelled = true;
    };
  }, [color, boost, word, greenPreset, layoutMode, pageIndex]);

  return <div ref={hostRef} style={{ margin: 0, padding: 0, background: '#ffffff' }} />;
}

type SidebarTab = 'secret' | 'camouflage' | 'optics';

interface StudioHistorySnapshot {
  project: StudioProject;
  activePresetId: string | null;
  drawingData: ImageData | null;
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const tabParam = params.get('tab');
  const initialTab: WorkspaceTab =
    tabParam === 'decoder' ? 'decoder' : tabParam === 'multizone' ? 'multizone' : 'studio';
  const initialPreset =
    STUDIO_PRESETS.find((p) => p.id === params.get('preset')) ?? STUDIO_PRESETS[0];
  const pairParam = params.get('pair') as ChromaticPairId | null;
  const initialPairId: ChromaticPairId =
    pairParam && pairParam in CHROMATIC_PAIRS ? pairParam : 'red-cyan';
  const initialViewParam = params.get('view') as FilterViewMode | null;
  const validViews: FilterViewMode[] = [
    'naked',
    'spy-lens',
    'split-wipe',
    'lens-a',
    'pass-pure',
    'lens-b',
    'luminance-audit',
  ];
  const initialView: FilterViewMode =
    initialViewParam && validViews.includes(initialViewParam) ? initialViewParam : 'spy-lens';

  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceTab>(initialTab);
  const activeWorkspaceRef = useRef<WorkspaceTab>(activeWorkspace);
  activeWorkspaceRef.current = activeWorkspace;
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('secret');

  // Interactive viewport state
  const [viewMode, setViewMode] = useState<FilterViewMode>(initialView);
  const [artworkCanvas, setArtworkCanvas] = useState<HTMLCanvasElement | null>(null);
  const [telemetry, setTelemetry] = useState<OpticalTelemetry>({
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
  const drawingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastAppliedDrawingRef = useRef<ImageData | null>(null);

  const applyDrawingSnapshot = useCallback((drawingData: ImageData | null) => {
    const c = drawingCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (drawingData) {
      ctx.putImageData(drawingData, 0, 0);
    }
    lastAppliedDrawingRef.current = drawingData;
    setDrawingVersion((v) => v + 1);
  }, []);

  const {
    present: studioState,
    set: setStudioState,
    undo: undoStudio,
    redo: redoStudio,
    canUndo: canUndoStudio,
    canRedo: canRedoStudio,
  } = useUndoRedo<StudioHistorySnapshot>(
    () => {
      const base = adaptProjectToPair(structuredClone(initialPreset.project), initialPairId);
      const charsetParam = params.get('charset');
      if (
        charsetParam === 'binary' ||
        charsetParam === 'hex' ||
        charsetParam === 'symbols' ||
        charsetParam === 'suits' ||
        charsetParam === 'suits-plus' ||
        charsetParam === 'custom'
      ) {
        base.camouflage.matrixCharset = charsetParam;
      }
      return {
        project: base,
        activePresetId: initialPreset.id,
        drawingData: null,
      };
    },
    {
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
    }
  );

  const project = studioState.project;
  const activePresetId = studioState.activePresetId;

  // Loaded HTMLImageElement caches for uploaded Secret Image & Custom Cover Logo
  const [loadedSecretImage, setLoadedSecretImage] = useState<HTMLImageElement | null>(null);
  const [loadedCustomLogo, setLoadedCustomLogo] = useState<HTMLImageElement | null>(null);
  const [studioPrintOpen, setStudioPrintOpen] = useState(false);
  const [studioCalibOpen, setStudioCalibOpen] = useState(false);
  const [studioPrintSettings, setStudioPrintSettings] = useState<PrintExportSettings>({
    ...DEFAULT_PRINT_SETTINGS,
  });

  // Creator Studio Undo / Redo keyboard shortcuts (Cmd/Ctrl + Z, Cmd/Ctrl + Shift + Z, Ctrl + Y)
  useEffect(() => {
    if (activeWorkspace !== 'studio' || studioPrintOpen || studioCalibOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isRedoShortcut(e)) {
        e.preventDefault();
        redoStudio();
      } else if (isUndoShortcut(e)) {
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
      if (cancelled) return;
      const result = composeArtwork(
        project,
        loadedSecretImage,
        loadedCustomLogo,
        drawingCanvasRef.current,
        1
      );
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

  const handleSelectPreset = useCallback(
    (preset: StudioPreset) => {
      setStudioState(
        (prev) => {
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
        },
        { merge: false }
      );
      setIsDrawMode(false);
    },
    [setStudioState]
  );

  const handleMimicPresetFromDecoder = useCallback(
    (presetId: string) => {
      const found = STUDIO_PRESETS.find((p) => p.id === presetId);
      if (found) handleSelectPreset(found);
      setActiveWorkspace('studio');
    },
    [handleSelectPreset]
  );

  const handleSelectPair = useCallback(
    (pairId: ChromaticPairId) => {
      setStudioState(
        (prev) => {
          const next = adaptProjectToPair(prev.project, pairId);
          if (next === prev.project) return prev;
          return { ...prev, project: next };
        },
        { merge: false, record: activeWorkspaceRef.current === 'studio' }
      );
    },
    [setStudioState]
  );

  const handleDrawingStrokeEnd = useCallback(() => {
    const c = drawingCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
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

  const handleLoadProjectJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as StudioProject;
        if (parsed && parsed.secret && parsed.camouflage && parsed.optics) {
          setStudioState((prev) => ({ ...prev, project: parsed, activePresetId: null }), {
            merge: false,
          });
        }
      } catch {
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
    const layoutParam: CalibrationLayoutMode =
      rawLayout === '216-matrix'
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
    const pageIndexParam: 0 | 1 =
      params.get('page') === '2' || params.get('pageIndex') === '1' ? 1 : 0;
    return (
      <StandaloneCalibrationSheetView
        color={calSheetParam}
        boost={boostParam === '1' || boostParam === 'true'}
        word={wordParam}
        greenPreset={greenPresetParam}
        layoutMode={layoutParam}
        pageIndex={pageIndexParam}
      />
    );
  }

  return (
    <div className="app-shell" data-pair={project.optics.pairId}>
      <HeaderBar
        activeTab={activeWorkspace}
        onTabChange={setActiveWorkspace}
        activePairId={project.optics.pairId}
        onSelectPair={handleSelectPair}
        canUndo={canUndoStudio}
        canRedo={canRedoStudio}
        onUndo={undoStudio}
        onRedo={redoStudio}
        onExportPNG={(scale) =>
          exportArtworkPNG(
            project,
            loadedSecretImage,
            loadedCustomLogo,
            drawingCanvasRef.current,
            scale
          )
        }
        onExportProof={() =>
          exportRevealProofPNG(
            project,
            loadedSecretImage,
            loadedCustomLogo,
            drawingCanvasRef.current
          )
        }
        onExportPrintSheet={() =>
          exportPrintSheetPNG(
            project,
            loadedSecretImage,
            loadedCustomLogo,
            drawingCanvasRef.current
          )
        }
        onOpenPrintModal={() => setStudioPrintOpen(true)}
        onOpenCalibrationModal={() => setStudioCalibOpen(true)}
        onSaveProjectJSON={handleSaveProjectJSON}
        onLoadProjectJSON={handleLoadProjectJSON}
      />

      {activeWorkspace === 'studio' ? (
        <>
          <PresetStrip
            activePresetId={activePresetId}
            pair={activePair}
            onSelectPreset={handleSelectPreset}
          />

          <div className="studio-workspace">
            <aside className="studio-sidebar">
              <div className="sidebar-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'secret'}
                  className={`sidebar-tab ${sidebarTab === 'secret' ? 'active' : ''}`}
                  onClick={() => setSidebarTab('secret')}
                >
                  <EyeOff size={14} />
                  <span>Secret</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'camouflage'}
                  className={`sidebar-tab ${sidebarTab === 'camouflage' ? 'active' : ''}`}
                  onClick={() => setSidebarTab('camouflage')}
                >
                  <Shapes size={14} />
                  <span>Texture</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sidebarTab === 'optics'}
                  className={`sidebar-tab ${sidebarTab === 'optics' ? 'active' : ''}`}
                  onClick={() => setSidebarTab('optics')}
                >
                  <Sliders size={14} />
                  <span>Optics</span>
                </button>
              </div>

              <div className="sidebar-scroll">
                {sidebarTab === 'secret' && (
                  <SecretPanel
                    secret={project.secret}
                    pair={activePair}
                    onChange={(nextSecret) =>
                      setStudioState((p) => ({
                        ...p,
                        activePresetId: null,
                        project: { ...p.project, secret: nextSecret },
                      }))
                    }
                    isDrawMode={isDrawMode}
                    onToggleDrawMode={setIsDrawMode}
                    brushSize={brushSize}
                    onBrushSizeChange={setBrushSize}
                    isEraser={isEraser}
                    onToggleEraser={setIsEraser}
                    onClearDrawing={handleClearDrawing}
                    isDarkGrid={isDarkGrid}
                  />
                )}

                {sidebarTab === 'camouflage' && (
                  <CamouflagePanel
                    camo={project.camouflage}
                    pair={activePair}
                    onChange={(nextCamo) =>
                      setStudioState((p) => ({
                        ...p,
                        activePresetId: null,
                        project: { ...p.project, camouflage: nextCamo },
                      }))
                    }
                  />
                )}

                {sidebarTab === 'optics' && (
                  <OpticsPanel
                    optics={project.optics}
                    pair={activePair}
                    onChange={(nextOptics) =>
                      setStudioState((p) => ({
                        ...p,
                        activePresetId: null,
                        project: { ...p.project, optics: nextOptics },
                      }))
                    }
                    isDarkGrid={isDarkGrid}
                    printPpi={studioPrintSettings.ppi}
                  />
                )}
              </div>
            </aside>

            <main className="studio-main">
              <StudioViewport
                artworkCanvas={artworkCanvas}
                pair={activePair}
                telemetry={telemetry}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                isDrawMode={isDrawMode}
                brushSize={brushSize}
                isEraser={isEraser}
                drawingCanvasRef={drawingCanvasRef}
                onDrawingUpdated={() => setDrawingVersion((v) => v + 1)}
                onDrawingStrokeEnd={handleDrawingStrokeEnd}
              />
            </main>
          </div>
        </>
      ) : activeWorkspace === 'multizone' ? (
        <MultiZoneStudio />
      ) : (
        <DecoderLab
          pair={activePair}
          onSelectPair={handleSelectPair}
          onMimicPreset={handleMimicPresetFromDecoder}
        />
      )}

      <PrintExportModal
        open={studioPrintOpen}
        onClose={() => setStudioPrintOpen(false)}
        previewCanvas={artworkCanvas}
        artworkSizeIn={getStudioArtworkSizeIn(project.optics)}
        projectLabel={`Creator Studio • ${activePair.shortLabel}`}
        settings={studioPrintSettings}
        onChangeSettings={setStudioPrintSettings}
        onExportPrintPNG={(cfg) =>
          exportStudioPrintPNG(
            project,
            loadedSecretImage,
            loadedCustomLogo,
            drawingCanvasRef.current,
            cfg
          )
        }
      />

      <CalibrationPrintModal
        open={studioCalibOpen}
        onClose={() => setStudioCalibOpen(false)}
        initialTexture={{
          seed: project.camouflage.seed,
          density: project.camouflage.density,
          scale: project.camouflage.scale,
          chaos: project.camouflage.chaos,
          matrixCharset: project.camouflage.matrixCharset,
          matrixCustomChars: project.camouflage.matrixCustomChars,
        }}
      />
    </div>
  );
}
