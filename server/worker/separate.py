"""Split a song into vocals and instrumental with Demucs (htdemucs model)."""

import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import torch

MODEL = "htdemucs"


def _device() -> str:
    if forced := os.environ.get("SINGSCOPE_DEVICE"):
        return forced
    if torch.cuda.is_available():
        return "cuda"
    # Apple MPS is not used: htdemucs fails there (conv1d output too large).
    return "cpu"


def separate(mix_wav: Path, vocals_out: Path, instrumental_out: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        # A subprocess frees all model memory when it exits.
        subprocess.run(
            [sys.executable, "-m", "demucs", "--two-stems=vocals", "-n", MODEL,
             "-d", _device(), "-o", tmp, str(mix_wav)],
            check=True,
            capture_output=True,
        )
        stem_dir = Path(tmp) / MODEL / mix_wav.stem
        shutil.move(stem_dir / "vocals.wav", vocals_out)
        shutil.move(stem_dir / "no_vocals.wav", instrumental_out)
