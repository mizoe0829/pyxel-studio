import os
import json
import numpy as np
import pytest

from app.services import ml_polish_service as ml_svc
from app.services import storage_service as store_svc


@pytest.fixture
def isolated_ml_env(tmp_path, monkeypatch):
    """Isolate ML dataset, model, meta, and library files in a temp directory."""
    data_dir = str(tmp_path / "data")
    os.makedirs(data_dir, exist_ok=True)

    monkeypatch.setattr(store_svc, "DATA_DIR", data_dir)
    monkeypatch.setattr(store_svc, "LIBRARY_FILE", os.path.join(data_dir, "library.json"))
    monkeypatch.setattr(ml_svc, "DATA_DIR", data_dir)
    monkeypatch.setattr(ml_svc, "ML_DATASET_FILE", os.path.join(data_dir, "ml_dataset.json"))
    monkeypatch.setattr(ml_svc, "ML_FEEDBACK_FILE", os.path.join(data_dir, "ml_feedback.json"))
    monkeypatch.setattr(ml_svc, "ML_MODEL_FILE", os.path.join(data_dir, "polish_model.joblib"))
    monkeypatch.setattr(ml_svc, "ML_META_FILE", os.path.join(data_dir, "ml_meta.json"))
    monkeypatch.setattr(ml_svc, "_cached_model", None)
    monkeypatch.setattr(ml_svc, "_cached_meta", None)

    # Seed one clean 16x16 sprite into isolated library for cold-start bootstrap
    clean_grid = [[0] * 16 for _ in range(16)]
    for y in range(4, 12):
        for x in range(4, 12):
            clean_grid[y][x] = 8 if (5 <= y <= 10 and 5 <= x <= 10) else 1

    store_svc.save_library({
        "sprites": [
            {
                "id": "seed_hero",
                "name": "Seed Hero",
                "size": 16,
                "frames": [clean_grid],
                "palette": [],
            }
        ],
        "sounds": [],
    })
    return data_dir


def test_extract_patch_features_shape_and_values():
    grid = np.zeros((16, 16), dtype=np.int32)
    grid[6:10, 6:10] = 8
    grid[2, 2] = 7  # isolated stray dot

    feats, majority_4, lut = ml_svc.extract_patch_features(grid)

    assert feats.shape == (16 * 16, 18)
    assert feats.dtype == np.float32
    assert majority_4.shape == (16, 16)
    assert lut.shape[1] == 3
    # Center of 4x4 block should have 4 opaque cardinal neighbors
    center_idx = 7 * 16 + 7
    assert feats[center_idx, 0] == 1.0  # is_opaque


def test_record_edit_pair_tracks_diffs_and_skips_identical(isolated_ml_env):
    before = [[0] * 8 for _ in range(8)]
    before[3][3] = 8
    before[0][0] = 7  # stray dot

    # Identical grids should not be recorded
    res_same = ml_svc.record_edit_pair(before, before, sprite_name="same")
    assert res_same["recorded"] is False

    # Edited grid removing stray dot should be recorded
    after = [row[:] for row in before]
    after[0][0] = 0
    res_diff = ml_svc.record_edit_pair(before, after, sprite_name="cleaned")
    assert res_diff["recorded"] is True
    assert res_diff["diff_pixels"] == 1
    assert res_diff["total_pairs"] == 1


def test_train_and_apply_auto_polish(isolated_ml_env):
    meta = ml_svc.train_polish_model()
    assert meta["trained"] is True
    assert meta["model_version"] == 1
    assert meta["total_patches"] > 0
    assert 0.0 <= meta["validation_accuracy"] <= 100.0

    # Grid with solid center + isolated stray dot
    noisy = [[0] * 16 for _ in range(16)]
    for y in range(4, 12):
        for x in range(4, 12):
            noisy[y][x] = 8
    noisy[0][0] = 7  # isolated noise

    res = ml_svc.apply_auto_polish(
        grid=noisy,
        confidence=0.60,
        enable_erase=True,
        enable_snap=True,
        enable_outline=False,
    )
    assert len(res["grid"]) == 16
    assert len(res["grid"][0]) == 16
    assert res["model_version"] == 1
    assert res["total_changed"] == res["erased_count"] + res["snapped_count"] + res["outlined_count"]


def test_preview_and_active_learning_feedback(isolated_ml_env):
    ml_svc.train_polish_model()

    noisy = [[0] * 16 for _ in range(16)]
    for y in range(4, 12):
        for x in range(4, 12):
            noisy[y][x] = 8
    noisy[0][0] = 7

    preview = ml_svc.preview_auto_polish(
        grid=noisy,
        confidence=0.55,
        enable_erase=True,
        enable_snap=True,
        enable_outline=False,
    )
    assert isinstance(preview["changes"], list)
    assert len(preview["changes"]) == preview["total_changed"]

    # Record 3-class Active Learning feedback: reject (KEEP), manual erase (ERASE), manual snap (SNAP)
    fb = ml_svc.record_active_learning_feedback(
        grid=noisy,
        rejected_pixels=[{"x": 0, "y": 0, "action": "erase"}],
        added_erase_pixels=[{"x": 4, "y": 4, "action": "manual_erase"}],
        added_snap_pixels=[{"x": 5, "y": 5, "action": "manual_snap"}],
        sprite_name="hero_fb",
    )
    assert fb["recorded_rejected"] == 1
    assert fb["recorded_added_erase"] == 1
    assert fb["recorded_added_snap"] == 1
    assert fb["total_feedback"] == 3

    # Retraining with feedback should succeed and bump model version
    meta2 = ml_svc.train_polish_model()
    assert meta2["model_version"] == 2
    assert ml_svc.get_ml_status()["feedback_count"] == 3


def test_generate_idle_animation_and_auto_shading():
    from app.services.ml_assist_service import generate_idle_animation, apply_auto_shading

    grid = [[0] * 16 for _ in range(16)]
    for y in range(4, 14):
        for x in range(5, 11):
            grid[y][x] = 8  # Pyxel red

    anim = generate_idle_animation(grid, style="breathe")
    assert len(anim["frames"]) == 4
    assert len(anim["frames"][1]) == 16
    assert anim["frames"][0] != anim["frames"][1]

    bounce = generate_idle_animation(grid, style="bounce")
    assert len(bounce["frames"]) == 4
    assert bounce["frames"][0] != bounce["frames"][1]

    shaded = apply_auto_shading(grid, light_dir="top-left", strength=0.7)
    assert len(shaded["grid"]) == 16
    assert shaded["total_changed"] > 0
    assert shaded["highlighted_count"] > 0
    assert shaded["shaded_count"] > 0
