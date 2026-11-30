#!/usr/bin/env python3
"""Envia apenas public/ ao Pages. Recebe o token temporário pelo stdin."""
import base64
import hashlib
import json
import mimetypes
from pathlib import Path
import sys
import urllib.request

root = Path(__file__).resolve().parents[1] / 'public'
token = sys.stdin.read().strip()
if not token:
    raise SystemExit('Token de upload ausente.')
manifest, assets = {}, []
for path in sorted(root.iterdir()):
    if not path.is_file() or path.name.startswith(('.', '_')):
        continue
    data = path.read_bytes()
    key = hashlib.md5(data).hexdigest()
    manifest['/' + path.name] = key
    content_type = mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
    if path.suffix == '.webmanifest':
        content_type = 'application/manifest+json'
    assets.append({'key': key, 'value': base64.b64encode(data).decode(),
                   'metadata': {'contentType': content_type}, 'base64': True})
request = urllib.request.Request('https://api.cloudflare.com/client/v4/pages/assets/upload',
    data=json.dumps(assets).encode(), method='POST',
    headers={'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
with urllib.request.urlopen(request, timeout=45) as response:
    result = json.load(response)
if not result.get('success'):
    raise SystemExit('O Cloudflare não confirmou o envio.')
print(json.dumps({'manifest': manifest, 'headers': (root / '_headers').read_text()}))
