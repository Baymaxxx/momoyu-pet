"""Rebuild the two cursor cues offline on macOS from Momoyu's existing recordings."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import array
import wave

ROOT = Path(__file__).resolve().parents[1] / 'src'
OUT = ROOT / 'plugins' / 'catCursor'
with TemporaryDirectory() as directory:
    for source, target, start, length in (
        ('tail_poke_yowl', 'meow', 0, 1.02),
        ('purr', 'purr', 0.18, 0.84),
    ):
        wav = Path(directory) / (target + '.wav')
        run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@22050', '-c', '1',
             ROOT / 'assets' / 'audio' / (source + '.mp3'), wav], check=True)
        with wave.open(str(wav), 'rb') as src:
            src.setpos(int(22050 * start))
            samples = array.array('h', src.readframes(int(22050 * length)))
        for i, sample in enumerate(samples):
            samples[i] = round(sample * min(1, i / 220, (len(samples)-1-i) / 1764))
        with wave.open(str(OUT / (target + '.wav')), 'wb') as dest:
            dest.setparams((1, 2, 22050, 0, 'NONE', 'not compressed'))
            dest.writeframes(samples.tobytes())
