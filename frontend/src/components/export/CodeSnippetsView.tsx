import React, { useState } from 'react';
import { Copy, Check, Terminal, BookOpen, Download } from 'lucide-react';
import { SpriteData, SoundData } from '../../types/pyxel';
import { downloadPythonRunner } from '../../services/api';

interface CodeSnippetsViewProps {
  sprite: SpriteData | null;
  sound: SoundData | null;
}

export const CodeSnippetsView: React.FC<CodeSnippetsViewProps> = ({ sprite, sound }) => {
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSnippet(id);
    setTimeout(() => setCopiedSnippet(null), 2000);
  };

  const spriteSnippet = sprite?.code_snippet || `# Load resource and draw sprite\npyxel.load("assets.pyxres")\n# pyxel.blt(x, y, img_bank, u, v, w, h, [colkey])\npyxel.blt(self.x, self.y, 0, frame_idx * 16, 0, 16, 16, 0)`;

  const soundSnippet = sound?.code_snippet || `# Define and play sound\npyxel.sound(0).set(\n    "c3 e3 g3 c4",\n    "s",\n    "7 6 5 4",\n    "n",\n    4\n)\npyxel.play(0, 0)`;

  const fullGameSnippet = `import pyxel

class App:
    def __init__(self):
        pyxel.init(160, 120, title="Pyxel Studio Demo", fps=30)
        pyxel.load("assets.pyxres")

        # Player position
        self.x = 72
        self.y = 52
        self.frame = 0

        pyxel.run(self.update, self.draw)

    def update(self):
        # Movement controls
        moving = False
        if pyxel.btn(pyxel.KEY_LEFT) or pyxel.btn(pyxel.KEY_A):
            self.x = max(0, self.x - 2)
            moving = True
        if pyxel.btn(pyxel.KEY_RIGHT) or pyxel.btn(pyxel.KEY_D):
            self.x = min(pyxel.width - 16, self.x + 2)
            moving = True
        if pyxel.btn(pyxel.KEY_UP) or pyxel.btn(pyxel.KEY_W):
            self.y = max(0, self.y - 2)
            moving = True
        if pyxel.btn(pyxel.KEY_DOWN) or pyxel.btn(pyxel.KEY_S):
            self.y = min(pyxel.height - 16, self.y + 2)
            moving = True

        # Cycle walk animation
        if moving and pyxel.frame_count % 4 == 0:
            self.frame = (self.frame + 1) % 4

        # Sound trigger
        if pyxel.btnp(pyxel.KEY_SPACE):
            pyxel.play(0, 0)

    def draw(self):
        pyxel.cls(1) # Dark Blue background
        # Draw floor grid
        for i in range(0, pyxel.width, 16):
            for j in range(0, pyxel.height, 16):
                pyxel.pset(i, j, 5)

        # Draw animated sprite with color 0 transparent
        pyxel.blt(self.x, self.y, 0, self.frame * 16, 0, 16, 16, 0)

        # Draw HUD text
        pyxel.text(4, 4, "PYXEL STUDIO ASSET DEMO", 10)
        pyxel.text(4, 110, "ARROWS: Move  SPACE: Sound", 7)

App()
`;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Intro */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex items-center justify-between">
        <div>
          <h2 className="font-pixel text-sm text-emerald-400 flex items-center gap-2">
            <Terminal className="w-4 h-4 text-rose-400" />
            PYXEL CODE INTEGRATION GUIDE
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Copy-paste ready Python code snippets forKitao's Pyxel engine.
          </p>
        </div>
        <button
          onClick={() => downloadPythonRunner(sprite, sound)}
          className="flex items-center gap-2 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold rounded-lg text-xs shadow-md shadow-emerald-500/20 transition-all"
        >
          <Download className="w-4 h-4" />
          <span>Download main.py</span>
        </button>
      </div>

      {/* Snippet Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Sprite Blt Snippet */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 uppercase font-mono">
                <BookOpen className="w-4 h-4 text-rose-400" />
                Sprite Drawing (`pyxel.blt`)
              </span>
              <button
                onClick={() => copyToClipboard(spriteSnippet, 'sprite')}
                className="flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 bg-slate-950 px-2.5 py-1 rounded border border-slate-800 transition-colors"
              >
                {copiedSnippet === 'sprite' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSnippet === 'sprite' ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Renders the current frame from bank 0 with color 0 (black) as transparency key.
            </p>
            <pre className="bg-slate-950 p-3 rounded-lg border border-slate-800 font-mono text-xs text-rose-300 overflow-x-auto leading-relaxed">
              {spriteSnippet}
            </pre>
          </div>
        </div>

        {/* Sound Set Snippet */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 uppercase font-mono">
                <BookOpen className="w-4 h-4 text-amber-400" />
                Sound Trigger (`pyxel.play`)
              </span>
              <button
                onClick={() => copyToClipboard(soundSnippet, 'sound')}
                className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 bg-slate-950 px-2.5 py-1 rounded border border-slate-800 transition-colors"
              >
                {copiedSnippet === 'sound' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSnippet === 'sound' ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Configures sound channel 0 and triggers playback on events like jumping or shooting.
            </p>
            <pre className="bg-slate-950 p-3 rounded-lg border border-slate-800 font-mono text-xs text-amber-300 overflow-x-auto leading-relaxed">
              {soundSnippet}
            </pre>
          </div>
        </div>
      </div>

      {/* Complete Demo Game Boilerplate */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 uppercase font-mono">
              <Terminal className="w-4 h-4 text-emerald-400" />
              Complete Standalone Pyxel Demo Game
            </span>
            <p className="text-xs text-slate-400 mt-1">
              Place <code className="text-emerald-300">assets.pyxres</code> and <code className="text-emerald-300">main.py</code> in the same folder and run <code className="text-emerald-300">python main.py</code>
            </p>
          </div>
          <button
            onClick={() => copyToClipboard(fullGameSnippet, 'full')}
            className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 bg-slate-950 px-3 py-1.5 rounded border border-slate-800 transition-colors"
          >
            {copiedSnippet === 'full' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiedSnippet === 'full' ? 'Copied Game Code!' : 'Copy Game Code'}</span>
          </button>
        </div>
        <pre className="bg-slate-950 p-4 rounded-lg border border-slate-800 font-mono text-xs text-slate-300 overflow-x-auto max-h-96 leading-relaxed">
          {fullGameSnippet}
        </pre>
      </div>
    </div>
  );
};
