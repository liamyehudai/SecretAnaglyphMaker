import React from 'react';
import { STUDIO_PRESETS } from '../engine/presets';
import { ChromaticPairConfig, StudioPreset } from '../types';

interface PresetStripProps {
  activePresetId: string | null;
  pair: ChromaticPairConfig;
  onSelectPreset: (preset: StudioPreset) => void;
}

export const PresetStrip: React.FC<PresetStripProps> = ({
  activePresetId,
  pair,
  onSelectPreset,
}) => {
  const swatches = pair.palettes[0]?.colors ?? [pair.lensAColor];

  return (
    <div className="preset-strip">
      <div className="preset-strip-label">TECHNIQUE RECIPES</div>
      <div className="preset-scroll">
        {STUDIO_PRESETS.map((preset, idx) => {
          const active = preset.id === activePresetId;
          const displayName =
            preset.id === 'red-reveal-badge'
              ? `${pair.badgeDefaultHeadline} Reveal Badge`
              : preset.name;
          const dotColor = swatches[idx % swatches.length] || pair.lensAColor;
          return (
            <button
              key={preset.id}
              type="button"
              className={`preset-card ${active ? 'active' : ''}`}
              onClick={() => onSelectPreset(preset)}
              title={preset.tagline}
            >
              <span className="preset-dot" style={{ backgroundColor: dotColor }} />
              <span className="preset-name">{displayName}</span>
              <span className="preset-tag">{preset.inspiredBy}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
