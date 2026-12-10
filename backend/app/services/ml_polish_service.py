import os
import json
import time
import datetime
import logging
from typing import List, Dict, Any, Optional, Tuple

import numpy as np
import joblib
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, f1_score

from app.core.palette import PYXEL_PALETTE
from app.services.storage_service import DATA_DIR, load_library

logger = logging.getLogger(__name__)

ML_DATASET_FILE = os.path.join(DATA_DIR, "ml_dataset.json")
ML_FEEDBACK_FILE = os.path.join(DATA_DIR, "ml_feedback.json")
ML_MODEL_FILE = os.path.join(DATA_DIR, "polish_model.joblib")
ML_META_FILE = os.path.join(DATA_DIR, "ml_meta.json")

# Class Labels
CLASS_KEEP = 0
CLASS_ERASE = 1
CLASS_SNAP_MAJORITY = 2
CLASS_OUTLINE = 3

_cached_model: Optional[HistGradientBoostingClassifier] = None
_cached_meta: Optional[Dict[str, Any]] = None


def _build_rgb_lookup(palette: Optional[List[Dict[str, Any]]], max_idx: int) -> np.ndarray:
    """Build (N, 3) float32 RGB array normalized to [0.0, 1.0]. Index 0 is always transparent (0,0,0)."""
    size = max(16, max_idx + 1, len(palette) if palette else 0)
    lut = np.zeros((size, 3), dtype=np.float32)

    # Seed defaults with official Pyxel 16
    for p in PYXEL_PALETTE:
        idx = int(p["index"])
        if idx < size:
            lut[idx] = np.array(p["rgb"], dtype=np.float32) / 255.0

    # Overlay custom RGB palette if provided
    if palette:
        for i, entry in enumerate(palette):
            if not isinstance(entry, dict):
                continue
            idx = int(entry.get("index", i))
            if idx <= 0 or idx >= size:
                continue
            rgb = entry.get("rgb")
            if isinstance(rgb, (list, tuple)) and len(rgb) == 3:
                lut[idx] = np.array(rgb, dtype=np.float32) / 255.0
            else:
                hex_c = str(entry.get("hex", "")).lstrip("#")
                if len(hex_c) == 6:
                    try:
                        lut[idx] = np.array(
                            [int(hex_c[0:2], 16), int(hex_c[2:4], 16), int(hex_c[4:6], 16)],
                            dtype=np.float32,
                        ) / 255.0
                    except ValueError:
                        pass
    lut[0] = 0.0
    return lut


def _find_darkest_outline_index(grid: np.ndarray, lut: np.ndarray) -> int:
    """Find the darkest non-transparent color index present in the sprite (or palette fallback)."""
    unique_ids = np.unique(grid)
    opaque_ids = unique_ids[unique_ids > 0]
    if len(opaque_ids) == 0:
        return 1
    rgbs = lut[opaque_ids]
    lumas = 0.299 * rgbs[:, 0] + 0.587 * rgbs[:, 1] + 0.114 * rgbs[:, 2]
    darkest_idx = int(opaque_ids[int(np.argmin(lumas))])
    # If the darkest color in the sprite is still bright (> 0.35), prefer index 1 (dark outline tone) if darker
    if lumas.min() > 0.35 and lut.shape[0] > 1:
        luma_1 = 0.299 * lut[1, 0] + 0.587 * lut[1, 1] + 0.114 * lut[1, 2]
        if luma_1 < lumas.min():
            return 1
    return darkest_idx


