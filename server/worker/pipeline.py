"""The full processing job for one uploaded song.

Input: the uploaded file. Output: files in the same folder.
This module has no web code, so it can move to a cloud GPU (Modal, RunPod) later.
"""

import json
from collections.abc import Callable
from pathlib import Path

from . import audio, pitch, separate


def process(folder: Path, original: Path, on_status: Callable[[str], None]) -> None:
    on_status("converting")
    mix = folder / "mix.wav"
    audio.to_wav(original, mix)

    on_status("separating")
    separate.separate(mix, folder / "vocals.wav", folder / "instrumental.wav")

    on_status("analyzing")
    analyze(folder)


def analyze(folder: Path) -> None:
    """Draw the pitch curve from the separated vocals. Run it again after the pitch analysis changes."""
    curve = pitch.analyze_file(folder / "vocals.wav")
    tmp = folder / "pitch.json.tmp"
    tmp.write_text(json.dumps(curve, separators=(",", ":")))
    tmp.replace(folder / "pitch.json")
