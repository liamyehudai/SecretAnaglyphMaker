import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Circle,
  Eye,
  Glasses,
  Layers,
  Scan,
  ShieldCheck,
  SplitSquareHorizontal,
  Square,
  SunMedium,
} from 'lucide-react';
import { ChromaticPairConfig, FilterViewMode, OpticalTelemetry } from '../types';
import { createFilteredCanvas } from '../engine/compositor';
import { SliderValueInput } from './SliderValueInput';

interface StudioViewportProps {
  artworkCanvas: HTMLCanvasElement | null;
  pair: ChromaticPairConfig;
  telemetry: OpticalTelemetry;
  viewMode: FilterViewMode;
  onViewModeChange: (mode: FilterViewMode) => void;
  // Freehand drawing props
  isDrawMode: boolean;
  brushSize: number;
  isEraser: boolean;
  drawingCanvasRef: React.MutableRefObject<HTMLCanvasElement | null>;
  onDrawingUpdated: () => void;
  onDrawingStrokeEnd?: () => void;
}

export const StudioViewport: React.FC<StudioViewportProps> = ({
  artworkCanvas,
  pair,
  telemetry,
  viewMode,
  onViewModeChange,
  isDrawMode,
  brushSize,
  isEraser,
  drawingCanvasRef,
  onDrawingUpdated,
  onDrawingStrokeEnd,
}) => {
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Interactive Spy Lens state (normalized 0..1 coordinates on canvas)
  const [lensPos, setLensPos] = useState({ x: 0.5, y: 0.5 });
  const [lensRadius, setLensRadius] = useState(145);
  const [lensShape, setLensShape] = useState<'circle' | 'card'>('circle');
  const [lensFollowMouse, setLensFollowMouse] = useState(true);
  const [spyFilterType, setSpyFilterType] = useState<'lens-a' | 'pass-pure' | 'lens-b'>('lens-a');
  const [splitX, setSplitX] = useState(0.5);
  const [draggingSplit, setDraggingSplit] = useState(false);
  const [draggingLens, setDraggingLens] = useState(false);

  // Freehand drawing tracking
  const isPaintingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  // Cached filtered canvas so dragging/hovering the spy lens or split curtain stays 60 FPS!
  const filteredCacheRef = useRef<HTMLCanvasElement | null>(null);

  const viewModes: {
    id: FilterViewMode;
    label: string;
    icon: React.ReactNode;
    tip: string;
    accent?: 'lens-a' | 'lens-b';
  }[] = [
    { id: 'naked', label: 'Naked Eye', icon: <Eye size={14} />, tip: 'Original unfiltered image' },
    {
      id: 'spy-lens',
      label: 'Spy Lens',
      icon: <Glasses size={14} />,
      tip: `Glide a virtual ${pair.lensAShort} decoder glass across the artwork!`,
      accent: 'lens-a',
    },
    {
      id: 'split-wipe',
      label: 'Split Wipe',
      icon: <SplitSquareHorizontal size={14} />,
      tip: `Drag divider comparing Naked Eye vs ${pair.lensAName}`,
    },
    {
      id: 'lens-a',
      label: pair.lensAName,
      icon: <Layers size={14} />,
      tip: `Full realistic physical ${pair.lensAName.toLowerCase()}`,
      accent: 'lens-a',
    },
    {
      id: 'pass-pure',
      label: `Pure ${pair.passChannelChar}`,
      icon: <Scan size={14} />,
      tip: `Isolated pure ${pair.passChannelChar} channel (grayscale)`,
    },
    {
      id: 'lens-b',
      label: pair.lensBShort,
      icon: <SunMedium size={14} />,
      tip: `Opposite ${pair.lensBName} (reveals decoy or Dual-Lens Layer B)`,
      accent: 'lens-b',
    },
    {
      id: 'luminance-audit',
      label: 'Stealth Check',
      icon: <Activity size={14} />,
      tip: 'Perceptual grayscale luminance — verify no obvious brightness leak to naked eye',
    },
  ];

  useEffect(() => {
    if (!artworkCanvas) {
      filteredCacheRef.current = null;
      return;
    }
    const filterKey =
      viewMode === 'spy-lens' || viewMode === 'split-wipe'
        ? spyFilterType
        : viewMode === 'naked'
        ? null
        : viewMode;

    if (filterKey) {
      filteredCacheRef.current = createFilteredCanvas(artworkCanvas, filterKey, pair, 0);
    } else {
      filteredCacheRef.current = null;
    }
  }, [artworkCanvas, viewMode, spyFilterType, pair]);

  // Paint final viewport canvas whenever source, filter cache, lens position, or split changes
  useEffect(() => {
    const out = displayCanvasRef.current;
    if (!out || !artworkCanvas) return;

    if (out.width !== artworkCanvas.width || out.height !== artworkCanvas.height) {
      out.width = artworkCanvas.width;
      out.height = artworkCanvas.height;
    }
    const ctx = out.getContext('2d')!;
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

    const activeAccentColor =
      spyFilterType === 'lens-b'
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
      } else {
        ctx.roundRect(cx - r * 1.3, cy - r * 0.85, r * 2.6, r * 1.7, 16);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      if (lensShape === 'circle') {
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      } else {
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
      } else {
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

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return { nx: 0.5, ny: 0.5, px: 0, py: 0 };
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return { nx, ny, px: nx * canvas.width, py: ny * canvas.height };
  };

  const paintStroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const drawCanvas = drawingCanvasRef.current;
    const display = displayCanvasRef.current;
    if (!drawCanvas || !display) return;
    const ctx = drawCanvas.getContext('2d')!;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = brushSize * (drawCanvas.width / 800);
    if (isEraser) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else {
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

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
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
    } else if (viewMode === 'split-wipe') {
      setDraggingSplit(true);
      setSplitX(nx);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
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
    } else if (viewMode === 'split-wipe' && draggingSplit) {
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

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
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

  return (
    <div className="viewport-stage" ref={containerRef}>
      {/* Floating Optical Telemetry HUD */}
      <div className="telemetry-hud">
        <div className="telemetry-pill" title="How invisible the secret is to the naked eye">
          <ShieldCheck size={13} style={{ color: pair.lensBColor }} />
          <span className="metric-label">Stealth</span>
          <span className="metric-val">{telemetry.stealthScore}%</span>
        </div>
        <div
          className="telemetry-pill"
          title={`Signal contrast through the ${pair.lensAName.toLowerCase()}`}
        >
          <Eye size={13} style={{ color: pair.lensAColor }} />
          <span className="metric-label">Reveal Clarity</span>
          <span className="metric-val">{telemetry.revealClarity}%</span>
        </div>
        <div
          className="telemetry-pill hide-sm"
          title={`${pair.passChannelChar}-channel drop vs Naked-eye brightness drop`}
        >
          <span className="metric-label">Δ{pair.passChannelChar}</span>
          <span className="metric-val">{telemetry.passChannelDelta}</span>
          <span className="metric-sep">/</span>
          <span className="metric-label">ΔY</span>
          <span className="metric-val">{telemetry.nakedLuminanceDelta}</span>
        </div>
        <div
          className={`telemetry-badge ${
            telemetry.printReadiness === 'Optimal'
              ? 'badge-good'
              : telemetry.printReadiness === 'Good'
              ? 'badge-ok'
              : 'badge-warn'
          }`}
          title={`Estimated readability through physical ${pair.lensAName.toLowerCase()} cellophane`}
        >
          Print: {telemetry.printReadiness}
        </div>
      </div>

      {/* Interactive Mode Hint Banner */}
      {isDrawMode && (
        <div className="stage-hint-pill draw-active">
          Freehand Sketch Active — Draw directly on the artwork ({isEraser ? 'Eraser' : 'Brush'}{' '}
          {brushSize}px)
        </div>
      )}
      {!isDrawMode && viewMode === 'spy-lens' && (
        <div className="stage-hint-pill">
          {lensFollowMouse
            ? `Move cursor over artwork to glide ${pair.lensAShort} lens • Scroll wheel to resize`
            : `Drag the virtual ${pair.lensAShort} lens across the canvas • Scroll wheel to resize`}
        </div>
      )}
      {!isDrawMode && viewMode === 'split-wipe' && (
        <div className="stage-hint-pill">
          Drag horizontally to wipe between Naked Eye (Left) and {pair.lensAName} (Right)
        </div>
      )}

      {/* Main Canvas Frame */}
      <div className="canvas-frame-wrap">
        <canvas
          ref={displayCanvasRef}
          className={`studio-canvas ${cursorClass}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        />
      </div>

      {/* Bottom Floating Optical Lens Dock */}
      <div className="lens-dock">
        <div className="lens-dock-modes">
          {viewModes.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`lens-btn ${viewMode === m.id ? 'active' : ''} ${
                m.accent === 'lens-a' ? 'lens-a-accent' : m.accent === 'lens-b' ? 'lens-b-accent' : ''
              }`}
              onClick={() => onViewModeChange(m.id)}
              title={m.tip}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {(viewMode === 'spy-lens' || viewMode === 'split-wipe') && (
          <div className="lens-sub-bar">
            <div className="sub-group">
              <span className="sub-label">Glass Type:</span>
              <button
                type="button"
                className={`mini-pill ${spyFilterType === 'lens-a' ? 'active-lens-a' : ''}`}
                onClick={() => setSpyFilterType('lens-a')}
              >
                {pair.lensAShort}
              </button>
              <button
                type="button"
                className={`mini-pill ${spyFilterType === 'pass-pure' ? 'active' : ''}`}
                onClick={() => setSpyFilterType('pass-pure')}
              >
                Pure {pair.passChannelChar}
              </button>
              <button
                type="button"
                className={`mini-pill ${spyFilterType === 'lens-b' ? 'active-lens-b' : ''}`}
                onClick={() => setSpyFilterType('lens-b')}
              >
                {pair.lensBShort}
              </button>
            </div>

            {viewMode === 'spy-lens' && (
              <>
                <div className="sub-group">
                  <button
                    type="button"
                    className={`mini-pill ${lensShape === 'circle' ? 'active' : ''}`}
                    onClick={() => setLensShape('circle')}
                    title="Round magnifying lens"
                  >
                    <Circle size={11} /> Round
                  </button>
                  <button
                    type="button"
                    className={`mini-pill ${lensShape === 'card' ? 'active' : ''}`}
                    onClick={() => setLensShape('card')}
                    title="Rectangular spy decoder card"
                  >
                    <Square size={11} /> Spy Card
                  </button>
                </div>
                <div className="sub-group">
                  <button
                    type="button"
                    className={`mini-pill ${lensFollowMouse ? 'active' : ''}`}
                    onClick={() => setLensFollowMouse((v) => !v)}
                    title="Glide spy glass under cursor automatically or lock to drag-only"
                  >
                    {lensFollowMouse ? 'Hover Glide' : 'Drag Only'}
                  </button>
                </div>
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
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
