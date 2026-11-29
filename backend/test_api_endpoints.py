import sys
from fastapi.testclient import TestClient
from app.main import app

def test_all():
    client = TestClient(app)

    print("[1] Testing /api/health...")
    res = client.get("/api/health")
    assert res.status_code == 200, res.text
    print("  -> Status 200 OK:", res.json())

    print("[2] Testing /api/palette...")
    res = client.get("/api/palette")
    assert res.status_code == 200, res.text
    palette = res.json()
    assert len(palette) == 16, f"Expected 16 colors, got {len(palette)}"
    print(f"  -> Returned {len(palette)} Pyxel colors")

    print("[3] Testing /api/sprite/generate (character, cyber)...")
    payload = {
        "archetype": "character",
        "theme": "cyber",
        "size": 16,
        "prompt": "cyberpunk ninja warrior",
        "symmetry": 0.9,
        "density": 0.6,
        "has_outline": True,
        "generate_animation": True
    }
    res = client.post("/api/sprite/generate", json=payload)
    assert res.status_code == 200, res.text
    sprite_data = res.json()
    assert len(sprite_data["frames"]) == 4
    print(f"  -> Generated sprite '{sprite_data['name']}' with 4 frames")

    print("[4] Testing /api/sound/generate (coin)...")
    res = client.post("/api/sound/generate", json={"preset": "coin"})
    assert res.status_code == 200, res.text
    sound_data = res.json()
    assert "notes" in sound_data and "tones" in sound_data
    print(f"  -> Generated sound '{sound_data['name']}' notes: {sound_data['notes']}")

    print("[5] Testing /api/export/pyxres...")
    res = client.post("/api/export/pyxres", json={
        "sprite": sprite_data,
        "sound": sound_data,
        "project_name": "test_bundle"
    })
    assert res.status_code == 200, res.text
    assert len(res.content) > 500
    print(f"  -> Exported .pyxres zip ({len(res.content)} bytes)")

    print("[6] Testing /api/export/png...")
    res = client.post("/api/export/png", json={
        "sprite": sprite_data,
        "scale": 4,
        "transparent_bg": True,
        "frame_index": None
    })
    assert res.status_code == 200, res.text
    assert res.content[:8] == b"\x89PNG\r\n\x1a\n"
    print(f"  -> Exported PNG spritesheet ({len(res.content)} bytes)")

    print("[7] Testing /api/export/gif...")
    res = client.post("/api/export/gif", json={
        "sprite": sprite_data,
        "scale": 4,
        "transparent_bg": False,
        "frame_index": None
    })
    assert res.status_code == 200, res.text
    assert res.content[:3] == b"GIF"
    print(f"  -> Exported Animated GIF ({len(res.content)} bytes)")

    print("[8] Testing /api/export/wav...")
    res = client.post("/api/export/wav", json={
        "sound": sound_data,
        "sample_rate": 44100
    })
    assert res.status_code == 200, res.text
    assert res.content[:4] == b"RIFF"
    print(f"  -> Exported 16-bit WAV ({len(res.content)} bytes)")

    print("[9] Testing SPA Frontend Serving (GET /)...")
    res = client.get("/")
    assert res.status_code == 200, res.text
    assert "Pyxel Studio" in res.text
    print("  -> SPA index.html served successfully!")

    print("\nALL END-TO-END TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    test_all()
