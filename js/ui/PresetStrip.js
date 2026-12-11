import { h, Fragment } from '../core/reactive.js';
import { STUDIO_PRESETS } from '../engine/presets.js';
export const PresetStrip = ({ activePresetId, pair, onSelectPreset, }) => {
    const swatches = pair.palettes[0]?.colors ?? [pair.lensAColor];
    return (h("div", { className: "h-[44px] shrink-0 bg-[#0d0f15] border-b border-white/[0.08] flex items-center px-3.5 gap-3" },
        h("div", { className: "font-mono text-[10px] font-semibold tracking-[0.1em] text-ink-muted whitespace-nowrap" }, "TECHNIQUE RECIPES"),
        h("div", { className: "preset-scroll flex items-center gap-1.5 overflow-x-auto py-0.5" }, STUDIO_PRESETS.map((preset, idx) => {
            const active = preset.id === activePresetId;
            const displayName = preset.id === 'red-reveal-badge'
                ? `${pair.badgeDefaultHeadline} Reveal Badge`
                : preset.name;
            const dotColor = swatches[idx % swatches.length] || pair.lensAColor;
            return (h("button", { key: preset.id, type: "button", className: `preset-card ${active ? 'active' : ''}`, onClick: () => onSelectPreset(preset), title: preset.tagline },
                h("span", { className: "w-[7px] h-[7px] rounded-full shrink-0", style: { backgroundColor: dotColor } }),
                h("span", { className: "preset-name" }, displayName),
                h("span", { className: "font-mono text-[9.5px] text-ink-muted px-[5px] py-px rounded bg-white/[0.05]" }, preset.inspiredBy)));
        }))));
};
