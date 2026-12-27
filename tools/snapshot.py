"""Snapshots the app into versions\\v<X.Y.Z>\\ and keeps the 5 newest.

Run after bumping VERSION in docs\\app.js:  python tools\\snapshot.py
"""
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSIONS = ROOT / "versions"
KEEP = 5

version = re.search(r'const VERSION = "([\d.]+)"', (ROOT / "docs" / "app.js").read_text(encoding="utf-8")).group(1)
dest = VERSIONS / f"v{version}"
if dest.exists():
    shutil.rmtree(dest)
dest.mkdir(parents=True)
for folder in ("docs", "tests", "tools"):
    shutil.copytree(ROOT / folder, dest / folder, ignore=shutil.ignore_patterns("__pycache__"))
for md in ROOT.glob("*.md"):
    shutil.copy2(md, dest)
print(f"snapshot: {dest}")


def version_key(p):
    return tuple(int(n) for n in p.name[1:].split("."))


old = sorted((p for p in VERSIONS.iterdir() if p.is_dir() and p.name.startswith("v")), key=version_key)
for p in old[:-KEEP]:
    shutil.rmtree(p)
    print(f"removed old snapshot: {p.name}")
