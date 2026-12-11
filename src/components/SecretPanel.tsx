import React, { useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Eraser,
  ImagePlus,
  PenTool,
  RotateCcw,
  Sparkles,
  Stamp,
  Trash2,
  Type,
  Layers,
} from 'lucide-react';
import { ChromaticPairConfig, ImageProcessMode, SecretConfig } from '../types';
import { VECTOR_STAMPS } from '../engine/vectorStamps';
import { SliderValueInput } from './SliderValueInput';

interface SecretPanelProps {
  secret: SecretConfig;
  pair: ChromaticPairConfig;
  onChange: (next: SecretConfig) => void;
  isDrawMode: boolean;
  onToggleDrawMode: (active: boolean) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  isEraser: boolean;
  onToggleEraser: (eraser: boolean) => void;
  onClearDrawing: () => void;
  isDarkGrid: boolean;
}

const FONT_OPTIONS = [
  { label: 'Space Grotesk (Modern Bold)', value: '"Space Grotesk", sans-serif' },
  { label: 'Playfair Display (Classic Serif)', value: '"Playfair Display", Georgia, serif' },
  { label: 'JetBrains Mono (Cipher / Code)', value: '"JetBrains Mono", monospace' },
  { label: 'Inter (Clean Geometric)', value: '"Inter", sans-serif' },
  { label: 'Caveat (Handwritten Script)', value: '"Caveat", cursive' },
];

const IMAGE_MODES: { id: ImageProcessMode; label: string; hint: string }[] = [
  { id: 'edge-art', label: 'Edge Art', hint: 'Auto line-art (best stealth!)' },
  { id: 'grayscale', label: 'Photo Tone', hint: 'Smooth grayscale shading' },
  { id: 'threshold', label: 'Silhouette', hint: 'Bold logos & QR codes' },
  { id: 'dither', label: 'Stipple', hint: 'Halftone dot diffusion' },
];

