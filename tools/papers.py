"""Build only referenced packet pages, from a separate private photo directory.
Run with python3 -B tools/papers.py /absolute/path/to/private/photos.
The public tree and its exporter are inputs, never changed by this command.
"""
import argparse
import json
import os
from pathlib import Path
import re
import secrets
import tempfile

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from archive import ROOT, PAPER_INDEX, PAPER_AAD, load, encode, encrypted, decrypted


def numbers(title):
    # A citation can skip pages. Do not fill gaps between separate groups.
    match = re.search(r'\bIMG_(\d{4}(?:[–-]\d{4})?(?: and (?:IMG_)?\d{4}(?:[–-]\d{4})?)?)(?=[,·]| ·|$)', title)
    if not match or len(re.findall('IMG_', title)) != match[0].count('IMG_'):
        raise ValueError('Unrecognized photo reference. Review citation before packing.')
    result = []
    for item in match[1].replace('IMG_', '').split(' and '):
        bounds = list(map(int, re.split('[–-]', item)))
        if bounds[-1] < bounds[0]:
            raise ValueError('Reversed photo range')
        result.extend(f'{n:04}' for n in range(bounds[0], bounds[-1] + 1))
    if not result or len(set(result)) != len(result):
        raise ValueError('Ambiguous photo list')
    return result


def build(folder):
    if ROOT in folder.resolve().parents or folder.resolve() == ROOT:
        raise ValueError('Keep original photos outside the site.')
    data, _, wrapping_key, _, _ = load()
    citations = {k: [title, numbers(title)] for k, (title, url) in data['sources'].items()
                 if not url and re.fullmatch('PK[0-9]+', k)}
    if not citations:
        raise ValueError('No packet references')
    pages = {}
    raw_key = AESGCM.generate_key(bit_length=256)
    cipher = AESGCM(raw_key)
    # Stage in a new directory. A failed rebuild must never replace an existing set.
    dest = PAPER_INDEX.parent
    if dest.exists():
        raise FileExistsError('Use a fresh staging directory without an existing paper set.')
    with tempfile.TemporaryDirectory(dir=dest.parent) as work:
        base = Path(work)
        for photo in sorted({n for _, nums in citations.values() for n in nums}):
            src = [f for f in folder.glob('IMG_' + photo + '.*') if f.suffix.lower() in ('.jpg', '.jpeg')]
            if len(src) != 1 or src[0].is_symlink():
                raise ValueError('Expected exactly one regular file for each cited photo')
            data = src[0].read_bytes()
            if not data.startswith(b'\xff\xd8\xff') or not data.endswith(b'\xff\xd9'):
                raise ValueError('Expected intact JPEG')
            nonce = os.urandom(12)
            tag = ('paper-v1/' + photo).encode()
            token = secrets.token_hex(16)
            path = base / (token + '.bin')
            with path.open('xb') as destfile:
                destfile.write(nonce + cipher.encrypt(nonce, data, tag))
            raw = path.read_bytes()
            if cipher.decrypt(raw[:12], raw[12:], tag) != data:
                raise ValueError('Page round trip failed')
            pages[photo] = token
        index = json.dumps(dict(citations=citations, pages=pages, key=encode(raw_key)), separators=(',', ':')).encode()
        wrapped = encrypted(wrapping_key, index, PAPER_AAD)
        if decrypted(wrapping_key, wrapped, PAPER_AAD) != index:
            raise ValueError('Index round trip failed')
        (base / PAPER_INDEX.name).write_text(json.dumps(wrapped, separators=(',', ':')) + '\n', encoding='ascii')
        base.rename(dest)
    print('Encrypted and checked', len(pages), 'unique pages for', len(citations), 'citations')


if __name__ == '__main__':
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('photos', type=Path)
    build(parser.parse_args().photos)

