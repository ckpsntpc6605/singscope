"""SingScope local API. Run: uvicorn main:app --reload --port 8000"""

import shutil
import threading
import time
import uuid
from pathlib import Path
from typing import Literal

from fastapi import BackgroundTasks, FastAPI, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

import storage
from worker import pipeline, transpose

ALLOWED_SUFFIXES = {".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"}
MAX_SEMITONES = 12

app = FastAPI(title="SingScope")

# One song at a time: Demucs uses a lot of memory.
_process_lock = threading.Lock()
# One lock per transposed file, so two requests do not render the same file twice.
_transpose_locks: dict[Path, threading.Lock] = {}
_transpose_locks_guard = threading.Lock()


@app.on_event("startup")
def mark_interrupted_jobs() -> None:
    for meta in storage.list_metas():
        if meta["status"] not in ("ready", "error"):
            storage.update_meta(meta["id"], status="error", error="伺服器在處理途中重新啟動，請重新上傳。")


def _run_pipeline(song_id: str, original: Path) -> None:
    with _process_lock:
        try:
            pipeline.process(
                storage.song_dir(song_id),
                original,
                on_status=lambda status: storage.update_meta(song_id, status=status),
            )
            storage.update_meta(song_id, status="ready")
        except Exception as exc:  # noqa: BLE001 - report every failure to the user
            detail = getattr(exc, "stderr", b"") or b""
            if isinstance(detail, bytes):
                detail = detail.decode(errors="replace")
            storage.update_meta(song_id, status="error", error=f"{exc}\n{detail[-500:]}".strip())


def _get_meta(song_id: str) -> dict:
    try:
        return storage.read_meta(song_id)
    except storage.SongNotFound:
        raise HTTPException(404, "找不到這首歌")


@app.post("/songs", status_code=201)
def upload_song(file: UploadFile, background: BackgroundTasks) -> dict:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_SUFFIXES:
        raise HTTPException(400, f"不支援的格式：{suffix or '無副檔名'}。可用：{', '.join(sorted(ALLOWED_SUFFIXES))}")

    song_id = uuid.uuid4().hex
    folder = storage.create_song_dir(song_id)
    original = folder / f"original{suffix}"
    with original.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    now = time.time()
    meta = {"id": song_id, "filename": file.filename, "status": "queued", "error": None,
            "createdAt": now, "updatedAt": now}
    storage.write_meta(song_id, meta)
    background.add_task(_run_pipeline, song_id, original)
    return meta


@app.get("/songs")
def list_songs() -> list[dict]:
    return storage.list_metas()


@app.get("/songs/{song_id}")
def get_song(song_id: str) -> dict:
    return _get_meta(song_id)


@app.get("/songs/{song_id}/pitch")
def get_pitch(song_id: str) -> FileResponse:
    if _get_meta(song_id)["status"] != "ready":
        raise HTTPException(409, "這首歌還在處理中")
    return FileResponse(storage.song_dir(song_id) / "pitch.json", media_type="application/json")


@app.get("/songs/{song_id}/audio")
def get_audio(
    song_id: str,
    track: Literal["mix", "instrumental", "vocals"] = "mix",
    semitones: int = Query(0, ge=-MAX_SEMITONES, le=MAX_SEMITONES),
) -> FileResponse:
    if _get_meta(song_id)["status"] != "ready":
        raise HTTPException(409, "這首歌還在處理中")

    folder = storage.song_dir(song_id)
    source = folder / f"{track}.wav"
    if semitones == 0:
        return FileResponse(source, media_type="audio/wav")

    shifted = folder / f"{track}_shift_{semitones:+d}.wav"
    with _transpose_locks_guard:
        lock = _transpose_locks.setdefault(shifted, threading.Lock())
    with lock:
        if not shifted.exists():
            transpose.transpose(source, shifted, semitones)
    return FileResponse(shifted, media_type="audio/wav")
