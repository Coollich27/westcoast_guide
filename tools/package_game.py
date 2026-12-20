"""Verify resource paths and copy the playable HTML5 files into a fresh directory."""

import argparse
import re
import shutil
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE_ONLY = {"assets/audio/music/journey_music/wood.wav"}


def required_assets():
    sources = [
        path.read_text(encoding="utf-8-sig")
        for path in (ROOT / "src").rglob("*")
        if path.suffix in {".twee", ".js", ".css"}
    ]
    sources.append((ROOT / "build.ps1").read_text(encoding="utf-8-sig"))
    text = "\n".join(sources)
    if re.search(r"""["'`](?:/assets/|file://[^"'\n]*[\\/]assets[\\/]|[A-Za-z]:[\\/][^"'\n]*[\\/]assets[\\/])""", text):
        raise ValueError("An asset path is absolute; use assets/... paths.")
    paths = set(re.findall(r"\bassets/[\w./-]+\.[A-Za-z0-9]+", text))

    # Resolve resource names constructed by the game's scene and inventory helpers.
    story = (ROOT / "src/story.twee").read_text(encoding="utf-8-sig")
    for folder in re.findall(r"journeyScene\('([^']+)'", story):
        paths.update(f"assets/journey/{folder}/{file}" for file in ("background.png", "sign.png"))
    for line in story.splitlines():
        cafe = re.match(r"\s*cafeObject\(", line)
        scene = re.match(r"\s*sceneObject\('([^']+)'", line)
        if cafe or scene:
            area = "cafe" if cafe else scene[1]
            asset = re.search(r"'([^']+\.(?:png|svg|webp|jpe?g))'", line)
            if not asset:
                raise ValueError(f"Cannot resolve scene sprite: {line.strip()}")
            paths.add(f"assets/{area}/{asset[1]}")
    for portrait in re.findall(r"\bdialogue\('([^']+)'", story):
        name = {"bobby": "bob_cap", "tired": "worker"}.get(portrait, portrait)
        paths.add(f"assets/dialogue/{name}_dialogue.png")
    inventory = re.search(r"const inventoryItems = \{(.*?)\};", story, re.S)
    if not inventory:
        raise ValueError("Cannot locate inventory item definitions.")
    for item in re.findall(r"^\s*(\w+):", inventory[1], re.M):
        name = "wallet" if item == "fjEmptyWallet" else item
        paths.add(f"assets/items/{name}.png")
    paths.add("assets/items/signed-card.png")
    puzzle = (ROOT / "src/engine-puzzle.js").read_text(encoding="utf-8-sig")
    count = re.search(r"const count = (\d+);", puzzle)
    if not count:
        raise ValueError("Cannot determine puzzle piece count.")
    paths.update(f"assets/puzzle/piece-{index:02}.png" for index in range(1, int(count[1]) + 1))
    return paths


def package(destination):
    assets = ROOT / "assets"
    actual = {file.relative_to(ROOT).as_posix() for file in assets.rglob("*") if file.is_file()} - SOURCE_ONLY
    # Compare exact spelled paths even when running on case-insensitive Windows.
    folded = {}
    for file in actual:
        key = file.casefold()
        if key in folded:
            raise ValueError(f"Case collision: {folded[key]} and {file}")
        folded[key] = file
    expected = required_assets()
    errors = []
    for file in sorted(expected - actual):
        matching = folded.get(file.casefold())
        errors.append(f"{file} (actual: {matching})" if matching else file)
    if errors:
        raise ValueError("Missing or incorrectly cased resources:\n" + "\n".join(errors))

    game = ROOT / "game.html"
    if not game.is_file() or not game.stat().st_size:
        raise ValueError("game.html is missing or empty. Build the game first.")
    destination.mkdir(parents=True, exist_ok=False)
    shutil.copy2(game, destination / "index.html")
    for file in sorted(actual):
        target = destination / file
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / file, target)
    print(f"Validated {len(expected)} resource paths; packaged index.html and {len(actual)} assets.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    try:
        package(args.destination.resolve())
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
