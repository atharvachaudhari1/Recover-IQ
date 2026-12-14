"""Transcribe bounded demo audio on CPU using preloaded, local model files."""

import argparse
import json
from pathlib import Path

import av
import numpy
from faster_whisper import WhisperModel


def decode_bounded(recording: Path):
    frames, length = [], 0
    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    with av.open(str(recording), mode="r") as container:
        for frame in container.decode(audio=0):
            for batch in resampler.resample(frame):
                length += batch.samples
                if length > 60 * 16000:
                    raise ValueError("Audio must be at most 60 seconds after decoding.")
                frames.append(batch.to_ndarray().ravel())
    if not frames:
        raise ValueError("No audio was decoded.")
    return numpy.concatenate(frames).astype("float32") / 32768


def transcribe(model_path: Path, recording: Path, language: str):
    if not (model_path / "model.bin").is_file():
        raise ValueError("Local model files are missing.")
    if not recording.is_file() or not 1 <= recording.stat().st_size <= 5_000_000:
        raise ValueError("Audio must be at most 5 MB.")
    samples = decode_bounded(recording)
    engine = WhisperModel(
        str(model_path), device="cpu", compute_type="int8", local_files_only=True, cpu_threads=4
    )
    segments, details = engine.transcribe(
        samples, language=None if language == "auto" else language, beam_size=3,
        task="transcribe", condition_on_previous_text=False
    )
    result = list(segments)
    text = " ".join(segment.text.strip() for segment in result).strip()
    expected_script = language not in ("hi", "mr") or any("\u0900" <= char <= "\u097f" for char in text)
    return {
        "mode": "local_faster_whisper",
        "language": details.language,
        "text": text if expected_script else "",
        "script_matches": expected_script,
        "needs_review": True,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--audio", type=Path, required=True)
    parser.add_argument("--language", choices=("auto", "en", "hi", "mr"), default="auto")
    args = parser.parse_args()
    print(json.dumps(transcribe(args.model, args.audio, args.language), ensure_ascii=True))
