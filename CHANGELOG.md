# Changelog

All notable changes to Thompson are recorded here. Thompson follows Semantic Versioning.

## Unreleased

### Changed

- Builds and checks against Bleecker 0.1.64 (was 0.1.41), with the elevated tokens of gaulatti/bleecker#550. The peer range (`>=0.1.35 <1`) is unchanged.
- Strict Bleecker parity now accepts exactly the gaps listed, each with a reason, in `contracts/bleecker-parity-pending.json`: 39 newer Bleecker modules (console components and web broadcast overlays) and 4 symbol sets not yet ported. An unlisted gap fails the check, and so does a listed gap that has been closed.

### Fixed

- Strict parity now excludes Bleecker's `core` and `tokens` modules when Bleecker exports them as `./core/index` and `./tokens/index`.

## 0.1.0 - 2026-09-06

### Added

- Initial public React Native design-system package with Bleecker-aligned contracts, themes, components, layouts, charts, rich-text support, and native assets.
- Expo component gallery and on-device Storybook coverage.
- Strict Bleecker parity, contract, type, build, test, story, package-content, and clean-consumer gates.
- Reproducible release workflow with provenance, checksummed npm artifact, and immutable GitHub release enforcement.
- Sanitized Kolibri Button consumer fixture with deterministic native parity snapshots and fail-closed contract checks.
