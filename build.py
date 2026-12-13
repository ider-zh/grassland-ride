"""Compatibility entry point for the strict TypeScript offline build."""
from pathlib import Path
from subprocess import run

if __name__ == "__main__":
    root = Path(__file__).resolve().parent
    if not (root / "node_modules" / "vite").exists():
        run(["npm", "ci"], cwd=root, check=True)
    run(["npm", "run", "offline"], cwd=root, check=True)
