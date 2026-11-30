import { PaletteColor } from '../types/pyxel';

export interface PalettePreset {
  id: string;
  name: string;
  hardware: string;
  colors: PaletteColor[];
}

export const PYXEL_PALETTE: PaletteColor[] = [
  { index: 0, hex: "#000000", name: "Black", rgb: [0, 0, 0] },
  { index: 1, hex: "#1D2B53", name: "Dark Blue", rgb: [29, 43, 83] },
  { index: 2, hex: "#7E2553", name: "Dark Purple", rgb: [126, 37, 83] },
  { index: 3, hex: "#008751", name: "Dark Green", rgb: [0, 135, 81] },
  { index: 4, hex: "#AB5236", name: "Brown", rgb: [171, 82, 54] },
  { index: 5, hex: "#5F574F", name: "Dark Gray", rgb: [95, 87, 79] },
  { index: 6, hex: "#C2C3C7", name: "Light Gray", rgb: [194, 195, 199] },
  { index: 7, hex: "#FFF1E8", name: "White", rgb: [255, 241, 232] },
  { index: 8, hex: "#FF004D", name: "Red", rgb: [255, 0, 77] },
  { index: 9, hex: "#FFA300", name: "Orange", rgb: [255, 163, 0] },
  { index: 10, hex: "#FFEC27", name: "Yellow", rgb: [255, 236, 39] },
  { index: 11, hex: "#00E436", name: "Green", rgb: [0, 228, 54] },
  { index: 12, hex: "#29ADFF", name: "Cyan", rgb: [41, 173, 255] },
  { index: 13, hex: "#83769C", name: "Indigo", rgb: [131, 118, 156] },
  { index: 14, hex: "#FF77A8", name: "Pink", rgb: [255, 119, 168] },
  { index: 15, hex: "#FFCCAA", name: "Peach", rgb: [255, 204, 170] },
];

export const GAMEBOY_PALETTE: PaletteColor[] = [
  { index: 0, hex: "#081820", name: "GB Black", rgb: [8, 24, 32] },
  { index: 1, hex: "#1c382b", name: "Deep Olive", rgb: [28, 56, 43] },
  { index: 2, hex: "#264835", name: "Shadow Moss", rgb: [38, 72, 53] },
  { index: 3, hex: "#346856", name: "Dark Green", rgb: [52, 104, 86] },
  { index: 4, hex: "#427a64", name: "Muted Forest", rgb: [66, 122, 100] },
  { index: 5, hex: "#528c72", name: "Slate Green", rgb: [82, 140, 114] },
  { index: 6, hex: "#639e80", name: "Midtone Green", rgb: [99, 158, 128] },
  { index: 7, hex: "#e0f8d0", name: "Brightest GB", rgb: [224, 248, 208] },
  { index: 8, hex: "#75b08e", name: "Leaf Green", rgb: [117, 176, 142] },
  { index: 9, hex: "#88c070", name: "Olive Tint", rgb: [136, 192, 112] },
  { index: 10, hex: "#9bbc0f", name: "Classic GB Green", rgb: [155, 188, 15] },
  { index: 11, hex: "#a4cf8a", name: "Lime Tint", rgb: [164, 207, 138] },
  { index: 12, hex: "#b2dc9c", name: "Pastel Green", rgb: [178, 220, 156] },
  { index: 13, hex: "#c0e8ad", name: "Pale Mint", rgb: [192, 232, 173] },
  { index: 14, hex: "#d0f2bf", name: "Cream Green", rgb: [208, 242, 191] },
  { index: 15, hex: "#e0f8cf", name: "Warm White", rgb: [224, 248, 207] },
];

