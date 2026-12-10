import { useState } from 'react';
import { PaletteColor } from '../types/pyxel';
import { PALETTE_PRESETS, PYXEL_PALETTE } from '../utils/pyxelConstants';
import { hexToRgbTuple } from '../utils/gridOps';

export function usePaletteState(onPaletteChanged?: (palette: PaletteColor[]) => void) {
  const [paletteId, setPaletteId] = useState<string>('pyxel');
  const [customPalette, setCustomPalette] = useState<PaletteColor[] | null>(null);
  const [selectedColorIndex, setSelectedColorIndex] = useState<number>(8); // Default Red

  const currentPalette: PaletteColor[] =
    paletteId === 'custom' && customPalette
      ? customPalette
      : PALETTE_PRESETS.find((p) => p.id === paletteId)?.colors || PYXEL_PALETTE;

  const handleChangePalettePreset = (presetId: string) => {
    setPaletteId(presetId);
    const presetColors = PALETTE_PRESETS.find((p) => p.id === presetId)?.colors || PYXEL_PALETTE;
    if (selectedColorIndex >= presetColors.length) {
      setSelectedColorIndex(1);
    }
    onPaletteChanged?.(presetColors);
  };

  const handleUpdatePaletteColor = (index: number, hex: string) => {
    if (index <= 0) return;
    const base = currentPalette.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] }));
    if (index >= base.length) return;
    base[index] = {
      index,
      hex: hex.toUpperCase(),
      name: hex.toUpperCase(),
      rgb: hexToRgbTuple(hex),
    };
    setCustomPalette(base);
    setPaletteId('custom');
    onPaletteChanged?.(base);
  };

  const handleAddCustomColor = (hex: string) => {
    const upper = hex.toUpperCase();
    const existingIdx = currentPalette.findIndex((c, idx) => idx > 0 && c.hex.toUpperCase() === upper);
    if (existingIdx !== -1) {
      setSelectedColorIndex(existingIdx);
      return;
    }
    const base = currentPalette.map((c) => ({ ...c, rgb: [...c.rgb] as [number, number, number] }));
    const newIdx = base.length;
    base.push({
      index: newIdx,
      hex: upper,
      name: upper,
      rgb: hexToRgbTuple(upper),
    });
    setCustomPalette(base);
    setPaletteId('custom');
    setSelectedColorIndex(newIdx);
    onPaletteChanged?.(base);
  };

  const applyExternalPalette = (palette?: PaletteColor[] | null) => {
    if (palette && palette.length > 0) {
      setCustomPalette(palette);
      setPaletteId('custom');
      setSelectedColorIndex(1);
      return palette;
    }
    setPaletteId('pyxel');
    return PYXEL_PALETTE;
  };

  return {
    paletteId,
    currentPalette,
    selectedColorIndex,
    setSelectedColorIndex,
    handleChangePalettePreset,
    handleUpdatePaletteColor,
    handleAddCustomColor,
    applyExternalPalette,
  };
}
