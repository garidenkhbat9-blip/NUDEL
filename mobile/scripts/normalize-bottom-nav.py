"""Validate and copy the supplied soft-3D icons without altering their pixels.

Retains the previous integration command, but no longer crops or resizes assets.
Requires Pillow for complete PNG decoding. Original files remain untouched.
"""
import hashlib
import json
import shutil
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
NAMES = ('home', 'map', 'run', 'character', 'social')
destination = ROOT / 'assets/ui/bottom-nav'
destination.mkdir(parents=True, exist_ok=True)
manifest = {}

# Validate all five before copying any, so incomplete sets fail clearly.
for name in NAMES:
    source = ROOT / 'assets/images' / f'{name}.png'
    with Image.open(source) as original:
        assert original.format == 'PNG', source
        assert original.size == (512, 512) and original.mode == 'RGBA', source
        original.load()
        assert original.getchannel('A').getextrema()[0] == 0, 'Expected transparency'
    manifest[name] = {
        'source': f'assets/images/{name}.png',
        'outputSize': [512, 512],
        'processing': 'Byte-for-byte copy; no cropping, resizing or recoloring',
        'sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
    }

for name in NAMES:
    shutil.copyfile(ROOT / manifest[name]['source'], destination / f'{name}.png')
(destination / 'normalization.json').write_text(json.dumps(manifest, indent=2) + '\n')
print('Validated and copied 5 transparent 512x512 PNGs without modification.')
