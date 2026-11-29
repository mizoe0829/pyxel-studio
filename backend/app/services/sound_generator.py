import math
import random
import struct
import io
import wave
from typing import Dict, List, Tuple
from app.models.schemas import SoundGenerateRequest, SoundData

# Note names to MIDI note numbers (c0 = 12, c2 = 36, a4 = 69, etc.)
NOTE_OFFSETS = {
    "c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11
}

def parse_note_to_freq(note_str: str) -> float:
    """Converts Pyxel note like 'c2', 'f#3', 'eb1' to frequency in Hz"""
    note_str = note_str.strip().lower()
    if not note_str:
        return 0.0

    letter = note_str[0]
    if letter not in NOTE_OFFSETS:
        return 0.0

    semitone = NOTE_OFFSETS[letter]
    idx = 1
    if len(note_str) > idx and note_str[idx] == '#':
        semitone += 1
        idx += 1
    elif len(note_str) > idx and note_str[idx] == 'b':
        semitone -= 1
        idx += 1

    octave = 2 # default octave
    if len(note_str) > idx and note_str[idx].isdigit():
        octave = int(note_str[idx])

    midi_num = 12 + octave * 12 + semitone
    # A4 = 69 = 440Hz
    freq = 440.0 * (2.0 ** ((midi_num - 69) / 12.0))
    return freq

def parse_pyxel_mml(notes_str: str) -> List[str]:
    """Splits compacted note string like 'c2e2g2c3' or space-separated into note list"""
    notes_str = notes_str.strip().lower()
    if ' ' in notes_str:
        return [n for n in notes_str.split() if n]

    # Compacted parser
    notes = []
    i = 0
    while i < len(notes_str):
        if notes_str[i] in NOTE_OFFSETS or notes_str[i] == 'r':
            curr = notes_str[i]
            i += 1
            if i < len(notes_str) and notes_str[i] in ['#', 'b']:
                curr += notes_str[i]
                i += 1
            if i < len(notes_str) and notes_str[i].isdigit():
                curr += notes_str[i]
                i += 1
            notes.append(curr)
        else:
            i += 1
    return notes

def generate_sound_parameters(preset: str, rng: random.Random) -> Tuple[str, str, str, str, int]:
    """Generates Pyxel Sound (notes, tones, volumes, effects, speed) for a preset"""
    preset = preset.lower()

    if preset == "jump":
        # Upward pitch sweep
        base_oct = rng.choice([1, 2])
        notes_list = [f"f{base_oct}", f"a{base_oct}", f"c{base_oct+1}", f"f{base_oct+1}", f"a{base_oct+1}"]
        tones = "s" * len(notes_list) # square wave
        volumes = "76542"
        effects = "s" * len(notes_list) # slide effect
        speed = rng.randint(2, 4)

    elif preset == "laser":
        # Fast downward pitch sweep
        octave = rng.choice([3, 4])
        notes_list = [f"c{octave}", f"a{octave-1}", f"f{octave-1}", f"d{octave-1}", f"b{octave-2}", f"g{octave-2}"]
        tones = "s" * len(notes_list)
        volumes = "776531"
        effects = "f" * len(notes_list) # fade out
        speed = rng.randint(1, 3)

    elif preset == "explosion":
        # Low rumble with noise
        notes_list = ["f1", "d1", "b0", "g0", "e0", "c0"]
        tones = "n" * len(notes_list) # noise
        volumes = "77654321"[:len(notes_list)]
        effects = "f" * len(notes_list)
        speed = rng.randint(4, 6)

    elif preset == "coin":
        # Bright 2-note bell / chime
        root = rng.choice(["b2", "a2", "g2"])
        target = f"{root[0]}3"
        notes_list = [root, target]
        tones = "s" if rng.random() < 0.5 else "t"
        volumes = "75"
        effects = "nn"
        speed = rng.randint(5, 7)

    elif preset == "powerup":
        # Melodic ascending fanfare
        octave = rng.choice([2, 3])
        notes_list = [f"c{octave}", f"e{octave}", f"g{octave}", f"c{octave+1}", f"e{octave+1}", f"g{octave+1}"]
        tones = "s" * len(notes_list)
        volumes = "566777"
        effects = "nnsnvf"[:len(notes_list)]
        speed = rng.randint(3, 5)

    elif preset == "hit":
        # Percussive thump with noise transition
        notes_list = ["g2", "e2", "c2", "a1"]
        tones = "nsss"
        volumes = "7642"
        effects = "ffff"
        speed = rng.randint(2, 4)

    elif preset == "blip":
        # Single crisp pop
        notes_list = [rng.choice(["c3", "e3", "g3", "b3"])]
        tones = "t" # triangle wave
        volumes = "63"
        effects = "n"
        speed = 2

    else: # random
        scale = ["c2", "d2", "e2", "g2", "a2", "c3", "d3", "e3", "g3", "a3"]
        length = rng.randint(3, 6)
        notes_list = [rng.choice(scale) for _ in range(length)]
        tones = "".join(rng.choice(["s", "t", "n"]) for _ in range(length))
        volumes = "".join(str(rng.randint(3, 7)) for _ in range(length))
        effects = "".join(rng.choice(["n", "s", "v", "f"]) for _ in range(length))
        speed = rng.randint(3, 8)

    notes = " ".join(notes_list)
    return notes, tones, volumes, effects, speed