def extract_patch_features(
    grid: np.ndarray, palette: Optional[List[Dict[str, Any]]] = None
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Vectorized 3x3 neighborhood feature extractor for any HxW pixel grid.
    Returns:
      - features: (H*W, 18) float32 array
      - majority_4_grid: (H, W) int32 array of dominant opaque neighbor color index
      - lut: (N, 3) float32 RGB lookup table
    """
    h, w = grid.shape
    max_idx = int(grid.max()) if grid.size > 0 else 15
    lut = _build_rgb_lookup(palette, max_idx)

    rgb = lut[grid]  # (H, W, 3)
    opaque = (grid > 0).astype(np.float32)  # (H, W)
    luma = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]) * opaque
    sat = (rgb.max(axis=2) - rgb.min(axis=2)) * opaque

    # Pad grid & rgb by 1 pixel with 0 (transparent border)
    pad_grid = np.pad(grid, 1, mode="constant", constant_values=0)
    pad_rgb = np.pad(rgb, ((1, 1), (1, 1), (0, 0)), mode="constant", constant_values=0.0)
    pad_opaque = (pad_grid > 0).astype(np.float32)
    pad_luma = np.pad(luma, 1, mode="constant", constant_values=0.0)

    # 8 neighbor offsets: first 4 are cardinal (N, S, W, E), last 4 are diagonals
    offsets = [
        (-1, 0), (1, 0), (0, -1), (0, 1),
        (-1, -1), (-1, 1), (1, -1), (1, 1),
    ]

    nbr_ids = np.stack([pad_grid[1 + dy : 1 + dy + h, 1 + dx : 1 + dx + w] for dy, dx in offsets], axis=0)  # (8, H, W)
    nbr_op = np.stack([pad_opaque[1 + dy : 1 + dy + h, 1 + dx : 1 + dx + w] for dy, dx in offsets], axis=0)  # (8, H, W)
    nbr_rgb = np.stack([pad_rgb[1 + dy : 1 + dy + h, 1 + dx : 1 + dx + w, :] for dy, dx in offsets], axis=0)  # (8, H, W, 3)
    nbr_luma = np.stack([pad_luma[1 + dy : 1 + dy + h, 1 + dx : 1 + dx + w] for dy, dx in offsets], axis=0)  # (8, H, W)

    # 4-neighborhood & 8-neighborhood counts
    opaque_4 = nbr_op[:4].sum(axis=0)
    opaque_8 = nbr_op.sum(axis=0)
    trans_4 = 4.0 - opaque_4
    trans_8 = 8.0 - opaque_8

    same_mask = (nbr_ids == grid[None, :, :]).astype(np.float32) * (grid[None, :, :] > 0)
    same_4 = same_mask[:4].sum(axis=0)
    same_8 = same_mask.sum(axis=0)

    # Dominant opaque color among 4 cardinal neighbors
    card_ids = nbr_ids[:4]  # (4, H, W)
    # Count frequency of each of the 4 cardinal neighbors among the 4 (ignoring transparent 0)
    match_counts = np.zeros((4, h, w), dtype=np.int32)
    for i in range(4):
        is_op_i = card_ids[i] > 0
        cnt = np.zeros((h, w), dtype=np.int32)
        for j in range(4):
            cnt += (card_ids[j] == card_ids[i]).astype(np.int32)
        match_counts[i] = cnt * is_op_i.astype(np.int32)

    best_slot = np.argmax(match_counts, axis=0)  # (H, W)
    yy, xx = np.meshgrid(np.arange(h), np.arange(w), indexing="ij")
    maj_freq_4 = match_counts[best_slot, yy, xx].astype(np.float32)
    majority_4_grid = card_ids[best_slot, yy, xx].astype(np.int32)
    majority_4_grid = np.where(maj_freq_4 > 0, majority_4_grid, 0)

    maj_rgb = lut[majority_4_grid]
    dr_m = rgb[:, :, 0] - maj_rgb[:, :, 0]
    dg_m = rgb[:, :, 1] - maj_rgb[:, :, 1]
    db_m = rgb[:, :, 2] - maj_rgb[:, :, 2]
    delta_to_maj_4 = np.sqrt(0.299 * dr_m**2 + 0.587 * dg_m**2 + 0.114 * db_m**2) * (maj_freq_4 > 0)

    # Unique opaque colors in 8-neighborhood (fast pairwise comparison)
    unique_8 = np.zeros((h, w), dtype=np.float32)
    for i in range(8):
        seen_before = np.zeros((h, w), dtype=bool)
        for j in range(i):
            seen_before |= (nbr_ids[j] == nbr_ids[i])
        unique_8 += ((nbr_ids[i] > 0) & (~seen_before)).astype(np.float32)

    # Average RGB & Luma of opaque 8-neighbors
    op_denom = np.maximum(opaque_8, 1.0)
    avg_nbr_rgb = (nbr_rgb * nbr_op[:, :, :, None]).sum(axis=0) / op_denom[:, :, None]
    avg_nbr_luma = (nbr_luma * nbr_op).sum(axis=0) / op_denom
    luma_diff_nbr = np.abs(luma - avg_nbr_luma) * (opaque_8 > 0)

    dr_n = rgb[:, :, 0] - avg_nbr_rgb[:, :, 0]
    dg_n = rgb[:, :, 1] - avg_nbr_rgb[:, :, 1]
    db_n = rgb[:, :, 2] - avg_nbr_rgb[:, :, 2]
    color_dist_nbr = np.sqrt(0.299 * dr_n**2 + 0.587 * dg_n**2 + 0.114 * db_n**2) * (opaque_8 > 0)

    # Min luma among opaque neighbors (helps detect outline adjacency)
    masked_luma = np.where(nbr_op > 0, nbr_luma, 1.0)
    min_luma_nbr = masked_luma.min(axis=0)

    # Border distance (normalized 0 at edge -> 1 at center)
    dist_y = np.minimum(yy, h - 1 - yy)
    dist_x = np.minimum(xx, w - 1 - xx)
    border_dist = np.minimum(dist_x, dist_y).astype(np.float32) / max(1.0, min(h, w) / 2.0)

    # Isolated dot indicator
    is_isolated = ((opaque > 0) & (opaque_8 <= 1) & (same_8 == 0)).astype(np.float32)

    # Horizontal symmetry agreement
    mirrored_opaque = opaque[:, ::-1]
    sym_match = (opaque == mirrored_opaque).astype(np.float32)

    features = np.stack(
        [
            opaque,
            luma,
            sat,
            border_dist,
            opaque_4 / 4.0,
            opaque_8 / 8.0,
            same_4 / 4.0,
            same_8 / 8.0,
            trans_4 / 4.0,
            trans_8 / 8.0,
            maj_freq_4 / 4.0,
            delta_to_maj_4,
            unique_8 / 8.0,
            luma_diff_nbr,
            color_dist_nbr,
            min_luma_nbr,
            is_isolated,
            sym_match,
        ],
        axis=-1,
    ).reshape(-1, 18).astype(np.float32)

    return features, majority_4_grid, lut


# --- Dataset Persistence (User Real Edit Pairs) ---

def _load_user_dataset() -> List[Dict[str, Any]]:
    if not os.path.exists(ML_DATASET_FILE):
        return []
    try:
        with open(ML_DATASET_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_user_dataset(pairs: List[Dict[str, Any]]):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp_path = ML_DATASET_FILE + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(pairs, f, separators=(",", ":"), ensure_ascii=False)
    os.replace(tmp_path, ML_DATASET_FILE)


def record_edit_pair(
    before_grid: List[List[int]],
    after_grid: List[List[int]],
    palette: Optional[List[Dict[str, Any]]] = None,
    sprite_name: str = "sprite",
) -> Dict[str, Any]:
    """Record a real (Before -> After) user edit pair for personalized self-learning."""
    b_arr = np.array(before_grid, dtype=np.int32)
    a_arr = np.array(after_grid, dtype=np.int32)
    if b_arr.shape != a_arr.shape or b_arr.ndim != 2:
        return {"recorded": False, "reason": "shape_mismatch", "total_pairs": len(_load_user_dataset())}

    diff_count = int(np.sum(b_arr != a_arr))
    if diff_count == 0:
        return {"recorded": False, "reason": "no_changes", "total_pairs": len(_load_user_dataset())}

    pairs = _load_user_dataset()
    entry = {
        "name": sprite_name,
        "size": int(b_arr.shape[0]),
        "diff_pixels": diff_count,
        "before_grid": before_grid,
        "after_grid": after_grid,
        "palette": palette,
        "recorded_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
    }
    pairs.insert(0, entry)
    # Keep latest 40 user edit pairs to cap disk & training time
    if len(pairs) > 40:
        pairs = pairs[:40]
    _save_user_dataset(pairs)

    return {
        "recorded": True,
        "diff_pixels": diff_count,
        "total_pairs": len(pairs),
    }


# --- Self-Supervised Noise Synthesis (Bootstrap from Library) ---

def _synthesize_noisy_variant(clean_grid: np.ndarray, rng: np.random.Generator) -> Tuple[np.ndarray, np.ndarray]:
    """
    Generate realistic import artifacts on a clean library sprite:
      1. Isolated stray background pixels -> Label ERASE (1)
      2. Jagged / antialiased mid-tone smudges inside body -> Label SNAP_MAJORITY (2)
      3. Missing outline pixels on silhouette edge -> Label OUTLINE (3)
    Returns (noisy_grid, target_labels_2d).
    """
    h, w = clean_grid.shape
    noisy = clean_grid.copy()
    labels = np.full((h, w), CLASS_KEEP, dtype=np.int32)

    opaque_mask = clean_grid > 0
    unique_colors = np.unique(clean_grid[opaque_mask])
    if len(unique_colors) < 2:
        return noisy, labels

    # 1. Inject isolated stray dots in transparent background (especially near edges & silhouette)
    bg_coords = np.argwhere(~opaque_mask)
    if len(bg_coords) > 0:
        n_stray = max(4, min(int(h * w * 0.025), len(bg_coords) // 4))
        chosen = rng.choice(len(bg_coords), size=n_stray, replace=False)
        for idx in chosen:
            y, x = bg_coords[idx]
            # Only place stray dot if 4-neighbors are mostly transparent (true isolated artifact)
            y0, y1 = max(0, y - 1), min(h, y + 2)
            x0, x1 = max(0, x - 1), min(w, x + 2)
            if np.sum(noisy[y0:y1, x0:x1] > 0) <= 1:
                noisy[y, x] = int(rng.choice(unique_colors))
                labels[y, x] = CLASS_ERASE

    # 2. Inject single-pixel color smudges inside solid regions (surrounded by >=3 same-color cardinal neighbors)
    pad = np.pad(clean_grid, 1, mode="constant", constant_values=0)
    same_n = (
        (pad[:-2, 1:-1] == clean_grid).astype(np.int32)
        + (pad[2:, 1:-1] == clean_grid).astype(np.int32)
        + (pad[1:-1, :-2] == clean_grid).astype(np.int32)
        + (pad[1:-1, 2:] == clean_grid).astype(np.int32)
    )
    solid_coords = np.argwhere(opaque_mask & (same_n >= 3))
    if len(solid_coords) > 0:
        n_smudge = max(4, min(int(h * w * 0.02), len(solid_coords) // 4))
        chosen = rng.choice(len(solid_coords), size=n_smudge, replace=False)
        for idx in chosen:
            y, x = solid_coords[idx]
            orig = int(clean_grid[y, x])
            other_colors = unique_colors[unique_colors != orig]
            if len(other_colors) > 0:
                noisy[y, x] = int(rng.choice(other_colors))
                labels[y, x] = CLASS_SNAP_MAJORITY

    # 3. Chip a few silhouette outer-edge pixels that were surrounded by 2-3 opaque neighbors
    op_pad = (pad > 0).astype(np.int32)
    op_n4 = op_pad[:-2, 1:-1] + op_pad[2:, 1:-1] + op_pad[1:-1, :-2] + op_pad[1:-1, 2:]
    edge_coords = np.argwhere(opaque_mask & (op_n4 >= 2) & (op_n4 <= 3))
    if len(edge_coords) > 0:
        n_chip = max(2, min(int(h * w * 0.008), len(edge_coords) // 6))
        chosen = rng.choice(len(edge_coords), size=n_chip, replace=False)
        for idx in chosen:
            y, x = edge_coords[idx]
            noisy[y, x] = 0
            labels[y, x] = CLASS_OUTLINE

    return noisy, labels


def _extract_labels_from_pair(before_grid: np.ndarray, after_grid: np.ndarray) -> np.ndarray:
    """Derive 4-class training labels from a real user (Before -> After) edit pair."""
    h, w = before_grid.shape
    labels = np.full((h, w), CLASS_KEEP, dtype=np.int32)

    erased = (before_grid > 0) & (after_grid == 0)
    labels[erased] = CLASS_ERASE

    recolored = (before_grid > 0) & (after_grid > 0) & (before_grid != after_grid)
    labels[recolored] = CLASS_SNAP_MAJORITY

    # Added pixels adjacent to existing opaque body -> outline / fill
    pad_op = np.pad((before_grid > 0).astype(np.int32), 1, mode="constant", constant_values=0)
    nbr_op_4 = pad_op[:-2, 1:-1] + pad_op[2:, 1:-1] + pad_op[1:-1, :-2] + pad_op[1:-1, 2:]
    outlined = (before_grid == 0) & (after_grid > 0) & (nbr_op_4 >= 1)
    labels[outlined] = CLASS_OUTLINE

    return labels


# --- Training & Persistence ---

def _load_meta() -> Dict[str, Any]:
    global _cached_meta
    if _cached_meta is not None:
        return _cached_meta
    if os.path.exists(ML_META_FILE):
        try:
            with open(ML_META_FILE, "r", encoding="utf-8") as f:
                _cached_meta = json.load(f)
                return _cached_meta
        except Exception:
            pass
    return {
        "trained": False,
        "model_version": 0,
        "validation_accuracy": None,
        "validation_f1": None,
        "user_pairs_count": len(_load_user_dataset()),
        "library_sprites_count": len(load_library().get("sprites", [])),
        "total_patches": 0,
        "trained_at": None,
        "train_duration_ms": 0,
        "algorithm": "HistGradientBoostingClassifier (3x3 Patch, 18 features)",
    }


def _load_model() -> Optional[HistGradientBoostingClassifier]:
    global _cached_model
    if _cached_model is not None:
        return _cached_model
    if os.path.exists(ML_MODEL_FILE):
        try:
            _cached_model = joblib.load(ML_MODEL_FILE)
            return _cached_model
        except Exception as e:
            logger.warning(f"Failed to load saved ML model: {e}")
    return None


def _load_feedback_samples() -> List[Dict[str, Any]]:
    if not os.path.exists(ML_FEEDBACK_FILE):
        return []
    try:
        with open(ML_FEEDBACK_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except Exception:
        return []


def _save_feedback_samples(samples: List[Dict[str, Any]]) -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp_path = ML_FEEDBACK_FILE + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(samples[-500:], f, ensure_ascii=False)
    os.replace(tmp_path, ML_FEEDBACK_FILE)


def record_active_learning_feedback(
    grid: List[List[int]],
    rejected_pixels: List[Dict[str, Any]],
    after_grid: Optional[List[List[int]]] = None,
    palette: Optional[List[Dict[str, Any]]] = None,
    sprite_name: str = "sprite",
    added_erase_pixels: Optional[List[Dict[str, Any]]] = None,
    added_snap_pixels: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Record Active Learning feedback:
    - rejected_pixels -> CLASS_KEEP (4.0x weight)
    - added_erase_pixels -> CLASS_ERASE (4.0x weight)
    - added_snap_pixels -> CLASS_SNAP_MAJORITY (4.0x weight)
    and optionally record the accepted (before -> after) edit pair.
    """
    arr = np.array(grid, dtype=np.int32)
    h, w = arr.shape
    feats, _, _ = extract_patch_features(arr, palette)

    samples = _load_feedback_samples()
    added_rejected = 0
    for px in rejected_pixels:
        x = int(px.get("x", -1))
        y = int(px.get("y", -1))
        if 0 <= y < h and 0 <= x < w:
            feat_vec = feats[y * w + x].tolist()
            samples.append({
                "features": feat_vec,
                "label": CLASS_KEEP,
                "rejected_action": px.get("action"),
                "sprite_name": sprite_name,
                "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            })
            added_rejected += 1

    added_erase = 0
    for px in (added_erase_pixels or []):
        x = int(px.get("x", -1))
        y = int(px.get("y", -1))
        if 0 <= y < h and 0 <= x < w and int(arr[y, x]) > 0:
            feat_vec = feats[y * w + x].tolist()
            samples.append({
                "features": feat_vec,
                "label": CLASS_ERASE,
                "rejected_action": "manual_erase",
                "sprite_name": sprite_name,
                "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            })
            added_erase += 1

    added_snap = 0
    for px in (added_snap_pixels or []):
        x = int(px.get("x", -1))
        y = int(px.get("y", -1))
        if 0 <= y < h and 0 <= x < w and int(arr[y, x]) > 0:
            feat_vec = feats[y * w + x].tolist()
            samples.append({
                "features": feat_vec,
                "label": CLASS_SNAP_MAJORITY,
                "rejected_action": "manual_snap",
                "sprite_name": sprite_name,
                "created_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            })
            added_snap += 1

    if added_rejected > 0 or added_erase > 0 or added_snap > 0:
        _save_feedback_samples(samples)

    pair_recorded = False
    if after_grid is not None:
        rec = record_edit_pair(grid, after_grid, palette=palette, sprite_name=f"{sprite_name}_polish")
        pair_recorded = bool(rec.get("recorded", False))

    return {
        "recorded_rejected": added_rejected,
        "recorded_added_erase": added_erase,
        "recorded_added_snap": added_snap,
        "total_feedback": len(samples),
        "pair_recorded": pair_recorded,
    }


def get_ml_status() -> Dict[str, Any]:
    meta = dict(_load_meta())
    meta["user_pairs_count"] = len(_load_user_dataset())
    meta["feedback_count"] = len(_load_feedback_samples())
    meta["library_sprites_count"] = len(load_library().get("sprites", []))
    meta["trained"] = os.path.exists(ML_MODEL_FILE) and bool(meta.get("trained", False))
    return meta


def train_polish_model() -> Dict[str, Any]:
    """Train local Python Auto-Polish classifier from library bootstrap + user real edit pairs."""
    global _cached_model, _cached_meta
    t0 = time.perf_counter()
    rng = np.random.default_rng(42)

    X_chunks: List[np.ndarray] = []
    y_chunks: List[np.ndarray] = []
    w_chunks: List[np.ndarray] = []

    # 0. Active Learning negative feedback (highest priority weight = 4.0)
    feedback_samples = _load_feedback_samples()
    if feedback_samples:
        fb_feats = []
        fb_lbls = []
        for s in feedback_samples:
            fv = s.get("features")
            if isinstance(fv, list) and len(fv) == 18:
                fb_feats.append(fv)
                fb_lbls.append(int(s.get("label", CLASS_KEEP)))
        if fb_feats:
            X_chunks.append(np.array(fb_feats, dtype=np.float32))
            y_chunks.append(np.array(fb_lbls, dtype=np.int32))
            w_chunks.append(np.full(len(fb_lbls), 4.0, dtype=np.float32))

    # 1. Real user edit pairs (high priority weight = 3.0)
    user_pairs = _load_user_dataset()
    used_user_pairs = 0
    for pair in user_pairs:
        try:
            b_grid = np.array(pair["before_grid"], dtype=np.int32)
            a_grid = np.array(pair["after_grid"], dtype=np.int32)
            if b_grid.shape != a_grid.shape or b_grid.ndim != 2:
                continue
            feats, _, _ = extract_patch_features(b_grid, pair.get("palette"))
            lbls = _extract_labels_from_pair(b_grid, a_grid).reshape(-1)
            X_chunks.append(feats)
            y_chunks.append(lbls)
            w_chunks.append(np.full(len(lbls), 3.0, dtype=np.float32))
            used_user_pairs += 1
        except Exception as ex:
            logger.warning(f"Skipped invalid user edit pair: {ex}")

    # 2. Self-supervised bootstrap from saved library sprites (weight = 1.0)
    lib = load_library()
    sprites = lib.get("sprites", [])[:40]
    used_library_sprites = 0
    for sp in sprites:
        frames = sp.get("frames") or []
        if not frames or not frames[0]:
            continue
        try:
            clean = np.array(frames[0], dtype=np.int32)
            if clean.ndim != 2 or clean.shape[0] < 8:
                continue
            # Generate 2 noisy augmentations per sprite for robust generalization
            for _ in range(2):
                noisy, lbls_2d = _synthesize_noisy_variant(clean, rng)
                feats, _, _ = extract_patch_features(noisy, sp.get("palette"))
                lbls = lbls_2d.reshape(-1)
                X_chunks.append(feats)
                y_chunks.append(lbls)
                w_chunks.append(np.full(len(lbls), 1.0, dtype=np.float32))
            used_library_sprites += 1
        except Exception as ex:
            logger.warning(f"Skipped library sprite in training: {ex}")

    if not X_chunks:
        raise ValueError("学習データが不足しています。先に保管庫へスプライトを1件以上保存してください。")

    X_all = np.vstack(X_chunks)
    y_all = np.concatenate(y_chunks)
    w_all = np.concatenate(w_chunks)

    # Balance dominant KEEP class so the classifier stays sharp on actual edits
    change_idx = np.where(y_all != CLASS_KEEP)[0]
    keep_idx = np.where(y_all == CLASS_KEEP)[0]

    if len(change_idx) == 0:
        raise ValueError("差分ピクセルが見つかりませんでした。")

    max_keep = min(len(keep_idx), max(4000, len(change_idx) * 5))
    sampled_keep = rng.choice(keep_idx, size=max_keep, replace=False) if len(keep_idx) > max_keep else keep_idx
    selected = np.concatenate([change_idx, sampled_keep])
    rng.shuffle(selected)

    X_bal = X_all[selected]
    y_bal = y_all[selected]
    w_bal = w_all[selected]

    # Cap total training samples to keep CPU training snappy (~1-2s)
    if len(X_bal) > 80000:
        X_bal = X_bal[:80000]
        y_bal = y_bal[:80000]
        w_bal = w_bal[:80000]

    # Train/validation split for real generalization metrics
    unique_classes, class_counts = np.unique(y_bal, return_counts=True)
    can_stratify = len(unique_classes) > 1 and int(class_counts.min()) >= 2

    X_train, X_val, y_train, y_val, w_train, _ = train_test_split(
        X_bal,
        y_bal,
        w_bal,
        test_size=0.2,
        random_state=42,
        stratify=y_bal if can_stratify else None,
    )

    clf = HistGradientBoostingClassifier(
        max_iter=120,
        max_depth=8,
        learning_rate=0.08,
        min_samples_leaf=15,
        random_state=42,
    )
    clf.fit(X_train, y_train, sample_weight=w_train)

    y_pred = clf.predict(X_val)
    val_acc = float(accuracy_score(y_val, y_pred))
    val_f1 = float(f1_score(y_val, y_pred, average="macro", zero_division=0))

    prev_meta = _load_meta()
    next_version = int(prev_meta.get("model_version", 0)) + 1
    duration_ms = int((time.perf_counter() - t0) * 1000)

    meta = {
        "trained": True,
        "model_version": next_version,
        "validation_accuracy": round(val_acc * 100.0, 2),
        "validation_f1": round(val_f1 * 100.0, 2),
        "user_pairs_count": used_user_pairs,
        "library_sprites_count": used_library_sprites,
        "total_patches": int(len(X_bal)),
        "trained_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "train_duration_ms": duration_ms,
        "algorithm": "HistGradientBoostingClassifier (3x3 Patch, 18 features)",
    }

    os.makedirs(DATA_DIR, exist_ok=True)
    joblib.dump(clf, ML_MODEL_FILE)
    with open(ML_META_FILE, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    _cached_model = clf
    _cached_meta = meta
    logger.info(
        f"Local ML Auto-Polish v{next_version} trained in {duration_ms}ms "
        f"(patches={len(X_bal)}, acc={meta['validation_accuracy']}%, f1={meta['validation_f1']}%)"
    )
    return meta


# --- Inference (Auto-Polish Preview & Execution) ---

def preview_auto_polish(
    grid: List[List[int]],
    palette: Optional[List[Dict[str, Any]]] = None,
    confidence: float = 0.72,
    enable_erase: bool = True,
    enable_snap: bool = True,
    enable_outline: bool = False,
) -> Dict[str, Any]:
    """Run trained local ML model and return both the polished grid and per-pixel change proposals."""
    clf = _load_model()
    if clf is None:
        # Auto-train on first polish if model hasn't been built yet
        train_polish_model()
        clf = _load_model()
        if clf is None:
            raise RuntimeError("MLモデルの初期化に失敗しました。")

    arr = np.array(grid, dtype=np.int32)
    h, w = arr.shape
    feats, majority_4, lut = extract_patch_features(arr, palette)

    probs = clf.predict_proba(feats)  # (H*W, n_classes)
    classes = list(clf.classes_)

    best_col = np.argmax(probs, axis=1)
    best_prob = probs[np.arange(len(feats)), best_col]
    pred_labels = np.array([classes[i] for i in best_col], dtype=np.int32).reshape(h, w)
    conf_map = best_prob.reshape(h, w)

    out = arr.copy()
    outline_color = _find_darkest_outline_index(arr, lut)

    # Precompute 4-neighbor opacity for safe outline guard
    pad_op = np.pad((arr > 0).astype(np.int32), 1, mode="constant", constant_values=0)
    nbr_op_4 = pad_op[:-2, 1:-1] + pad_op[2:, 1:-1] + pad_op[1:-1, :-2] + pad_op[1:-1, 2:]

    erased_count = 0
    snapped_count = 0
    outlined_count = 0
    changes: List[Dict[str, Any]] = []

    for y in range(h):
        for x in range(w):
            lbl = int(pred_labels[y, x])
            prob = float(conf_map[y, x])
            if lbl == CLASS_KEEP or prob < confidence:
                continue

            cur_col = int(arr[y, x])
            if lbl == CLASS_ERASE and enable_erase and cur_col > 0:
                out[y, x] = 0
                erased_count += 1
                changes.append({
                    "x": x,
                    "y": y,
                    "action": "erase",
                    "from_color": cur_col,
                    "to_color": 0,
                    "confidence": round(prob, 3),
                })
            elif lbl == CLASS_SNAP_MAJORITY and enable_snap and cur_col > 0:
                maj = int(majority_4[y, x])
                if maj > 0 and maj != cur_col:
                    out[y, x] = maj
                    snapped_count += 1
                    changes.append({
                        "x": x,
                        "y": y,
                        "action": "snap",
                        "from_color": cur_col,
                        "to_color": maj,
                        "confidence": round(prob, 3),
                    })
            elif lbl == CLASS_OUTLINE and enable_outline and cur_col == 0 and nbr_op_4[y, x] >= 1:
                out[y, x] = outline_color
                outlined_count += 1
                changes.append({
                    "x": x,
                    "y": y,
                    "action": "outline",
                    "from_color": 0,
                    "to_color": outline_color,
                    "confidence": round(prob, 3),
                })

    meta = get_ml_status()
    return {
        "grid": out.tolist(),
        "changes": changes,
        "erased_count": erased_count,
        "snapped_count": snapped_count,
        "outlined_count": outlined_count,
        "total_changed": erased_count + snapped_count + outlined_count,
        "model_version": meta.get("model_version", 1),
    }


def apply_auto_polish(
    grid: List[List[int]],
    palette: Optional[List[Dict[str, Any]]] = None,
    confidence: float = 0.72,
    enable_erase: bool = True,
    enable_snap: bool = True,
    enable_outline: bool = False,
) -> Dict[str, Any]:
    """Run trained local ML model over the grid to clean stray dots, smooth smudges, or tighten outlines."""
    res = preview_auto_polish(
        grid=grid,
        palette=palette,
        confidence=confidence,
        enable_erase=enable_erase,
        enable_snap=enable_snap,
        enable_outline=enable_outline,
    )
    return {k: v for k, v in res.items() if k != "changes"}
