from typing import List, Dict, Any, Optional, Tuple
import numpy as np

from app.services.ml_polish_service import _build_rgb_lookup


LIGHT_VECTORS: Dict[str, Tuple[float, float]] = {
    "top-left": (-0.7071, -0.7071),
    "top": (0.0, -1.0),
    "top-right": (0.7071, -0.7071),
    "left": (-1.0, 0.0),
    "right": (1.0, 0.0),
}


def generate_idle_animation(
    grid: List[List[int]],
    style: str = "breathe",
) -> Dict[str, Any]:
    """
    Generate a smooth 4-frame idle animation from a single sprite frame.
    - 'breathe': Keeps feet grounded while gently shifting the upper body 1px down/up
      and bridging the waist seam cleanly.
    - 'bounce': Subtle vertical floating/bobbing loop for floating/slime characters.
    """
    arr = np.array(grid, dtype=np.int32)
    h, w = arr.shape
    opaque_ys = np.where(arr.max(axis=1) > 0)[0]

    if len(opaque_ys) < 3:
        # Too small / empty: return 4 copies safely
        return {
            "frames": [arr.tolist() for _ in range(4)],
            "style": style,
            "changed_frames": 0,
        }

    y_min = int(opaque_ys.min())
    y_max = int(opaque_ys.max())
    body_h = y_max - y_min + 1
    # Split line around lower torso (~65% down the character) so feet stay anchored
    split_y = min(y_max - 1, max(y_min + 1, y_min + int(body_h * 0.65)))

    if style == "bounce":
        def _shift_y(src: np.ndarray, dy: int) -> np.ndarray:
            out = np.zeros_like(src)
            if dy > 0:
                out[dy:, :] = src[:-dy, :]
            elif dy < 0:
                out[:dy, :] = src[-dy:, :]
            else:
                out[:, :] = src
            return out

        f0 = arr.copy()
        f1 = _shift_y(arr, -1 if y_min > 0 else 0)
        f2 = arr.copy()
        f3 = _shift_y(arr, 1 if y_max < h - 1 else 0)
        return {
            "frames": [f0.tolist(), f1.tolist(), f2.tolist(), f3.tolist()],
            "style": style,
            "changed_frames": 2,
        }

    # Default: 'breathe' (squash 1px down on frame 1, subtle stretch 1px up on frame 3)
    # Frame 1: Upper body shifts down by 1px into split_y while lower body remains grounded
    f1 = arr.copy()
    f1[: split_y + 1, :] = 0
    if split_y >= 1:
        f1[1 : split_y + 1, :] = arr[:split_y, :]
    # Preserve lower body pixels where they were opaque if upper shift left a gap
    lower_mask = arr[split_y:, :] > 0
    empty_seam = f1[split_y:, :] == 0
    f1[split_y:, :][lower_mask & empty_seam] = arr[split_y:, :][lower_mask & empty_seam]

    # Frame 3: Upper body shifts up by 1px (if headroom exists) & seam fills from torso
    f3 = arr.copy()
    if y_min > 0:
        f3[:split_y, :] = 0
        f3[: split_y - 1, :] = arr[1:split_y, :]
        # Bridge the 1px gap at split_y - 1 using the row immediately below/above
        gap_row = split_y - 1
        for x in range(w):
            if f3[gap_row, x] == 0:
                below = int(arr[split_y, x]) if split_y < h else 0
                above = int(f3[gap_row - 1, x]) if gap_row > 0 else 0
                if below > 0 and above > 0:
                    f3[gap_row, x] = below
    else:
        # No top headroom: repeat gentle exhale hold
        f3 = f1.copy()

    return {
        "frames": [arr.tolist(), f1.tolist(), arr.tolist(), f3.tolist()],
        "style": style,
        "changed_frames": 2,
    }


