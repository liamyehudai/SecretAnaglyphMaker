import React, { useState, useRef, useEffect } from 'react';
import {
  Download,
  Eye,
  FileJson,
  FolderOpen,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  Lock,
  Printer,
  Redo2,
  ScanEye,
  Sparkles,
  SplitSquareHorizontal,
  Undo2,
} from 'lucide-react';
import { CHROMATIC_PAIR_LIST, CHROMATIC_PAIRS } from '../engine/colorSystems';
import { redoShortcutLabel, undoShortcutLabel } from '../engine/useUndoRedo';
import { ChromaticPairId } from '../types';

export type WorkspaceTab = 'studio' | 'multizone' | 'decoder';

interface HeaderBarProps {
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  activePairId: ChromaticPairId;
  onSelectPair: (id: ChromaticPairId) => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onExportPNG: (scale: 1 | 2 | 3) => void;
  onExportProof: () => void;
  onExportPrintSheet: () => void;
  onOpenPrintModal: () => void;
  onOpenCalibrationModal?: () => void;
  onSaveProjectJSON: () => void;
  onLoadProjectJSON: (file: File) => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeTab,
  onTabChange,
  activePairId,
  onSelectPair,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onExportPNG,
  onExportProof,
  onExportPrintSheet,
  onOpenPrintModal,
  onOpenCalibrationModal,
  onSaveProjectJSON,
  onLoadProjectJSON,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

  const activePair = CHROMATIC_PAIRS[activePairId];

