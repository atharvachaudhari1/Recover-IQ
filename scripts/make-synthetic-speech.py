"""Create short fictional Hindi and Marathi speech fixtures using eSpeak NG."""

import argparse
import ctypes as c
import wave
from pathlib import Path

import espeakng_loader

UTTERANCES = {
    "hi": "नमस्ते। मैं शुक्रवार को भुगतान के बारे में बात करना चाहता हूँ।",
    "mr": "नमस्कार. मला मदत हवी आहे. मी उद्या पैसे भरेन.",
}


def generate(directory: Path):
    engine = espeakng_loader.load_library()
    data_parent = str(Path(espeakng_loader.get_data_path()).parent).encode("utf-8")
    sample_rate = engine.espeak_Initialize(2, 0, c.c_char_p(data_parent), 0)
    if sample_rate <= 0:
        raise RuntimeError("eSpeak could not load its local data.")
    callback_type = c.CFUNCTYPE(c.c_int, c.POINTER(c.c_short), c.c_int, c.c_void_p)
    frames = []

    @callback_type
    def read_audio(buffer, samples, _events):
        if buffer and samples > 0:
            frames.append(c.string_at(buffer, samples * 2))
        return 0

    engine.espeak_SetSynthCallback(read_audio)
    engine.espeak_SetParameter(1, 135, 0)
    directory.mkdir(parents=True, exist_ok=True)
    try:
        for language, text in UTTERANCES.items():
            frames.clear()
            if engine.espeak_SetVoiceByName(language.encode()) != 0:
                raise RuntimeError(f"Voice unavailable for {language}.")
            encoded = text.encode()
            engine.espeak_Synth.argtypes = [
                c.c_void_p, c.c_size_t, c.c_uint, c.c_int, c.c_uint, c.c_uint,
                c.POINTER(c.c_uint), c.c_void_p
            ]
            if engine.espeak_Synth(encoded, len(encoded) + 1, 0, 0, 0, 1, None, None) != 0:
                raise RuntimeError(f"Synthesis failed for {language}.")
            engine.espeak_Synchronize()
            with wave.open(str(directory / f"{language}.wav"), "wb") as audio:
                audio.setnchannels(1)
                audio.setsampwidth(2)
                audio.setframerate(sample_rate)
                audio.writeframes(b"".join(frames))
    finally:
        engine.espeak_Terminate()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    generate(parser.parse_args().directory)
