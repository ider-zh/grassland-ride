"""Package the standalone player, hosted site, sources and optional gameplay film."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
from subprocess import run
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("directory", type=Path, nargs="?", default=ROOT / "release")
parser.add_argument("--film", type=Path, help="Validated frames directory containing finished.mp4 and track.json")
edition = parser.add_mutually_exclusive_group()
edition.add_argument("--sprint", action="store_true", help="Use the earlier sprint naming scheme")
edition.add_argument("--gallop", action="store_true", help="Package the four-beat gallop player and comparison still")
parser.add_argument("--comparison", type=Path, help="Validated side-by-side video directory for --gallop")
args = parser.parse_args()
if args.comparison and not args.gallop:
    parser.error("--comparison requires --gallop")
OUTPUT = args.directory.resolve()
OUTPUT.mkdir(parents=True, exist_ok=True)
run(["node", "tools/verify-assets.mjs"], cwd=ROOT, check=True)


def add_tree(bundle, folder, base):
    for path in sorted(folder.rglob("*")):
        if path.is_file() and "__pycache__" not in path.parts:
            bundle.write(path, path.relative_to(base))


def archive(name, folder):
    destination = OUTPUT / name
    with ZipFile(destination, "w", compression=ZIP_DEFLATED, compresslevel=6) as bundle:
        if folder:
            add_tree(bundle, ROOT / folder, ROOT / folder)
        else:
            for file in [".gitattributes", ".gitignore", ".node-version", "package.json", "package-lock.json",
                         "README.md", "build.py", "vite.config.ts", "tsconfig.json", "风过雪岭.html"]:
                bundle.write(ROOT / file, file)
            for path in ["src", "tools", "tests", "docs", "assets", "vendor"]:
                add_tree(bundle, ROOT / path, ROOT)
    with ZipFile(destination) as bundle:
        if bundle.testzip():
            raise ValueError("Invalid ZIP file " + str(destination))
    return destination


def digest(path):
    hasher = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            hasher.update(block)
    return hasher.hexdigest()


def copy(source, name):
    return Path(shutil.copyfile(source, OUTPUT / name))


stem = "snowline-gallop" if args.gallop else "snowline-sprint" if args.sprint else "snowline-ridge"
proof = ROOT / "docs/gallop"
player_hash = digest(ROOT / "风过雪岭.html")
matched = False
if args.gallop or args.sprint:
    if (proof / "served.json").is_file():
        entry = json.loads((proof / "served.json").read_text(encoding="utf-8"))
        matched = entry["build"] == player_hash and all(
            (ROOT / "dist" / f["file"]).is_file() and
            digest(ROOT / "dist" / f["file"]) == f["sha256"] for f in entry["files"])
    if not matched:
        print("Skipping archived stills and track for a custom build")
    if args.comparison:
        split = json.loads((args.comparison / "comparison.json").read_text(encoding="utf-8"))
        if not split["complete"] or split["errors"] or split["build"] != player_hash:
            raise ValueError("Side-by-side video was not verified against this player")
        if (digest(args.comparison / "comparison.mp4") != split["movieSHA256"] or
                digest(args.comparison / "comparison.jpg") != split["posterSHA256"]):
            raise ValueError("Comparison changed after verification")
files = [archive(stem + "-source.zip", None),
         archive(stem + "-web.zip", "dist"),
         copy(ROOT / "风过雪岭.html", stem + ".html")]
if args.sprint or args.gallop:
    if matched:
        for name in ["motion-off.png", "motion-on.png", "boost.jpg"]:
            files.append(copy(proof / name, stem + "-" + name))
        if args.gallop:
            files.append(copy(proof / "phases.jpg", stem + "-phases.jpg"))
    if args.gallop and (matched or args.comparison):
        files.append(copy((args.comparison or proof) / "comparison.jpg", stem + "-comparison.jpg"))
    if args.comparison:
        files.append(copy(args.comparison / "comparison.mp4", stem + "-comparison.mp4"))
    if matched and not args.film:
        files.append(copy(proof / "track.json", stem + "-track.json"))
else:
    files.extend([archive("snowline-ridge-models.zip", "assets/cast"),
                  copy(ROOT / "docs/ridge/ridge.jpg", "snowline-ridge-preview.jpg"),
                  copy(ROOT / "docs/ridge/descent.jpg", "snowline-ridge-descent.jpg"),
                  copy(ROOT / "docs/ridge/chimes.jpg", "snowline-ridge-chimes.jpg")])
    proposal = [copy(ROOT / "docs/obstacle-plan.pdf", "snowline-obstacle-plan.pdf")]
    notes = OUTPUT / "snowline-obstacle-plan.md"
    source = (ROOT / "docs/obstacle-plan.md").read_text(encoding="utf-8")
    notes.write_text(source.replace("(ridge/stone-", "(snowline-stone-"), encoding="utf-8")
    proposal.append(notes)
    for path in sorted((ROOT / "docs/ridge").glob("stone-*")):
        proposal.append(copy(path, "snowline-" + path.name))
    bundle = OUTPUT / "snowline-obstacles.zip"
    with ZipFile(bundle, "w", compression=ZIP_DEFLATED, compresslevel=6) as z:
        for path in proposal:
            z.write(path, path.name)
    with ZipFile(bundle) as z:
        if z.testzip():
            raise ValueError("Invalid proposal bundle")
    files.extend([*proposal, bundle])
if args.film:
    report = json.loads((args.film / "validation.json").read_text(encoding="utf-8"))
    if not report["complete"] or report["errors"] or report["sha256"] != digest(ROOT / "风过雪岭.html"):
        raise ValueError("Film was not verified against this player")
    media_files = [("finished.mp4", stem + ".mp4", "movieSHA256"),
                   ("track.json", stem + "-track.json", "trackSHA256")]
    if args.sprint or args.gallop:
        media_files.append(("native.webm", stem + ".webm", "webmSHA256"))
    for media, name, key in media_files:
        origin = args.film / media
        if digest(origin) != report[key]:
            raise ValueError("Film output changed after verification")
        files.append(copy(origin, name))
with (OUTPUT / (stem + "-sha256.txt")).open("w", encoding="utf-8") as sums:
    for path in files:
        print(digest(path), path.name, sep="  ", file=sums)
        print(path.name, path.stat().st_size)
