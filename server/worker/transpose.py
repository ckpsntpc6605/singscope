"""Shift pitch without changing tempo, using the Rubber Band command-line tool."""

import subprocess
from pathlib import Path


def transpose(src: Path, dst: Path, semitones: int) -> None:
    tmp = dst.with_suffix(".part.wav")
    subprocess.run(
        # -3: R3 engine (best quality). --formant: keep voices sounding natural.
        ["rubberband", "-3", "--formant", "-q", "-p", str(semitones), str(src), str(tmp)],
        check=True,
        capture_output=True,
    )
    tmp.replace(dst)
