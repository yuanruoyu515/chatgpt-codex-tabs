#!/usr/bin/env python3
"""Build the CodexHost extension package from src/.

    python3 build_extension.py   the package for the plugin market and GitHub Releases

The package has a backend (codexhost/backend/) that opens popped-out windows in CodexHost's desktop
app. It starts processes, so the registry lists it only after a maintainer's manual review.

Writes to dist/:
  chatgpt-codex-tabs/            unpacked extension; CodexHost can install it as a local folder
  release/<id>.zip               the CodexHost package for a GitHub Release (the only .zip there:
                                 the registry refuses a Release with two)
  release/*.png                  icon and screenshots; the registry wants them as separate Release assets too
  release/<id>-standalone.tar.gz the LaunchAgent install, for people who don't clone the repository
Asset names carry no version, so releases/latest/download/<name> links keep working.

The zip is reproducible: the same sources give the same bytes, so the version only has to go up
when the package really changes. Standard library only.
"""
import io, json, pathlib, re, shutil, sys, tarfile, zipfile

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
if manifest.get('web') != {'apiVersion': 1, 'entry': 'web/index.mjs', 'style': 'web/style.css'}:
    fail('codexhost/manifest.json: web must be web/index.mjs + web/style.css')
if manifest.get('backend') != {'apiVersion': 1, 'entry': 'backend/index.mjs'}:
    fail('codexhost/manifest.json: backend must be backend/index.mjs')

renderer = (ROOT / 'src/renderer.js').read_text().strip()
if not renderer.rstrip().endswith('})'):
    fail('src/renderer.js must stay a single function expression')
script = (f'/* Codex Tabs {version} for CodexHost. Built by build_extension.py from src/renderer.js '
          f'and codexhost/activate.js; edit those instead. */\n'
          f'const installTabs = {renderer};\n'
          + (EXT / 'activate.js').read_text())
style = (ROOT / 'src/tabs.css').read_text()
web_script = (f'/* Codex Tabs {version} for CodexHost Web. Built by build_extension.py from src/renderer.js '
              f'and codexhost/web.mjs; edit those instead. */\n'
              f'const installTabs = {renderer};\n'
              + (EXT / 'web.mjs').read_text())
web_style = style + (ROOT / 'src/tabs-web.css').read_text()
for name, code in [('desktop.js', script), ('web/index.mjs', web_script)]:
    for label, pattern in BLOCKED:
        if re.search(pattern, code):
            fail(f'{name} matches a pattern the registry blocks: {label}')

files = {'manifest.json': (json.dumps(manifest, ensure_ascii=False, indent=2) + '\n').encode(),
         'desktop.js': script.encode(), 'desktop.css': style.encode(),
         'web/index.mjs': web_script.encode(), 'web/style.css': web_style.encode()}
for name in ['index.mjs', 'window-helper.js', 'browser-windows.mjs']:
    files[f'backend/{name}'] = (EXT / 'backend' / name).read_bytes()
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
for name, limit in [('desktop.js', 'desktop.js'), ('desktop.css', 'desktop.css'),
                    ('web/index.mjs', 'desktop.js'), ('web/style.css', 'desktop.css')]:
    if len(files[name]) > LIMITS[limit]: fail(f'{name} is over {LIMITS[limit] // KIB} KiB')

for old in [DIST / ext_id, DIST / 'release', DIST / 'local']: shutil.rmtree(old, ignore_errors=True)
unpacked, release = DIST / ext_id, DIST / 'release'
release.mkdir(parents=True, exist_ok=True)
for path, data in files.items():
    target = unpacked / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
package = release / f'{ext_id}.zip'
with zipfile.ZipFile(package, 'w', zipfile.ZIP_DEFLATED) as z:
    for path in sorted(files):
        info = zipfile.ZipInfo(path, date_time=(2020, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, files[path])
for path, data in files.items():
    if path.lower().endswith('.png'):
        (release / pathlib.PurePosixPath(path).name).write_bytes(data)

# The LaunchAgent install, same files a clone would use, under one top folder.
STANDALONE = ['install.py', 'uninstall.py', 'doctor.py', 'src/inject.py', 'src/renderer.js', 'src/tabs.css',
              'README.md', 'README.zh-CN.md', 'AGENTS.md', 'LICENSE']
with tarfile.open(release / f'{ext_id}-standalone.tar.gz', 'w:gz', format=tarfile.PAX_FORMAT) as tar:
    for rel in STANDALONE:
        data = (ROOT / rel).read_bytes()
        info = tarfile.TarInfo(f'{ext_id}/{rel}')
        info.size, info.mtime = len(data), 1577836800
        info.mode = 0o755 if rel.endswith('.py') and '/' not in rel else 0o644
        tar.addfile(info, io.BytesIO(data))

print(f'Built {ext_id} {version}')
print(f'  local folder: {unpacked}')
print(f'  release assets: {", ".join(sorted(p.name for p in release.iterdir()))} (in {release})')
