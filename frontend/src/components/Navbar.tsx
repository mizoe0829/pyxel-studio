import React from 'react';
import { Download, Sparkles, Volume2, Image as ImageIcon, Code2, FolderArchive } from 'lucide-react';

interface NavbarProps {
  activeTab: 'sprite' | 'sound' | 'library' | 'export';
  setActiveTab: (tab: 'sprite' | 'sound' | 'library' | 'export') => void;
  onOpenExportModal: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenExportModal,
}) => {
  return (
    <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-40 px-4 py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center space-x-3 cursor-pointer" onClick={() => setActiveTab('sprite')}>
          <div className="w-8 h-8 rounded bg-gradient-to-br from-rose-500 via-amber-400 to-emerald-400 p-0.5 flex items-center justify-center shadow-lg shadow-rose-500/20">
            <div className="w-full h-full bg-slate-950 rounded flex items-center justify-center font-pixel text-xs text-rose-400">
              PX
            </div>
          </div>
          <div>
            <h1 className="font-pixel text-sm tracking-wider text-rose-400 flex items-center gap-2">
              PYXEL STUDIO
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 font-sans font-medium">
                Retro Engine
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-sans font-medium hidden sm:flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5 text-amber-400" />
                Gemini AI
              </span>
            </h1>
            <p className="text-xs text-slate-400 font-sans hidden sm:block">
              Procedural Sprite & PSG Sound Generator for Pyxel
            </p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center bg-slate-950 border border-slate-800 p-1 rounded-lg">
          <button
            onClick={() => setActiveTab('sprite')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'sprite'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Sprite Studio</span>
          </button>
          <button
            onClick={() => setActiveTab('sound')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'sound'
                ? 'bg-amber-500 text-slate-950 font-semibold shadow-md shadow-amber-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>Sound Studio</span>
          </button>
          <button
            onClick={() => setActiveTab('library')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'library'
                ? 'bg-cyan-500 text-slate-950 font-semibold shadow-md shadow-cyan-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <FolderArchive className="w-4 h-4" />
            <span>保管庫 (Library)</span>
          </button>
          <button
            onClick={() => setActiveTab('export')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition-all ${
              activeTab === 'export'
                ? 'bg-emerald-500 text-slate-950 font-semibold shadow-md shadow-emerald-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>Code & Snippets</span>
          </button>
        </div>

        {/* Action Button */}
        <button
          onClick={onOpenExportModal}
          className="flex items-center gap-2 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold shadow-lg shadow-rose-500/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
        >
          <Download className="w-4 h-4" />
          <span className="hidden sm:inline">Export Assets (.pyxres / PNG / WAV)</span>
          <span className="sm:hidden">Export</span>
        </button>
      </div>
    </header>
  );
};
