import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  EyeOff,
  Info,
  Lock,
  Maximize2,
  Monitor,
  Printer,
  Sliders,
  Sparkles,
  Unlock,
  Wand2,
} from 'lucide-react';
import {
  BlendScienceId,
  CanvasSizeUnit,
  ChromaticPairConfig,
  OpticsConfig,
  TargetMedium,
} from '../types';
import {
  canvasInchesToUnit,
  canvasUnitToInches,
  formatCanvasUnitValue,
  getStudioArtworkSizeIn,
} from '../engine/printExporter';
import { SliderValueInput } from './SliderValueInput';

interface OpticsPanelProps {
  optics: OpticsConfig;
  pair: ChromaticPairConfig;
  onChange: (next: OpticsConfig) => void;
  isDarkGrid: boolean;
  printPpi?: number;
}

const STUDIO_CANVAS_PRESETS = [
  { label: 'Poker 2.5×3.5"', wIn: 2.5, hIn: 3.5 },
  { label: '4×6"', wIn: 4, hIn: 6 },
  { label: '5×7"', wIn: 5, hIn: 7 },
  { label: 'Square 5×5"', wIn: 5, hIn: 5 },
  { label: '8×10"', wIn: 8, hIn: 10 },
  { label: 'Letter 8.5×11"', wIn: 8.5, hIn: 11 },
];

