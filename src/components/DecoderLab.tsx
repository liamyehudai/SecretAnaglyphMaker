import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Eye,
  Glasses,
  ImagePlus,
  Layers,
  Redo2,
  Scan,
  Sparkles,
  SplitSquareHorizontal,
  Undo2,
  Wand2,
} from 'lucide-react';
import { ChromaticPairConfig, ChromaticPairId, FilterViewMode } from '../types';
import { applyOpticalFilterToImageData } from '../engine/compositor';
import {
  isRedoShortcut,
  isUndoShortcut,
  redoShortcutLabel,
  undoShortcutLabel,
  useUndoRedo,
} from '../engine/useUndoRedo';
import { SliderValueInput } from './SliderValueInput';

interface ExampleItem {
  id: string;
  file: string;
  title: string;
  presetId: string;
  recommendedComp: number;
  recommendedContrast: boolean;
  recommendedBlur: number;
  revealedContent: string;
  analysis: string;
}

const BUILTIN_EXAMPLES: ExampleItem[] = [
  {
    id: 'ex1',
    file: '/examples/Secret Message.jpg',
    title: 'Example 1 — Binary Coordinates',
    presetId: 'binary-coordinates',
    recommendedComp: 0,
    recommendedContrast: false,
    recommendedBlur: 0,
    revealedContent: 'GPS Coordinates (73° 19\' 51.41" N; 44° 28\' 39.90" W ...)',
    analysis:
      'Pure digital R-channel mastery: the entire red/yellow/white mosaic & 0/1 binary grid stays pinned at R ≈ 254, while hidden text drops R subtly to ~206 (~19% drop) with G & B untouched. Almost invisible to the naked eye; 100% spotless under Red.',
  },
  {
    id: 'ex2',
    file: '/examples/Secret Message2.jpg',
    title: 'Example 2 — Multi-Technique Sampler',
    presetId: 'dark-letter-matrix',
    recommendedComp: 0,
    recommendedContrast: false,
    recommendedBlur: 0,
    revealedContent:
      '6 Techniques: Black-bg PINSHARP grid, TOP SECRET, Red Reveal badge ("It\'s magic!"), Qwerty scramble, Apple line-art, & Jaffa Cakes overlap',
    analysis:
      'Showcase of 6 complementary tricks: subtractive CMY multiply overprint (so overlapping red never erases cyan), dark-mode inverted reveal (high-R shines on black while blue/green vanish), white-on-red vanishing badge text, and confetti line-art.',
  },
  {
    id: 'ex3',
    file: '/examples/Secret Message3.jpeg',
    title: 'Example 3 — Yallingup Maze Postcard',
    presetId: 'maze-postcard',
    recommendedComp: 0.45,
    recommendedContrast: true,
    recommendedBlur: 0,
    revealedContent: 'Map of Australia + "DID YOU KNOW..." trivia paragraphs',
    analysis:
      'Photographed printed card combining repeating red brand/maze tiles + high-frequency pixel confetti noise over both continuous-tone image shading (Australia map) and body copy. Use Ink Compensator k ≈ 0.45 to cancel camera red-ink absorption!',
  },
  {
    id: 'ex4',
    file: '/examples/Secret Message4.jpg',
    title: 'Example 4 — Tangled Scribble Loops',
    presetId: 'tangled-scribble',
    recommendedComp: 0.55,
    recommendedContrast: true,
    recommendedBlur: 2.0,
    revealedContent: '"PERSONALISED / WITH / YOUR / OWN / HIDDEN / MESSAGE"',
    analysis:
      'Dense overlapping crimson, hot-pink & orange hand-drawn coils shatter edge continuity completely. Because it is a photo of printed paper, printed red ink drops to R≈180 — crank Ink Compensator k ≈ 0.55 + subtle blur to watch the text jump out!',
  },
  {
    id: 'ex5',
    file: '/examples/Secret Message5.jpg',
    title: 'Example 5 — Speech Bubble Spirograph',
    presetId: 'speech-spirograph',
    recommendedComp: 0.58,
    recommendedContrast: true,
    recommendedBlur: 0.8,
    revealedContent: 'Hidden text embedded inside circular spirograph web inside speech bubble',
    analysis:
      'Custom shape mask (speech bubble) filled with dense intersecting circular arcs in vermilion red, encoding subtle darkened-R strokes woven into the tight web gaps.',
  },
];

interface DecoderLabProps {
  pair: ChromaticPairConfig;
  onSelectPair: (id: ChromaticPairId) => void;
  onMimicPreset: (presetId: string) => void;
}

