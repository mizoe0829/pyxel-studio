import io
import json
import zipfile
from PIL import Image
from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import SpriteData
from app.services.pyxres_exporter import (
    generate_pyxel_resource_zip,
    generate_animated_gif,
)
from app.services.storage_service import _format_compact_json

client = TestClient(app)


def test_health_and_palette_endpoints():
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "local_ml_trained" in body

    pal = client.get("/api/palette")
    assert pal.status_code == 200
    assert len(pal.json()) == 16


def test_sprite_and_sound_generation_endpoints():
    sp_res = client.post(
        "/api/sprite/generate",
        json={
            "archetype": "character",
            "theme": "classic",
            "size": 16,
            "seed": 42,
            "model_mode": "offline",
            "symmetry": True,
            "density": 0.65,
            "generate_animation": True,
        },
    )
    assert sp_res.status_code == 200
    sp = sp_res.json()
    assert sp["width"] == 16
    assert sp["height"] == 16
    assert len(sp["frames"]) == 4
    assert len(sp["frames"][0]) == 16

    snd_res = client.post("/api/sound/generate", json={"preset": "coin"})
    assert snd_res.status_code == 200
    snd = snd_res.json()
    assert "notes" in snd and len(snd["notes"]) > 0


def test_pyxres_and_transparent_gif_exporters():
    frame0 = [[0] * 16 for _ in range(16)]
    frame1 = [[0] * 16 for _ in range(16)]
    for y in range(4, 12):
        for x in range(4, 12):
            frame0[y][x] = 8
            frame1[y][x] = 11

    sprite = SpriteData(name="test_hero", width=16, height=16, frames=[frame0, frame1])
    pyxres_bytes = generate_pyxel_resource_zip(sprite, None)
    assert len(pyxres_bytes) > 0
    with zipfile.ZipFile(io.BytesIO(pyxres_bytes), "r") as zf:
        names = zf.namelist()
        assert any("pyxel_resource" in n for n in names)

    gif_bytes = generate_animated_gif(sprite, scale=4, transparent_bg=True, frame_duration_ms=125)
    assert gif_bytes[:6] in (b"GIF87a", b"GIF89a")
    img = Image.open(io.BytesIO(gif_bytes))
    assert img.size == (64, 64)
    assert getattr(img, "n_frames", 1) == 2


def test_compact_json_serializer_valid_and_compact():
    grid = [[i % 16 for i in range(16)] for _ in range(16)]
    sample = {
        "sprites": [{"id": "s1", "name": "Hero", "size": 16, "frames": [grid], "palette": []}],
        "sounds": [{"id": "a1", "name": "Coin", "notes": "c3e3"}],
    }
    text = _format_compact_json(sample)
    parsed = json.loads(text)
    assert parsed["sprites"][0]["frames"][0] == grid
    # Each 16-element pixel row stays on a single line
    assert len(text.splitlines()) < 40


def test_library_sprite_tags_and_pinning(tmp_path, monkeypatch):
    from app.services import storage_service

    monkeypatch.setattr(storage_service, "DATA_DIR", str(tmp_path))
    monkeypatch.setattr(storage_service, "LIBRARY_FILE", str(tmp_path / "library.json"))

    grid = [[0] * 8 for _ in range(8)]
    grid[3][3] = 8

    # Create sprite
    res = client.post(
        "/api/library/sprites",
        json={"name": "Sakura", "size": 8, "frames": [grid]},
    )
    assert res.status_code == 200
    saved = res.json()
    item_id = saved["id"]
    assert saved["tags"] == []
    assert saved["pinned"] is False

    # Update tags (with duplicates/whitespace) & pin
    patch_res = client.patch(
        f"/api/library/sprites/{item_id}",
        json={"tags": [" ゾンビ ", "アイドル", "ゾンビ", ""], "pinned": True},
    )
    assert patch_res.status_code == 200
    updated = patch_res.json()
    assert updated["tags"] == ["ゾンビ", "アイドル"]
    assert updated["pinned"] is True

    # Overwrite pixel data should preserve existing tags & pinned state
    overwrite_res = client.post(
        "/api/library/sprites",
        json={"id": item_id, "name": "Sakura", "size": 8, "frames": [grid]},
    )
    assert overwrite_res.status_code == 200
    overwritten = overwrite_res.json()
    assert overwritten["tags"] == ["ゾンビ", "アイドル"]
    assert overwritten["pinned"] is True
