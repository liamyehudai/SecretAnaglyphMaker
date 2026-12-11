import React, { useRef } from 'react';
import {
  Binary,
  CircleDot,
  Dices,
  Frame,
  Grid3X3,
  ImagePlus,
  LayoutGrid,
  Palette,
  Shapes,
  Sparkles,
  TextQuote,
  Trash2,
  Waves,
} from 'lucide-react';
import {
  CamouflageConfig,
  ChromaticPairConfig,
  ShapeMaskId,
  TextureEngineId,
} from '../types';
import { SliderValueInput } from './SliderValueInput';

interface CamouflagePanelProps {
  camo: CamouflageConfig;
  pair: ChromaticPairConfig;
  onChange: (next: CamouflageConfig) => void;
}

const ENGINES: {
  id: TextureEngineId;
  name: string;
  exampleRef: string;
  icon: React.ReactNode;
}[] = [
  { id: 'binary-mosaic', name: 'Binary Mosaic', exampleRef: 'Ex 1', icon: <Binary size={14} /> },
  { id: 'tangled-scribble', name: 'Scribble Loops', exampleRef: 'Ex 4', icon: <Waves size={14} /> },
  { id: 'spirograph-arcs', name: 'Spirograph Web', exampleRef: 'Ex 5', icon: <CircleDot size={14} /> },
  { id: 'confetti-stipple', name: 'Confetti Stipple', exampleRef: 'Ex 2', icon: <Sparkles size={14} /> },
  { id: 'decoy-text', name: 'Decoy Text', exampleRef: 'Ex 2', icon: <TextQuote size={14} /> },
  { id: 'logo-mosaic', name: 'Logo & Mosaic', exampleRef: 'Ex 3', icon: <LayoutGrid size={14} /> },
  { id: 'dark-letter-grid', name: 'Dark Cipher Grid', exampleRef: 'Ex 2', icon: <Grid3X3 size={14} /> },
  { id: 'badge-labyrinth', name: 'Badge Labyrinth', exampleRef: 'Ex 2', icon: <Shapes size={14} /> },
];

