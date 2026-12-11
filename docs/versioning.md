# Versioning and releases

`lun-audio-visualizer` tracks two independent version numbers so application upgrades do not force unnecessary configuration rewrites.

## Application version (`VERSION`)

The root `VERSION` file is the single source of truth for the application release number. It follows Semantic Versioning (`MAJOR.MINOR.PATCH`):

- `MAJOR` increments when a release removes CLI commands, drops support for a prior `configVersion`, or breaks Wayland/Quickshell runtime compatibility.
- `MINOR` increments when a release adds new visual modules, shader styles, CLI commands, or optional config fields in a backward-compatible way.
- `PATCH` increments for bug fixes, shader rendering fixes, and documentation updates.

`bin/lun-visualizer` reads `VERSION` directly at runtime for `lun-visualizer --version` and `lun-visualizer version`.

## Configuration schema version (`configVersion`)

`configVersion` is an integer stored in `config.json` (currently `2`). It changes only when the structure of `config.json` changes.

- Runtime safety: `lib/config.mjs` normalizes legacy v1 flat files into the v2 domain shape automatically so existing users keep working after an upgrade.
- On-disk upgrade: `lun-visualizer config migrate` converts a v1 file on disk to v2 and attaches `$schema`.

## Cutting a new release

1. Record user-facing changes under `## [Unreleased]` in `CHANGELOG.md`.
2. Preview the version bump without modifying files:

```bash
python3 scripts/bump-version.py minor --dry-run
```

3. Apply the bump (`patch`, `minor`, `major`, or an explicit `X.Y.Z` value). Pass `--tag` to create an annotated `vX.Y.Z` git tag after updating `VERSION` and `CHANGELOG.md`:

```bash
python3 scripts/bump-version.py minor --tag
```

4. Run the full verification suite before pushing:

```bash
./scripts/build-shaders.sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
```