interface DecoderHistoryState {
  selectedExampleId: string | null;
  sourceUrl: string;
  sourceName: string;
  pairId: ChromaticPairId;
  viewMode: FilterViewMode;
  spyType: 'lens-a' | 'pass-pure' | 'lens-b';
  inkComp: number;
  autoContrast: boolean;
  blurRadius: number;
}

export const DecoderLab: React.FC<DecoderLabProps> = ({ pair, onSelectPair, onMimicPreset }) => {
  const params = new URLSearchParams(window.location.search);
  const initialEx =
    BUILTIN_EXAMPLES.find((e) => e.id === params.get('example')) ?? BUILTIN_EXAMPLES[0];

  const onSelectPairRef = useRef(onSelectPair);
  onSelectPairRef.current = onSelectPair;
  const pairIdRef = useRef<ChromaticPairId>(pair.id);
  pairIdRef.current = pair.id;

  const {
    present: decoderState,
    presentRef: decoderStateRef,
    set: setDecoderState,
    undo: undoDecoder,
    redo: redoDecoder,
    canUndo: canUndoDecoder,
    canRedo: canRedoDecoder,
  } = useUndoRedo<DecoderHistoryState>(
    () => ({
      selectedExampleId: initialEx.id,
      sourceUrl: initialEx.file,
      sourceName: initialEx.title,
      pairId: pair.id,
      viewMode: 'split-wipe',
      spyType: 'lens-a',
      inkComp: initialEx.recommendedComp,
      autoContrast: initialEx.recommendedContrast,
      blurRadius: initialEx.recommendedBlur,
    }),
    {
      maxHistory: 60,
      mergeWindowMs: 650,
      onRestore: (restored) => {
        if (restored.pairId !== pairIdRef.current) {
          onSelectPairRef.current(restored.pairId);
        }
      },
    }
  );

  // Record HeaderBar chromatic pair changes in Decoder Lab history too
  useEffect(() => {
    if (pair.id !== decoderStateRef.current.pairId) {
      setDecoderState((prev) => ({ ...prev, pairId: pair.id }), { merge: false });
    }
  }, [pair.id, decoderStateRef, setDecoderState]);

  // Decoder Lab Undo / Redo keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isRedoShortcut(e)) {
        e.preventDefault();
        redoDecoder();
      } else if (isUndoShortcut(e)) {
        e.preventDefault();
        undoDecoder();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoDecoder, redoDecoder]);

  const selectedExample =
    BUILTIN_EXAMPLES.find((e) => e.id === decoderState.selectedExampleId) ?? null;
  const { sourceUrl, sourceName, viewMode, spyType, inkComp, autoContrast, blurRadius } =
    decoderState;
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);

  const [lensPos, setLensPos] = useState({ x: 0.5, y: 0.5 });
  const [lensRadius, setLensRadius] = useState(145);
  const [splitX, setSplitX] = useState(0.42);
  const [dragging, setDragging] = useState(false);

  const [rgbStats, setRgbStats] = useState<{ avgR: number; avgG: number; avgB: number; w: number; h: number } | null>(null);

  // Webcam state
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filteredCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load image whenever sourceUrl changes
  useEffect(() => {
    if (webcamActive) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setLoadedImg(img);
    };
    img.src = sourceUrl;
  }, [sourceUrl, webcamActive]);

  // Process static image -> sourceCanvas + filteredCanvas + RGB channel stats
  useEffect(() => {
    if (webcamActive || !loadedImg) return;

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(loadedImg.naturalWidth, loadedImg.naturalHeight));
    const w = Math.max(1, Math.round(loadedImg.naturalWidth * scale));
    const h = Math.max(1, Math.round(loadedImg.naturalHeight * scale));

    const src = document.createElement('canvas');
    src.width = w;
    src.height = h;
    const sctx = src.getContext('2d')!;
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

    const filterKey =
      viewMode === 'spy-lens' || viewMode === 'split-wipe'
        ? spyType
        : viewMode === 'naked'
        ? 'lens-a'
        : viewMode;

    const filt = document.createElement('canvas');
    filt.width = w;
    filt.height = h;
    const fctx = filt.getContext('2d')!;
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
      const bctx = blurred.getContext('2d')!;
      bctx.filter = `blur(${blurRadius}px)`;
      bctx.drawImage(filt, 0, 0);
      filteredCanvasRef.current = blurred;
    } else {
      filteredCanvasRef.current = filt;
    }

    paintDisplay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedImg, viewMode, spyType, inkComp, autoContrast, blurRadius, pair, webcamActive]);

  const paintDisplay = () => {
    const out = displayCanvasRef.current;
    const src = sourceCanvasRef.current;
    const filt = filteredCanvasRef.current;
    if (!out || !src) return;

    if (out.width !== src.width || out.height !== src.height) {
      out.width = src.width;
      out.height = src.height;
    }
    const ctx = out.getContext('2d')!;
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
    if (!webcamActive) paintDisplay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lensPos, lensRadius, splitX, viewMode, spyType]);

  // Webcam Live Red Decoder Loop
  const stopWebcam = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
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
    } catch {
      setWebcamError('Camera permission unavailable or no webcam detected.');
    }
  };

  useEffect(() => {
    if (!webcamActive) return;
    let active = true;
    const renderFrame = () => {
      if (!active) return;
      const vid = videoRef.current;
      const out = displayCanvasRef.current;
      if (vid && out && vid.readyState >= 2) {
        const w = vid.videoWidth || 640;
        const h = vid.videoHeight || 480;
        if (out.width !== w || out.height !== h) {
          out.width = w;
          out.height = h;
        }
        const ctx = out.getContext('2d')!;
        ctx.drawImage(vid, 0, 0, w, h);
        if (viewMode !== 'naked') {
          const filterKey =
            viewMode === 'spy-lens' || viewMode === 'split-wipe' ? spyType : viewMode;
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
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [webcamActive, viewMode, spyType, inkComp, pair]);

  useEffect(() => {
    return () => stopWebcam();
  }, []);

  const selectBuiltin = (ex: ExampleItem) => {
    stopWebcam();
    if (pair.id !== 'red-cyan') onSelectPair('red-cyan');
    setDecoderState(
      (prev) => ({
        ...prev,
        selectedExampleId: ex.id,
        sourceUrl: ex.file,
        sourceName: ex.title,
        pairId: 'red-cyan',
        inkComp: ex.recommendedComp,
        autoContrast: ex.recommendedContrast,
        blurRadius: ex.recommendedBlur,
      }),
      { merge: false }
    );
  };

  const handleUpload = (file: File) => {
    stopWebcam();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDecoderState(
          (prev) => ({
            ...prev,
            selectedExampleId: null,
            sourceUrl: String(reader.result),
            sourceName: file.name,
            inkComp: 0.25,
            autoContrast: false,
            blurRadius: 0,
          }),
          { merge: false }
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = displayCanvasRef.current;
    if (!c) return { nx: 0.5, ny: 0.5 };
    const r = c.getBoundingClientRect();
    return {
      nx: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      ny: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    };
  };

  return (
    <div className="decoder-workspace">
      <aside className="studio-sidebar">
        <div className="sidebar-scroll">
          <div className="panel-stack">
            {/* UPLOAD OR LIVE CAMERA */}
            <section className="control-card">
              <div className="card-header">
                <div className="card-title">
                  <ImagePlus size={14} />
                  <span>Decode Any Image or Card</span>
                </div>
              </div>
              <div className="card-body">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload(f);
                    e.target.value = '';
                  }}
                />
                <div className="toolbar-row">
                  <button
                    type="button"
                    className="btn-secondary full-btn"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus size={14} /> Upload Image
                  </button>
                  <button
                    type="button"
                    className={`btn-secondary full-btn ${webcamActive ? 'btn-active-red' : ''}`}
                    onClick={toggleWebcam}
                  >
                    {webcamActive ? <CameraOff size={14} /> : <Camera size={14} />}
                    {webcamActive ? 'Stop Cam' : 'Live Cam'}
                  </button>
                </div>
                {webcamError && <p className="error-copy">{webcamError}</p>}
              </div>
            </section>

            {/* BUILT-IN EXAMPLES GALLERY */}
            <section className="control-card">
              <div className="card-header">
                <div className="card-title">
                  <Sparkles size={14} />
                  <span>Your @Examples/ Study Gallery</span>
                </div>
              </div>
              <div className="card-body">
                <div className="example-list">
                  {BUILTIN_EXAMPLES.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      className={`example-row ${selectedExample?.id === ex.id ? 'active' : ''}`}
                      onClick={() => selectBuiltin(ex)}
                    >
                      <img src={ex.file} alt={ex.title} className="example-thumb" />
                      <div className="example-meta">
                        <div className="example-title">{ex.title}</div>
                        <div className="example-sub">{ex.revealedContent}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* PRINTED-PHOTO OPTICAL DECODER CONTROLS */}
            <section className="control-card">
              <div className="card-header">
                <div className="card-title">
                  <Wand2 size={14} />
                  <span>Physical Photo Ink Compensator</span>
                </div>
              </div>
              <div className="card-body">
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>{pair.passChannelChar}-Ink Camera Compensation (k)</span>
                    <SliderValueInput
                      value={inkComp}
                      min={0}
                      max={0.85}
                      step={0.02}
                      decimals={2}
                      ariaLabel="Ink camera compensation factor"
                      onChange={(v) => setDecoderState((prev) => ({ ...prev, inkComp: v }))}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.02}
                    value={inkComp}
                    onChange={(e) =>
                      setDecoderState((prev) => ({ ...prev, inkComp: Number(e.target.value) }))
                    }
                  />
                  <p className="helper-copy">
                    Camera photos darken printed camouflage ink. Computing{' '}
                    <code>
                      {pair.passChannelChar} + k·({pair.passChannelChar} − ({pair.blockChannelLabel})/2)
                    </code>{' '}
                    cancels printed ink just like real {pair.lensAName.toLowerCase()} cellophane!
                  </p>
                </div>

                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Texture Soften Blur</span>
                    <SliderValueInput
                      value={blurRadius}
                      min={0}
                      max={4}
                      step={0.2}
                      decimals={1}
                      unit="px"
                      ariaLabel="Texture soften blur in pixels"
                      onChange={(v) => setDecoderState((prev) => ({ ...prev, blurRadius: v }))}
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4}
                    step={0.2}
                    value={blurRadius}
                    onChange={(e) =>
                      setDecoderState((prev) => ({ ...prev, blurRadius: Number(e.target.value) }))
                    }
                  />
                </div>

                <div className="toolbar-row">
                  <button
                    type="button"
                    className={`chip-btn ${autoContrast ? 'active' : ''}`}
                    onClick={() =>
                      setDecoderState((prev) => ({ ...prev, autoContrast: !prev.autoContrast }), {
                        merge: false,
                      })
                    }
                  >
                    Auto-Stretch Contrast
                  </button>
                  <button
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      setDecoderState(
                        (prev) => ({
                          ...prev,
                          inkComp: 0,
                          autoContrast: false,
                          blurRadius: 0,
                        }),
                        { merge: false }
                      )
                    }
                  >
                    Reset
                  </button>
                </div>
              </div>
            </section>

            {/* OPTICAL BREAKDOWN CARD */}
            {selectedExample && (
              <section className="control-card accent-red">
                <div className="card-header">
                  <div className="card-title">
                    <Scan size={14} />
                    <span>Optical Analysis</span>
                  </div>
                </div>
                <div className="card-body">
                  <p className="analysis-copy">{selectedExample.analysis}</p>
                  {rgbStats && (
                    <div className="rgb-bars">
                      <div className="rgb-bar-row">
                        <span>R</span>
                        <div className="bar-track">
                          <div style={{ width: `${(rgbStats.avgR / 255) * 100}%`, background: '#ff3b3b' }} />
                        </div>
                        <span className="mono-val">{rgbStats.avgR}</span>
                      </div>
                      <div className="rgb-bar-row">
                        <span>G</span>
                        <div className="bar-track">
                          <div style={{ width: `${(rgbStats.avgG / 255) * 100}%`, background: '#22c55e' }} />
                        </div>
                        <span className="mono-val">{rgbStats.avgG}</span>
                      </div>
                      <div className="rgb-bar-row">
                        <span>B</span>
                        <div className="bar-track">
                          <div style={{ width: `${(rgbStats.avgB / 255) * 100}%`, background: '#3b82f6' }} />
                        </div>
                        <span className="mono-val">{rgbStats.avgB}</span>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn-primary full-btn"
                    style={{ marginTop: 10 }}
                    onClick={() => onMimicPreset(selectedExample.presetId)}
                  >
                    <Sparkles size={14} /> Mimic This Technique in Studio
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </aside>

      <main className="viewport-stage">
        <div className="telemetry-hud">
          <div className="history-btn-group">
            <button
              type="button"
              className="btn-secondary history-icon-btn"
              disabled={!canUndoDecoder}
              onClick={undoDecoder}
              title={`Undo (${undoShortcutLabel()})`}
              aria-label="Undo"
            >
              <Undo2 size={13} />
            </button>
            <button
              type="button"
              className="btn-secondary history-icon-btn"
              disabled={!canRedoDecoder}
              onClick={redoDecoder}
              title={`Redo (${redoShortcutLabel()})`}
              aria-label="Redo"
            >
              <Redo2 size={13} />
            </button>
          </div>
          <div className="telemetry-pill">
            <span className="metric-label">Inspecting</span>
            <span className="metric-val">{webcamActive ? 'Live Camera Feed' : sourceName}</span>
          </div>
          {rgbStats && !webcamActive && (
            <div className="telemetry-pill hide-sm">
              <span className="metric-label">Native</span>
              <span className="metric-val">
                {rgbStats.w}×{rgbStats.h}
              </span>
            </div>
          )}
        </div>

        <div className="canvas-frame-wrap">
          <canvas
            ref={displayCanvasRef}
            className={`studio-canvas ${
              viewMode === 'spy-lens' ? 'cursor-lens' : viewMode === 'split-wipe' ? 'cursor-split' : ''
            }`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
              const { nx, ny } = getCoords(e);
              if (viewMode === 'spy-lens') setLensPos({ x: nx, y: ny });
              else if (viewMode === 'split-wipe') setSplitX(nx);
            }}
            onPointerMove={(e) => {
              const { nx, ny } = getCoords(e);
              if (viewMode === 'spy-lens' && (dragging || e.buttons === 0)) {
                setLensPos({ x: nx, y: ny });
              } else if (viewMode === 'split-wipe' && dragging) {
                setSplitX(nx);
              }
            }}
            onPointerUp={() => setDragging(false)}
            onWheel={(e) => {
              if (viewMode === 'spy-lens') {
                e.preventDefault();
                setLensRadius((r) => Math.max(60, Math.min(300, r - e.deltaY * 0.18)));
              }
            }}
          />
        </div>

        <div className="lens-dock">
          <div className="lens-dock-modes">
            {(
              [
                { id: 'naked', label: 'Original', icon: <Eye size={14} /> },
                { id: 'spy-lens', label: 'Spy Lens', icon: <Glasses size={14} /> },
                { id: 'split-wipe', label: 'Split Wipe', icon: <SplitSquareHorizontal size={14} /> },
                { id: 'lens-a', label: pair.lensAName, icon: <Layers size={14} /> },
                { id: 'pass-pure', label: `Pure ${pair.passChannelChar}`, icon: <Scan size={14} /> },
                { id: 'lens-b', label: pair.lensBShort, icon: <Layers size={14} /> },
              ] as { id: FilterViewMode; label: string; icon: React.ReactNode }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`lens-btn ${viewMode === m.id ? 'active' : ''} ${
                  m.id === 'lens-a' || m.id === 'spy-lens'
                    ? 'lens-a-accent'
                    : m.id === 'lens-b'
                    ? 'lens-b-accent'
                    : ''
                }`}
                onClick={() =>
                  setDecoderState((prev) => ({ ...prev, viewMode: m.id }), { merge: false })
                }
              >
                {m.icon}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          {(viewMode === 'spy-lens' || viewMode === 'split-wipe') && (
            <div className="lens-sub-bar">
              <div className="sub-group">
                <span className="sub-label">Lens:</span>
                <button
                  type="button"
                  className={`mini-pill ${spyType === 'lens-a' ? 'active-lens-a' : ''}`}
                  onClick={() =>
                    setDecoderState((prev) => ({ ...prev, spyType: 'lens-a' }), { merge: false })
                  }
                >
                  {pair.lensAShort}
                </button>
                <button
                  type="button"
                  className={`mini-pill ${spyType === 'pass-pure' ? 'active' : ''}`}
                  onClick={() =>
                    setDecoderState((prev) => ({ ...prev, spyType: 'pass-pure' }), {
                      merge: false,
                    })
                  }
                >
                  Pure {pair.passChannelChar} Gray
                </button>
                <button
                  type="button"
                  className={`mini-pill ${spyType === 'lens-b' ? 'active-lens-b' : ''}`}
                  onClick={() =>
                    setDecoderState((prev) => ({ ...prev, spyType: 'lens-b' }), { merge: false })
                  }
                >
                  {pair.lensBShort}
                </button>
              </div>
              {viewMode === 'spy-lens' && (
                <div className="sub-group">
                  <span className="sub-label">Size</span>
                  <input
                    type="range"
                    min={65}
                    max={300}
                    value={lensRadius}
                    onChange={(e) => setLensRadius(Number(e.target.value))}
                    className="dock-slider"
                  />
                  <SliderValueInput
                    value={lensRadius}
                    min={65}
                    max={300}
                    step={5}
                    decimals={0}
                    unit="px"
                    compact
                    ariaLabel="Spy lens size in pixels"
                    onChange={(v) => setLensRadius(Math.round(v))}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
