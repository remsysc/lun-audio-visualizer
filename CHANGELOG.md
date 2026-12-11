# Changelog

All notable changes to `lun-audio-visualizer` are documented in this file.

This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-12

### Added
- Configuration schema v2 (`configVersion: 2`) with independent toggles for every visual module (`flare`, `orb`, `particles`, `bottomBars`, `topBars`, `musicCard`, `chibi`).
- JSON Schema file (`config.schema.json`) for editor validation and autocomplete.
- Multi-monitor screen targeting (`screen: "auto"`, `"all"`, or a named Wayland output).
- Automatic runtime normalization and CLI migration (`lun-visualizer config migrate`) from legacy v1 flat configs.
- CLI commands `version` (`--version`), `module <name> on|off|toggle`, `screen <name|auto|all>`, and `config path|show|validate|migrate|reset`.
- Versioning tooling (`VERSION`, `CHANGELOG.md`, `scripts/bump-version.py`).
- External-user installer flags in `scripts/install.sh` (`--hypr-conf`, `--hypr-lua`, `--no-hypr`, `--uninstall`) with dependency checks.
- External-user documentation suite in `README.md` and `docs/`.
- MIT license (`LICENSE`).