const SHAPE_MASKS: { id: ShapeMaskId; label: string }[] = [
  { id: 'rectangle', label: 'Full Rect' },
  { id: 'rounded-card', label: 'Card' },
  { id: 'circle', label: 'Circle' },
  { id: 'speech-bubble', label: 'Speech Bubble' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
  { id: 'hexagon', label: 'Hexagon' },
];

const TILE_MOTIFS: { id: CamouflageConfig['tileMotif']; label: string }[] = [
  { id: 'maze', label: 'Maze Arcs' },
  { id: 'rings', label: 'Rings' },
  { id: 'stripes', label: 'Stripes' },
  { id: 'dots', label: 'Polka Dots' },
  { id: 'diamond', label: 'Diamonds' },
  { id: 'custom-logo', label: 'Custom Logo' },
];

export const CamouflagePanel: React.FC<CamouflagePanelProps> = ({ camo, pair, onChange }) => {
  const logoInputRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<CamouflageConfig>) => onChange({ ...camo, ...patch });

  const handleLogoUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update({ customLogoUrl: reader.result, tileMotif: 'custom-logo' });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="panel-stack">
      {/* 1. TEXTURE ENGINE SELECTOR */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <Shapes size={14} />
            <span>Camouflage Texture Engine</span>
          </div>
          <button
            type="button"
            className="chip-btn"
            onClick={() => update({ seed: Math.floor(Math.random() * 99999) + 1 })}
            title="Regenerate random texture pattern"
          >
            <Dices size={12} /> Shuffle
          </button>
        </div>

        <div className="card-body">
          <div className="engine-grid">
            {ENGINES.map((eng) => (
              <button
                key={eng.id}
                type="button"
                className={`engine-tile ${camo.engine === eng.id ? 'active' : ''}`}
                onClick={() => update({ engine: eng.id })}
              >
                <span className="engine-icon">{eng.icon}</span>
                <span className="engine-name">{eng.name}</span>
                <span className="engine-ref">{eng.exampleRef}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 2. ENGINE-SPECIFIC CONTROLS */}
      {camo.engine === 'binary-mosaic' && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <Binary size={14} />
              <span>Matrix Character Set</span>
            </div>
          </div>
          <div className="card-body">
            <div className="mode-grid-3">
              {(['binary', 'hex', 'symbols', 'suits', 'suits-plus', 'custom'] as const).map(
                (cs) => (
                  <button
                    key={cs}
                    type="button"
                    className={`mini-mode-btn ${camo.matrixCharset === cs ? 'active' : ''}`}
                    onClick={() => update({ matrixCharset: cs })}
                    title={
                      cs === 'suits'
                        ? '♥ ♣ ♠ ♦ ﹩ 𓃟'
                        : cs === 'suits-plus'
                        ? '♥ ♣ ♠ ♦ ﹩ 𓃟 ꩜ ∞ ֍ ✺ a G'
                        : undefined
                    }
                  >
                    {cs === 'binary'
                      ? '0 / 1'
                      : cs === 'hex'
                      ? 'Hex'
                      : cs === 'symbols'
                      ? 'Cipher'
                      : cs === 'suits'
                      ? 'Suits'
                      : cs === 'suits-plus'
                      ? 'Suits+'
                      : 'Custom'}
                  </button>
                )
              )}
            </div>
            {camo.matrixCharset === 'custom' && (
              <input
                type="text"
                className="studio-input"
                style={{
                  fontFamily:
                    '"Apple Symbols", "Noto Sans Symbols 2", "Noto Sans Cham", "Noto Sans Armenian", "Noto Sans Egyptian Hieroglyphs", "Segoe UI Symbol", "JetBrains Mono", sans-serif',
                }}
                value={camo.matrixCustomChars}
                onChange={(e) => update({ matrixCustomChars: e.target.value })}
                placeholder="♥♣♠♦﹩𓃟꩜∞֍✺aG"
              />
            )}
          </div>
        </section>
      )}

      {camo.engine === 'decoy-text' && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <TextQuote size={14} />
              <span>Decoy Cover Text</span>
            </div>
          </div>
          <div className="card-body">
            <input
              type="text"
              className="studio-input"
              value={camo.decoyText}
              onChange={(e) => update({ decoyText: e.target.value })}
              placeholder="TOP SECRET RED REVEAL..."
            />
            <div className="field-row">
              <label className="field-label">Overlap Pattern</label>
              <div className="mode-grid-3">
                {(['interleaved', 'scramble', 'alternating'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`mini-mode-btn ${camo.decoyOverlapStyle === s ? 'active' : ''}`}
                    onClick={() => update({ decoyOverlapStyle: s })}
                  >
                    {s === 'interleaved' ? 'Paragraph' : s === 'scramble' ? 'Scramble' : 'Top Secret'}
                  </button>
                ))}
              </div>
            </div>
            <div className="field-row">
              <label className="field-label">Decoy Font</label>
              <select
                className="studio-select"
                value={camo.decoyFontStyle}
                onChange={(e) =>
                  update({ decoyFontStyle: e.target.value as CamouflageConfig['decoyFontStyle'] })
                }
              >
                <option value="mixed">Mixed Eclectic Fonts</option>
                <option value="monospace">Monospace Cipher</option>
                <option value="serif">Editorial Serif</option>
                <option value="bold-sans">Bold Geometric Sans</option>
              </select>
            </div>
          </div>
        </section>
      )}

      {camo.engine === 'logo-mosaic' && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <LayoutGrid size={14} />
              <span>Repeating Tile Motif</span>
            </div>
          </div>
          <div className="card-body">
            <div className="stamp-chips">
              {TILE_MOTIFS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`chip-btn ${camo.tileMotif === m.id ? 'active' : ''}`}
                  onClick={() => update({ tileMotif: m.id })}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {camo.tileMotif === 'custom-logo' && (
              <>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLogoUpload(f);
                    e.target.value = '';
                  }}
                />
                <div className="toolbar-row">
                  <button
                    type="button"
                    className="chip-btn active"
                    onClick={() => logoInputRef.current?.click()}
                  >
                    <ImagePlus size={12} /> {camo.customLogoUrl ? 'Replace Cover Logo' : 'Upload Brand Logo'}
                  </button>
                  {camo.customLogoUrl && (
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() => update({ customLogoUrl: null, tileMotif: 'maze' })}
                    >
                      <Trash2 size={12} /> Remove
                    </button>
                  )}
                </div>
                <p className="helper-copy">
                  Your logo is automatically tinted into pure optical-pass {pair.passChannelChar}=255
                  camouflage so it vanishes through the {pair.lensAName}!
                </p>
              </>
            )}
          </div>
        </section>
      )}

      {camo.engine === 'badge-labyrinth' && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <Shapes size={14} />
              <span>Vanishing White Decoy Headline</span>
            </div>
          </div>
          <div className="card-body">
            <input
              type="text"
              className="studio-input"
              value={camo.badgeHeadline}
              onChange={(e) => update({ badgeHeadline: e.target.value })}
              placeholder="Headline (e.g. Red)"
            />
            <input
              type="text"
              className="studio-input"
              value={camo.badgeSubline}
              onChange={(e) => update({ badgeSubline: e.target.value })}
              placeholder="Subline (e.g. Reveal)"
            />
            <p className="helper-copy">
              Pure white text on pure {pair.passChannelChar}=255 background shares maximum pass
              luminance — so the big white headline completely disappears through the{' '}
              {pair.lensAName}!
            </p>
          </div>
        </section>
      )}

      {camo.engine === 'dark-letter-grid' && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <Grid3X3 size={14} />
              <span>Dark Chromatic Grid Settings</span>
            </div>
          </div>
          <div className="card-body">
            <div className="toolbar-row">
              <button
                type="button"
                className={`chip-btn ${!camo.darkUseImageMosaic ? 'active' : ''}`}
                onClick={() => update({ darkUseImageMosaic: false })}
              >
                Letter Cipher Grid
              </button>
              <button
                type="button"
                className={`chip-btn ${camo.darkUseImageMosaic ? 'active' : ''}`}
                onClick={() => update({ darkUseImageMosaic: true })}
              >
                Picture / Ishihara Mosaic
              </button>
            </div>
            {!camo.darkUseImageMosaic && (
              <div className="dual-sliders">
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Columns</span>
                    <SliderValueInput
                      value={camo.darkGridCols}
                      min={10}
                      max={28}
                      step={1}
                      decimals={0}
                      ariaLabel="Grid columns"
                      onChange={(v) => update({ darkGridCols: Math.round(v) })}
                    />
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={28}
                    value={camo.darkGridCols}
                    onChange={(e) => update({ darkGridCols: Number(e.target.value) })}
                  />
                </div>
                <div className="slider-row">
                  <div className="slider-meta">
                    <span>Rows</span>
                    <SliderValueInput
                      value={camo.darkGridRows}
                      min={2}
                      max={10}
                      step={1}
                      decimals={0}
                      ariaLabel="Grid rows"
                      onChange={(v) => update({ darkGridRows: Math.round(v) })}
                    />
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={camo.darkGridRows}
                    onChange={(e) => update({ darkGridRows: Number(e.target.value) })}
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 3. CAMOUFLAGE PALETTE */}
      {camo.engine !== 'dark-letter-grid' && (
        <section className="control-card">
          <div className="card-header">
            <div className="card-title">
              <Palette size={14} />
              <span>
                Camouflage Color Palette ({pair.passChannelChar}={pair.passCeiling} Locked)
              </span>
            </div>
          </div>
          <div className="card-body">
            <div className="palette-list">
              {pair.palettes.map((pal) => (
                <button
                  key={pal.id}
                  type="button"
                  className={`palette-row ${camo.paletteId === pal.id ? 'active' : ''}`}
                  onClick={() => update({ paletteId: pal.id })}
                >
                  <span className="palette-dots">
                    {pal.colors.slice(0, 5).map((c, idx) => (
                      <span key={idx} style={{ background: c }} />
                    ))}
                  </span>
                  <span className="palette-name">{pal.name}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. DENSITY / SCALE / STROKE / CHAOS */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <Sparkles size={14} />
            <span>Texture Geometry &amp; Chaos</span>
          </div>
          <span className="mono-tag">Seed #{camo.seed}</span>
        </div>
        <div className="card-body">
          <div className="dual-sliders">
            <div className="slider-row">
              <div className="slider-meta">
                <span>Density</span>
                <SliderValueInput
                  value={camo.density}
                  min={0.18}
                  max={1.0}
                  step={0.01}
                  displayScale={100}
                  decimals={0}
                  unit="%"
                  ariaLabel="Texture density percentage"
                  onChange={(v) => update({ density: v })}
                />
              </div>
              <input
                type="range"
                min={0.18}
                max={1.0}
                step={0.01}
                value={camo.density}
                onChange={(e) => update({ density: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div className="slider-meta">
                <span>Pattern Scale</span>
                <SliderValueInput
                  value={camo.scale}
                  min={0.45}
                  max={2.0}
                  step={0.01}
                  decimals={2}
                  unit="x"
                  ariaLabel="Pattern scale multiplier"
                  onChange={(v) => update({ scale: v })}
                />
              </div>
              <input
                type="range"
                min={0.45}
                max={2.0}
                step={0.01}
                value={camo.scale}
                onChange={(e) => update({ scale: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="dual-sliders">
            <div className="slider-row">
              <div className="slider-meta">
                <span>Stroke Weight</span>
                <SliderValueInput
                  value={camo.strokeWidth}
                  min={1.0}
                  max={7.5}
                  step={0.1}
                  decimals={1}
                  unit="px"
                  ariaLabel="Stroke weight in pixels"
                  onChange={(v) => update({ strokeWidth: v })}
                />
              </div>
              <input
                type="range"
                min={1.0}
                max={7.5}
                step={0.1}
                value={camo.strokeWidth}
                onChange={(e) => update({ strokeWidth: Number(e.target.value) })}
              />
            </div>

            <div className="slider-row">
              <div className="slider-meta">
                <span>Organic Chaos</span>
                <SliderValueInput
                  value={camo.chaos}
                  min={0}
                  max={1}
                  step={0.01}
                  displayScale={100}
                  decimals={0}
                  unit="%"
                  ariaLabel="Organic chaos percentage"
                  onChange={(v) => update({ chaos: v })}
                />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={camo.chaos}
                onChange={(e) => update({ chaos: Number(e.target.value) })}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. SHAPE MASK / FRAME */}
      <section className="control-card">
        <div className="card-header">
          <div className="card-title">
            <Frame size={14} />
            <span>Card Shape Mask</span>
          </div>
        </div>
        <div className="card-body">
          <div className="stamp-chips">
            {SHAPE_MASKS.map((sm) => (
              <button
                key={sm.id}
                type="button"
                className={`chip-btn ${camo.shapeMask === sm.id ? 'active' : ''}`}
                onClick={() =>
                  update({
                    shapeMask: sm.id,
                    maskMargin: sm.id === 'rectangle' ? 0 : Math.max(0.03, camo.maskMargin),
                  })
                }
              >
                {sm.label}
              </button>
            ))}
          </div>

          {camo.shapeMask !== 'rectangle' && (
            <div className="dual-sliders" style={{ marginTop: 8 }}>
              <div className="slider-row">
                <div className="slider-meta">
                  <span>Border Margin</span>
                  <SliderValueInput
                    value={camo.maskMargin}
                    min={0.01}
                    max={0.14}
                    step={0.01}
                    displayScale={100}
                    decimals={0}
                    unit="%"
                    ariaLabel="Border margin percentage"
                    onChange={(v) => update({ maskMargin: v })}
                  />
                </div>
                <input
                  type="range"
                  min={0.01}
                  max={0.14}
                  step={0.01}
                  value={camo.maskMargin}
                  onChange={(e) => update({ maskMargin: Number(e.target.value) })}
                />
              </div>
              <div className="slider-row">
                <div className="slider-meta">
                  <span>Paper Backdrop</span>
                  <input
                    type="color"
                    className="color-well"
                    value={camo.outerBgColor}
                    onChange={(e) => update({ outerBgColor: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
