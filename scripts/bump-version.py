#!/usr/bin/env python3
"""Bump lun-audio-visualizer SemVer in VERSION and CHANGELOG.md."""
import argparse
import datetime
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION_FILE = ROOT / "VERSION"
CHANGELOG_FILE = ROOT / "CHANGELOG.md"
SEMVER_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")


def parse_semver(raw: str) -> tuple[int, int, int]:
    m = SEMVER_RE.match(raw.strip())
    if not m:
        raise ValueError(f"invalid SemVer '{raw}'; expected MAJOR.MINOR.PATCH")
    return int(m.group(1)), int(m.group(2)), int(m.group(3))


def compute_next(current: tuple[int, int, int], target: str) -> str:
    major, minor, patch = current
    if target == "patch":
        return f"{major}.{minor}.{patch + 1}"
    if target == "minor":
        return f"{major}.{minor + 1}.0"
    if target == "major":
        return f"{major + 1}.0.0"
    parsed = parse_semver(target)
    if parsed <= current:
        cur_str = f"{major}.{minor}.{patch}"
        raise ValueError(f"target version {target} must be greater than current version {cur_str}")
    return f"{parsed[0]}.{parsed[1]}.{parsed[2]}"


def update_changelog_text(text: str, new_version: str, release_date: str) -> str:
    marker = "## [Unreleased]"
    if marker not in text:
        raise ValueError("CHANGELOG.md is missing an '## [Unreleased]' section")
    if f"## [{new_version}]" in text:
        raise ValueError(f"CHANGELOG.md already contains version {new_version}")
    replacement = f"{marker}\n\n## [{new_version}] - {release_date}"
    return text.replace(marker, replacement, 1)


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="bump-version.py",
        description="Bump VERSION and promote [Unreleased] in CHANGELOG.md.",
    )
    parser.add_argument(
        "target",
        help="Bump type (patch, minor, major) or explicit SemVer (X.Y.Z)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Print planned version change without writing files or creating tags",
    )
    parser.add_argument(
        "--tag",
        action="store_true",
        help="Create an annotated git tag vX.Y.Z after updating files",
    )
    args = parser.parse_args()

    try:
        current_str = VERSION_FILE.read_text(encoding="utf-8").strip()
        current_ver = parse_semver(current_str)
        next_str = compute_next(current_ver, args.target)
        today = datetime.date.today().isoformat()
        changelog_text = CHANGELOG_FILE.read_text(encoding="utf-8")
        new_changelog = update_changelog_text(changelog_text, next_str, today)
    except (OSError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        sys.exit(1)

    if args.dry_run:
        print(f"dry-run: {current_str} -> {next_str} ({today})")
        return

    VERSION_FILE.write_text(f"{next_str}\n", encoding="utf-8")
    CHANGELOG_FILE.write_text(new_changelog, encoding="utf-8")
    print(f"bumped {current_str} -> {next_str}")

    if args.tag:
        tag_name = f"v{next_str}"
        res = subprocess.run(
            ["git", "tag", "-a", tag_name, "-m", f"Release {tag_name}"],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            print(f"error: failed to create tag {tag_name}: {res.stderr.strip()}", file=sys.stderr)
            sys.exit(1)
        print(f"created git tag {tag_name}")


if __name__ == "__main__":
    main()
