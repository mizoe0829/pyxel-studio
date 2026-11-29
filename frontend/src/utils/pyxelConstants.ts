import { PaletteColor } from '../types/pyxel';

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

export function createBlankGrid(size: number): number[][] {
  return Array(size).fill(0).map(() => Array(size).fill(0));
}

export function createInitialFrames(size: number): number[][][] {
  return [createBlankGrid(size), createBlankGrid(size), createBlankGrid(size), createBlankGrid(size)];
}