export const OpticsPanel: React.FC<OpticsPanelProps> = ({
  optics,
  pair,
  onChange,
  isDarkGrid,
  printPpi = 300,
}) => {
  const update = (patch: Partial<OpticsConfig>) => onChange({ ...optics, ...patch });

  const artworkSizeIn = getStudioArtworkSizeIn(optics);
  const canvasUnit: CanvasSizeUnit = optics.canvasUnit ?? 'in';
  const safePpi = Math.max(36, printPpi);
  const formattedW = formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, safePpi);
  const formattedH = formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, safePpi);
  const formattedSize = `${formattedW}×${formattedH} ${canvasUnit}`;

  const [aspectLocked, setAspectLocked] = useState(false);
  const [wDraft, setWDraft] = useState(() => formattedW);
  const [hDraft, setHDraft] = useState(() => formattedH);
  const editingAxisRef = useRef<'width' | 'height' | null>(null);

  useEffect(() => {
    if (editingAxisRef.current !== 'width') {
      setWDraft(formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, safePpi));
    }
    if (editingAxisRef.current !== 'height') {
      setHDraft(formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, safePpi));
    }
  }, [artworkSizeIn.width, artworkSizeIn.height, canvasUnit, safePpi]);

  const applyArtworkSizeInches = (targetWIn: number, targetHIn: number) => {
    const clampedWIn = Number(Math.max(0.5, Math.min(36, targetWIn)).toFixed(4));
    const clampedHIn = Number(Math.max(0.5, Math.min(36, targetHIn)).toFixed(4));
    const aspect = clampedWIn / Math.max(0.05, clampedHIn);
    const maxPreviewDim = 860;
    const nextCanvasW = Math.max(
      240,
      Math.min(1200, aspect >= 1 ? maxPreviewDim : Math.round(maxPreviewDim * aspect))
    );
    const nextCanvasH = Math.max(
      240,
      Math.min(1200, aspect >= 1 ? Math.round(maxPreviewDim / aspect) : maxPreviewDim)
    );
    update({
      artworkWidthIn: clampedWIn,
      artworkHeightIn: clampedHIn,
      canvasWidth: nextCanvasW,
      canvasHeight: nextCanvasH,
    });
  };

  const handleDimChange = (axis: 'width' | 'height', raw: string) => {
    if (axis === 'width') setWDraft(raw);
    else setHDraft(raw);
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const inches = canvasUnitToInches(parsed, canvasUnit, safePpi);
    if (inches < 0.5 || inches > 36) return;
    const aspect = artworkSizeIn.width / Math.max(0.05, artworkSizeIn.height);
    if (axis === 'width') {
      const nextHIn = aspectLocked
        ? Math.max(0.5, Math.min(36, inches / aspect))
        : artworkSizeIn.height;
      applyArtworkSizeInches(inches, nextHIn);
    } else {
      const nextWIn = aspectLocked
        ? Math.max(0.5, Math.min(36, inches * aspect))
        : artworkSizeIn.width;
      applyArtworkSizeInches(nextWIn, inches);
    }
  };

  const commitDim = (axis: 'width' | 'height', raw: string) => {
    editingAxisRef.current = null;
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setWDraft(formatCanvasUnitValue(artworkSizeIn.width, canvasUnit, safePpi));
      setHDraft(formatCanvasUnitValue(artworkSizeIn.height, canvasUnit, safePpi));
      return;
    }
    const clampedIn = Math.max(0.5, Math.min(36, canvasUnitToInches(parsed, canvasUnit, safePpi)));
    const aspect = artworkSizeIn.width / Math.max(0.05, artworkSizeIn.height);
    const nextWIn =
      axis === 'width'
        ? clampedIn
        : aspectLocked
        ? Math.max(0.5, Math.min(36, clampedIn * aspect))
        : artworkSizeIn.width;
    const nextHIn =
      axis === 'height'
        ? clampedIn
        : aspectLocked
        ? Math.max(0.5, Math.min(36, clampedIn / aspect))
        : artworkSizeIn.height;

    applyArtworkSizeInches(nextWIn, nextHIn);
    setWDraft(formatCanvasUnitValue(nextWIn, canvasUnit, safePpi));
    setHDraft(formatCanvasUnitValue(nextHIn, canvasUnit, safePpi));
  };

  const unitMin = Number(
    canvasInchesToUnit(0.5, canvasUnit, safePpi).toFixed(canvasUnit === 'px' ? 0 : 2)
  );
  const unitMax = Number(
    canvasInchesToUnit(36, canvasUnit, safePpi).toFixed(canvasUnit === 'px' ? 0 : 1)
  );
  const unitStep = canvasUnit === 'px' ? 10 : canvasUnit === 'mm' ? 1 : 0.1;

  const blendModes: { id: BlendScienceId; name: string; desc: string }[] = [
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

  return (
    <div className="panel-stack">
      {/* 0. ACTIVE PAIR PSYCHOPHYSICS CARD */}
      <section className="control-card" style={{ borderColor: `${pair.lensAColor}44` }}>
        <div className="card-header">
          <div className="card-title">
            <Info size={14} style={{ color: pair.lensAColor }} />
            <span>{pair.name} Optical Calibration</span>
          </div>
          {!isDarkGrid && (
            <button
              type="button"
              className="chip-btn"
              onClick={() =>
                update({
                  strength: pair.recommendedStrength,
                  isoLuminanceComp: pair.recommendedIsoComp,
                  hueStealth: pair.recommendedHueStealth,
                })
              }
              title={`Reset to optimal ${pair.name} depth & iso-luminant compensation`}
            >
              <Wand2 size={11} /> Sweet Spot
            </button>
          )}
        </div>
        <div className="card-body">
          <p className="helper-copy" style={{ color: 'var(--text-secondary)' }}>
            {pair.opticsTip}
          </p>
        </div>
      </section>

      {/* 1. OPTICAL BLENDING SCIENCE */}
      {!isDarkGrid && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <Sparkles size={14} />
              <span>Chromatic Embedding Science</span>
            </div>
          </div>
          <div className="card-body">
            <div className="radio-stack">
              {blendModes.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`radio-card ${optics.blendScience === m.id ? 'active' : ''}`}
                  onClick={() => update({ blendScience: m.id })}
                >
                  <div className="radio-card-title">{m.name}</div>
                  <div className="radio-card-desc">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 2. STEALTH vs CLARITY TUNING */}
      {!isDarkGrid && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <EyeOff size={14} />
              <span>Illusion Stealth &amp; Perceptual Tuning</span>
            </div>
          </div>
          <div className="card-body">
            <div className="slider-row">
              <div className="slider-meta">
                <span>Secret Depth (Stealth ↔ Contrast)</span>
                <SliderValueInput
                  value={optics.strength}
                  min={0.01}
                  max={1.0}
                  step={0.01}
                  displayScale={100}
                  decimals={0}
                  unit="%"
                  ariaLabel="Secret Depth percentage"
                  onChange={(v) => update({ strength: v })}
                />
              </div>
              <input
                type="range"
                min={0.01}
                max={1.0}
                step={0.01}
                value={optics.strength}
                onChange={(e) => update({ strength: Number(e.target.value) })}
              />
              <div className="slider-hints">
                <span>1% Whisper</span>
                <span>Sweet Spot: {Math.round(pair.recommendedStrength * 100)}%</span>
                <span>100% Max</span>
              </div>
            </div>

            <div className="slider-row">
              <div className="slider-meta">
                <span>Iso-Luminant Compensation</span>
                <SliderValueInput
                  value={optics.isoLuminanceComp}
                  min={0}
                  max={1}
                  step={0.01}
                  displayScale={100}
                  decimals={0}
                  unit="%"
                  ariaLabel="Iso-Luminant Compensation percentage"
                  onChange={(v) => update({ isoLuminanceComp: v })}
                />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={optics.isoLuminanceComp}
                onChange={(e) => update({ isoLuminanceComp: Number(e.target.value) })}
              />
              <p className="helper-copy">
                Gently lifts blocked channels ({pair.blockChannelLabel}) when lowering{' '}
                {pair.passChannelChar} so naked-eye perceived brightness stays flat while the{' '}
                {pair.lensAName} stays sharp.
              </p>
            </div>

            <div className="slider-row">
              <div className="slider-meta">
                <span>
                  {pair.id === 'green-magenta'
                    ? 'Anti-Magenta Hue Stealth (Cool Blue-Teal Shift)'
                    : 'Opponent Hue Stealth'}
                </span>
                <SliderValueInput
                  value={optics.hueStealth}
                  min={0}
                  max={1}
                  step={0.01}
                  displayScale={100}
                  decimals={0}
                  unit="%"
                  ariaLabel="Hue Stealth percentage"
                  onChange={(v) => update({ hueStealth: v })}
                />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={optics.hueStealth}
                onChange={(e) => update({ hueStealth: Number(e.target.value) })}
              />
              <p className="helper-copy">
                {pair.id === 'green-magenta'
                  ? 'Eliminates loud pink/magenta contrast on open gaps by shifting secret strokes into calm sky-blue/seafoam — blending naturally into Blue-Green textures while leaving the Green channel untouched!'
                  : `Softens clashing ${pair.secretInkName.toLowerCase()} saturation inside open paper gaps without affecting the ${pair.lensAName} channel.`}
              </p>
            </div>

            <div className="slider-row">
              <div className="slider-meta">
                <span>Micro-Grain Edge Disruption</span>
                <SliderValueInput
                  value={optics.edgeDisruption}
                  min={0}
                  max={0.9}
                  step={0.01}
                  displayScale={100}
                  decimals={0}
                  unit="%"
                  ariaLabel="Micro-Grain Edge Disruption percentage"
                  onChange={(v) => update({ edgeDisruption: v })}
                />
              </div>
              <input
                type="range"
                min={0}
                max={0.9}
                step={0.01}
                value={optics.edgeDisruption}
                onChange={(e) => update({ edgeDisruption: Number(e.target.value) })}
              />
              <p className="helper-copy">
                Shatters smooth secret letter contours with subtle pixel grain matching the camouflage texture.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 3. SCREEN vs PHYSICAL PRINT CALIBRATION */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <Sliders size={14} />
            <span>Target Viewing Medium</span>
          </div>
        </div>
        <div className="card-body">
          <div className="medium-grid">
            {(
              [
                {
                  id: 'screen' as TargetMedium,
                  icon: <Monitor size={15} />,
                  title: 'Digital Screen',
                  desc: `Pure RGB ${pair.passChannelChar}=255 precision for OLED/LCD & digital decoder lenses`,
                },
                {
                  id: 'print' as TargetMedium,
                  icon: <Printer size={15} />,
                  title: 'Physical Print (CMYK)',
                  desc: pair.printTip,
                },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`medium-card ${optics.targetMedium === m.id ? 'active' : ''}`}
                onClick={() => update({ targetMedium: m.id })}
              >
                <div className="medium-head">
                  {m.icon}
                  <span>{m.title}</span>
                </div>
                <p>{m.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4. CANVAS DIMENSIONS */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <Maximize2 size={14} />
            <span>Canvas Print Size</span>
          </div>
          <span className="mono-tag">{formattedSize}</span>
        </div>
        <div className="card-body">
          <div className="mode-grid-4">
            {(['in', 'cm', 'mm', 'px'] as CanvasSizeUnit[]).map((u) => (
              <button
                key={u}
                type="button"
                className={`mini-mode-btn ${canvasUnit === u ? 'active' : ''}`}
                onClick={() => {
                  editingAxisRef.current = null;
                  update({ canvasUnit: u });
                }}
                title={
                  u === 'in'
                    ? 'Inches (default artwork print size)'
                    : u === 'cm'
                    ? 'Centimeters'
                    : u === 'mm'
                    ? 'Millimeters'
                    : `Pixels @ ${safePpi} PPI`
                }
              >
                {u}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr auto',
              gap: 6,
              alignItems: 'end',
            }}
          >
            <div className="field-row" style={{ gap: 3 }}>
              <label className="field-label" htmlFor="studio-canvas-w">
                Width ({canvasUnit})
              </label>
              <input
                id="studio-canvas-w"
                type="number"
                min={unitMin}
                max={unitMax}
                step={unitStep}
                className="studio-input mono-input"
                value={wDraft}
                onFocus={() => {
                  editingAxisRef.current = 'width';
                }}
                onChange={(e) => handleDimChange('width', e.target.value)}
                onBlur={() => commitDim('width', wDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            </div>
            <button
              type="button"
              className={`chip-btn ${aspectLocked ? 'active' : ''}`}
              style={{ padding: '6px 7px', marginBottom: 1 }}
              onClick={() => setAspectLocked((v) => !v)}
              title={
                aspectLocked
                  ? 'Aspect ratio locked (click to unlock)'
                  : 'Aspect ratio unlocked (click to lock)'
              }
            >
              {aspectLocked ? <Lock size={12} /> : <Unlock size={12} />}
            </button>
            <div className="field-row" style={{ gap: 3 }}>
              <label className="field-label" htmlFor="studio-canvas-h">
                Height ({canvasUnit})
              </label>
              <input
                id="studio-canvas-h"
                type="number"
                min={unitMin}
                max={unitMax}
                step={unitStep}
                className="studio-input mono-input"
                value={hDraft}
                onFocus={() => {
                  editingAxisRef.current = 'height';
                }}
                onChange={(e) => handleDimChange('height', e.target.value)}
                onBlur={() => commitDim('height', hDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            </div>
            <button
              type="button"
              className="chip-btn"
              style={{ padding: '6px 7px', marginBottom: 1 }}
              onClick={() => {
                editingAxisRef.current = null;
                applyArtworkSizeInches(artworkSizeIn.height, artworkSizeIn.width);
              }}
              title="Swap Width & Height (Portrait ↔ Landscape)"
            >
              <ArrowLeftRight size={12} />
            </button>
          </div>
          <div className="stamp-chips">
            {STUDIO_CANVAS_PRESETS.map((sz) => (
              <button
                key={sz.label}
                type="button"
                className={`chip-btn ${
                  Math.abs(artworkSizeIn.width - sz.wIn) < 0.02 &&
                  Math.abs(artworkSizeIn.height - sz.hIn) < 0.02
                    ? 'active'
                    : ''
                }`}
                onClick={() => {
                  editingAxisRef.current = null;
                  applyArtworkSizeInches(sz.wIn, sz.hIn);
                }}
              >
                {sz.label}
              </button>
            ))}
          </div>
          <p className="helper-copy">
            Physical <strong>artwork print size</strong> (not paper size){' '}
            {canvasUnit === 'px'
              ? `• ${safePpi} PPI (${formatCanvasUnitValue(artworkSizeIn.width, 'in')}×${formatCanvasUnitValue(artworkSizeIn.height, 'in')} in)`
              : `• ${Math.round(artworkSizeIn.width * safePpi)}×${Math.round(artworkSizeIn.height * safePpi)} px @ ${safePpi} PPI`}
            .
          </p>
        </div>
      </section>
    </div>
  );
};
