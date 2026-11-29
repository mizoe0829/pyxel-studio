import os
import io
import asyncio
from fastapi import FastAPI, Response, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from app.core.palette import PYXEL_PALETTE
from app.models.schemas import (
    SpriteGenerateRequest, SpriteData,
    SoundGenerateRequest, SoundData,
    PyxresExportRequest, ExportPngRequest, ExportWavRequest
)
from app.services.sprite_generator import generate_sprite
from app.services.sound_generator import generate_sound, synthesize_wav_bytes
from app.services.prompt_mapper import steer_sprite_request, steer_sound_request
from app.services.pyxres_exporter import (
    generate_pyxel_resource_zip,
    generate_png_spritesheet,
    generate_animated_gif,
    generate_python_runner_script
)

app = FastAPI(
    title="Pyxel Studio API",
    description="Backend procedural generator & asset exporter for Pyxel retro game engine",
    version="1.0.0"
)

# CORS setup for Vite frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health_check():
    from app.core.config import settings
    return {
        "status": "ok",
        "service": "pyxel-studio-api",
        "version": "1.0.0",
        "gemini_active": settings.has_gemini_key,
        "gemini_model": settings.GEMINI_MODEL if settings.has_gemini_key else None
    }

@app.get("/api/config")
def get_config():
    from app.core.config import settings
    return {
        "gemini_active": settings.has_gemini_key,
        "gemini_model": settings.GEMINI_MODEL if settings.has_gemini_key else None
    }

@app.get("/api/palette")
def get_palette():
    """Returns the official Pyxel 16-color palette specifications"""
    return PYXEL_PALETTE

@app.post("/api/sprite/generate", response_model=SpriteData)
async def api_generate_sprite(req: SpriteGenerateRequest):
    """Generates procedural 16-color sprite & walk animation with optional prompt steering"""
    req = steer_sprite_request(req)
    sprite_data = await asyncio.to_thread(generate_sprite, req)
    return sprite_data

@app.post("/api/sound/generate", response_model=SoundData)
def api_generate_sound(req: SoundGenerateRequest):
    """Generates sfxr-style procedural Pyxel PSG sound parameters"""
    req = steer_sound_request(req)
    sound_data = generate_sound(req)
    return sound_data

@app.post("/api/export/pyxres")
def api_export_pyxres(req: PyxresExportRequest):
    """Exports native Pyxel .pyxres binary resource file for direct pyxel.load(...)"""
    zip_bytes = generate_pyxel_resource_zip(req.sprite, req.sound)
    filename = f"{req.project_name}.pyxres"
    return Response(
        content=zip_bytes,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@app.post("/api/export/png")
def api_export_png(req: ExportPngRequest):
    """Exports pixel-perfect upscaled PNG spritesheet or single frame"""
    png_bytes = generate_png_spritesheet(
        sprite=req.sprite,
        scale=req.scale,
        transparent_bg=req.transparent_bg,
        frame_index=req.frame_index
    )
    filename = f"{req.sprite.name}_scale{req.scale}x.png"
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@app.post("/api/export/gif")
def api_export_gif(req: ExportPngRequest):
    """Exports looping animated GIF preview"""
    gif_bytes = generate_animated_gif(
        sprite=req.sprite,
        scale=req.scale,
        transparent_bg=False,
        frame_duration_ms=150
    )
    filename = f"{req.sprite.name}_anim.gif"
    return Response(
        content=gif_bytes,
        media_type="image/gif",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@app.post("/api/export/wav")
def api_export_wav(req: ExportWavRequest):
    """Synthesizes and exports pure retro PSG sound as WAV audio file"""
    wav_bytes = synthesize_wav_bytes(req.sound, req.sample_rate)
    filename = f"{req.sound.name}.wav"
    return Response(
        content=wav_bytes,
        media_type="audio/wav",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

@app.post("/api/export/python")
def api_export_python(req: PyxresExportRequest):
    """Generates standalone Python script ready to run with pyxel run app.py"""
    script_str = generate_python_runner_script(req.sprite, req.sound)
    filename = f"{req.project_name}_main.py"
    return Response(
        content=script_str,
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )

# --- Storage / Library Endpoints ---
from app.services.storage_service import (
    get_saved_sprites, save_sprite_to_library, delete_sprite_from_library,
    get_saved_sounds, save_sound_to_library, delete_sound_from_library
)

@app.get("/api/library/sprites")
def api_get_saved_sprites():
    return get_saved_sprites()

@app.post("/api/library/sprites")
def api_save_sprite(payload: dict):
    return save_sprite_to_library(payload)

@app.delete("/api/library/sprites/{item_id}")
def api_delete_sprite(item_id: str):
    success = delete_sprite_from_library(item_id)
    return {"status": "ok" if success else "not_found"}

@app.get("/api/library/sounds")
def api_get_saved_sounds():
    return get_saved_sounds()

@app.post("/api/library/sounds")
def api_save_sound(payload: dict):
    return save_sound_to_library(payload)

@app.delete("/api/library/sounds/{item_id}")
def api_delete_sound(item_id: str):
    success = delete_sound_from_library(item_id)
    return {"status": "ok" if success else "not_found"}

# Static file serving for compiled production frontend
frontend_dist_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "frontend", "dist"))

if os.path.exists(frontend_dist_dir):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dist_dir, "assets")), name="assets")

    @app.get("/{full_path:path}")
    def serve_frontend_spa(full_path: str):
        file_path = os.path.join(frontend_dist_dir, full_path)
        if full_path and os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(frontend_dist_dir, "index.html"))
