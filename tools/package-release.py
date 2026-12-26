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
parser.add_argument("--film", type=Path, help="Validated frames directory containing finished.mp4")
edition = parser.add_mutually_exclusive_group()
edition.add_argument("--sprint", action="store_true", help="Use the earlier sprint naming scheme")
edition.add_argument("--gallop", action="store_true", help="Package the four-beat gallop player and comparison still")
edition.add_argument("--passage", action="store_true", help="Package the player with off-road guidance and its field trial")
edition.add_argument("--spatial", action="store_true", help="Include the 2.1 spatial audio preview")
edition.add_argument("--summit", action="store_true", help="Package the continuous summit circuit and descent comparison")
parser.add_argument("--comparison", type=Path, help="Validated side-by-side directory for --summit, --gallop or --passage")
args = parser.parse_args()
if args.comparison and not (args.summit or args.gallop or args.passage):
    parser.error("--comparison requires --summit, --gallop or --passage")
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
                         "README.md", "README.en.md", "build.py", "vite.config.ts", "tsconfig.json", "风过雪岭.html"]:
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


edition_name = next((s for s in ("spatial", "summit", "passage", "gallop", "sprint") if getattr(args, s)), "ridge")
stem = "snowline-" + edition_name
proof = ROOT / "docs" / ("gallop" if args.sprint else edition_name)
player_hash = digest(ROOT / "风过雪岭.html")
matched = False
if edition_name != "ridge":
    if (proof / "served.json").is_file():
        entry = json.loads((proof / "served.json").read_text(encoding="utf-8"))
        matched = entry["build"] == player_hash and all(
            (ROOT / "dist" / f["file"]).is_file() and
            digest(ROOT / "dist" / f["file"]) == f["sha256"] for f in entry["files"])
    if not matched:
        print("Skipping archived stills for a custom build")
    if args.comparison and args.passage:
        split = json.loads((proof / "stone-comparison.json").read_text(encoding="utf-8"))
        if not matched or digest(args.comparison / "stone-comparison.mp4") != split["sha256"]:
            raise ValueError("The crossing comparison does not match this release")
        for name, key in [("stone-crossing", "straight"), ("stone-steered", "steered")]:
            if digest(args.comparison / (name + ".webm")) != split[key + "SHA256"]:
                raise ValueError("The native recording changed after verification")
    elif args.comparison:
        split = json.loads((args.comparison / "comparison.json").read_text(encoding="utf-8"))
        if not split["complete"] or split["errors"] or split["build"] != player_hash:
            raise ValueError("Side-by-side video was not verified against this player")
        if (digest(args.comparison / "comparison.mp4") != split["movieSHA256"] or
                digest(args.comparison / "comparison.jpg") != split["posterSHA256"]):
            raise ValueError("Comparison changed after verification")
        if args.summit and (split["compared"] != 405 or split["players"][-1] != player_hash or
                            digest(args.comparison / "downhill.json") != split["trackSHA256"]):
            raise ValueError("Different recording or incomplete descent comparison")
files = [archive(stem + "-source.zip", None),
         archive(stem + "-web.zip", "dist"),
         copy(ROOT / "风过雪岭.html", stem + ".html")]
if args.spatial:
    if matched:
        result = json.loads((proof / "report.json").read_text(encoding="utf-8"))
        if not result["complete"] or result["sha256"] != player_hash or digest(proof / "ride.mp3") != result["previewSHA256"]:
            raise ValueError("The spatial audio preview does not match this release")
        files.append(copy(proof / "ride.mp3", stem + "-ride.mp3"))
elif args.summit:
    if matched:
        comparison = json.loads((proof / "pair-gl.json").read_text(encoding="utf-8"))
        if (not comparison["complete"] or comparison["errors"] or
                comparison["players"][-1]["sha256"] != player_hash or
                digest(proof / "descent.jpg") != comparison["posterSHA256"]):
            raise ValueError("The descent comparison changed after verification")
        files.append(copy(proof / "descent.jpg", stem + "-descent.jpg"))
        lookout = json.loads((proof / "overlook.json").read_text(encoding="utf-8"))
        for name, key in [("overlook.jpg", "photoSHA256"), ("loop.svg", "mapSHA256")]:
            if lookout["sha256"] != player_hash or digest(proof / name) != lookout[key]:
                raise ValueError("The summit map or overlook photo changed after verification")
            files.append(copy(proof / name, stem + "-" + name))
        if not args.film and (proof / "validation.json").exists():
            report = json.loads((proof / "validation.json").read_text(encoding="utf-8"))
            for name, key in [("trials.jpg", "posterSHA256")]:
                if report["sha256"] != player_hash or digest(proof / name) != report[key]:
                    raise ValueError("Archived film proof does not match the summit edition")
                files.append(copy(proof / name, stem + "-" + name))
    if args.comparison:
        for name in ("comparison.jpg", "comparison.mp4"):
            files.append(copy(args.comparison / name, stem + "-" + name))
    elif matched and (proof / "comparison.json").is_file():
        split = json.loads((proof / "comparison.json").read_text(encoding="utf-8"))
        for name, key in [("comparison.jpg", "posterSHA256")]:
            if split["build"] != player_hash or digest(proof / name) != split[key]:
                raise ValueError("Archived descent comparison changed")
            files.append(copy(proof / name, stem + "-" + name))
elif args.passage:
    if matched:
        for name in ["trials.jpg"]:
            files.append(copy(proof / name, stem + "-" + name))
    if args.comparison:
        files.append(copy(args.comparison / "stone-comparison.mp4", stem + "-steering.mp4"))
        for name in ["crossing", "steered"]:
            files.append(copy(args.comparison / ("stone-" + name + ".webm"), stem + "-" + name + ".webm"))
elif args.sprint or args.gallop:
    if matched:
        for name in ["motion-off.png", "motion-on.png", "boost.jpg"]:
            files.append(copy(proof / name, stem + "-" + name))
        if args.gallop:
            files.append(copy(proof / "phases.jpg", stem + "-phases.jpg"))
    if args.gallop and (matched or args.comparison):
        files.append(copy((args.comparison or proof) / "comparison.jpg", stem + "-comparison.jpg"))
    if args.comparison:
        files.append(copy(args.comparison / "comparison.mp4", stem + "-comparison.mp4"))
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
    media_files = [("finished.mp4", stem + ("-tour.mp4" if args.summit else ".mp4"), "movieSHA256")]
    if args.summit:
        if report["frames"] != 1800 or report["seconds"] != 60 or report["fps"] != 30:
            raise ValueError("Expected the one-minute summit film")
        media_files.append(("trials.jpg", stem + "-trials.jpg", "posterSHA256"))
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