export const NES_FAMICOM_PALETTE: PaletteColor[] = [
  { index: 0, hex: "#000000", name: "NES Black", rgb: [0, 0, 0] },
  { index: 1, hex: "#001e74", name: "Deep Navy", rgb: [0, 30, 116] },
  { index: 2, hex: "#440096", name: "Famicom Purple", rgb: [68, 0, 150] },
  { index: 3, hex: "#005a00", name: "Forest", rgb: [0, 90, 0] },
  { index: 4, hex: "#881400", name: "Brick Red", rgb: [136, 20, 0] },
  { index: 5, hex: "#6c6c6c", name: "NES Gray", rgb: [108, 108, 108] },
  { index: 6, hex: "#b4b4b4", name: "Silver Gray", rgb: [180, 180, 180] },
  { index: 7, hex: "#ffffff", name: "Pure White", rgb: [255, 255, 255] },
  { index: 8, hex: "#f83800", name: "Mario Red", rgb: [248, 56, 0] },
  { index: 9, hex: "#e45c10", name: "Flame Orange", rgb: [228, 92, 16] },
  { index: 10, hex: "#fca044", name: "Coin Gold", rgb: [252, 160, 68] },
  { index: 11, hex: "#58f858", name: "1UP Green", rgb: [88, 248, 88] },
  { index: 12, hex: "#0078f8", name: "Sky Blue", rgb: [0, 120, 248] },
  { index: 13, hex: "#3cbcfc", name: "Ice Blue", rgb: [60, 188, 252] },
  { index: 14, hex: "#f878f8", name: "Princess Pink", rgb: [248, 120, 248] },
  { index: 15, hex: "#fce0a8", name: "Skin Peach", rgb: [252, 224, 168] },
];

export const CYBERPUNK_PALETTE: PaletteColor[] = [
  { index: 0, hex: "#05050d", name: "Void Black", rgb: [5, 5, 13] },
  { index: 1, hex: "#0d1b2a", name: "Cyber Navy", rgb: [13, 27, 42] },
  { index: 2, hex: "#2b0938", name: "Deep Violet", rgb: [43, 9, 56] },
  { index: 3, hex: "#004b49", name: "Dark Teal", rgb: [0, 75, 73] },
  { index: 4, hex: "#7a1c3e", name: "Crimson Acid", rgb: [122, 28, 62] },
  { index: 5, hex: "#2e3846", name: "Chrome Gray", rgb: [46, 56, 70] },
  { index: 6, hex: "#728a9c", name: "Holo Gray", rgb: [114, 138, 156] },
  { index: 7, hex: "#f0f6f0", name: "Laser White", rgb: [240, 246, 240] },
  { index: 8, hex: "#ff0055", name: "Neon Magenta", rgb: [255, 0, 85] },
  { index: 9, hex: "#ff7700", name: "Plasma Orange", rgb: [255, 119, 0] },
  { index: 10, hex: "#ffe600", name: "Electric Yellow", rgb: [255, 230, 0] },
  { index: 11, hex: "#00ff66", name: "Matrix Green", rgb: [0, 255, 102] },
  { index: 12, hex: "#00f0ff", name: "Cyber Cyan", rgb: [0, 240, 255] },
  { index: 13, hex: "#7000ff", name: "Arcane Purple", rgb: [112, 0, 255] },
  { index: 14, hex: "#ff00bb", name: "Hot Pink", rgb: [255, 0, 187] },
  { index: 15, hex: "#ffc2eb", name: "Pastel Glow", rgb: [255, 194, 235] },
];

export const PALETTE_PRESETS: PalettePreset[] = [
  { id: 'pyxel', name: 'Pyxel 16', hardware: 'Official Retro', colors: PYXEL_PALETTE },
  { id: 'gameboy', name: 'Game Boy', hardware: 'Monochrome 1989', colors: GAMEBOY_PALETTE },
  { id: 'famicom', name: 'Famicom / NES', hardware: '8-bit Console', colors: NES_FAMICOM_PALETTE },
  { id: 'cyberpunk', name: 'Cyber Synth', hardware: 'Modern Neon', colors: CYBERPUNK_PALETTE },
];

export function createBlankGrid(size: number): number[][] {
  return Array(size).fill(0).map(() => Array(size).fill(0));
}

export function createInitialFrames(size: number): number[][][] {
  return [createBlankGrid(size), createBlankGrid(size), createBlankGrid(size), createBlankGrid(size)];
}
