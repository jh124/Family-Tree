"""Maintain an encrypted site locally. Requires Python 3.10+ and cryptography."""
import argparse
import base64
import json
import os
from getpass import getpass
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.exceptions import InvalidTag

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = ROOT / 'private'
SITE = ROOT / 'family.js'
TOOLS = ROOT / 'tools' / 'research.enc'
PREFIX = 'const familyVault = '
ROUNDS = 1200000
PAPER_INDEX = ROOT / 'assets' / 'papers' / 'index.enc'
PAPER_AAD = b'paper-index-v1'


def encode(b):
    return base64.b64encode(b).decode('ascii')


def decode(s):
    return base64.b64decode(s, validate=True)


def derive(password, salt, iterations):
    return AESGCM(PBKDF2HMAC(algorithm=hashes.SHA256(), length=32,
                             salt=salt, iterations=iterations).derive(password.encode('utf-8')))


def encrypted(cipher, data, purpose):
    iv = os.urandom(12)
    return {'iv': encode(iv), 'body': encode(cipher.encrypt(iv, data, purpose))}


def decrypted(cipher, payload, purpose):
    return cipher.decrypt(decode(payload['iv']), decode(payload['body']), purpose)


def load():
    raw = SITE.read_text().strip()
    if not raw.startswith(PREFIX):
        raise SystemExit('Invalid family archive.')
    vault = json.loads(raw[len(PREFIX):].removesuffix(';'))
    salt = decode(vault['salt'])
    rounds = vault['iterations']
    cipher = derive(getpass('Current password: '), salt, rounds)
    try:
        data = json.loads(decrypted(cipher, vault, b'family-v1'))
        script = decrypted(cipher, json.loads(TOOLS.read_text()), b'research-v1')
    except InvalidTag:
        raise SystemExit('Incorrect password or damaged archive.')
    return data, script, cipher, salt, rounds


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['init', 'unpack', 'pack', 'rotate'])
    action = parser.parse_args().action
    if action == 'init':
        if SITE.exists() or TOOLS.exists():
            raise SystemExit('Use pack or rotate for an existing archive.')
    else:
        data, script, cipher, salt, rounds = load()
    if action == 'unpack':
        targets = [PRIVATE / 'records.json', PRIVATE / 'stories.json', PRIVATE / 'tools/build.py']
        if any(path.exists() for path in targets):
            raise SystemExit('Move any previous private working files before unpacking.')
        targets[-1].parent.mkdir(parents=True, exist_ok=True)
        stories = {k: data.pop(k) for k in ('highlights', 'familyCounts', 'aliases', 'contactEmail', 'recent', 'asOf') if k in data}
        targets[0].write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
        targets[1].write_text(json.dumps(stories, indent=2, ensure_ascii=False), encoding='utf-8')
        targets[2].write_bytes(script)
        print('Unpacked into the ignored private directory.')
        return
    if action != 'rotate':
        data = json.loads((PRIVATE / 'records.json').read_text(encoding='utf-8'))
        data.update(json.loads((PRIVATE / 'stories.json').read_text(encoding='utf-8')))
        script = (PRIVATE / 'tools/build.py').read_bytes()
    # Keep the optional photo key inside the same password boundary.
    papers = None
    if action == 'rotate' and PAPER_INDEX.parent.exists():
        papers = decrypted(cipher, json.loads(PAPER_INDEX.read_text()), PAPER_AAD)
    if action in ('init','rotate'):
        salt = os.urandom(24)
        rounds = ROUNDS
        password = getpass('New password: ')
        if not password or password != getpass('Repeat password: '):
            raise SystemExit('A nonempty matching password is required.')
        cipher = derive(password, salt, rounds)
    payload = json.dumps(data, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    vault = dict(salt=encode(salt), iterations=rounds, **encrypted(cipher, payload, b'family-v1'))
    tool = encrypted(cipher, script, b'research-v1')
    assert decrypted(cipher, vault, b'family-v1') == payload
    assert decrypted(cipher, tool, b'research-v1') == script
    if papers is not None:
        wrapped = encrypted(cipher, papers, PAPER_AAD)
        if decrypted(cipher, wrapped, PAPER_AAD) != papers:
            raise ValueError('Paper index verification failed')
        PAPER_INDEX.write_text(json.dumps(wrapped, separators=(',', ':')) + '\n', encoding='ascii')
    SITE.write_text(PREFIX + json.dumps(vault, separators=(',', ':')) + ';\n', encoding='ascii')
    TOOLS.write_text(json.dumps(tool, separators=(',', ':')) + '\n', encoding='ascii')
    print('Encrypted and verified', len(data['people']), 'profiles and the research exporter.')


if __name__ == '__main__':
    os.umask(0o077)
    main()

