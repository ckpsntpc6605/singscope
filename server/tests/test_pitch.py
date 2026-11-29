import shutil
import sys
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from worker import pitch, transpose  # noqa: E402

RATE = 44100


def sine(hz: float, seconds: float = 2.0) -> np.ndarray:
    t = np.arange(int(RATE * seconds)) / RATE
    return (0.5 * np.sin(2 * np.pi * hz * t)).astype(np.float32)


def median_midi(curve: dict) -> float:
    voiced = [m for m in curve["midi"] if m is not None]
    assert len(voiced) > len(curve["midi"]) * 0.8, "大部分的音框都應該被判定為有聲"
    return float(np.median(voiced))


def test_a4_sine_is_midi_69():
    curve = pitch.analyze(sine(440.0), RATE)
    # 5 cents = 0.05 semitone
    assert abs(median_midi(curve) - 69) < 0.05


def test_silence_has_no_pitch():
    curve = pitch.analyze(np.zeros(RATE, dtype=np.float32), RATE)
    assert all(m is None for m in curve["midi"])


@pytest.mark.skipif(shutil.which("rubberband") is None, reason="需要先 brew install rubberband")
def test_transpose_up_two_semitones(tmp_path):
    src = tmp_path / "a4.wav"
    dst = tmp_path / "b4.wav"
    sf.write(src, sine(440.0, 3.0), RATE)

    transpose.transpose(src, dst, 2)

    shifted, rate = sf.read(dst, dtype="float32", always_2d=True)
    assert abs(len(shifted) - RATE * 3.0) < RATE * 0.05, "變調不應該改變長度（速度）"
    assert abs(median_midi(pitch.analyze(shifted.mean(axis=1), rate)) - 71) < 0.1