def apply_auto_shading(
    grid: List[List[int]],
    palette: Optional[List[Dict[str, Any]]] = None,
    light_dir: str = "top-left",
    strength: float = 0.65,
) -> Dict[str, Any]:
    """
    Directional auto-shading using 2D silhouette normal estimation.
    Picks the best lighter (highlight) or darker (shadow) shade from the active palette
    while preserving dark outlines and transparent pixels.
    """
    arr = np.array(grid, dtype=np.int32)
    h, w = arr.shape
    max_idx = int(arr.max()) if arr.size > 0 else 15
    lut = _build_rgb_lookup(palette, max_idx)  # (N, 3) float32 in [0, 1]

    # Determine usable palette indices (exclude 0 = transparent)
    pal_size = len(palette) if palette and len(palette) > 1 else 16
    valid_indices = np.arange(1, min(pal_size, lut.shape[0]), dtype=np.int32)
    if len(valid_indices) < 2:
        return {
            "grid": arr.tolist(),
            "highlighted_count": 0,
            "shaded_count": 0,
            "total_changed": 0,
            "light_dir": light_dir,
        }

    valid_rgb = lut[valid_indices]  # (M, 3)
    valid_luma = 0.299 * valid_rgb[:, 0] + 0.587 * valid_rgb[:, 1] + 0.114 * valid_rgb[:, 2]

    lx, ly = LIGHT_VECTORS.get(light_dir, LIGHT_VECTORS["top-left"])

    # Compute 2D surface normal from 3x3 opacity gradient (points toward transparent exterior)
    opaque = (arr > 0).astype(np.float32)
    pad = np.pad(opaque, 1, mode="constant", constant_values=0.0)

    # Sobel-like gradient pointing from opaque interior -> transparent exterior
    gx = (
        (pad[:-2, :-2] + 2.0 * pad[1:-1, :-2] + pad[2:, :-2])
        - (pad[:-2, 2:] + 2.0 * pad[1:-1, 2:] + pad[2:, 2:])
    )
    gy = (
        (pad[:-2, :-2] + 2.0 * pad[:-2, 1:-1] + pad[:-2, 2:])
        - (pad[2:, :-2] + 2.0 * pad[2:, 1:-1] + pad[2:, 2:])
    )
    mag = np.sqrt(gx * gx + gy * gy)

    def _find_shifted_color(base_idx: int, want_lighter: bool) -> int:
        base_rgb = lut[base_idx]
        base_luma = float(0.299 * base_rgb[0] + 0.587 * base_rgb[1] + 0.114 * base_rgb[2])

        # Protect dark outline pixels from being washed out
        if base_luma < 0.16:
            return base_idx

        delta = valid_luma - base_luma
        if want_lighter:
            mask = (delta >= 0.08) & (delta <= 0.45)
        else:
            mask = (delta <= -0.08) & (delta >= -0.45)

        cand_pos = np.where(mask)[0]
        if len(cand_pos) == 0:
            return base_idx

        # Prefer closest chromaticity / RGB distance among candidates in target brightness band
        cand_rgb = valid_rgb[cand_pos]
        target_luma_shift = 0.22 if want_lighter else -0.22
        target_rgb = np.clip(base_rgb + target_luma_shift, 0.0, 1.0)
        dists = np.sum((cand_rgb - target_rgb) ** 2, axis=1)
        best_local = cand_pos[int(np.argmin(dists))]
        return int(valid_indices[best_local])

    # Cache per color index for speed
    lighter_cache: Dict[int, int] = {}
    darker_cache: Dict[int, int] = {}

    # Threshold scaled by strength (higher strength -> slightly wider shading band)
    dot_thresh = max(0.25, 0.65 - strength * 0.35)

    out = arr.copy()
    highlighted = 0
    shaded = 0

    for y in range(h):
        for x in range(w):
            col = int(arr[y, x])
            if col <= 0 or mag[y, x] < 0.8:
                continue

            nx = float(gx[y, x] / mag[y, x])
            ny = float(gy[y, x] / mag[y, x])
            dot = nx * lx + ny * ly

            if dot >= dot_thresh:
                if col not in lighter_cache:
                    lighter_cache[col] = _find_shifted_color(col, want_lighter=True)
                nxt = lighter_cache[col]
                if nxt != col:
                    out[y, x] = nxt
                    highlighted += 1
            elif dot <= -dot_thresh:
                if col not in darker_cache:
                    darker_cache[col] = _find_shifted_color(col, want_lighter=False)
                nxt = darker_cache[col]
                if nxt != col:
                    out[y, x] = nxt
                    shaded += 1

    return {
        "grid": out.tolist(),
        "highlighted_count": highlighted,
        "shaded_count": shaded,
        "total_changed": highlighted + shaded,
        "light_dir": light_dir,
    }