  return (
    <header className="studio-header">
      <div className="header-left">
        <div className="brand-mark">
          <div className="brand-lens-icon" aria-hidden="true">
            <span
              className="lens-dot lens-a"
              style={{
                background: activePair.lensAColor,
                boxShadow: `0 0 12px ${activePair.lensAColor}99`,
              }}
            />
            <span
              className="lens-dot lens-b"
              style={{
                background: activePair.lensBColor,
                boxShadow: `0 0 12px ${activePair.lensBColor}88`,
              }}
            />
          </div>
          <div className="brand-text">
            <span className="brand-title">ChromaVeil</span>
            <span className="brand-sub">OPTICAL REVEAL STUDIO</span>
          </div>
        </div>

        <nav className="mode-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'studio'}
            className={`mode-tab ${activeTab === 'studio' ? 'active' : ''}`}
            onClick={() => onTabChange('studio')}
          >
            <Sparkles size={15} />
            <span>Creator Studio</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'multizone'}
            className={`mode-tab ${activeTab === 'multizone' ? 'active' : ''}`}
            onClick={() => onTabChange('multizone')}
          >
            <Layers size={15} />
            <span>SVG Multi-Zone</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'decoder'}
            className={`mode-tab ${activeTab === 'decoder' ? 'active' : ''}`}
            onClick={() => onTabChange('decoder')}
          >
            <ScanEye size={15} />
            <span>Decoder Lab</span>
          </button>
        </nav>
      </div>

      <div className="header-center">
        {activeTab === 'multizone' ? (
          <div className="tri-zone-indicator" title="All 3 Chromatic Reveal Pairs Active Simultaneously">
            <span className="tri-dot" style={{ background: '#ff3b3b' }} />
            <span>Red/Cyan</span>
            <span className="tri-sep">+</span>
            <span className="tri-dot" style={{ background: '#00e68a' }} />
            <span>Green/Mag</span>
            <span className="tri-sep">+</span>
            <span className="tri-dot" style={{ background: '#3b7bff' }} />
            <span>Blue/Yellow</span>
          </div>
        ) : (
          <div className="pair-switcher" title="Chromatic Filter Pair">
            {CHROMATIC_PAIR_LIST.map((pair) => {
              const isSelected = pair.id === activePairId;
              return (
                <button
                  key={pair.id}
                  type="button"
                  className={`pair-pill pair-${pair.id} ${isSelected ? 'active' : ''} ${
                    !pair.enabled ? 'upcoming' : ''
                  }`}
                  onClick={() => {
                    if (pair.enabled) onSelectPair(pair.id);
                  }}
                  title={pair.description}
                >
                  <span className="pair-swatches">
                    <span style={{ background: pair.lensAColor }} />
                    <span style={{ background: pair.lensBColor }} />
                  </span>
                  <span className="pair-name">{pair.shortLabel}</span>
                  {!pair.enabled && (
                    <span className="phase-badge">
                      <Lock size={9} />
                      {pair.phaseLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="header-right">
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLoadProjectJSON(f);
            e.target.value = '';
          }}
        />

        {activeTab === 'studio' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {onUndo && onRedo && (
              <div className="history-btn-group">
                <button
                  type="button"
                  className="btn-secondary history-icon-btn"
                  disabled={!canUndo}
                  onClick={onUndo}
                  title={`Undo (${undoShortcutLabel()})`}
                  aria-label="Undo"
                >
                  <Undo2 size={14} />
                </button>
                <button
                  type="button"
                  className="btn-secondary history-icon-btn"
                  disabled={!canRedo}
                  onClick={onRedo}
                  title={`Redo (${redoShortcutLabel()})`}
                  aria-label="Redo"
                >
                  <Redo2 size={14} />
                </button>
              </div>
            )}
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '7px 12px', fontSize: 12.5 }}
              onClick={onOpenPrintModal}
              title="Configure physical print size & PPI (default: US Letter @ 300 PPI) and export PNG"
            >
              <Printer size={14} />
              <span>Print</span>
            </button>

            <div className="export-dropdown" ref={menuRef}>
              <button
                type="button"
                className="btn-primary export-trigger"
                onClick={() => setExportOpen((o) => !o)}
              >
                <Download size={15} />
                <span>Export</span>
              </button>

              {exportOpen && (
                <div className="dropdown-panel">
                  <div className="dropdown-section-label">Print Ready PNG</div>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      onOpenPrintModal();
                      setExportOpen(false);
                    }}
                  >
                    <Printer size={14} />
                    <span>Print Setup (US Letter / Size &amp; PPI PNG)…</span>
                  </button>
                  {onOpenCalibrationModal && (
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        onOpenCalibrationModal();
                        setExportOpen(false);
                      }}
                    >
                      <Grid3X3 size={14} />
                      <span>Calibration Print Sheets (R / G / B)…</span>
                    </button>
                  )}

                  <div className="dropdown-divider" />
                  <div className="dropdown-section-label">Artwork PNG</div>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      onExportPNG(1);
                      setExportOpen(false);
                    }}
                  >
                    <ImageIcon size={14} />
                    <span>Standard PNG (1x Screen)</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      onExportPNG(2);
                      setExportOpen(false);
                    }}
                  >
                    <Layers size={14} />
                    <span>Retina HD PNG (2x Crisp)</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      onExportPNG(3);
                      setExportOpen(false);
                    }}
                  >
                    <Eye size={14} />
                    <span>Ultra Print PNG (3x 300 DPI)</span>
                  </button>

                  <div className="dropdown-divider" />
                  <div className="dropdown-section-label">Production &amp; Proofing</div>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      onExportProof();
                      setExportOpen(false);
                    }}
                  >
                    <SplitSquareHorizontal size={14} />
                    <span>Side-by-Side Reveal Proof</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      onExportPrintSheet();
                      setExportOpen(false);
                    }}
                  >
                    <Printer size={14} />
                    <span>Quick Print Card Sheet (CMYK Safe)</span>
                  </button>

                  <div className="dropdown-divider" />
                  <div className="dropdown-section-label">Project File</div>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      onSaveProjectJSON();
                      setExportOpen(false);
                    }}
                  >
                    <FileJson size={14} />
                    <span>Save Project (.json)</span>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      jsonInputRef.current?.click();
                      setExportOpen(false);
                    }}
                  >
                    <FolderOpen size={14} />
                    <span>Load Project (.json)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
