import { h, Fragment, useState, useRef, useEffect } from '../core/reactive.js';
import { Download, Eye, FileJson, FolderOpen, Grid3X3, Image as ImageIcon, Layers, Lock, Printer, Redo2, ScanEye, Sparkles, SplitSquareHorizontal, Undo2, } from '../core/icons.js';
import { CHROMATIC_PAIR_LIST, CHROMATIC_PAIRS } from '../engine/colorSystems.js';
import { redoShortcutLabel, undoShortcutLabel } from '../engine/undoRedo.js';
export const HeaderBar = ({ activeTab, onTabChange, activePairId, onSelectPair, canUndo = false, canRedo = false, onUndo, onRedo, onExportPNG, onExportProof, onExportPrintSheet, onOpenPrintModal, onOpenCalibrationModal, onSaveProjectJSON, onLoadProjectJSON, }) => {
    const [exportOpen, setExportOpen] = useState(false);
    const menuRef = useRef(null);
    const jsonInputRef = useRef(null);
    useEffect(() => {
        const onClick = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setExportOpen(false);
            }
        };
        window.addEventListener('mousedown', onClick);
        return () => window.removeEventListener('mousedown', onClick);
    }, []);
    const activePair = CHROMATIC_PAIRS[activePairId];
    return (h("header", { className: "h-[54px] shrink-0 bg-surface border-b border-white/[0.08] flex items-center justify-between px-4 gap-3 z-30" },
        h("div", { className: "flex items-center gap-3.5" },
            h("div", { className: "flex items-center gap-2.5" },
                h("div", { className: "relative w-7 h-[22px] flex items-center", "aria-hidden": "true" },
                    h("span", { className: "w-[17px] h-[17px] rounded-full absolute mix-blend-screen left-0", style: {
                            background: activePair.lensAColor,
                            boxShadow: `0 0 12px ${activePair.lensAColor}99`,
                        } }),
                    h("span", { className: "w-[17px] h-[17px] rounded-full absolute mix-blend-screen right-0", style: {
                            background: activePair.lensBColor,
                            boxShadow: `0 0 12px ${activePair.lensBColor}88`,
                        } })),
                h("div", { className: "flex flex-col leading-[1.05]" },
                    h("span", { className: "font-display text-[15px] font-bold tracking-[-0.02em]" }, "ChromaVeil"),
                    h("span", { className: "font-mono text-[9px] tracking-[0.14em] text-ink-muted" }, "OPTICAL REVEAL STUDIO"))),
            h("nav", { className: "flex bg-void border border-white/[0.08] rounded-[9px] p-[3px] gap-0.5", role: "tablist" },
                h("button", { type: "button", role: "tab", "aria-selected": activeTab === 'studio', className: `mode-tab ${activeTab === 'studio' ? 'active' : ''}`, onClick: () => onTabChange('studio') },
                    h(Sparkles, { size: 15 }),
                    h("span", null, "Creator Studio")),
                h("button", { type: "button", role: "tab", "aria-selected": activeTab === 'multizone', className: `mode-tab ${activeTab === 'multizone' ? 'active' : ''}`, onClick: () => onTabChange('multizone') },
                    h(Layers, { size: 15 }),
                    h("span", null, "SVG Multi-Zone")),
                h("button", { type: "button", role: "tab", "aria-selected": activeTab === 'decoder', className: `mode-tab ${activeTab === 'decoder' ? 'active' : ''}`, onClick: () => onTabChange('decoder') },
                    h(ScanEye, { size: 15 }),
                    h("span", null, "Decoder Lab")))),
        h("div", { className: "flex items-center gap-3.5 max-[980px]:hidden" }, activeTab === 'multizone' ? (h("div", { className: "inline-flex items-center gap-[7px] px-3 py-[5px] rounded-full bg-void border border-white/[0.08] text-[11px] font-semibold text-ink", title: "All 3 Chromatic Reveal Pairs Active Simultaneously" },
            h("span", { className: "w-2 h-2 rounded-full shrink-0", style: { background: '#ff3b3b' } }),
            h("span", null, "Red/Cyan"),
            h("span", { className: "text-ink-muted font-normal" }, "+"),
            h("span", { className: "w-2 h-2 rounded-full shrink-0", style: { background: '#00e68a' } }),
            h("span", null, "Green/Mag"),
            h("span", { className: "text-ink-muted font-normal" }, "+"),
            h("span", { className: "w-2 h-2 rounded-full shrink-0", style: { background: '#3b7bff' } }),
            h("span", null, "Blue/Yellow"))) : (h("div", { className: "flex items-center gap-1.5 bg-void border border-white/[0.08] rounded-full p-[3px]", title: "Chromatic Filter Pair" }, CHROMATIC_PAIR_LIST.map((pair) => {
            const isSelected = pair.id === activePairId;
            return (h("button", { key: pair.id, type: "button", className: `pair-pill pair-${pair.id} ${isSelected ? 'active' : ''} ${!pair.enabled ? 'upcoming' : ''}`, onClick: () => {
                    if (pair.enabled)
                        onSelectPair(pair.id);
                }, title: pair.description },
                h("span", { className: "pair-swatches inline-flex items-center" },
                    h("span", { style: { background: pair.lensAColor } }),
                    h("span", { style: { background: pair.lensBColor } })),
                h("span", { className: "pair-name" }, pair.shortLabel),
                !pair.enabled && (h("span", { className: "inline-flex items-center gap-[3px] font-mono text-[9px] uppercase px-[5px] py-px rounded-full bg-white/[0.06] text-ink-muted" },
                    h(Lock, { size: 9 }),
                    pair.phaseLabel))));
        })))),
        h("div", { className: "flex items-center gap-3.5" },
            h("input", { ref: jsonInputRef, type: "file", accept: ".json", style: { display: 'none' }, onChange: (e) => {
                    const f = e.target.files?.[0];
                    if (f)
                        onLoadProjectJSON(f);
                    e.target.value = '';
                } }),
            activeTab === 'studio' && (h("div", { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                onUndo && onRedo && (h("div", { className: "inline-flex items-center gap-[3px]" },
                    h("button", { type: "button", className: "btn-secondary history-icon-btn", disabled: !canUndo, onClick: onUndo, title: `Undo (${undoShortcutLabel()})`, "aria-label": "Undo" },
                        h(Undo2, { size: 14 })),
                    h("button", { type: "button", className: "btn-secondary history-icon-btn", disabled: !canRedo, onClick: onRedo, title: `Redo (${redoShortcutLabel()})`, "aria-label": "Redo" },
                        h(Redo2, { size: 14 })))),
                h("button", { type: "button", className: "btn-secondary", style: { padding: '7px 12px', fontSize: 12.5 }, onClick: onOpenPrintModal, title: "Configure physical print size & PPI (default: US Letter @ 300 PPI) and export PNG" },
                    h(Printer, { size: 14 }),
                    h("span", null, "Print")),
                h("div", { className: "relative", ref: menuRef },
                    h("button", { type: "button", className: "btn-primary export-trigger", onClick: () => setExportOpen((o) => !o) },
                        h(Download, { size: 15 }),
                        h("span", null, "Export")),
                    exportOpen && (h("div", { className: "absolute right-0 top-[calc(100%+8px)] w-[248px] bg-card border border-white/[0.16] rounded-[10px] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.65)] z-[60]" },
                        h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Print Ready PNG"),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onOpenPrintModal();
                                setExportOpen(false);
                            } },
                            h(Printer, { size: 14 }),
                            h("span", null, "Print Setup (US Letter / Size & PPI PNG)\u2026")),
                        onOpenCalibrationModal && (h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onOpenCalibrationModal();
                                setExportOpen(false);
                            } },
                            h(Grid3X3, { size: 14 }),
                            h("span", null, "Calibration Print Sheets (R / G / B)\u2026"))),
                        h("div", { className: "h-px bg-white/[0.08] my-[5px] mx-1" }),
                        h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Artwork PNG"),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onExportPNG(1);
                                setExportOpen(false);
                            } },
                            h(ImageIcon, { size: 14 }),
                            h("span", null, "Standard PNG (1x Screen)")),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onExportPNG(2);
                                setExportOpen(false);
                            } },
                            h(Layers, { size: 14 }),
                            h("span", null, "Retina HD PNG (2x Crisp)")),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onExportPNG(3);
                                setExportOpen(false);
                            } },
                            h(Eye, { size: 14 }),
                            h("span", null, "Ultra Print PNG (3x 300 DPI)")),
                        h("div", { className: "h-px bg-white/[0.08] my-[5px] mx-1" }),
                        h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Production & Proofing"),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onExportProof();
                                setExportOpen(false);
                            } },
                            h(SplitSquareHorizontal, { size: 14 }),
                            h("span", null, "Side-by-Side Reveal Proof")),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onExportPrintSheet();
                                setExportOpen(false);
                            } },
                            h(Printer, { size: 14 }),
                            h("span", null, "Quick Print Card Sheet (CMYK Safe)")),
                        h("div", { className: "h-px bg-white/[0.08] my-[5px] mx-1" }),
                        h("div", { className: "font-mono text-[9.5px] tracking-[0.08em] uppercase text-ink-muted px-2 pt-1.5 pb-1" }, "Project File"),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                onSaveProjectJSON();
                                setExportOpen(false);
                            } },
                            h(FileJson, { size: 14 }),
                            h("span", null, "Save Project (.json)")),
                        h("button", { type: "button", className: "w-full flex items-center gap-[9px] px-[9px] py-[7px] border-0 rounded-[6px] bg-transparent text-ink text-[12px] font-medium text-left cursor-pointer transition-colors hover:bg-hover", onClick: () => {
                                jsonInputRef.current?.click();
                                setExportOpen(false);
                            } },
                            h(FolderOpen, { size: 14 }),
                            h("span", null, "Load Project (.json)"))))))))));
};