def generate_sound(req: SoundGenerateRequest) -> SoundData:
    rng = random.Random(req.seed if req.seed is not None else random.randint(0, 9999999))
    notes, tones, volumes, effects, speed = generate_sound_parameters(req.preset, rng)

    if req.speed is not None:
        speed = req.speed

    # Format Python Pyxel sound code
    pyxel_code = (
        f"# Pyxel Sound: {req.preset.upper()}\n"
        f"pyxel.sound(0).set(\n"
        f"    notes='{notes}',\n"
        f"    tones='{tones}',\n"
        f"    volumes='{volumes}',\n"
        f"    effects='{effects}',\n"
        f"    speed={speed}\n"
        f")\n"
        f"# To play: pyxel.play(0, 0)\n"
    )

    return SoundData(
        name=f"sfx_{req.preset}",
        notes=notes,
        tones=tones,
        volumes=volumes,
        effects=effects,
        speed=speed,
        pyxel_code=pyxel_code
    )

def synthesize_wav_bytes(sound: SoundData, sample_rate: int = 44100) -> bytes:
    """Synthesizes high-fidelity 16-bit PCM WAV audio from Pyxel sound parameters"""
    parsed_notes = parse_pyxel_mml(sound.notes)
    num_notes = len(parsed_notes)
    if num_notes == 0:
        return b""

    # Speed in Pyxel is roughly duration in 120Hz ticks.
    # Standard Pyxel tick is ~1/120 sec. Duration per note = speed / 120.0 seconds.
    note_duration = max(0.02, sound.speed / 120.0)
    samples_per_note = int(sample_rate * note_duration)

    tones = sound.tones
    volumes = sound.volumes
    effects = sound.effects

    total_samples = samples_per_note * num_notes
    audio_samples = []

    phase = 0.0
    noise_val = 0.0

    for note_idx, note_str in enumerate(parsed_notes):
        freq = parse_note_to_freq(note_str)
        tone_char = tones[note_idx % len(tones)].lower() if tones else 's'
        vol_char = volumes[note_idx % len(volumes)] if volumes else '7'
        effect_char = effects[note_idx % len(effects)].lower() if effects else 'n'

        vol_int = int(vol_char) if vol_char.isdigit() else 7
        amplitude = (vol_int / 7.0) * 0.75

        # Check for Slide effect
        next_freq = freq
        if effect_char == 's' and note_idx + 1 < num_notes:
            next_freq = parse_note_to_freq(parsed_notes[note_idx + 1])

        for s_idx in range(samples_per_note):
            t_ratio = s_idx / float(samples_per_note)

            # Slide pitch sweep
            cur_freq = freq + (next_freq - freq) * t_ratio if effect_char == 's' else freq

            # Vibrato pitch modulation
            if effect_char == 'v':
                cur_freq += math.sin(t_ratio * 40.0) * (cur_freq * 0.05)

            # Fade-out amplitude envelope
            cur_amp = amplitude
            if effect_char == 'f':
                cur_amp *= (1.0 - t_ratio)
            # Default slight attack & decay to eliminate pop
            if s_idx < 100:
                cur_amp *= (s_idx / 100.0)
            elif s_idx > samples_per_note - 200:
                cur_amp *= ((samples_per_note - s_idx) / 200.0)

            # Waveform synthesis
            if cur_freq <= 0.0:
                sample_val = 0.0
            elif tone_char == 's': # Square wave
                phase += cur_freq / sample_rate
                phase %= 1.0
                sample_val = cur_amp if phase < 0.5 else -cur_amp
            elif tone_char == 't': # Triangle wave
                phase += cur_freq / sample_rate
                phase %= 1.0
                sample_val = cur_amp * (4.0 * abs(phase - 0.5) - 1.0)
            else: # Noise wave
                if random.random() < 0.18:
                    noise_val = (random.random() * 2.0 - 1.0) * cur_amp
                sample_val = noise_val

            # 16-bit clamp
            int_sample = int(max(-32767, min(32767, sample_val * 32767.0)))
            audio_samples.append(int_sample)

    # Encode to WAV buffer
    wav_io = io.BytesIO()
    with wave.open(wav_io, 'wb') as wav_file:
        wav_file.setnchannels(1) # mono
        wav_file.setsampwidth(2) # 16-bit
        wav_file.setframerate(sample_rate)
        raw_data = struct.pack(f"<{len(audio_samples)}h", *audio_samples)
        wav_file.writeframes(raw_data)

    return wav_io.getvalue()