export const SecretPanel: React.FC<SecretPanelProps> = ({
  secret,
  pair,
  onChange,
  isDrawMode,
  onToggleDrawMode,
  brushSize,
  onBrushSizeChange,
  isEraser,
  onToggleEraser,
  onClearDrawing,
  isDarkGrid,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);

  const updateText = (patch: Partial<SecretConfig['text']>) =>
    onChange({ ...secret, text: { ...secret.text, ...patch } });

  const updateImage = (patch: Partial<SecretConfig['image']>) =>
    onChange({ ...secret, image: { ...secret.image, ...patch } });

  const updateStamp = (patch: Partial<SecretConfig['stamp']>) =>
    onChange({ ...secret, stamp: { ...secret.stamp, ...patch } });

  const updateDual = (patch: Partial<SecretConfig['dualLayer']>) =>
    onChange({ ...secret, dualLayer: { ...secret.dualLayer, ...patch } });

  const handleImageFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateImage({
          enabled: true,
          dataUrl: reader.result,
          fileName: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="panel-stack">
      {/* 1. SECRET MESSAGE TEXT */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <Type size={14} />
            <span>Hidden Message Text</span>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={secret.text.enabled}
              onChange={(e) => updateText({ enabled: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        {secret.text.enabled && (
          <div className="card-body">
            <textarea
              className="studio-textarea"
              rows={4}
              value={secret.text.text}
              onChange={(e) => updateText({ text: e.target.value })}
              placeholder="Type your secret message, riddle, or coordinates..."
            />

            {!isDarkGrid && (
              <>
                <div className="field-row">
                  <label className="field-label">Typeface</label>
                  <select
                    className="studio-select"
                    value={secret.text.fontFamily}
                    onChange={(e) => updateText({ fontFamily: e.target.value })}
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Size</span>
                    <SliderValueInput
                      value={secret.text.fontSize}
                      min={18}
                      max={180}
                      step={1}
                      decimals={0}
                      unit="px"
                      ariaLabel="Secret text font size in pixels"
                      onChange={(v) => updateText({ fontSize: Math.round(v) })}
                    />
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={180}
                    value={secret.text.fontSize}
                    onChange={(e) => updateText({ fontSize: Number(e.target.value) })}
                  />
                </div>

                <div className="dual-sliders">
                  <div className="slider-row">
                    <div className="slider-meta">
                      <span>Tracking</span>
                      <SliderValueInput
                        value={secret.text.letterSpacing}
                        min={-2}
                        max={18}
                        step={0.5}
                        decimals={1}
                        trimTrailingZeros
                        ariaLabel="Secret text letter spacing"
                        onChange={(v) => updateText({ letterSpacing: v })}
                      />
                    </div>
                    <input
                      type="range"
                      min={-2}
                      max={18}
                      step={0.5}
                      value={secret.text.letterSpacing}
                      onChange={(e) => updateText({ letterSpacing: Number(e.target.value) })}
                    />
                  </div>
                  <div className="slider-row">
                    <div className="slider-meta">
                      <span>Line Height</span>
                      <SliderValueInput
                        value={secret.text.lineHeight}
                        min={0.9}
                        max={2.1}
                        step={0.04}
                        decimals={2}
                        ariaLabel="Secret text line height"
                        onChange={(v) => updateText({ lineHeight: v })}
                      />
                    </div>
                    <input
                      type="range"
                      min={0.9}
                      max={2.1}
                      step={0.04}
                      value={secret.text.lineHeight}
                      onChange={(e) => updateText({ lineHeight: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="toolbar-row">
                  <div className="segmented-mini">
                    <button
                      type="button"
                      className={secret.text.align === 'left' ? 'active' : ''}
                      onClick={() => updateText({ align: 'left' })}
                      title="Align Left"
                    >
                      <AlignLeft size={13} />
                    </button>
                    <button
                      type="button"
                      className={secret.text.align === 'center' ? 'active' : ''}
                      onClick={() => updateText({ align: 'center' })}
                      title="Align Center"
                    >
                      <AlignCenter size={13} />
                    </button>
                    <button
                      type="button"
                      className={secret.text.align === 'right' ? 'active' : ''}
                      onClick={() => updateText({ align: 'right' })}
                      title="Align Right"
                    >
                      <AlignRight size={13} />
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`chip-btn ${secret.text.fontWeight >= 700 ? 'active' : ''}`}
                    onClick={() =>
                      updateText({ fontWeight: secret.text.fontWeight >= 700 ? 500 : 800 })
                    }
                  >
                    Bold
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${secret.text.italic ? 'active' : ''}`}
                    onClick={() => updateText({ italic: !secret.text.italic })}
                  >
                    Italic
                  </button>
                  <button
                    type="button"
                    className={`chip-btn ${secret.text.outlineOnly ? 'active' : ''}`}
                    onClick={() => updateText({ outlineOnly: !secret.text.outlineOnly })}
                    title="Hollow outlined letters (Example 2 Badge style)"
                  >
                    Outline
                  </button>
                </div>

                <div className="dual-sliders">
                  <div className="slider-row">
                    <div className="slider-meta">
                      <span>Offset X</span>
                      <SliderValueInput
                        value={secret.text.offsetX}
                        min={-0.4}
                        max={0.4}
                        step={0.01}
                        displayScale={100}
                        decimals={0}
                        unit="%"
                        ariaLabel="Secret text horizontal offset percentage"
                        onChange={(v) => updateText({ offsetX: v })}
                      />
                    </div>
                    <input
                      type="range"
                      min={-0.4}
                      max={0.4}
                      step={0.01}
                      value={secret.text.offsetX}
                      onChange={(e) => updateText({ offsetX: Number(e.target.value) })}
                    />
                  </div>
                  <div className="slider-row">
                    <div className="slider-meta">
                      <span>Offset Y</span>
                      <SliderValueInput
                        value={secret.text.offsetY}
                        min={-0.4}
                        max={0.4}
                        step={0.01}
                        displayScale={100}
                        decimals={0}
                        unit="%"
                        ariaLabel="Secret text vertical offset percentage"
                        onChange={(v) => updateText({ offsetY: v })}
                      />
                    </div>
                    <input
                      type="range"
                      min={-0.4}
                      max={0.4}
                      step={0.01}
                      value={secret.text.offsetY}
                      onChange={(e) => updateText({ offsetY: Number(e.target.value) })}
                    />
                  </div>
                </div>

                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Rotation</span>
                    <SliderValueInput
                      value={secret.text.rotation}
                      min={-45}
                      max={45}
                      step={1}
                      decimals={0}
                      unit="°"
                      ariaLabel="Secret text rotation in degrees"
                      onChange={(v) => updateText({ rotation: Math.round(v) })}
                    />
                  </div>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    value={secret.text.rotation}
                    onChange={(e) => updateText({ rotation: Number(e.target.value) })}
                  />
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* 2. HIDDEN PICTURE / PHOTO UPLOAD */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <ImagePlus size={14} />
            <span>Hidden Picture / Logo</span>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={secret.image.enabled}
              onChange={(e) => updateImage({ enabled: e.target.checked })}
            />
            <span className="toggle-slider" />
          </label>
        </div>

        <div className="card-body">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImageFile(f);
              e.target.value = '';
            }}
          />

          <div
            className={`upload-dropzone ${secret.image.dataUrl ? 'has-file' : ''}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f && f.type.startsWith('image/')) handleImageFile(f);
            }}
          >
            {secret.image.dataUrl ? (
              <div className="uploaded-preview-row">
                <img src={secret.image.dataUrl} alt="Secret preview" className="mini-thumb" />
                <div className="uploaded-meta">
                  <span className="uploaded-name">{secret.image.fileName || 'Uploaded Image'}</span>
                  <span className="uploaded-sub">Click or drop to replace</span>
                </div>
                <button
                  type="button"
                  className="icon-btn-danger"
                  title="Remove image"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateImage({ enabled: false, dataUrl: null, fileName: null });
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ) : (
              <div className="upload-placeholder">
                <ImagePlus size={18} />
                <span>Drop any photo, drawing, logo or QR code</span>
                <small>Auto-converts to Line-Art, Stipple, Silhouette or Grayscale</small>
              </div>
            )}
          </div>

          {secret.image.dataUrl && secret.image.enabled && (
            <>
              <div className="mode-grid-4">
                {IMAGE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`mini-mode-btn ${secret.image.processMode === m.id ? 'active' : ''}`}
                    onClick={() => updateImage({ processMode: m.id })}
                    title={m.hint}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="dual-sliders">
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Scale</span>
                    <SliderValueInput
                      value={secret.image.scale}
                      min={0.2}
                      max={1.8}
                      step={0.02}
                      displayScale={100}
                      decimals={0}
                      unit="%"
                      ariaLabel="Hidden image scale percentage"
                      onChange={(v) => updateImage({ scale: v })}
                    />
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.8}
                    step={0.02}
                    value={secret.image.scale}
                    onChange={(e) => updateImage({ scale: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Threshold / Detail</span>
                    <SliderValueInput
                      value={secret.image.threshold}
                      min={20}
                      max={235}
                      step={1}
                      decimals={0}
                      ariaLabel="Hidden image threshold"
                      onChange={(v) => updateImage({ threshold: Math.round(v) })}
                    />
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={235}
                    value={secret.image.threshold}
                    onChange={(e) => updateImage({ threshold: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="dual-sliders">
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Contrast</span>
                    <SliderValueInput
                      value={secret.image.contrast}
                      min={0.4}
                      max={2.6}
                      step={0.05}
                      decimals={2}
                      unit="x"
                      ariaLabel="Hidden image contrast multiplier"
                      onChange={(v) => updateImage({ contrast: v })}
                    />
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={2.6}
                    step={0.05}
                    value={secret.image.contrast}
                    onChange={(e) => updateImage({ contrast: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Brightness</span>
                    <SliderValueInput
                      value={secret.image.brightness}
                      min={-80}
                      max={80}
                      step={1}
                      decimals={0}
                      ariaLabel="Hidden image brightness"
                      onChange={(v) => updateImage({ brightness: Math.round(v) })}
                    />
                  </div>
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    value={secret.image.brightness}
                    onChange={(e) => updateImage({ brightness: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="dual-sliders">
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Pos X</span>
                    <SliderValueInput
                      value={secret.image.offsetX}
                      min={-0.45}
                      max={0.45}
                      step={0.01}
                      displayScale={100}
                      decimals={0}
                      unit="%"
                      ariaLabel="Hidden image X position percentage"
                      onChange={(v) => updateImage({ offsetX: v })}
                    />
                  </div>
                  <input
                    type="range"
                    min={-0.45}
                    max={0.45}
                    step={0.01}
                    value={secret.image.offsetX}
                    onChange={(e) => updateImage({ offsetX: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Pos Y</span>
                    <SliderValueInput
                      value={secret.image.offsetY}
                      min={-0.45}
                      max={0.45}
                      step={0.01}
                      displayScale={100}
                      decimals={0}
                      unit="%"
                      ariaLabel="Hidden image Y position percentage"
                      onChange={(v) => updateImage({ offsetY: v })}
                    />
                  </div>
                  <input
                    type="range"
                    min={-0.45}
                    max={0.45}
                    step={0.01}
                    value={secret.image.offsetY}
                    onChange={(e) => updateImage({ offsetY: Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="toolbar-row">
                <button
                  type="button"
                  className={`chip-btn ${secret.image.invert ? 'active' : ''}`}
                  onClick={() => updateImage({ invert: !secret.image.invert })}
                >
                  Invert Dark / Light
                </button>
                <button
                  type="button"
                  className="chip-btn"
                  onClick={() =>
                    updateImage({ scale: 1, offsetX: 0, offsetY: 0, rotation: 0, brightness: 0, contrast: 1.25 })
                  }
                >
                  <RotateCcw size={11} /> Reset
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 3. BUILT-IN VECTOR STAMPS */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <Stamp size={14} />
            <span>Vector Secret Stamps</span>
          </div>
          {secret.stamp.id !== 'none' && (
            <button
              type="button"
              className="link-btn"
              onClick={() => updateStamp({ id: 'none' })}
            >
              Clear
            </button>
          )}
        </div>
        <div className="card-body">
          <div className="stamp-chips">
            {VECTOR_STAMPS.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`chip-btn ${secret.stamp.id === st.id ? 'active' : ''}`}
                onClick={() => updateStamp({ id: st.id })}
              >
                {st.label}
              </button>
            ))}
          </div>

          {secret.stamp.id !== 'none' && (
            <>
              <div className="dual-sliders">
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Stamp Scale</span>
                    <SliderValueInput
                      value={secret.stamp.scale}
                      min={0.35}
                      max={1.8}
                      step={0.05}
                      displayScale={100}
                      decimals={0}
                      unit="%"
                      ariaLabel="Stamp scale percentage"
                      onChange={(v) => updateStamp({ scale: v })}
                    />
                  </div>
                  <input
                    type="range"
                    min={0.35}
                    max={1.8}
                    step={0.05}
                    value={secret.stamp.scale}
                    onChange={(e) => updateStamp({ scale: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Offset X</span>
                    <SliderValueInput
                      value={secret.stamp.offsetX}
                      min={-0.38}
                      max={0.38}
                      step={0.01}
                      displayScale={100}
                      decimals={0}
                      unit="%"
                      ariaLabel="Stamp horizontal offset percentage"
                      onChange={(v) => updateStamp({ offsetX: v })}
                    />
                  </div>
                  <input
                    type="range"
                    min={-0.38}
                    max={0.38}
                    step={0.01}
                    value={secret.stamp.offsetX}
                    onChange={(e) => updateStamp({ offsetX: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="toolbar-row">
                <button
                  type="button"
                  className={`chip-btn ${secret.stamp.strokeOnly ? 'active' : ''}`}
                  onClick={() => updateStamp({ strokeOnly: !secret.stamp.strokeOnly })}
                >
                  Line-Art Outline
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 4. FREEHAND SECRET SKETCH */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <PenTool size={14} />
            <span>Freehand Secret Sketch</span>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={isDrawMode}
              onChange={(e) => {
                const on = e.target.checked;
                onToggleDrawMode(on);
                if (on && !secret.drawingEnabled) {
                  onChange({ ...secret, drawingEnabled: true });
                }
              }}
            />
            <span className="toggle-slider" />
          </label>
        </div>
        <div className="card-body">
          <p className="helper-copy">
            {isDrawMode
              ? 'Drawing active! Sketch directly onto the canvas to embed hidden artwork.'
              : 'Toggle on to hand-draw hidden sketches, arrows, or signatures on the canvas.'}
          </p>
          {(isDrawMode || secret.drawingEnabled) && (
            <>
              <div className="slider-row">
                <div className="slider-meta">
                  <span>Brush Size</span>
                  <SliderValueInput
                    value={brushSize}
                    min={2}
                    max={48}
                    step={1}
                    decimals={0}
                    unit="px"
                    ariaLabel="Brush size in pixels"
                    onChange={(v) => onBrushSizeChange(Math.round(v))}
                  />
                </div>
                <input
                  type="range"
                  min={2}
                  max={48}
                  value={brushSize}
                  onChange={(e) => onBrushSizeChange(Number(e.target.value))}
                />
              </div>
              <div className="toolbar-row">
                <button
                  type="button"
                  className={`chip-btn ${!isEraser ? 'active' : ''}`}
                  onClick={() => onToggleEraser(false)}
                >
                  <PenTool size={12} /> Draw
                </button>
                <button
                  type="button"
                  className={`chip-btn ${isEraser ? 'active' : ''}`}
                  onClick={() => onToggleEraser(true)}
                >
                  <Eraser size={12} /> Erase
                </button>
                <button type="button" className="chip-btn" onClick={onClearDrawing}>
                  <Trash2 size={12} /> Clear Sketch
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 5. DUAL-LENS LAYER B (COMPLEMENTARY FILTER SECRET!) */}
      {!isDarkGrid && (
        <section
          className="control-card accent-secondary"
          style={{ borderColor: `${pair.lensBColor}44` }}
        >
          <div className="card-header">
            <div className="card-title">
              <Layers size={14} style={{ color: pair.lensBColor }} />
              <span>Dual-Lens Layer B ({pair.lensBName})</span>
            </div>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={secret.dualLayer.enabled}
                onChange={(e) => updateDual({ enabled: e.target.checked })}
              />
              <span className="toggle-slider" />
            </label>
          </div>
          <div className="card-body">
            <p className="helper-copy">
              <Sparkles size={11} style={{ display: 'inline', marginRight: 4 }} />
              Hide a <strong>second independent message</strong> revealed ONLY through the{' '}
              <strong>{pair.lensBName}</strong> (leaving the {pair.lensAName} secret untouched!).
            </p>
            {secret.dualLayer.enabled && (
              <>
                <textarea
                  className="studio-textarea"
                  rows={2}
                  value={secret.dualLayer.text}
                  onChange={(e) => updateDual({ text: e.target.value })}
                  placeholder={`Secret revealed under ${pair.lensBName}...`}
                />
                <div className="dual-sliders">
                  <div className="slider-row">
                    <div className="slider-meta">
                      <span>Font Size</span>
                      <SliderValueInput
                        value={secret.dualLayer.fontSize}
                        min={22}
                        max={140}
                        step={1}
                        decimals={0}
                        unit="px"
                        ariaLabel="Dual layer font size in pixels"
                        onChange={(v) => updateDual({ fontSize: Math.round(v) })}
                      />
                    </div>
                    <input
                      type="range"
                      min={22}
                      max={140}
                      value={secret.dualLayer.fontSize}
                      onChange={(e) => updateDual({ fontSize: Number(e.target.value) })}
                    />
                  </div>
                  <div className="slider-row">
                    <div className="slider-meta">
                      <span>{pair.secretInkName} Depth</span>
                      <SliderValueInput
                        value={secret.dualLayer.strength}
                        min={0.15}
                        max={0.85}
                        step={0.02}
                        displayScale={100}
                        decimals={0}
                        unit="%"
                        ariaLabel="Dual layer depth percentage"
                        onChange={(v) => updateDual({ strength: v })}
                      />
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={0.85}
                      step={0.02}
                      value={secret.dualLayer.strength}
                      onChange={(e) => updateDual({ strength: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
