#!/usr/bin/env python3
"""Build the CodexHost extension package from src/.

    python3 build_extension.py

Writes to dist/:
  chatgpt-codex-tabs/            unpacked extension; CodexHost can install it as a local folder
  release/<id>-<version>.zip     the package for a GitHub Release
  release/*.png                  icon and screenshots; the registry wants them as separate Release assets too

The zip is reproducible: the same sources give the same bytes, so the version only has to go up
when the package really changes. Standard library only.
"""
import json, pathlib, re, shutil, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent
EXT = ROOT / 'codexhost'
DIST = ROOT / 'dist'
KIB = 1024
# Limits and static checks from the CodexHost manifest contract and its extension registry.
LIMITS = {'desktop.js': 2048 * KIB, 'desktop.css': 256 * KIB, 'icon': 128 * KIB, 'screenshot': 512 * KIB}
BLOCKED = [('eval', r'\beval\s*\('), ('Function constructor', r'\bnew\s+Function\b'),
           ('child_process', r'\bchild_process\b'), ('document.cookie', r'\bdocument\.cookie\b'),
           ('sendBeacon', r'\bsendBeacon\b'), ('new WebSocket', r'\bnew\s+WebSocket\b'),
           ('node: import', r'["\']node:[a-z0-9_/-]+["\']')]
PNG = b'\x89PNG\r\n\x1a\n'

def fail(msg):
    print(f'error: {msg}', file=sys.stderr)
    sys.exit(1)

manifest = json.loads((EXT / 'manifest.json').read_text())
ext_id, version = manifest['id'], manifest['version']
if manifest['desktop'] != {'apiVersion': 1, 'script': 'desktop.js', 'style': 'desktop.css'}:
    fail('codexhost/manifest.json: desktop must be desktop.js + desktop.css')

renderer = (ROOT / 'src/renderer.js').read_text().strip()
if not renderer.rstrip().endswith('})'):
    fail('src/renderer.js must stay a single function expression')
script = (f'/* Codex Tabs {version} for CodexHost. Built by build_extension.py from src/renderer.js '
          f'and codexhost/activate.js; edit those instead. */\n'
          f'const installTabs = {renderer};\n'
          + (EXT / 'activate.js').read_text())
style = (ROOT / 'src/tabs.css').read_text()
for label, pattern in BLOCKED:
    if re.search(pattern, script):
        fail(f'desktop.js matches a pattern the registry blocks: {label}')

files = {'manifest.json': (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode(),
         'desktop.js': script.encode(), 'desktop.css': style.encode()}
# Images: the icon lives in codexhost/, screenshots are the README images in assets/.
images = [(manifest['icon'], EXT / pathlib.Path(manifest['icon']).name, 'icon')]
images += [(p, ROOT / p, 'screenshot') for p in manifest.get('screenshots', [])]
for path, source, kind in images:
    data = source.read_bytes()
    if not data.startswith(PNG): fail(f'{source} is not a PNG')
    if len(data) > LIMITS[kind]: fail(f'{source} is over {LIMITS[kind] // KIB} KiB')
    files[path] = data
if len(manifest.get('screenshots', [])) > 4: fail('at most 4 screenshots')
names = [pathlib.PurePosixPath(p).name for p, _, _ in images]
if len(set(names)) != len(names): fail('image file names must be unique: each is also a Release asset')
for name in ['desktop.js', 'desktop.css']:
    if len(files[name]) > LIMITS[name]: fail(f'{name} is over {LIMITS[name] // KIB} KiB')

shutil.rmtree(DIST, ignore_errors=True)
unpacked, release = DIST / ext_id, DIST / 'release'
release.mkdir(parents=True)
for path, data in files.items():
    target = unpacked / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
package = release / f'{ext_id}-{version}.zip'
with zipfile.ZipFile(package, 'w', zipfile.ZIP_DEFLATED) as z:
    for path in sorted(files):
        info = zipfile.ZipInfo(path, date_time=(2020, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, files[path])
for path, data in files.items():
    if path.lower().endswith('.png'):
        (release / pathlib.PurePosixPath(path).name).write_bytes(data)

print(f'Built {ext_id} {version}')
print(f'  local folder: {unpacked}')
print(f'  release assets: {", ".join(sorted(p.name for p in release.iterdir()))} (in {release})')
