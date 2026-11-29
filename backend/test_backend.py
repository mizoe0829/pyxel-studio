import zipfile
import io
from app.models.schemas import SpriteGenerateRequest, SoundGenerateRequest, PyxresExportRequest, ExportPngRequest, ExportWavRequest
from app.services.sprite_generator import generate_sprite
from app.services.sound_generator import generate_sound, synthesize_wav_bytes
from app.services.pyxres_exporter import (
    generate_pyxel_resource_zip,
    generate_png_spritesheet,
    generate_animated_gif,
    generate_python_runner_script
)

def test_all():
    print("[1/6] Testing Sprite Generation across ALL archetypes & sizes...")
    for arch in ["character", "monster", "item", "tile"]:
        for sz in [8, 16]:
            for prompt_val in [None, "cyclops monster", "cyber warrior"]:
                req = SpriteGenerateRequest(
                    size=sz,
                    archetype=arch,
                    theme="classic",
                    prompt=prompt_val,
                    symmetry=0.9,
                    generate_animation=True,
                    seed=42
                )
                sp = generate_sprite(req)
                assert len(sp.frames) == 4
                assert len(sp.frames[0]) == sz
    print("  -> ALL archetypes (character, monster, item, tile) passed in 8x8 & 16x16!")

    sprite = generate_sprite(SpriteGenerateRequest(size=16, archetype="character", theme="fire", seed=42))

    print("[2/6] Testing Sound Generation...")
    sound_req = SoundGenerateRequest(preset="jump", seed=123)
    sound = generate_sound(sound_req)
    assert sound.notes != ""
    assert "pyxel.sound(0).set" in sound.pyxel_code
    print("  -> Sound generated successfully:", sound.notes, "Speed:", sound.speed)

    print("[3/6] Testing WAV Audio Synthesis...")
    wav_bytes = synthesize_wav_bytes(sound)
    assert len(wav_bytes) > 44, "WAV bytes too short"
    assert wav_bytes[:4] == b"RIFF", "Invalid WAV header"
    assert wav_bytes[8:12] == b"WAVE", "Invalid WAVE format"
    print(f"  -> Synthesized WAV audio: {len(wav_bytes)} bytes")

    print("[4/6] Testing PNG Spritesheet Export...")
    png_bytes = generate_png_spritesheet(sprite, scale=4, transparent_bg=True)
    assert png_bytes[:8] == b"\x89PNG\r\n\x1a\n", "Invalid PNG header"
    print(f"  -> Generated PNG spritesheet: {len(png_bytes)} bytes")

    print("[5/6] Testing Animated GIF Export...")
    gif_bytes = generate_animated_gif(sprite, scale=8)
    assert gif_bytes[:3] == b"GIF", "Invalid GIF header"
    print(f"  -> Generated Animated GIF: {len(gif_bytes)} bytes")

    print("[6/7] Testing Pyxel .pyxres Zip Packaging & Python Runner...")
    zip_bytes = generate_pyxel_resource_zip(sprite, sound)
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        namelist = zf.namelist()
        assert "pyxel_resource/version" in namelist
        assert "pyxel_resource/image0" in namelist
        assert "pyxel_resource/sound0" in namelist
    print(f"  -> Valid .pyxres zip package: {len(zip_bytes)} bytes, contents: {namelist}")

    runner_code = generate_python_runner_script(sprite, sound)
    assert "import pyxel" in runner_code
    assert "pyxel.blt" in runner_code
    print("  -> Generated runnable Python script successfully")

    print("[7/7] Testing Storage Library (Save, List, Delete)...")
    from app.services.storage_service import save_sprite_to_library, get_saved_sprites, delete_sprite_from_library
    saved_sp = save_sprite_to_library({"name": "test_knight", "archetype": "character", "theme": "fire", "frames": sprite.frames})
    assert saved_sp["id"] is not None
    sp_list = get_saved_sprites()
    assert any(s["id"] == saved_sp["id"] for s in sp_list)
    assert delete_sprite_from_library(saved_sp["id"]) is True
    print("  -> Storage library operations verified successfully")

    print("\nALL BACKEND UNIT TESTS PASSED!")

if __name__ == "__main__":
    test_all()
